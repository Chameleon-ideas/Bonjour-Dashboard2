import "server-only";
import crypto from "node:crypto";
import { AT_DESK_STORED, stageOf, type Article, type Person } from "@/lib/newsroom";
import {
  AD_POSITIONS,
  AD_SIZE_NAMES,
  BOOKERS,
  FILERS,
  PAGE_COUNTS,
  LAYOUT,
  PAGE_VIEWERS,
  PLANNERS,
  PRINT_PAPERS,
  adArea,
  isIsoDate,
  pageArea,
  printPaper,
  missedEdition,
  ontarioToday,
  pagesDone,
  shiftDate,
  storyArea,
  type AdPlace,
  type AdPosition,
  type Issue,
  type PrintAd,
  type PrintAdFile,
} from "@/lib/print";
import { articlesDue, deadlinesOf, editionFrom, inEditionOf, numberOf, ruleOf, type Rules } from "@/lib/rules";
import { db, readFile, saveFile } from "./db";
import { InputError } from "./repo";
import { getRules } from "./rules";
import { requireArea } from "./staff";

// Print issues (printIssues/{paper-date}) and print ads (printAds/{id}). Step 1 of print production:
// the plan of each issue, filled from the newsroom's approved print articles and the booked print ads.
// Layout, the printer PDF and the owner's sign-off come next (Docs/current/06-PRINT-PLAN.md).

const now = () => new Date().toISOString();
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
const col = async (name: "printIssues" | "printAds" | "printLayouts" | "articles") => (await db()).collection(name);
/** Issue ids are `<paper>-YYYY-MM-DD`. Anything else (a slash would even break the database path) is simply not found. */
const issueId = (id: string) => {
  if (!/^[a-z]+-\d{4}-\d{2}-\d{2}$/.test(id)) throw new InputError("notFound");
  return id;
};
const may = (me: Person, roles: readonly string[]) => {
  if (!roles.includes(me.role)) throw new InputError("forbidden");
};

// ---------- Issues ----------

const toArticle = (id: string, d: FirebaseFirestore.DocumentData) => ({ ...d, id, stage: stageOf(d.stage) }) as Article;

/** When the article was last approved ("" if the history does not say). */
const approvedAt = (a: Article) => [...(a.history ?? [])].reverse().find((h) => h.move.startsWith("approve"))?.at ?? "";

/** Whether the edition holds this article. Added by hand: whatever its date, once approved or at the desk.
    Otherwise by paper and date (`dates`: that paper's editions): at the desk it may still be marked for print; approved, only if print was chosen. */
const inEdition = (issue: Issue, a: Article, rules: Rules, dates: string[]) =>
  !a.deletedAt &&
  ((issue.added ?? []).includes(a.id)
    ? a.stage === "approved" || a.stage === "submitted"
    : a.papers.includes(issue.paper) &&
      inEditionOf(a.planned, issue.date, ruleOf(rules, issue.paper), dates) &&
      (a.stage === "approved" ? a.channels.includes("print") && !missedEdition(issue, approvedAt(a)) : a.stage === "submitted" && (!a.channels.length || a.channels.includes("print"))));

