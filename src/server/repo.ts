import "server-only";
import crypto from "node:crypto";
import { FieldValue, type DocumentData, type DocumentSnapshot, type Query } from "firebase-admin/firestore";
import { db, saveFile, validId } from "./db";
import { CATEGORIES } from "@/lib/newsroom";
import {
  addDays,
  mondayOf,
  monthRange,
  revenue,
  statusOf,
  SURFACE_IDS,
  todayIso,
  type Advertiser,
  type Campaign,
  type HubData,
  type Slot,
  type SurfaceId,
  type WeeklyRow,
} from "@/lib/data";

export class InputError extends Error {}

type Doc = DocumentData & { id: string };

/** Records the Hub still shows. Deleted ones stay in the database, marked `deletedAt`. */
async function list(collection: string): Promise<Doc[]> {
  const s = await (await db()).collection(collection).get();
  return s.docs.map((d) => ({ ...d.data(), id: d.id }) as Doc).filter((d) => !d.deletedAt);
}

async function find(collection: string, id: string): Promise<Doc | undefined> {
  if (!validId(id)) return undefined;
  const s: DocumentSnapshot = await (await db()).collection(collection).doc(id).get();
  if (!s.exists || s.get("deletedAt")) return undefined;
  return { ...s.data(), id: s.id } as Doc;
}

const ref = async (collection: string, id: string) => (await db()).collection(collection).doc(id);
const hide = async (collection: string, id: string) => (await ref(collection, id)).update({ deletedAt: new Date().toISOString() });

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const newId = (prefix: string) => `${prefix}-${crypto.randomBytes(4).toString("hex")}`;
const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "item";

// ---------- read ----------

async function slots(): Promise<Slot[]> {
  return (await list("slots"))
    .sort((a, b) => b.kind.localeCompare(a.kind) || a.position - b.position || a.id.localeCompare(b.id))
    .map((r) => ({ id: r.id, kind: r.kind, width: r.width, height: r.height, nameFr: r.nameFr, nameEn: r.nameEn }));
}

const toAdvertiser = (r: Doc): Advertiser => ({
  id: r.id,
  name: r.name,
  contactName: r.contactName,
  contactEmail: r.contactEmail,
  reportLang: r.reportLang,
  monthlyEmail: !!r.monthlyEmail,
});

async function advertisers(): Promise<Advertiser[]> {
  return (await list("advertisers")).map(toAdvertiser).sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
}

/** One month of one campaign on one surface; `days` is keyed by day of month, "01" to "31". */
interface StatDoc {
  campaignId: string;
  surface: SurfaceId;
  month: string;
  days: Record<string, { i?: number; c?: number }>;
}

async function stats(campaignId?: string): Promise<StatDoc[]> {
  let q: Query = (await db()).collection("stats");
  if (campaignId) q = q.where("campaignId", "==", campaignId);
  return (await q.get()).docs.map((d) => d.data() as StatDoc);
}

function toCampaign(r: Doc, rows: StatDoc[]): Campaign {
  const monthly: Campaign["monthly"] = {};
  const bySurface: Campaign["bySurface"] = {};
  for (const s of rows) {
    if (s.campaignId !== r.id) continue;
    const add = { impressions: 0, clicks: 0 };
    for (const d of Object.values(s.days)) {
      add.impressions += d.i ?? 0;
      add.clicks += d.c ?? 0;
    }
    const prev = monthly[s.month] ?? { impressions: 0, clicks: 0 };
    monthly[s.month] = { impressions: prev.impressions + add.impressions, clicks: prev.clicks + add.clicks };
    bySurface[s.surface] = { ...(bySurface[s.surface] ?? {}), [s.month]: add };
  }
  return {
    id: r.id,
    advertiserId: r.advertiserId,
    name: r.name,
    surfaces: r.surfaces,
    slots: r.slots,
    start: r.start,
    end: r.end,
    creative: r.creative,
    linkUrl: r.linkUrl,
    price: r.price ?? null,
    categories: r.categories ?? [],
    articles: r.articles ?? [],
    sponsor: r.sponsor ?? false,
    monthly,
    bySurface,
  };
}

