import "server-only";
import crypto from "node:crypto";
import type { Article, Person } from "@/lib/newsroom";
import {
  AD_SIZE_NAMES,
  BOOKERS,
  FILERS,
  PAGE_COUNTS,
  PLANNERS,
  adArea,
  defaultDeadlines,
  inIssueWeek,
  isIsoDate,
  pageArea,
  printPaper,
  storyArea,
  type Issue,
  type PrintAd,
  type PrintAdFile,
} from "@/lib/print";
import { db, readFile, saveFile } from "./db";
import { InputError } from "./repo";
import { requireArea } from "./staff";

// Print issues (printIssues/{paper-date}) and print ads (printAds/{id}). Step 1 of print production:
// the plan of each issue, filled from the newsroom's approved print articles and the booked print ads.
// Layout, the printer PDF and the owner's sign-off come next (Docs/current/06-PRINT-PLAN.md).

const now = () => new Date().toISOString();
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
const col = async (name: "printIssues" | "printAds" | "articles") => (await db()).collection(name);
const may = (me: Person, roles: readonly string[]) => {
  if (!roles.includes(me.role)) throw new InputError("forbidden");
};

// ---------- Issues ----------

export async function listIssues() {
  await requireArea("print");
  const issues = (await (await col("printIssues")).get()).docs.map((d) => ({ ...d.data(), id: d.id }) as Issue);
  return { issues: issues.sort((a, b) => b.date.localeCompare(a.date) || a.paper.localeCompare(b.paper)) };
}

export async function createIssue(i: Record<string, unknown>) {
  const me = await requireArea("print");
  may(me, PLANNERS);
  const paper = printPaper(String(i.paper));
  if (!paper) throw new InputError("paper");
  if (!isIsoDate(i.date)) throw new InputError("date");
  const pages = i.pages === undefined ? paper.pages : Number(i.pages);
  if (!PAGE_COUNTS.includes(pages as never)) throw new InputError("pages");
  const id = `${paper.id}-${i.date}`;
  const at = now();
  const issue: Omit<Issue, "id"> = { rev: 1, paper: paper.id, date: i.date, pages, ...defaultDeadlines(i.date), notes: "", createdBy: me.name, createdAt: at, updatedAt: at };
  try {
    await (await col("printIssues")).doc(id).create(issue);
  } catch (e) {
    if ((e as { code?: number }).code === 6) throw new InputError("issueExists");
    throw e;
  }
  return { id };
}

export async function updateIssue(id: string, i: Record<string, unknown>) {
  const me = await requireArea("print");
  may(me, PLANNERS);
  const fs = await db();
  const ref = fs.collection("printIssues").doc(id);
  return fs.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) throw new InputError("notFound");
    const cur = s.data() as Issue;
    if (i.rev !== cur.rev) throw new InputError("conflict");
    const p: Partial<Issue> = {};
    if (i.pages !== undefined) {
      if (!PAGE_COUNTS.includes(Number(i.pages) as never)) throw new InputError("pages");
      p.pages = Number(i.pages);
    }
    for (const k of ["adDeadline", "printerDeadline"] as const) {
      if (i[k] === undefined) continue;
      if (!isIsoDate(i[k]) || (i[k] as string) > cur.date) throw new InputError("deadline");
      p[k] = i[k] as string;
    }
    if (i.notes !== undefined) p.notes = text(i.notes, 2000);
    const patch = { ...p, rev: cur.rev + 1, updatedAt: now() };
    t.update(ref, patch);
    return { ...cur, ...patch, id };
  });
}

/** The issue with what goes in it: print articles for its week, the ads booked for its date, and how full it is. */
export async function getIssue(id: string) {
  const me = await requireArea("print");
  const s = await (await col("printIssues")).doc(id).get();
  if (!s.exists) throw new InputError("notFound");
  const issue = { ...s.data(), id } as Issue;

  const articles = (await (await col("articles")).where("papers", "array-contains", issue.paper).get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as Article)
    .filter((a) => !a.deletedAt && inIssueWeek(a.planned, issue.date))
    // At the desk: may still be marked for print when approved. Approved: only if print was chosen.
    .filter((a) => (a.stage === "approved" ? a.channels.includes("print") : ["selected", "checked"].includes(a.stage)))
    .sort((a, b) => (a.stage === b.stage ? a.planned.localeCompare(b.planned) : a.stage === "approved" ? -1 : 1))
    .map((a) => ({
      id: a.id,
      title: a.title || "",
      author: a.authorName,
      category: a.category,
      words: a.words,
      photos: a.media.length,
      planned: a.planned,
      ready: a.stage === "approved",
      area: storyArea(a.words, a.media.length),
    }));

  const ads = (await (await col("printAds")).where("paper", "==", issue.paper).get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as PrintAd)
    .filter((a) => !a.deletedAt && a.dates.includes(issue.date))
    .sort((a, b) => adArea(b.size) - adArea(a.size))
    .map((a) => ({ id: a.id, advertiser: a.advertiser, size: a.size, colour: a.colour, file: a.file, area: adArea(a.size) }));

  const capacity = pageArea(issue.pages);
  const ready = articles.filter((a) => a.ready).reduce((n, a) => n + a.area, 0);
  const atDesk = articles.filter((a) => !a.ready).reduce((n, a) => n + a.area, 0);
  const adSpace = ads.reduce((n, a) => n + a.area, 0);
  return {
    issue,
    canPlan: PLANNERS.includes(me.role),
    articles,
    ads,
    space: { capacity, ads: adSpace, ready, atDesk, colourAds: ads.filter((a) => a.colour).length, missingFiles: ads.filter((a) => !a.file).length },
  };
}

