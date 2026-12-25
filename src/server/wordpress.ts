import "server-only";
import crypto from "node:crypto";
import { SURFACES, type Campaign, type PaperId } from "@/lib/data";
import { db, getMeta, readFile, setMeta, stamp } from "./db";

// Publishing campaigns into the papers' WordPress sites.
//
// Each site runs `alto-hub-ads.php` (bonjour-ontario-app/wordpress). The Hub
// sends one signed request per site; WordPress stores the image in its own
// Media Library and shows the ad in the booked sidebar — on the website, and in
// the app through the app's existing `alto/v1/ads` route. The app needs no
// change and holds no credential.
//
// Sites are configured by env, one JSON value:
//   HUB_WP_SITES='{"bonjour":{"url":"http://127.0.0.1:9400","secret":"<hex>"}}'
// A paper that is not listed is "not connected" and is never contacted. With
// the variable unset (the Vercel demo), publishing does nothing at all.

interface Site {
  url: string;
  secret: string;
}

/** Hub slot id → WordPress sidebar. Slots not listed here cannot be published yet. */
const WEB_SIDEBAR: Record<string, string> = {
  header: "alto-ad-header",
  inArticle: "alto-ad-block-1",
  sidebar: "alto-ad-block-2",
};
// The app renders alto-ad-header at the TOP of an article (moved from the home
// feed 2026-08-26) and alto-ad-block-1 at the end of an article.
const APP_SIDEBAR: Record<string, string> = {
  appFeed: "alto-ad-header",
  appArticle: "alto-ad-block-1",
};

export type PublishState = "published" | "removed" | "skipped" | "error";
export interface PublishRow {
  site: PaperId;
  state: PublishState;
  message: string;
  at: string;
}

/** The app's own picture goes to a site as a second ad, under the campaign's id with this ending. */
const APP_AD = "--app";

const PAPERS = SURFACES.filter((s) => s.kind === "web").map((s) => s.id as PaperId);

export function configuredSites(): Partial<Record<PaperId, Site>> {
  const raw = process.env.HUB_WP_SITES;
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.error("HUB_WP_SITES is not valid JSON; publishing disabled");
    return {};
  }
  const out: Partial<Record<PaperId, Site>> = {};
  for (const p of PAPERS) {
    const s = (parsed as Record<string, unknown>)?.[p] as Partial<Site> | undefined;
    if (s && typeof s.url === "string" && typeof s.secret === "string" && s.secret.length >= 32) {
      out[p] = { url: s.url.replace(/\/+$/, ""), secret: s.secret };
    }
  }
  return out;
}

export function publishEnabled() {
  return Object.keys(configuredSites()).length > 0;
}

