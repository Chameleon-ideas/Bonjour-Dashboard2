import "server-only";
import crypto from "node:crypto";
import { db, readFile, saveFile, validId } from "./db";
import { InputError } from "./repo";
import { requireArea, requireStaff } from "./staff";
import { SURFACES, type PaperId } from "@/lib/data";
import { releaseArticle } from "./release";
import { alertArticle } from "./email";
import { after } from "next/server";
import { canDiscard, canEdit, checkedByMe, mayCheckOwn, canPlan, canRelease, canSee, canTakeOffline, canUse, CATEGORIES, CHANNELS, countWords, missing, MOVES, movesFor, target, type Article, type ArticleRow, type Channel, type Move, type Person } from "@/lib/newsroom";

// articles/{id}, one document per article, changed only inside a transaction so
// two people working on the same one cannot silently overwrite each other.

export const MAX_PHOTO = 10 * 1024 * 1024;
const MAX_MEDIA = 20;
const PAPERS = SURFACES.filter((s) => s.kind === "web").map((s) => s.id as PaperId);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const articles = async () => (await db()).collection("articles");
const now = () => new Date().toISOString();
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);

export async function listArticles(): Promise<ArticleRow[]> {
  const me = await requireArea("newsroom");
  return (await (await articles()).get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as Article)
    .filter((a) => !a.deletedAt && canSee(me, a))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((a) => {
      const row: Partial<Article> = { ...a };
      delete row.body;
      delete row.notes;
      delete row.history;
      delete row.submitted; // the kept copy of the text: only the article page needs it
      return row as ArticleRow;
    });
}

export async function getArticle(id: string): Promise<Article> {
  const me = await requireArea("newsroom");
  const s = validId(id) ? await (await articles()).doc(id).get() : null;
  const a = s?.exists ? ({ ...s.data(), id } as Article) : null;
  if (!a || a.deletedAt || !canSee(me, a)) throw new InputError("notFound");
  return a;
}

export async function createArticle(): Promise<string> {
  const me = await requireArea("newsroom");
  // Anyone in the newsroom writes, the Admin included (decided 2026-12-23); their article goes through the desk like any other.
  const ref = (await articles()).doc(`a-${crypto.randomBytes(6).toString("hex")}`);
  const blank: Omit<Article, "id"> = {
    rev: 1, stage: "draft", authorId: me.id, authorName: me.name, title: "", summary: "", body: "", words: 0, category: "", papers: [], media: [],
    channels: [], planned: "", proofread: false, factChecked: false, notes: [], history: [{ by: me.name, at: now(), move: "create" }], updatedAt: now(),
  };
  await ref.create(blank);
  return ref.id;
}

/** Reads the article, lets `change` alter it, and saves. `rev` guards against a stale page. */
async function edit(id: string, rev: unknown, change: (a: Article, me: Person) => Partial<Article>): Promise<Article> {
  const me = await requireArea("newsroom");
  if (!validId(id)) throw new InputError("notFound");
  const fs = await db();
  const ref = fs.collection("articles").doc(id);
  return fs.runTransaction(async (t) => {
    const s = await t.get(ref);
    const a = { ...s.data(), id } as Article;
    if (!s.exists || a.deletedAt || !canSee(me, a)) throw new InputError("notFound");
    if (rev !== undefined && rev !== a.rev) throw new InputError("conflict");
    const patch = { ...change(a, me), rev: a.rev + 1, updatedAt: now() };
    t.update(ref, patch);
    return { ...a, ...patch };
  });
}

const log = (a: Article, me: Person, move: string) => [...a.history, { by: me.name, at: now(), move }].slice(-200);