export async function listIssues() {
  await requireArea("print");
  const issues = (await (await col("printIssues")).get()).docs.map((d) => ({ ...d.data(), id: d.id }) as Issue);
  // Approved for print but in no edition of its paper: none exists for its date, or that one had already gone to the
  // printer. Each comes with the open edition that can take it (`into`) and the one to create (`issueDate`), so the
  // Editions page offers both in one click instead of leaving the article nowhere.
  const today = ontarioToday();
  const datesOf = (p: string) => issues.filter((i) => i.paper === p).map((i) => i.date);
  const [rules, arts, booked] = await Promise.all([
    getRules(),
    (await col("articles")).where("stage", "in", ["approved", ...AT_DESK_STORED]).get(),
    (await col("printAds")).get(),
  ]);
  const articles = arts.docs.map((d) => toArticle(d.id, d.data()));
  const ads = booked.docs.map((d) => d.data() as PrintAd).filter((a) => !a.deletedAt);
  // What each edition holds, shown in the list: nobody has to open every edition to find out.
  // How far the coming ones are, for the list: pages approved, ad files missing.
  const coming = issues.filter((i) => i.date >= today);
  const layouts = await Promise.all(coming.map(async (i) => (await col("printLayouts")).doc(i.id).get()));
  const done = new Map(coming.map((i, k) => [i.id, pagesDone(layouts[k].get("doc") as string | undefined, i.pages)]));
  const contents = Object.fromEntries(
    issues.map((i) => [
      i.id,
      {
        no: numberOf(ruleOf(rules, i.paper), i.date),
        pages: done.get(i.id) ?? null,
        noFile: ads.filter((a) => a.paper === i.paper && a.dates.includes(i.date) && !a.file).length,
        articles: articles.filter((a) => inEdition(i, a, rules, datesOf(i.paper))).map((a) => ({ title: a.title || "", ready: a.stage === "approved" })).sort((x, y) => Number(y.ready) - Number(x.ready)),
        ads: ads.filter((a) => a.paper === i.paper && a.dates.includes(i.date)).map((a) => a.advertiser),
      },
    ]),
  );
  const waiting = articles
    .filter((a) => a.stage === "approved" && !a.deletedAt && a.channels.includes("print"))
    .flatMap((a) =>
      a.papers.filter((p) => printPaper(p)).flatMap((p) => {
        const mine = issues.filter((i) => i.paper === p);
        if (mine.some((i) => (i.added ?? []).includes(a.id) || (inEditionOf(a.planned, i.date, ruleOf(rules, p), datesOf(p)) && !missedEdition(i, approvedAt(a))))) return [];
        const from = a.planned && a.planned > today ? a.planned : today;
        const open = mine.filter((i) => !i.released && i.date >= from).sort((x, y) => x.date.localeCompare(y.date))[0];
        let issueDate = editionFrom(ruleOf(rules, p), from);
        while (mine.some((i) => i.date === issueDate && i.released)) issueDate = editionFrom(ruleOf(rules, p), shiftDate(issueDate, 1));
        return [{
          id: a.id, title: a.title || "", author: a.authorName, planned: a.planned, paper: p, issueDate,
          exists: mine.some((i) => i.date === issueDate),
          into: open ? { id: open.id, date: open.date } : null,
        }];
      }),
    )
    .sort((x, y) => x.issueDate.localeCompare(y.issueDate) || x.paper.localeCompare(y.paper))
    .slice(0, 100);
  return { issues: issues.sort((a, b) => b.date.localeCompare(a.date) || a.paper.localeCompare(b.paper)), waiting, contents };
}

export async function createIssue(i: Record<string, unknown>) {
  const me = await requireArea("print");
  may(me, PLANNERS);
  const paper = printPaper(String(i.paper));
  if (!paper) throw new InputError("paper");
  if (!isIsoDate(i.date)) throw new InputError("date");
  const rule = ruleOf(await getRules(), paper.id);
  const pages = i.pages === undefined ? rule.pages : Number(i.pages);
  if (!PAGE_COUNTS.includes(pages as never)) throw new InputError("pages");
  const id = `${paper.id}-${i.date}`;
  const at = now();
  const issue: Omit<Issue, "id"> = { rev: 1, paper: paper.id, date: i.date, pages, ...deadlinesOf(rule, i.date), notes: "", createdBy: me.name, createdAt: at, updatedAt: at };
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
  const ref = fs.collection("printIssues").doc(issueId(id));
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
      if (i[k] === undefined || i[k] === cur[k]) continue;
      // Deadlines come from the publishing rules: only the admin changes them, for one edition
      if (me.role !== "owner") throw new InputError("forbidden");
      if (!isIsoDate(i[k]) || (i[k] as string) > cur.date) throw new InputError("deadline");
      p[k] = i[k] as string;
    }
    if (i.notes !== undefined) p.notes = text(i.notes, 2000);
    const patch = { ...p, rev: cur.rev + 1, updatedAt: now() };
    t.update(ref, patch);
    return { ...cur, ...patch, id };
  });
}