function weekly(today: string, rows: StatDoc[], weeks = 8): WeeklyRow[] {
  const first = addDays(mondayOf(today), -7 * (weeks - 1));
  const out: WeeklyRow[] = Array.from({ length: weeks }, (_, i) => ({ week: addDays(first, i * 7), web: 0, app: 0, bySurface: {} }));
  for (const r of rows) {
    if (r.month < first.slice(0, 7)) continue;
    for (const [dd, { i: n = 0 }] of Object.entries(r.days)) {
      const day = `${r.month}-${dd}`;
      if (day < first) continue;
      const w = out.find((x) => x.week === mondayOf(day));
      if (!w) continue;
      if (r.surface === "app") w.app += n;
      else w.web += n;
      w.bySurface[r.surface] = (w.bySurface[r.surface] ?? 0) + n;
    }
  }
  return out;
}

export async function hubData(): Promise<HubData> {
  const today = todayIso();
  const [sl, adv, camps, allStats] = await Promise.all([slots(), advertisers(), list("campaigns"), stats()]);
  const shown = new Set(camps.map((c) => c.id));
  const rows = allStats.filter((r) => shown.has(r.campaignId)); // a deleted campaign's traffic goes with it
  return {
    today,
    slots: sl,
    advertisers: adv,
    campaigns: camps.map((c) => toCampaign(c, rows)).sort((a, b) => a.end.localeCompare(b.end)),
    weekly: weekly(today, rows),
  };
}

export interface AdFigures {
  /** True when this database was filled with the invented sample advertisers. */
  sample: boolean;
  /** Campaign prices spread over their dates, whole calendar months. Same sum as /inventory. */
  revenue: { month: number; lastMonth: number; unpriced: number };
  /** Website ad views, up to today. App views are not counted until the app sends them.
   *  `previous` is null when counting does not reach back over the whole earlier period. */
  impressions: { start: string; total: number; previous: number | null; since: string | null };
  /** Clicks in the same period, websites and app, and the earlier period (null as for impressions). */
  clicks: { total: number; previous: number | null };
  /** Ad views in the period, websites and app: what the click-through rate divides by. */
  views: number;
  /** Ad views per week (Monday), last 12 weeks, websites and app apart. */
  weeks: { week: string; web: number; app: number }[];
  /** Campaigns running today, and how many of them end this month. */
  live: { now: number; endingThisMonth: number };
}

/** The two ad figures on the dashboard's Overview. `paper` narrows the views only: a price covers the whole campaign. */
export async function adFigures(range: number, paper?: SurfaceId): Promise<AdFigures> {
  const today = todayIso();
  const [camps, allStats, setup] = await Promise.all([list("campaigns"), stats(), find("meta", "setup")]);
  const shown = new Set(camps.map((c) => c.id));
  const start = addDays(today, 1 - range);
  const before = addDays(start, -range);
  let total = 0;
  let earlier = 0;
  let since: string | null = null;
  let clicks = 0;
  let clicksBefore = 0;
  let views = 0;
  const firstWeek = addDays(mondayOf(today), -77);
  const weeks = Array.from({ length: 12 }, (_, k) => ({ week: addDays(firstWeek, 7 * k), web: 0, app: 0 }));
  for (const r of allStats) {
    // A paper chosen: that paper's website only (the app is shared by every paper)
    if (!shown.has(r.campaignId) || (paper && r.surface !== paper)) continue;
    for (const [dd, { i: n = 0, c = 0 }] of Object.entries(r.days)) {
      const day = `${r.month}-${dd}`;
      if (day > today) continue;
      if (day >= firstWeek) {
        const w = weeks[Math.floor((Date.parse(day) - Date.parse(firstWeek)) / (7 * 864e5))];
        if (w) w[r.surface === "app" ? "app" : "web"] += n;
      }
      if (day >= start) {
        clicks += c;
        views += n;
      }
      else if (day >= before) clicksBefore += c;
      if (r.surface === "app") continue;
      if (!since || day < since) since = day;
      if (day >= start) total += n;
      else if (day >= before) earlier += n;
    }
  }
  const campaigns = camps.map((c) => toCampaign(c, []));
  const [from, to] = monthRange(today);
  return {
    sample: setup?.sample === true,
    revenue: {
      month: revenue(campaigns, from, to),
      lastMonth: revenue(campaigns, ...monthRange(today, -1)),
      unpriced: campaigns.filter((c) => c.price === null && c.start <= to && c.end >= from).length,
    },
    impressions: { start, total, previous: since && since <= before ? earlier : null, since },
    clicks: { total: clicks, previous: since && since <= before ? clicksBefore : null },
    views,
    weeks,
    live: {
      now: campaigns.filter((c) => c.start <= today && c.end >= today).length,
      endingThisMonth: campaigns.filter((c) => c.start <= today && c.end >= today && c.end.slice(0, 7) === today.slice(0, 7)).length,
    },
  };
}