async function call(site: Site, method: "GET" | "PUT" | "DELETE", route: string, body = "", query = ""): Promise<string> {
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac("sha256", site.secret).update(`${ts}\n${method}\n${route}\n${body}`).digest("hex");
  // ?rest_route= works whether or not the site has pretty permalinks.
  const r = await fetch(`${site.url}/?rest_route=${encodeURIComponent(route)}${query}`, {
    method,
    headers: { "content-type": "application/json", "x-alto-timestamp": ts, "x-alto-signature": sig },
    body: body || undefined,
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  const text = await r.text();
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try {
      msg += `: ${JSON.parse(text).message}`;
    } catch {
      /* not JSON */
    }
    throw new Error(msg);
  }
  return text;
}

async function record(campaignId: string, site: PaperId, state: PublishState, message: string) {
  await (await db()).collection("wpPublish").doc(`${campaignId}_${site}`).set({ campaignId, site, state, message, at: stamp() });
}

export async function publishStatus(campaignId: string): Promise<PublishRow[]> {
  const s = await (await db()).collection("wpPublish").where("campaignId", "==", campaignId).get();
  return s.docs
    .map((d) => d.data())
    .map(({ site, state, message, at }) => ({ site, state, message, at }) as PublishRow)
    .sort((a, b) => a.site.localeCompare(b.site));
}

/**
 * Makes every connected site match the campaign as it now stands: publish
 * where it is booked, remove where it is not. Safe to repeat.
 */
export async function publishCampaign(c: Campaign): Promise<PublishRow[]> {
  const sites = configuredSites();
  const route = `/alto/v1/hub/ads/${c.id}`, appRoute = route + APP_AD;
  const web = c.slots.map((s) => WEB_SIDEBAR[s]).filter(Boolean);
  const app = c.surfaces.includes("app") ? c.slots.map((s) => APP_SIDEBAR[s]).filter(Boolean) : [];

  // Targeting: category names as on the sites, and our newsroom articles turned
  // into each site's own post ids. The sponsor line names the advertiser.
  const fs = await db();
  const articleDocs = await Promise.all((c.articles ?? []).map((a) => fs.collection("articles").doc(a).get()));
  const postsOn = (paper: PaperId) =>
    articleDocs.map((d) => (d.data()?.releases as Record<string, { postId?: number }> | undefined)?.[paper]?.postId).filter((n): n is number => !!n);
  const sponsor = c.sponsor ? String((await fs.collection("advertisers").doc(c.advertiserId).get()).data()?.name ?? "") : "";
  const targeted = (c.categories?.length ?? 0) + (c.articles?.length ?? 0) > 0;

  let image: Buffer | null = null;
  if (c.creative.type === "image" && c.creative.file) {
    image = await readFile("uploads", c.creative.file);
  }
  const own = c.creative.app, appImage = own ? await readFile("uploads", own.file) : null;

  await Promise.all(
    (Object.entries(sites) as [PaperId, Site][]).map(async ([paper, site]) => {
      const webHere = c.surfaces.includes(paper) ? web : [];
      // Targeted ads need the article being read; the app does not say which yet.
      const appHere = targeted ? [] : app;
      const remove = async () => {
        await call(site, "DELETE", route);
        if (own) await call(site, "DELETE", appRoute);
      };
      try {
        if (targeted && (c.articles?.length ?? 0) && !(c.categories?.length ?? 0) && !postsOn(paper).length) {
          await remove();
          return await record(c.id, paper, "skipped", "None of the chosen articles is published on this paper.");
        }
        if (!webHere.length && !appHere.length) {
          await remove();
          return await record(c.id, paper, "removed", "Not booked on this paper.");
        }
        if (c.creative.type === "tag") {
          // Third-party tags would mean posting HTML into a live site. Not supported.
          await call(site, "DELETE", route);
          return await record(c.id, paper, "skipped", "Ad tags are not published to WordPress; image ads only.");
        }
        if (!image || (own && !appImage)) return await record(c.id, paper, "error", "The campaign has no image file.");
        const body = (bytes: Buffer, filename: string | null, webIn: string[], appIn: string[]) => JSON.stringify({
          image_base64: bytes.toString("base64"),
          image_sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
          filename,
          link: c.linkUrl,
          alt: c.name,
          start: c.start,
          end: c.end,
          web: webIn,
          app: appIn,
          categories: c.categories ?? [],
          posts: postsOn(paper),
          targeted,
          sponsor,
        });
        if (own && appImage) {
          await (webHere.length ? call(site, "PUT", route, body(image, c.creative.file, webHere, [])) : call(site, "DELETE", route));
          await (appHere.length ? call(site, "PUT", appRoute, body(appImage, own.file, [], appHere)) : call(site, "DELETE", appRoute));
        } else await call(site, "PUT", route, body(image, c.creative.file, webHere, appHere));
        const where = [webHere.length ? `website (${webHere.join(", ")})` : "", app.length ? `app (${app.join(", ")})` : ""]
          .filter(Boolean)
          .join(" + ");
        await record(c.id, paper, "published", where);
      } catch (e) {
        await record(c.id, paper, "error", e instanceof Error ? e.message : String(e));
      }
    }),
  );
  return publishStatus(c.id);
}

/** Removes the campaign from every connected site. Call before deleting it. */
export async function unpublishCampaign(campaignId: string) {
  const sites = configuredSites();
  const route = `/alto/v1/hub/ads/${campaignId}`;
  const failures: string[] = [];
  await Promise.all(
    (Object.entries(sites) as [PaperId, Site][]).map(async ([paper, site]) => {
      try {
        await call(site, "DELETE", route);
        await call(site, "DELETE", route + APP_AD); // answers yes when there is none
      } catch (e) {
        failures.push(`${paper}: ${e instanceof Error ? e.message : e}`);
      }
    }),
  );
  return failures;
}

// ---------------------------------------------------------------------------
// Counts: pulling the sites' anonymous daily totals into `stats`
// ---------------------------------------------------------------------------
//
// Each site counts its own clicks (web and app) and website views. The Hub reads
// them with one signed GET per site and writes them into `stats`:
//   website rows → surface = that paper;  app rows → surface "app", summed over sites.
// The sites' totals are the truth, so each row is SET, not added to. Rows the
// sites do not report are left alone (sample data on the demo campaigns).

interface SiteRow {
  day: string;
  campaign: string;
  audience: "web" | "app";
  kind: "view" | "click";
  n: number;
}

export interface SyncResult {
  at: string;
  sites: { site: PaperId; ok: boolean; rows: number; message: string }[];
  written: number;
}

export async function syncStats(days = 90): Promise<SyncResult> {
  const sites = configuredSites();
  const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const totals = new Map<string, { campaign: string; surface: string; day: string; impressions: number; clicks: number }>();
  const add = (campaign: string, surface: string, day: string, kind: SiteRow["kind"], n: number) => {
    const k = `${campaign}|${surface}|${day}`;
    const t = totals.get(k) ?? { campaign, surface, day, impressions: 0, clicks: 0 };
    if (kind === "click") t.clicks += n;
    else t.impressions += n;
    totals.set(k, t);
  };

  const report: SyncResult["sites"] = [];
  await Promise.all(
    (Object.entries(sites) as [PaperId, Site][]).map(async ([paper, site]) => {
      try {
        const text = await call(site, "GET", "/alto/v1/hub/stats", "", `&from=${from}`);
        const rows = (JSON.parse(text) as { rows?: SiteRow[] }).rows ?? [];
        for (const r of rows) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(r.day) || !Number.isFinite(r.n)) continue;
          add(r.campaign.endsWith(APP_AD) ? r.campaign.slice(0, -APP_AD.length) : r.campaign, r.audience === "app" ? "app" : paper, r.day, r.kind, r.n);
        }
        report.push({ site: paper, ok: true, rows: rows.length, message: "" });
      } catch (e) {
        report.push({ site: paper, ok: false, rows: 0, message: e instanceof Error ? e.message : String(e) });
      }
    }),
  );

  // An app total is a sum over every site; with a site missing it would be too low.
  const allOk = report.every((r) => r.ok);
  const fs = await db();
  const booked = new Map((await fs.collection("campaigns").get()).docs.filter((d) => !d.get("deletedAt")).map((d) => [d.id, d.get("surfaces") as string[]]));
  // Days group into one record per campaign, surface and month. Merging sets the days
  // the sites reported and leaves the others alone.
  const docs = new Map<string, { campaignId: string; surface: string; month: string; days: Record<string, { i: number; c: number }> }>();
  let written = 0;
  for (const t of totals.values()) {
    if (t.surface === "app" && !allOk) continue;
    // Counts for a campaign or surface the Hub no longer books are ignored.
    if (!booked.get(t.campaign)?.includes(t.surface)) continue;
    const month = t.day.slice(0, 7);
    const key = `${t.campaign}_${t.surface}_${month}`;
    const doc = docs.get(key) ?? { campaignId: t.campaign, surface: t.surface, month, days: {} };
    doc.days[t.day.slice(8)] = { i: t.impressions, c: t.clicks };
    docs.set(key, doc);
    written++;
  }
  const entries = [...docs];
  for (let i = 0; i < entries.length; i += 400) {
    const w = fs.batch();
    for (const [key, doc] of entries.slice(i, i + 400)) w.set(fs.collection("stats").doc(key), doc, { merge: true });
    await w.commit();
  }
  const result: SyncResult = { at: new Date().toISOString(), sites: report, written };
  await setMeta("stats_sync", result);
  return result;
}

