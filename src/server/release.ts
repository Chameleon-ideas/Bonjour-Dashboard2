import "server-only";
import { SURFACES, type PaperId } from "@/lib/data";
import { onlineDate, publishedTo, type Article, type Release } from "@/lib/newsroom";
import { ontarioToday } from "@/lib/print";
import { db, readFile } from "./db";
import { getRules } from "./rules";

// Publishing approved articles to the papers' WordPress sites, and so to the
// app, which reads its articles from those sites.
//
// It uses WordPress's own REST API with an Application Password for an Author
// account on each site: nothing to install there, the client's admin can revoke
// it any time (Users → Profile), and the account can only publish and change
// its own posts and upload images.
//
// Sites are configured by env, one JSON value:
//   HUB_WP_NEWS='{"bonjour":{"url":"http://127.0.0.1:9400","user":"salle-redaction","password":"xxxx xxxx …"}}'
// A paper that is not listed is "not connected" and is never contacted.
// CONNECTING A LIVE SITE PUBLISHES TO REAL READERS: ask-twice (doc 03).

interface Site {
  url: string;
  user: string;
  password: string;
}

const PAPERS = SURFACES.filter((s) => s.kind === "web").map((s) => s.id as PaperId);

/** https, or plain http on this computer only. */
const safeUrl = (u: string) => /^https:\/\/[^/]+/.test(u) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(u);

export function newsSites(): Partial<Record<PaperId, Site>> {
  let parsed: Record<string, Partial<Site>> = {};
  try {
    parsed = JSON.parse(process.env.HUB_WP_NEWS || "{}");
  } catch {
    console.error("HUB_WP_NEWS is not valid JSON; publishing articles disabled");
  }
  const out: Partial<Record<PaperId, Site>> = {};
  for (const p of PAPERS) {
    const s = parsed?.[p];
    const url = typeof s?.url === "string" ? s.url.replace(/\/+$/, "") : "";
    if (s && safeUrl(url) && typeof s.user === "string" && typeof s.password === "string" && s.password) out[p] = { url, user: s.user, password: s.password };
  }
  return out;
}

class WpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function wp<T>(site: Site, method: "GET" | "POST", route: string, body?: object | Buffer, extra: Record<string, string> = {}, query = ""): Promise<T> {
  const headers: Record<string, string> = { authorization: "Basic " + Buffer.from(`${site.user}:${site.password}`).toString("base64"), ...extra };
  if (body && !Buffer.isBuffer(body)) headers["content-type"] = "application/json";
  const r = await fetch(`${site.url}/?rest_route=${encodeURIComponent(route)}${query}`, {
    method,
    headers,
    body: body ? (Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body)) : undefined,
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
  const text = await r.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  if (!r.ok) throw new WpError(`HTTP ${r.status}${(json as { message?: string })?.message ? `: ${(json as { message: string }).message}` : ""}`, r.status);
  return json as T;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (s: string) => s.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").trim().toLowerCase();

async function categoryId(site: Site, name: string): Promise<number | null> {
  if (!name) return null;
  const list = await wp<{ id: number; name: string }[]>(site, "GET", "/wp/v2/categories", undefined, {}, `&per_page=100&search=${encodeURIComponent(name)}`);
  return list.find((c) => plain(c.name) === name.toLowerCase())?.id ?? null;
}

/** Uploads each photo once per site; captions are refreshed every time. */
async function uploadPhotos(site: Site, a: Article, known: Record<string, number>) {
  const ids: Record<string, number> = {};
  const urls: Record<string, string> = {};
  for (const m of a.media) {
    const caption = [m.caption, m.credit].filter(Boolean).join(" · ");
    const fields = { caption, alt_text: m.caption, title: m.caption || a.title };
    let got: { id: number; source_url: string } | null = null;
    if (known[m.file]) {
      got = await wp<{ id: number; source_url: string }>(site, "POST", `/wp/v2/media/${known[m.file]}`, fields).catch((e) => {
        if (e instanceof WpError && e.status === 404) return null; // deleted on the site: upload again
        throw e;
      });
    }
    if (!got) {
      const bytes = await readFile("media", m.file);
      if (!bytes) continue;
      const ext = m.file.split(".").pop();
      const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
      const made = await wp<{ id: number }>(site, "POST", "/wp/v2/media", bytes, { "content-type": mime, "content-disposition": `attachment; filename="${m.file}"` });
      got = await wp<{ id: number; source_url: string }>(site, "POST", `/wp/v2/media/${made.id}`, fields);
    }
    ids[m.file] = got.id;
    urls[m.file] = got.source_url;
  }
  return { ids, urls };
}

/** A subheading, as on the printed page (`kinds` in public/typeset.js): a short line on its own inside the story,
 * without a sentence's end, with a paragraph under it. Lines of a list (one after the other) are not. */
function isSubhead(lines: string[], k: number) {
  const row = (x: string | undefined) => !!x && x.length <= 100 && !/[.!?…]$/.test(x);
  const x = lines[k];
  if (k === 0 || k + 1 >= lines.length || (row(x) && (row(lines[k - 1]) || row(lines[k + 1])))) return false;
  return x.length <= 70 && x.split(/\s+/).length <= 9 && !/[.,;:!?…»"”)]$/.test(x);
}

/** The post's HTML. The first paragraph is the writer's name: that is how the
 * papers' own posts carry a byline, and how the app finds it. */
function content(a: Article, urls: Record<string, string>) {
  const groups = a.body.split(/\n\s*\n/).map((p) => p.split("\n").map((x) => x.trim()).filter(Boolean)).filter((g) => g.length);
  const lines = groups.flat();
  let k = 0;
  const paras = groups.flatMap((g) => {
    const out: string[] = [];
    let run: string[] = [];
    const flush = () => {
      if (run.length) out.push(`<p>${run.map(esc).join("<br>")}</p>`);
      run = [];
    };
    for (const x of g) {
      if (isSubhead(lines, k++)) {
        flush();
        out.push(`<h3>${esc(x)}</h3>`);
      } else run.push(x);
    }
    flush();
    return out;
  });
  const extra = a.media.slice(1).filter((m) => urls[m.file]).map((m) => {
    const cap = [m.caption, m.credit].filter(Boolean).join(" · ");
    return `<figure class="wp-block-image"><img src="${esc(urls[m.file])}" alt="${esc(m.caption)}">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ""}</figure>`;
  });
  return [`<p>${esc(a.authorName)}</p>`, ...paras, ...extra].join("\n");
}

async function publishOne(site: Site, a: Article, before: Release | undefined, time: string): Promise<Release> {
  const { ids, urls } = await uploadPhotos(site, a, before?.media ?? {});
  const cat = await categoryId(site, a.category);
  const day = onlineDate(a);
  const future = day > ontarioToday();
  const post = {
    title: a.title,
    excerpt: a.summary,
    content: content(a, urls),
    status: "publish", // with a future date WordPress makes it "scheduled" itself
    ...(future ? { date: `${day}T${time}:00` } : {}),
    ...(cat ? { categories: [cat] } : {}),
    featured_media: a.media[0] ? (ids[a.media[0].file] ?? 0) : 0,
  };
  type Post = { id: number; link: string; status: string; date: string };
  let p: Post | null = null;
  if (before?.postId) {
    p = await wp<Post>(site, "POST", `/wp/v2/posts/${before.postId}`, post).catch((e) => {
      if (e instanceof WpError && e.status === 404) return null; // deleted on the site: make it again
      throw e;
    });
  }
  p ??= await wp<Post>(site, "POST", "/wp/v2/posts", post);
  return {
    state: p.status === "future" ? "scheduled" : "published",
    postId: p.id,
    link: p.link,
    when: p.date,
    message: cat || !a.category ? "" : `No "${a.category}" category on this site: posted without one.`,
    at: new Date().toISOString(),
    media: ids,
  };
}

/**
 * Makes every paper's website match the article as it now stands: published
 * where it is approved for the web, off (a draft, never deleted) everywhere
 * else it was. Safe to repeat. Never throws: each site gets its own result.
 */
export async function releaseArticle(a: Article): Promise<Article> {
  const sites = newsSites();
  const wanted = a.stage === "approved" && publishedTo(a).includes("web") && !a.heldBack ? a.papers : [];
  const releases = { ...(a.releases ?? {}) };
  const at = () => new Date().toISOString();
  const { webTime } = await getRules();

  for (const paper of PAPERS) {
    const before = releases[paper];
    const site = sites[paper];
    const want = wanted.includes(paper);
    if (!want && !before?.postId) {
      delete releases[paper];
      continue;
    }
    if (!site) {
      releases[paper] = want ? { state: "notConnected", at: at() } : { ...before!, state: "error", message: "This site is no longer connected: take the post down in WordPress.", at: at() };
      continue;
    }
    try {
      if (want) {
        releases[paper] = await publishOne(site, a, before, webTime);
      } else {
        await wp(site, "POST", `/wp/v2/posts/${before!.postId}`, { status: "draft" });
        releases[paper] = { ...before!, state: "offline", message: "", at: at() };
      }
    } catch (e) {
      releases[paper] = { ...(before ?? {}), state: "error", message: e instanceof Error ? e.message : String(e), at: at() };
    }
  }

  await (await db()).collection("articles").doc(a.id).update({ releases });
  await refreshSponsors(a.id);
  return { ...a, releases };
}

/** Ads booked on this article learn its new post ids (or lose them). Never throws. */
async function refreshSponsors(articleId: string) {
  try {
    const { campaignById } = await import("./repo");
    const { publishCampaign } = await import("./wordpress");
    const hits = await (await db()).collection("campaigns").where("articles", "array-contains", articleId).get();
    for (const d of hits.docs) {
      if (d.data().deletedAt) continue;
      const c = await campaignById(d.id);
      if (c) await publishCampaign(c);
    }
  } catch (e) {
    console.error("Could not update the ads booked on this article", e);
  }
}

/** Which papers' websites are connected; never the credentials. */
export const connectedPapers = () => Object.keys(newsSites()) as PaperId[];