export async function campaignById(id: string): Promise<Campaign | undefined> {
  const r = await find("campaigns", id);
  return r && toCampaign(r, await stats(id));
}

export async function advertiserById(id: string): Promise<Advertiser | undefined> {
  const r = await find("advertisers", id);
  return r && toAdvertiser(r);
}

// ---------- advertisers ----------

export interface AdvertiserInput {
  name?: unknown;
  contactName?: unknown;
  contactEmail?: unknown;
  reportLang?: unknown;
  monthlyEmail?: unknown;
}

function cleanAdvertiser(i: AdvertiserInput, partial: boolean) {
  const out: Partial<Advertiser> = {};
  if (i.name !== undefined || !partial) {
    const name = String(i.name ?? "").trim();
    if (!name) throw new InputError("name");
    out.name = name.slice(0, 120);
  }
  if (i.contactName !== undefined) out.contactName = String(i.contactName).trim().slice(0, 120);
  if (i.contactEmail !== undefined) {
    const e = String(i.contactEmail).trim();
    if (e && !EMAIL.test(e)) throw new InputError("email");
    out.contactEmail = e;
  }
  if (i.reportLang !== undefined) {
    if (i.reportLang !== "fr" && i.reportLang !== "en") throw new InputError("reportLang");
    out.reportLang = i.reportLang;
  }
  if (i.monthlyEmail !== undefined) out.monthlyEmail = !!i.monthlyEmail;
  return out;
}

export async function createAdvertiser(i: AdvertiserInput) {
  const a = cleanAdvertiser(i, false);
  const base = slugify(a.name!);
  // A deleted advertiser keeps its id, so look at the raw record, not find().
  const id = (await (await ref("advertisers", base)).get()).exists ? newId(base) : base;
  await (await ref("advertisers", id)).create({
    name: a.name!,
    contactName: a.contactName ?? "",
    contactEmail: a.contactEmail ?? "",
    reportLang: a.reportLang ?? "fr",
    monthlyEmail: !!a.monthlyEmail,
    createdAt: new Date().toISOString(),
  });
  return id;
}

export async function updateAdvertiser(id: string, i: AdvertiserInput) {
  if (!(await find("advertisers", id))) throw new InputError("notFound");
  const a = cleanAdvertiser(i, true);
  if (Object.keys(a).length) await (await ref("advertisers", id)).update({ ...a });
}

export async function deleteAdvertiser(id: string) {
  if ((await list("campaigns")).some((c) => c.advertiserId === id)) throw new InputError("hasCampaigns");
  if (await find("advertisers", id)) await hide("advertisers", id);
}

// ---------- slots ----------

export interface SlotInput {
  kind?: unknown;
  width?: unknown;
  height?: unknown;
  nameFr?: unknown;
  nameEn?: unknown;
}

function dim(v: unknown) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 10 || n > 2000) throw new InputError("size");
  return n;
}

export async function createSlot(i: SlotInput) {
  if (i.kind !== "web" && i.kind !== "app") throw new InputError("kind");
  const nameFr = String(i.nameFr ?? "").trim();
  const nameEn = String(i.nameEn ?? "").trim() || nameFr;
  if (!nameFr) throw new InputError("name");
  const width = dim(i.width);
  const height = dim(i.height);
  const id = newId(slugify(nameEn));
  const position = Math.max(0, ...(await list("slots")).map((s) => s.position as number)) + 1;
  await (await ref("slots", id)).create({ kind: i.kind, width, height, nameFr: nameFr.slice(0, 80), nameEn: nameEn.slice(0, 80), position });
  return id;
}

