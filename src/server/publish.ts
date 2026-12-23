import "server-only";
import { isOnline, onlineDate, publishedTo, PUBLISHERS, type Article, type Channel } from "@/lib/newsroom";
import { ontarioToday, printPaper, type Issue } from "@/lib/print";
import { connectedPapers, releaseArticle } from "./release";
import { db, validId } from "./db";
import { InputError } from "./repo";
import { requireArea } from "./staff";

// The distributor's desk: approved articles go out to the websites and the app from here, and finished print issues
// are released to the printer. Editors approve; publishing is a separate step (since 2026-12-22).

const now = () => new Date().toISOString();

/** What is waiting to go out, what is out, and the print issues to release. */
export async function listPublishing() {
  await requireArea("publish");
  const fs = await db();
  const arts = (await fs.collection("articles").where("stage", "==", "approved").get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as Article)
    .filter((a) => !a.deletedAt);
  const row = (a: Article) => ({
    id: a.id,
    rev: a.rev,
    title: a.title || "",
    summary: a.summary || "",
    author: a.authorName,
    papers: a.papers,
    category: a.category,
    planned: a.planned,
    /** The day it goes online, when it is not the newspaper's. */
    onlineOn: onlineDate(a) === a.planned ? "" : onlineDate(a),
    words: a.words,
    photo: a.media[0]?.file ?? "",
    /** What the desk asked for at approval. */
    asked: a.channels,
    /** Where it is published (web, app), and how each website stands. */
    published: publishedTo(a),
    heldBack: !!a.heldBack,
    releases: a.releases ?? {},
  });
  const rows = arts.map(row).sort((x, y) => (x.planned || "9").localeCompare(y.planned || "9"));
  const today = ontarioToday();
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const issues = (await fs.collection("printIssues").where("date", ">=", since).get()).docs.map((d) => ({ ...d.data(), id: d.id }) as Issue);
  // How far each issue's pages are: approved pages out of all, from its last saved pages
  const layouts = await Promise.all(issues.map((i) => fs.collection("printLayouts").doc(i.id).get()));
  const printIssues = issues
    .map((i, k) => {
      let pages = i.pages, approved = 0, saved = false;
      const s = layouts[k];
      if (s.exists) {
        saved = true;
        try {
          const d = JSON.parse((s.data() as { doc: string }).doc) as { pages?: { approved?: boolean }[] };
          pages = d.pages?.length ?? pages;
          approved = (d.pages ?? []).filter((p) => p.approved).length;
        } catch {
          /* unreadable: shown as not saved */
        }
      }
      return { id: i.id, paper: i.paper, date: i.date, printerDeadline: i.printerDeadline, pages, approved, saved, released: i.released ?? null, upcoming: i.date >= today };
    })
    .filter((i) => printPaper(i.paper))
    .sort((a, b) => a.date.localeCompare(b.date) || a.paper.localeCompare(b.paper));
  return {
    toPublish: rows.filter((r) => !r.published.length && !r.heldBack && r.asked.some((c) => c !== "print")),
    published: rows.filter((r) => (r.published.length || r.heldBack) && isOnline(r)),
    notOnline: rows.filter((r) => (r.published.length || r.heldBack) && !isOnline(r)),
    printOnly: rows.filter((r) => !r.published.length && !r.heldBack && !r.asked.some((c) => c !== "print")),
    issues: printIssues,
    connected: connectedPapers(),
  };
}

/** Publishes an approved article where the distributor chooses (website, app), or takes it off (none). */
export async function publishArticle(id: string, i: Record<string, unknown>) {
  const me = await requireArea("publish");
  if (!PUBLISHERS.includes(me.role)) throw new InputError("forbidden");
  if (!validId(id)) throw new InputError("notFound");
  const want = (Array.isArray(i.channels) ? i.channels : []).filter((c): c is Channel => c === "web" || c === "app");
  // The app shows the websites' articles: it cannot go to the app alone
  if (want.includes("app") && !want.includes("web")) throw new InputError("appNeedsWeb");
  const fs = await db();
  const ref = fs.collection("articles").doc(id);
  const a = await fs.runTransaction(async (t) => {
    const s = await t.get(ref);
    const a = { ...s.data(), id } as Article;
    if (!s.exists || a.deletedAt) throw new InputError("notFound");
    if (a.stage !== "approved") throw new InputError("notApproved");
    if (i.rev !== a.rev) throw new InputError("conflict");
    const patch: Partial<Article> = {
      distributed: want,
      heldBack: false,
      rev: a.rev + 1,
      updatedAt: now(),
      history: [...a.history, { by: me.name, at: now(), move: want.length ? "publish" : "unpublish" }].slice(-200),
    };
    t.update(ref, patch);
    return { ...a, ...patch };
  });
  const out = await releaseArticle(a);
  return { id: out.id, rev: out.rev, published: publishedTo(out), releases: out.releases ?? {} };
}

/** Releases a print issue to the printer (its pages are locked), or reopens it. */
export async function releaseIssue(id: string, i: Record<string, unknown>) {
  const me = await requireArea("publish");
  if (!PUBLISHERS.includes(me.role)) throw new InputError("forbidden");
  if (!/^[a-z]+-\d{4}-\d{2}-\d{2}$/.test(id)) throw new InputError("notFound");
  const action = String(i.action);
  if (action !== "release" && action !== "reopen") throw new InputError("move");
  const fs = await db();
  const ref = fs.collection("printIssues").doc(id);
  return fs.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) throw new InputError("notFound");
    const released = action === "release" ? { by: me.name, at: now() } : null;
    t.update(ref, { released, updatedAt: now() });
    return { id, released };
  });
}