export function saveArticle(id: string, i: Record<string, unknown>) {
  return edit(id, i.rev ?? -1, (a, me) => {
    if (!canEdit(me, a)) throw new InputError("forbidden");
    const p: Partial<Article> = {};
    if (i.title !== undefined) p.title = text(i.title, 200).replace(/\n/g, " ");
    if (i.summary !== undefined) p.summary = text(i.summary, 600);
    if (i.body !== undefined) p.body = text(i.body, 100_000);
    if (p.body !== undefined) p.words = countWords(p.body);
    if (i.category !== undefined) {
      if (i.category !== "" && !CATEGORIES.includes(i.category as never)) throw new InputError("category");
      p.category = String(i.category);
    }
    if (i.papers !== undefined) {
      if (!Array.isArray(i.papers)) throw new InputError("papers");
      p.papers = PAPERS.filter((x) => (i.papers as unknown[]).includes(x));
    }
    if (Array.isArray(i.media)) {
      // Captions, credits and removal only. A new photo comes through `addPhoto`.
      p.media = (i.media as Record<string, unknown>[]).flatMap((m) =>
        a.media.some((x) => x.file === m?.file) ? [{ file: String(m.file), caption: text(m.caption, 400), credit: text(m.credit, 120) }] : [],
      );
    }
    const before = JSON.stringify([a.title, a.summary, a.body, a.media]);
    const after = { ...a, ...p };
    const changed = before !== JSON.stringify([after.title, after.summary, after.body, after.media]);

    if (canPlan(me, a)) {
      if (i.planned !== undefined) {
        if (i.planned !== "" && !ISO.test(String(i.planned))) throw new InputError("planned");
        p.planned = String(i.planned);
      }
      if (i.webDate !== undefined) {
        if (i.webDate !== "" && !ISO.test(String(i.webDate))) throw new InputError("planned");
        p.webDate = String(i.webDate);
      }
      if (i.channels !== undefined) {
        if (!Array.isArray(i.channels)) throw new InputError("channels");
        p.channels = CHANNELS.filter((c) => (i.channels as unknown[]).includes(c)) as Channel[];
        // The app reads its articles from the websites.
        if (p.channels.includes("app") && !p.channels.includes("web")) throw new InputError("appNeedsWeb");
      }
      // Ticks are the checker's word, so not on one's own article (an Admin may).
      if (a.authorId !== me.id || mayCheckOwn(me)) {
        if (i.proofread !== undefined) p.proofread = i.proofread === true;
        if (i.factChecked !== undefined) p.factChecked = i.factChecked === true;
      }
    }
    // Words changed after they were checked are unchecked words.
    if (changed && a.stage === "checked") {
      return { ...p, proofread: false, factChecked: false, checkedBy: null, stage: "selected", history: log(a, me, "changedAfterCheck") };
    }
    // The writer sees in the history that the desk changed their words (once per run of edits).
    const last = a.history[a.history.length - 1];
    if (changed && a.authorId !== me.id && !(last?.move === "deskEdit" && last.by === me.name)) return { ...p, history: log(a, me, "deskEdit") };
    return p;
  });
}

export async function moveArticle(id: string, i: Record<string, unknown>) {
  const move = i.move as Move;
  if (!MOVES.includes(move)) throw new InputError("move");
  const note = text(i.note, 2000);
  let by: Person | null = null;
  const a = await edit(id, i.rev ?? -1, (a, me) => {
    by = me;
    if (!movesFor(me, a).includes(move)) throw new InputError("forbidden");
    const lacks = missing(move, a);
    if (lacks) throw new InputError(lacks);
    if ((move === "return" || move === "reject") && !note) throw new InputError("note");
    const back = move === "return" || move === "reopen" || move === "restore";
    return {
      stage: target(move),
      // An Admin approving what they wrote or checked themselves: allowed, and named as such in the history
      history: log(a, me, move !== "approve" ? move : a.authorId === me.id ? "approveOwn" : checkedByMe(me, a) ? "approveOwnCheck" : move),
      ...(move === "check" ? { checkedBy: { id: me.id, name: me.name, at: now() } } : {}),
      ...(back ? { proofread: false, factChecked: false, checkedBy: null } : {}),
      // Approving makes it ready: the distributor then publishes it (website, app); print takes it into its issue.
      ...(move === "approve" ? { heldBack: false, distributed: [] } : {}),
      ...(note ? { notes: [...a.notes, { by: me.name, at: now(), text: note }] } : {}),
      ...(move === "return" ? { lastReturn: { by: me.name, at: now(), text: note } } : {}),
      ...(move === "reject" ? { rejection: { by: me.name, at: now(), text: note } } : {}),
      // What the writer handed in, kept so everyone can see what the editors changed afterwards
      ...(move === "submit" ? { submitted: { title: a.title, summary: a.summary, body: a.body, at: now(), by: me.name } } : {}),
    };
  });
  // Approval no longer publishes: the distributor does. Reopening leaves what is online as it is.
  // The writer hears about it by email (kept in the outbox unless live sending is on), after the answer is sent.
  const actor = by as Person | null;
  if (actor) after(() => alertArticle(a, move, actor, note));
  return a;
}