export async function updateSlot(id: string, i: SlotInput) {
  if (!(await find("slots", id))) throw new InputError("notFound");
  const out: Partial<Slot> = {};
  if (i.width !== undefined) out.width = dim(i.width);
  if (i.height !== undefined) out.height = dim(i.height);
  for (const k of ["nameFr", "nameEn"] as const) {
    if (i[k] === undefined) continue;
    const v = String(i[k]).trim();
    if (!v) throw new InputError("name");
    out[k] = v.slice(0, 80);
  }
  if (Object.keys(out).length) await (await ref("slots", id)).update({ ...out });
}

export async function deleteSlot(id: string) {
  if ((await list("campaigns")).some((c) => c.slots.includes(id))) throw new InputError("slotInUse");
  if (await find("slots", id)) await hide("slots", id);
}

// ---------- campaigns ----------

export interface CampaignInput {
  advertiserId: string;
  name: string;
  surfaces: string[];
  slots: string[];
  start: string;
  end: string;
  creativeType: "image" | "tag";
  width: number;
  height: number;
  tag?: string;
  file?: { bytes: Buffer; mime: string };
  /** The app's own picture; without it the app shows `file`. */
  app?: { bytes: Buffer; mime: string; width: number; height: number };
  linkUrl?: string;
  price?: unknown;
}

const MIME_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
export const MAX_UPLOAD = 2 * 1024 * 1024;

async function checkSurfacesAndSlots(surfaces: string[], slotIds: string[], creativeType: string, sizes?: Record<"web" | "app", { w: number; h: number }>) {
  if (!surfaces.length) throw new InputError("surfaces");
  if (surfaces.some((s) => !SURFACE_IDS.includes(s as SurfaceId))) throw new InputError("surfaces");
  // SOW §9: no ad networks in the app. A third-party ad tag is one, so the app takes images only.
  if (surfaces.includes("app") && creativeType === "tag") throw new InputError("appTag");
  const known = new Map((await slots()).map((s) => [s.id, s]));
  if (slotIds.some((s) => !known.has(s))) throw new InputError("slots");
  const hasWeb = surfaces.some((s) => s !== "app");
  if (hasWeb && !slotIds.some((s) => known.get(s)!.kind === "web")) throw new InputError("slots");
  if (surfaces.includes("app") && !slotIds.some((s) => known.get(s)!.kind === "app")) throw new InputError("slots");
  // A creative larger than its slot is cut off on the sites and in the app: refused, as the Place an ad page shows
  if (sizes && slotIds.some((s) => {
    const slot = known.get(s)!, size = sizes[slot.kind];
    return size.w > slot.width || size.h > slot.height;
  })) throw new InputError("noFit");
}

async function savePicture(f: { bytes: Buffer; mime: string }) {
  const name = `${crypto.randomBytes(8).toString("hex")}.${MIME_EXT[f.mime]}`;
  await saveFile("uploads", name, f.bytes, f.mime);
  return name;
}
function checkPicture(f: { bytes: Buffer; mime: string }) {
  if (!MIME_EXT[f.mime]) throw new InputError("fileType");
  if (f.bytes.length > MAX_UPLOAD) throw new InputError("fileSize");
}

function checkUrl(u: string | undefined) {
  const v = (u ?? "").trim();
  if (!v) return "";
  try {
    const p = new URL(v);
    if (p.protocol !== "https:" && p.protocol !== "http:") throw new Error();
    return p.toString();
  } catch {
    throw new InputError("url");
  }
}

/** Dollars and cents, or null when left blank. */
function checkPrice(v: unknown): number | null {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) throw new InputError("price");
  return Math.round(n * 100) / 100;
}