export const lastSync = () => getMeta<SyncResult>("stats_sync");

// ---------------------------------------------------------------------------
// Google Ad Manager backfill (websites only)
// ---------------------------------------------------------------------------
//
// One Ad Manager network for Altomédia; switched on per paper. Each site shows
// an Ad Manager slot only where an ad spot would otherwise be empty, and never
// in the app (SOW §9). The ad units to create in Ad Manager are named
// /<network>/<paper>_<sidebar>, e.g. /12345678/bonjour_alto_ad_header.

export interface AdManagerConfig {
  network: string;
  papers: Partial<Record<PaperId, boolean>>;
}

export async function adManagerConfig(): Promise<AdManagerConfig> {
  return (await getMeta<AdManagerConfig>("admanager")) ?? { network: "", papers: {} };
}

/** The sidebars Ad Manager may fill, with the size of the Hub slot each one is. */
async function backfillUnits() {
  const units: Record<string, { width: number; height: number }> = {};
  for (const d of (await (await db()).collection("slots").where("kind", "==", "web").get()).docs) {
    if (WEB_SIDEBAR[d.id] && !d.get("deletedAt")) units[WEB_SIDEBAR[d.id]] = { width: d.get("width"), height: d.get("height") };
  }
  return units;
}

export async function adManagerUnits(network: string, paper: PaperId) {
  return Object.keys(await backfillUnits()).map((sb) => `/${network}/${paper}_${sb.replace(/-/g, "_")}`);
}

/** Saves the setting and sends it to every connected site. Returns per-site results. */
export async function setAdManager(cfg: AdManagerConfig) {
  if (cfg.network && !/^\d{1,20}$/.test(cfg.network)) throw new Error("network");
  await setMeta("admanager", cfg);
  const units = await backfillUnits();
  const out: { site: PaperId; ok: boolean; message: string }[] = [];
  await Promise.all(
    (Object.entries(configuredSites()) as [PaperId, Site][]).map(async ([paper, site]) => {
      const body = JSON.stringify({ enabled: !!cfg.papers[paper], network: cfg.network, site: paper, units });
      try {
        await call(site, "PUT", "/alto/v1/hub/backfill", body);
        out.push({ site: paper, ok: true, message: "" });
      } catch (e) {
        out.push({ site: paper, ok: false, message: e instanceof Error ? e.message : String(e) });
      }
    }),
  );
  return out;
}