/** Hides a draft its writer no longer wants. It stays in the database, marked `deletedAt`. */
export async function discardArticle(id: string, i: Record<string, unknown>) {
  await edit(id, i.rev ?? -1, (a, me) => {
    if (!canDiscard(me, a)) throw new InputError("forbidden");
    return { deletedAt: now(), history: log(a, me, "discard") };
  });
  return { ok: true };
}

/** retry: publish again where it failed. offline / online: take it off the websites, or put it back. */
export async function releaseAgain(id: string, i: Record<string, unknown>) {
  const action = String(i.action);
  if (!["retry", "offline", "online"].includes(action)) throw new InputError("move");
  const a = await edit(id, i.rev ?? -1, (a, me) => {
    if (a.stage !== "approved" && action !== "offline") throw new InputError("forbidden");
    if (!(action === "offline" ? canTakeOffline(me) : canRelease(me))) throw new InputError("forbidden");
    if (action === "retry") return {};
    return { heldBack: action === "offline", history: log(a, me, action) };
  });
  return releaseArticle(a);
}

export function addNote(id: string, i: Record<string, unknown>) {
  const note = text(i.text, 2000);
  if (!note) throw new InputError("note");
  return edit(id, undefined, (a, me) => ({ notes: [...a.notes, { by: me.name, at: now(), text: note }].slice(-200) }));
}

/** What the bytes are, whatever the browser called them. */
function photoType(b: Buffer): { ext: string; mime: string } | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { ext: "jpg", mime: "image/jpeg" };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", mime: "image/png" };
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}

export async function addPhoto(id: string, rev: number, bytes: Buffer) {
  const type = photoType(bytes);
  if (!type) throw new InputError("fileType");
  const before = await getArticle(id);
  const me = await requireArea("newsroom");
  if (!canEdit(me, before)) throw new InputError("forbidden");
  const file = `${crypto.randomBytes(12).toString("hex")}.${type.ext}`;
  await saveFile("media", file, bytes, type.mime);
  return edit(id, rev, (a, who) => {
    if (!canEdit(who, a)) throw new InputError("forbidden");
    if (a.media.length >= MAX_MEDIA) throw new InputError("tooMany");
    const media = [...a.media, { file, caption: "", credit: "" }];
    return a.stage === "checked" ? { media, proofread: false, factChecked: false, checkedBy: null, stage: "selected", history: log(a, who, "changedAfterCheck") } : { media };
  });
}

export async function readPhoto(file: string) {
  // Article photos are also shown on the print pages (designers) and on the publishing page (distributor).
  const me = await requireStaff();
  if (!(["newsroom", "print", "publish"] as const).some((x) => canUse(me, x))) throw new InputError("forbidden");
  const m = file.match(/^[a-f0-9]{24}\.(jpg|png|webp)$/);
  const bytes = m && (await readFile("media", file));
  return bytes ? { bytes, mime: m[1] === "jpg" ? "image/jpeg" : `image/${m[1]}` } : null;
}