export async function createCampaign(i: CampaignInput) {
  if (!(await find("advertisers", i.advertiserId))) throw new InputError("advertiser");
  if (!ISO.test(i.start) || !ISO.test(i.end) || i.end < i.start) throw new InputError("dates");
  if (i.creativeType !== "image" && i.creativeType !== "tag") throw new InputError("creative");
  const w = dim(i.width);
  const h = dim(i.height);
  const own = i.creativeType === "image" && i.surfaces.includes("app") ? i.app : undefined;
  const appSize = own ? { w: dim(own.width), h: dim(own.height) } : { w, h };
  await checkSurfacesAndSlots(i.surfaces, i.slots, i.creativeType, { web: { w, h }, app: appSize });
  const linkUrl = checkUrl(i.linkUrl);
  const price = checkPrice(i.price);

  let file: string | null = null;
  let tag: string | null = null;
  if (i.creativeType === "image") {
    if (!i.file) throw new InputError("file");
    checkPicture(i.file);
    if (own) checkPicture(own);
    file = await savePicture(i.file);
  } else {
    tag = String(i.tag ?? "").trim().slice(0, 5000);
    if (!tag) throw new InputError("tag");
    if (!/<[a-z]/i.test(tag)) throw new InputError("notTag");
  }

  const app = own ? { file: await savePicture(own), width: appSize.w, height: appSize.h } : null;

  const id = newId(i.advertiserId);
  const name = String(i.name ?? "").trim().slice(0, 120) || "—";
  await (await ref("campaigns", id)).create({
    advertiserId: i.advertiserId,
    name,
    surfaces: [...new Set(i.surfaces)],
    slots: [...new Set(i.slots)],
    start: i.start,
    end: i.end,
    creative: { type: i.creativeType, width: w, height: h, tag, file, ...(app ? { app } : {}) },
    linkUrl,
    price,
    createdAt: new Date().toISOString(),
  });
  return id;
}

export interface CampaignPatch {
  name?: unknown;
  start?: unknown;
  end?: unknown;
  linkUrl?: unknown;
  price?: unknown;
  surfaces?: unknown;
  slots?: unknown;
  categories?: unknown;
  articles?: unknown;
  sponsor?: unknown;
}

/** Categories and articles to show on, and the "Presented by" line. Website only. */
async function checkTarget(p: CampaignPatch, cur: { categories?: string[]; articles?: string[]; sponsor?: boolean; surfaces: string[] }) {
  const categories = Array.isArray(p.categories) ? [...new Set(p.categories.map(String))] : (cur.categories ?? []);
  if (categories.some((c) => !(CATEGORIES as readonly string[]).includes(c))) throw new InputError("category");
  let articles = Array.isArray(p.articles) ? [...new Set(p.articles.map(String))] : (cur.articles ?? []);
  if (articles.length > 50) throw new InputError("articles");
  if (Array.isArray(p.articles)) {
    const fs = await db();
    const found = await Promise.all(articles.map((a) => (validId(a) ? fs.collection("articles").doc(a).get() : null)));
    articles = articles.filter((_, i) => found[i]?.exists);
  }
  const sponsor = p.sponsor !== undefined ? p.sponsor === true : (cur.sponsor ?? false);
  // A "Presented by" line on every article of every paper is not a sponsorship.
  if (sponsor && !categories.length && !articles.length) throw new InputError("sponsorNeedsTarget");
  if ((categories.length || articles.length) && !cur.surfaces.some((s) => s !== "app")) throw new InputError("targetWebOnly");
  return { categories, articles, sponsor };
}

export async function updateCampaign(id: string, p: CampaignPatch) {
  const cur = await find("campaigns", id);
  if (!cur) throw new InputError("notFound");
  const start = p.start !== undefined ? String(p.start) : cur.start;
  const end = p.end !== undefined ? String(p.end) : cur.end;
  if (!ISO.test(start) || !ISO.test(end) || end < start) throw new InputError("dates");
  const surfaces = Array.isArray(p.surfaces) ? p.surfaces.map(String) : (cur.surfaces as string[]);
  const slotIds = Array.isArray(p.slots) ? p.slots.map(String) : (cur.slots as string[]);
  const size = (x: { width: number; height: number }) => ({ w: x.width, h: x.height });
  // The size is checked only when the slots change: an older booking can still have its dates or name edited
  await checkSurfacesAndSlots(surfaces, slotIds, cur.creative.type, Array.isArray(p.slots) ? { web: size(cur.creative), app: size(cur.creative.app ?? cur.creative) } : undefined);
  const name = p.name !== undefined ? String(p.name).trim().slice(0, 120) || cur.name : cur.name;
  const linkUrl = p.linkUrl !== undefined ? checkUrl(String(p.linkUrl)) : cur.linkUrl;
  const price = p.price !== undefined ? checkPrice(p.price) : (cur.price ?? null);
  const target = await checkTarget(p, { ...cur, surfaces });
  await (await ref("campaigns", id)).update({
    ...target,
    name,
    start,
    end,
    linkUrl,
    price,
    surfaces: [...new Set(surfaces)],
    slots: [...new Set(slotIds)],
  });
}