// ---------- Print ads ----------

export async function listPrintAds() {
  const me = await requireArea("print");
  const ads = (await (await col("printAds")).get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as PrintAd)
    .filter((a) => !a.deletedAt)
    .sort((a, b) => (a.dates[0] ?? "").localeCompare(b.dates[0] ?? "") || a.advertiser.localeCompare(b.advertiser, "fr"));
  // Prices are for those who sell and the owner.
  const seePrice = BOOKERS.includes(me.role);
  return { ads: ads.map((a) => (seePrice ? a : { ...a, price: null })), canBook: seePrice, canFile: FILERS.includes(me.role) };
}

function adFields(i: Record<string, unknown>, partial: boolean): Partial<PrintAd> {
  const p: Partial<PrintAd> = {};
  if (!partial || i.advertiser !== undefined) {
    p.advertiser = text(i.advertiser, 120).replace(/\n/g, " ");
    if (!p.advertiser) throw new InputError("advertiser");
  }
  if (!partial || i.paper !== undefined) {
    if (!printPaper(String(i.paper))) throw new InputError("paper");
    p.paper = String(i.paper) as PrintAd["paper"];
  }
  if (!partial || i.dates !== undefined) {
    if (!Array.isArray(i.dates) || !i.dates.length || i.dates.length > 60 || !i.dates.every(isIsoDate)) throw new InputError("dates");
    p.dates = [...new Set(i.dates as string[])].sort();
  }
  if (!partial || i.size !== undefined) {
    if (!AD_SIZE_NAMES.includes(String(i.size))) throw new InputError("size");
    p.size = String(i.size);
  }
  if (!partial || i.colour !== undefined) p.colour = i.colour === true;
  if (!partial || i.price !== undefined) {
    if (i.price === null || i.price === "") p.price = null;
    else {
      const n = Number(i.price);
      if (!Number.isFinite(n) || n < 0 || n > 1_000_000) throw new InputError("price");
      p.price = Math.round(n * 100) / 100;
    }
  }
  if (!partial || i.notes !== undefined) p.notes = text(i.notes, 2000);
  return p;
}

export async function createPrintAd(i: Record<string, unknown>) {
  const me = await requireArea("print");
  may(me, BOOKERS);
  const at = now();
  const id = `pa-${crypto.randomBytes(6).toString("hex")}`;
  await (await col("printAds")).doc(id).create({ rev: 1, ...adFields(i, false), file: null, createdBy: me.name, createdAt: at, updatedAt: at });
  return { id };
}

async function editAd(id: string, rev: unknown, change: (a: PrintAd, me: Person) => Partial<PrintAd>) {
  const me = await requireArea("print");
  if (!/^pa-[a-f0-9]{12}$/.test(id)) throw new InputError("notFound");
  const fs = await db();
  const ref = fs.collection("printAds").doc(id);
  return fs.runTransaction(async (t) => {
    const s = await t.get(ref);
    const a = { ...s.data(), id } as PrintAd;
    if (!s.exists || a.deletedAt) throw new InputError("notFound");
    if (rev !== a.rev) throw new InputError("conflict");
    const patch = { ...change(a, me), rev: a.rev + 1, updatedAt: now() };
    t.update(ref, patch);
    return { ...a, ...patch };
  });
}

export const updatePrintAd = (id: string, i: Record<string, unknown>) =>
  editAd(id, i.rev, (_a, me) => {
    may(me, BOOKERS);
    return adFields(i, true);
  });

export const cancelPrintAd = (id: string, i: Record<string, unknown>) =>
  editAd(id, i.rev, (_a, me) => {
    may(me, BOOKERS);
    return { deletedAt: now() };
  });

/** Print-ready files: PDF, JPEG, PNG or TIFF, recognised by their first bytes. */
function adFileType(b: Buffer): PrintAdFile["type"] | null {
  if (b.toString("latin1", 0, 5) === "%PDF-") return "pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.toString("latin1", 1, 4) === "PNG") return "png";
  const tiff = b.toString("latin1", 0, 4);
  if (tiff === "II*\0" || tiff === "MM\0*") return "tif";
  return null;
}
const MIME: Record<PrintAdFile["type"], string> = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", tif: "image/tiff" };
/** Vercel takes at most 4.5 MB in one request. Bigger files need a direct upload (step 3). */
export const MAX_AD_FILE = 4 * 1024 * 1024;

export async function addPrintAdFile(id: string, rev: number, name: string, bytes: Buffer) {
  const me = await requireArea("print");
  may(me, FILERS);
  const type = adFileType(bytes);
  if (!type) throw new InputError("fileType");
  // Stored under the ad's id: a new file replaces the old one.
  await saveFile("print", `${id}.${type}`, bytes, MIME[type]);
  return editAd(id, rev, (_a, who) => {
    may(who, FILERS);
    return { file: { name: text(name, 200) || `${id}.${type}`, type, size: bytes.length, by: who.name, at: now() } };
  });
}

export async function readPrintAdFile(id: string) {
  await requireArea("print");
  if (!/^pa-[a-f0-9]{12}$/.test(id)) return null;
  const s = await (await col("printAds")).doc(id).get();
  const a = s.data() as PrintAd | undefined;
  if (!a?.file || a.deletedAt) return null;
  const bytes = await readFile("print", `${id}.${a.file.type}`);
  return bytes ? { bytes, mime: MIME[a.file.type], name: a.file.name } : null;
}