/** Approved articles not in the issue yet, this paper's first: what "Add an article" offers. Newest first. */
export async function articleChoices(id: string) {
  const me = await requireArea("print");
  may(me, PLANNERS);
  const plan = await getIssue(id);
  const inIt = new Set(plan.articles.map((a) => a.id));
  const since = shiftDate(plan.issue.date, -60);
  const paper = plan.issue.paper;
  const mine = (a: Article) => (a.papers.includes(paper) ? 0 : 1);
  const choices = (await (await col("articles")).where("stage", "==", "approved").get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as Article)
    .filter((a) => !a.deletedAt && !inIt.has(a.id) && (!a.planned || a.planned >= since))
    .sort((a, b) => mine(a) - mine(b) || (b.planned || "").localeCompare(a.planned || ""))
    .slice(0, 60)
    .map((a) => ({ id: a.id, title: a.title || "", author: a.authorName, planned: a.planned, words: a.words, photos: a.media.length, papers: a.papers, thisPaper: a.papers.includes(paper) }));
  return { choices };
}

/** Put an article in the issue, or take one out of it. Taking out only undoes "add". */
export async function setIssueArticle(id: string, i: Record<string, unknown>) {
  const me = await requireArea("print");
  may(me, PLANNERS);
  const article = String(i.article ?? "");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(article)) throw new InputError("article");
  const fs = await db();
  const ref = fs.collection("printIssues").doc(issueId(id));
  await fs.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) throw new InputError("notFound");
    const cur = s.data() as Issue;
    const list = new Set(cur.added ?? []);
    if (i.add === true) {
      const a = await t.get(fs.collection("articles").doc(article));
      if (!a.exists || (a.data() as Article).deletedAt) throw new InputError("article");
      list.add(article);
    } else list.delete(article);
    t.update(ref, { added: [...list].slice(0, 200), rev: cur.rev + 1, updatedAt: now() });
  });
  return getIssue(id);
}