export async function deleteCampaign(id: string) {
  if (await find("campaigns", id)) await hide("campaigns", id);
}

// ---------- serving and tracking (local stand-in for the real ad endpoint) ----------

/** The campaign currently running in this slot on this surface, if any. */
export async function serve(surfaceId: string, slotId: string) {
  const today = todayIso();
  const r = (await list("campaigns"))
    .filter((c) => c.surfaces.includes(surfaceId) && c.slots.includes(slotId) && c.start <= today && c.end >= today && !c.categories?.length && !c.articles?.length)
    // Several ads in one space take turns: one at random per request.
    .sort(() => Math.random() - 0.5)[0];
  if (!r) return null;
  const picture = (surfaceId === "app" && r.creative.app) || r.creative;
  return {
    campaignId: r.id,
    type: r.creative.type as string,
    width: picture.width as number,
    height: picture.height as number,
    image: picture.file ? `/api/creatives/${picture.file}` : null,
    tag: surfaceId === "app" ? null : ((r.creative.tag as string) ?? null),
    link: r.linkUrl as string,
  };
}

/** Adds to one day's counts. Firestore adds on its side, so simultaneous hits are not lost. */
async function count(campaignId: string, surface: string, day: string, impressions: number, clicks: number) {
  const month = day.slice(0, 7);
  await (await ref("stats", `${campaignId}_${surface}_${month}`)).set(
    { campaignId, surface, month, days: { [day.slice(8)]: { i: FieldValue.increment(impressions), c: FieldValue.increment(clicks) } } },
    { merge: true },
  );
}

export async function track(campaignId: string, surfaceId: string, kind: "impression" | "click") {
  if (!SURFACE_IDS.includes(surfaceId as SurfaceId)) throw new InputError("surface");
  const c = await find("campaigns", campaignId);
  if (!c?.surfaces.includes(surfaceId)) throw new InputError("notFound");
  await count(campaignId, surfaceId, todayIso(), kind === "impression" ? 1 : 0, kind === "click" ? 1 : 0);
}

/** Demo only: add a burst of today's traffic to every running campaign. */
export async function simulateTraffic() {
  const { today, campaigns } = await hubData();
  const jobs: Promise<void>[] = [];
  let added = 0;
  for (const c of campaigns) {
    if (!["live", "renewSoon"].includes(statusOf(c, today))) continue;
    for (const s of c.surfaces) {
      const imp = 200 + Math.floor(Math.random() * 600);
      jobs.push(count(c.id, s, today, imp, Math.round(imp * (0.008 + Math.random() * 0.01))));
      added += imp;
    }
  }
  await Promise.all(jobs);
  return added;
}

// ---------- secure report links ----------

export async function createReportLink(campaignId: string, month: string) {
  if (!(await find("campaigns", campaignId))) throw new InputError("notFound");
  if (!/^\d{4}-\d{2}$/.test(month)) throw new InputError("month");
  const token = crypto.randomBytes(12).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
  await (await ref("reportLinks", token)).create({ campaignId, month, expiresAt, createdAt: new Date().toISOString() });
  return { token, expiresAt };
}

export async function reportLink(token: string) {
  const r = await find("reportLinks", token);
  if (!r) return null;
  const expiresAt = r.expiresAt as string;
  return { campaignId: r.campaignId as string, month: r.month as string, expiresAt, expired: Date.parse(expiresAt) < Date.now() };
}