/** The issue with what goes in it: print articles for its week, the ads booked for its date, and how full it is. */
export async function getIssue(id: string) {
  const me = await requireArea("print");
  const s = await (await col("printIssues")).doc(issueId(id)).get();
  if (!s.exists) throw new InputError("notFound");
  const issue = { ...s.data(), id } as Issue;

  const [rules, own] = await Promise.all([getRules(), (await col("printIssues")).where("paper", "==", issue.paper).get()]);
  const dates = own.docs.map((d) => (d.data() as Issue).date);
  const ofPaper = (await (await col("articles")).where("papers", "array-contains", issue.paper).get()).docs.map((d) => toArticle(d.id, d.data()));
  // Added by hand from another paper: read one by one.
  const others = (issue.added ?? []).filter((x) => !ofPaper.some((a) => a.id === x));
  const extra = others.length ? (await Promise.all(others.map(async (x) => (await col("articles")).doc(x).get()))).filter((d) => d.exists).map((d) => toArticle(d.id, d.data()!)) : [];
  const articles = [...ofPaper, ...extra]
    .filter((a) => inEdition(issue, a, rules, dates))
    .sort((a, b) => (a.stage === b.stage ? a.planned.localeCompare(b.planned) : a.stage === "approved" ? -1 : 1))
    .map((a) => ({
      id: a.id,
      title: a.title || "",
      author: a.authorName,
      category: a.category,
      words: a.words,
      photos: a.media.length,
      planned: a.planned,
      added: (issue.added ?? []).includes(a.id),
      ready: a.stage === "approved",
      stage: a.stage,
      area: storyArea(a.words, a.media.length),
    }));

  const ads = (await (await col("printAds")).where("paper", "==", issue.paper).get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as PrintAd)
    .filter((a) => !a.deletedAt && a.dates.includes(issue.date))
    .sort((a, b) => adArea(b.size) - adArea(a.size))
    .map((a) => ({ id: a.id, advertiser: a.advertiser, size: a.size, colour: a.colour, position: a.position ?? "any", file: a.file, area: adArea(a.size) }));

  const layout = await (await col("printLayouts")).doc(id).get();
  const capacity = pageArea(issue.pages);
  const ready = articles.filter((a) => a.ready).reduce((n, a) => n + a.area, 0);
  const atDesk = articles.filter((a) => !a.ready).reduce((n, a) => n + a.area, 0);
  const adSpace = ads.reduce((n, a) => n + a.area, 0);
  return {
    issue,
    canPlan: PLANNERS.includes(me.role),
    canOpen: PAGE_VIEWERS.includes(me.role),
    no: numberOf(ruleOf(rules, issue.paper), issue.date),
    articlesDue: articlesDue(ruleOf(rules, issue.paper), issue.date),
    pagesDone: pagesDone(layout.get("doc") as string | undefined, issue.pages),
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
  const places = await adPlaces(ads);
  return {
    ads: ads.map((a) => ({ ...a, price: seePrice ? a.price : null, places: places[a.id] ?? {} })),
    canBook: seePrice,
    canFile: FILERS.includes(me.role),
    canPlan: PLANNERS.includes(me.role),
    canSeePages: PAGE_VIEWERS.includes(me.role),
  };
}

/** Where each ad stands, per date, from the editions and their last saved pages. Dates over 60 days old are left out. */
async function adPlaces(ads: PrintAd[]) {
  const today = ontarioToday(), from = shiftDate(today, -60);
  const wanted = ads.flatMap((a) => a.dates.filter((d) => d >= from).map((d) => ({ ad: a.id, date: d, issue: `${a.paper}-${d}` })));
  const out: Record<string, Record<string, AdPlace>> = {};
  if (!wanted.length) return out;
  const fs = await db(), ids = [...new Set(wanted.map((w) => w.issue))];
  const issues = new Map((await fs.getAll(...ids.map((id) => fs.collection("printIssues").doc(id)))).filter((s) => s.exists).map((s) => [s.id, s.data() as Issue]));
  const layouts = new Map(
    issues.size ? (await fs.getAll(...[...issues.keys()].map((id) => fs.collection("printLayouts").doc(id)))).map((s) => [s.id, placesOf(s.exists ? (s.data() as { doc: string }).doc : undefined)]) : [],
  );
  for (const w of wanted) {
    const issue = issues.get(w.issue), pages = layouts.get(w.issue)?.[w.ad] ?? [];
    const state = !issue ? (w.date < today ? "none" : "waiting") : issue.released ? (pages.length ? "sent" : "missed") : pages.length ? "onPage" : "offPage";
    (out[w.ad] ??= {})[w.date] = { state, pages, issue: w.issue };
  }
  return out;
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
  if (!partial || i.position !== undefined) {
    const pos = i.position === undefined || i.position === null || i.position === "" ? "any" : String(i.position);
    if (!(AD_POSITIONS as readonly string[]).includes(pos)) throw new InputError("position");
    p.position = pos as AdPosition;
  }
  if (!partial || i.price !== undefined) {
    if (i.price === undefined || i.price === null || i.price === "") p.price = null; // optional, as in the form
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
  // The same ad in several papers: one booking each, with its own price, all saved together or none
  const many = i.papers !== undefined;
  if (many && (!Array.isArray(i.papers) || !i.papers.length || i.papers.length > PRINT_PAPERS.length)) throw new InputError("paper");
  const list = (many ? (i.papers as unknown[]) : [i]).map((x) => {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    return adFields(many ? { ...i, paper: o.paper, price: o.price } : o, false);
  });
  if (new Set(list.map((x) => x.paper)).size !== list.length) throw new InputError("paper");
  const fs = await db(), batch = fs.batch();
  const ids = list.map((fields) => {
    const id = `pa-${crypto.randomBytes(6).toString("hex")}`;
    batch.create(fs.collection("printAds").doc(id), { rev: 1, ...fields, file: null, createdBy: me.name, createdAt: at, updatedAt: at });
    return id;
  });
  await batch.commit();
  return { id: ids[0], ids };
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

// ---------- Layout (step 2): the page editor's document, saved per issue ----------
// printLayouts/{issueId}: { rev, doc (JSON text: pages, params, inbox, version, plate), savedBy, savedAt }.
// Every save is also kept as printLayouts/{issueId}/versions/{rev}, so layout can go back to an earlier one.
// Kept as text: Firestore cannot store the editor's arrays of arrays, and the editor owns its shape.

const MAX_LAYOUT = 800_000;

/** Everything the layout tools need: the issue plan, each article's text, and the saved pages if any. */
export async function getLayout(id: string) {
  const me = await requireArea("print");
  may(me, PAGE_VIEWERS);
  const plan = await getIssue(id);
  const texts = await Promise.all(
    plan.articles.map(async (a) => {
      const d = (await (await col("articles")).doc(a.id).get()).data() as Article | undefined;
      // Photos as the writer gave them: the page editor shows the first one (the files are read through the newsroom).
      return { id: a.id, summary: d?.summary ?? "", body: d?.body ?? "", media: (d?.media ?? []).map((m) => ({ file: m.file, caption: m.caption, credit: m.credit })) };
    }),
  );
  const ref = (await db()).collection("printLayouts").doc(id);
  const [s, v] = await Promise.all([ref.get(), ref.collection("versions").orderBy("rev", "desc").limit(VERSIONS_LISTED).select("rev", "savedBy", "savedAt").get()]);
  const saved = s.exists ? (s.data() as { rev: number; doc: string; savedBy: string; savedAt: string }) : null;
  return {
    ...plan,
    texts,
    saved: saved && { rev: saved.rev, doc: JSON.parse(saved.doc), savedBy: saved.savedBy, savedAt: saved.savedAt },
    versions: v.docs.map((d) => d.data() as { rev: number; savedBy: string; savedAt: string }),
    // What this person may do on the pages: lay out (and save), or only look and make the PDF
    canSave: LAYOUT.includes(me.role) && !plan.issue.released,
    canPlan: PLANNERS.includes(me.role),
  };
}

const VERSIONS_LISTED = 30;

/** One earlier save of an issue's pages. */
export async function getLayoutVersion(id: string, rev: number) {
  const me = await requireArea("print");
  may(me, PAGE_VIEWERS);
  if (!Number.isInteger(rev) || rev < 1) throw new InputError("notFound");
  const s = await (await db()).collection("printLayouts").doc(issueId(id)).collection("versions").doc(String(rev)).get();
  if (!s.exists) throw new InputError("notFound");
  const v = s.data() as { rev: number; doc: string; savedBy: string; savedAt: string };
  return { rev: v.rev, doc: JSON.parse(v.doc), savedBy: v.savedBy, savedAt: v.savedAt };
}

export async function saveLayout(id: string, i: Record<string, unknown>) {
  const me = await requireArea("print");
  may(me, LAYOUT);
  const doc = JSON.stringify(i.doc ?? null);
  if (!i.doc || typeof i.doc !== "object" || !Array.isArray((i.doc as { pages?: unknown }).pages)) throw new InputError("layout");
  if (doc.length > MAX_LAYOUT) throw new InputError("layoutSize");
  const fs = await db();
  const issueRef = fs.collection("printIssues").doc(issueId(id));
  const ref = fs.collection("printLayouts").doc(id);
  return fs.runTransaction(async (t) => {
    const [is, s] = await Promise.all([t.get(issueRef), t.get(ref)]);
    if (!is.exists) throw new InputError("notFound");
    // Sent to the printer: the pages stay as they were sent until the issue is reopened
    if ((is.data() as Issue).released) throw new InputError("released");
    const cur = s.exists ? (s.data() as { rev: number }).rev : 0;
    if (i.rev !== cur) throw new InputError("conflict");
    const out = { rev: cur + 1, doc, savedBy: me.name, savedAt: now() };
    t.set(ref, out);
    t.set(ref.collection("versions").doc(String(out.rev)), out);
    return { rev: out.rev, savedBy: out.savedBy, savedAt: out.savedAt };
  });
}

// ---------- Print package: everything InDesign needs for one issue ----------
// The browser builds the .zip (public files come one by one, each under the host's 4.5 MB limit); this gives it the
// texts and the list of files. Approved articles only: articles still at the desk are listed, not packed.

/** Where the saved page plan put each story and ad: id → page numbers. Empty without a saved plan. */
function placesOf(doc: string | undefined) {
  const at: Record<string, number[]> = {};
  try {
    const d = JSON.parse(doc ?? "{}") as { pages?: { n: number; items: { kind: string; sid?: string; aid?: string }[] }[] };
    for (const pg of d.pages ?? [])
      for (const i of pg.items ?? []) {
        const k = i.kind === "frame" ? i.sid : i.kind === "ad" ? i.aid : undefined;
        if (k && !(at[k] ??= []).includes(pg.n)) at[k].push(pg.n);
      }
  } catch {
    /* an unreadable plan: no pages */
  }
  return at;
}

export async function getPackage(id: string) {
  const me = await requireArea("print");
  may(me, PAGE_VIEWERS);
  const plan = await getIssue(id);
  const saved = await (await db()).collection("printLayouts").doc(id).get();
  const places = placesOf(saved.exists ? (saved.data() as { doc: string }).doc : undefined);
  const articles = await Promise.all(
    plan.articles
      .filter((a) => a.ready)
      .map(async (a) => {
        const d = (await (await col("articles")).doc(a.id).get()).data() as Article | undefined;
        return {
          id: a.id,
          title: d?.title ?? a.title,
          summary: d?.summary ?? "",
          body: d?.body ?? "",
          author: d?.authorName ?? a.author,
          category: d?.category ?? "",
          words: a.words,
          pages: places[a.id] ?? [],
          photos: (d?.media ?? []).map((m) => ({ file: m.file, caption: m.caption, credit: m.credit })),
        };
      }),
  );
  return {
    issue: { id: plan.issue.id, paper: plan.issue.paper, paperName: printPaper(plan.issue.paper)?.name ?? plan.issue.paper, date: plan.issue.date, pages: plan.issue.pages, adDeadline: plan.issue.adDeadline, printerDeadline: plan.issue.printerDeadline, notes: plan.issue.notes },
    articles,
    atDesk: plan.articles.filter((a) => !a.ready).map((a) => ({ title: a.title, author: a.author })),
    ads: plan.ads.map((a) => ({ id: a.id, advertiser: a.advertiser, size: a.size, colour: a.colour, position: a.position ?? "any", file: a.file ? { name: a.file.name, type: a.file.type } : null, pages: places[a.id] ?? [] })),
    planned: saved.exists,
  };
}
// ---------- Pictures placed on a page (photo boxes in the page editor) ----------
// Stored in the print folder as img-<random>.<jpg|png>; the saved pages keep the name. Planners upload them.

/** A picture for a photo box: JPG or PNG under the host's request limit (the browser shrinks large photos first). */
export async function addPageImage(bytes: Buffer) {
  const me = await requireArea("print");
  may(me, LAYOUT);
  const type = adFileType(bytes);
  if (type !== "jpg" && type !== "png") throw new InputError("fileType");
  if (bytes.length > MAX_AD_FILE) throw new InputError("adFileSize");
  const file = `img-${crypto.randomBytes(8).toString("hex")}.${type}`;
  await saveFile("print", file, bytes, MIME[type]);
  return { file };
}

export async function readPageImage(file: string) {
  await requireArea("print");
  const m = /^img-[a-f0-9]{16}\.(jpg|png)$/.exec(file);
  if (!m) return null;
  const bytes = await readFile("print", file);
  return bytes ? { bytes, mime: MIME[m[1] as "jpg" | "png"] } : null;
}
