"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { readDocx, type WordText } from "@/lib/docx";
import { changeCount, diffWords, type Part } from "@/lib/diff";
import { Follow } from "@/components/Follow";
import { StageTag, useNews } from "@/components/Newsroom";
import { btnGhost, btnPrimary, Card, Chip, inputCls, Spinner } from "@/components/ui";
import { surface, SURFACES, type PaperId } from "@/lib/data";
import { canDiscard, canEdit, canPlan, canRelease, canTakeOffline, canUse, CATEGORIES, countWords, lengthNotes, MAX_MEDIA, missing, movesFor, onlineDate, withApp, wordTarget, type Article, type Channel, type Move, type Release } from "@/lib/newsroom";
import { longDay, today } from "@/components/printUi";
import { printPaper, type Issue, shiftDate } from "@/lib/print";
import { articlesDue, clock, DEFAULT_RULES, editionFrom, editionName, inEditionOf, isEditionDay, numberOf, ruleOf, soonestEdition, type Rules } from "@/lib/rules";
import { useRules } from "@/lib/useRules";
import { api } from "@/lib/store";

/** Button order in the action bar: turning down and sending back on the left, the step forward always last, on the
    right, so a new button never lands where the one just clicked was. */
const RANK: Record<Move, number> = { reject: 0, return: 1, withdraw: 2, restore: 3, reopen: 4, submit: 9, approve: 9 };

const flip = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

export default function ArticlePage() {
  const { id } = useParams<{ id: string }>();
  const { me, t, lang, err } = useNews();
  const [a, setA] = useState<Article | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  // The photos on their way: previews in the grid until each is in the article, sent one after the other
  const [adding, setAdding] = useState<{ key: string; url: string }[]>([]);
  const crossed = useRef(new Set<string>()); // taken out of the queue before their turn
  const [photoErrs, setPhotoErrs] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  // Sending back or rejecting needs a reason: the comment box below asks for it
  const [returning, setReturning] = useState<false | "return" | "reject">(false);
  const [confirming, setConfirming] = useState(false);
  // Which papers' websites are connected, asked when approving: the confirmation says what will really go online
  const [connected, setConnected] = useState<string[] | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  // A change seen while the page was open (the desk moved it on): shown once at the top
  const [notice, setNotice] = useState("");
  const [full, setFull] = useState(false);
  // A Word file read in the browser, shown before it replaces anything
  const [word, setWord] = useState<WordText | null>(null);
  const [wordErr, setWordErr] = useState("");
  const [showChanges, setShowChanges] = useState(false);
  const rules = useRules() ?? DEFAULT_RULES;
  const router = useRouter();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  // Latest article and edit count, for saves and checks that run outside a render
  const aRef = useRef<Article | null>(null);
  const edits = useRef(0);
  const inFlight = useRef<Promise<unknown> | null>(null);
  const dirtyRef = useRef(false);
  useEffect(() => {
    aRef.current = a;
    dirtyRef.current = dirty;
  }, [a, dirty]);

  useEffect(() => {
    void api<Article>("GET", `/api/newsroom/articles/${id}`).then((r) => (r.error ? setError(r.error) : setA(r)));
  }, [id]);

  /** Saves what is on screen. Edits typed while the save is on its way are kept (and stay unsaved). */
  const save = useCallback(async (): Promise<Article | null> => {
    while (inFlight.current) await inFlight.current;
    const cur = aRef.current;
    if (!cur) return null;
    // A save that waited behind another (autosave, then a button) may find nothing left to save: no second request
    // with the old version number, which the server would refuse as "someone else changed this".
    if (!dirtyRef.current) return cur;
    const at = edits.current;
    setSaving(true);
    const p = api<Article>("PATCH", `/api/newsroom/articles/${id}`, cur);
    inFlight.current = p;
    const r = await p;
    inFlight.current = null;
    setSaving(false);
    if (r.error) {
      setError(r.error);
      return null;
    }
    setError("");
    setSavedAt(new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }));
    // Kept in the refs at once (not after the next render), so a save queued behind this one sends the new version number
    if (edits.current === at) {
      aRef.current = r;
      dirtyRef.current = false;
      setA(r);
      setDirty(false);
    } else {
      const now = aRef.current;
      const kept = now ? { ...r, ...typed(now), media: now.media } : r;
      aRef.current = kept;
      setA(kept);
    }
    return r;
  }, [id]);

  // Autosave: a few seconds after the last change (not after a failed save: its message stays until the next change)
  useEffect(() => {
    if (!dirty || !a || !canEdit(me, a)) return;
    const timer = window.setTimeout(() => void save(), 2500);
    return () => window.clearTimeout(timer);
  }, [a, dirty, me, save]);

  // Leaving with unsaved changes: the browser asks on reload or close; links inside the Hub save first
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      void save().then((r) => {
        if (r || window.confirm(t.leaveUnsaved)) {
          setDirty(false);
          router.push(link.getAttribute("href") || "/newsroom");
        }
      });
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, save, router, t]);

  // Photos still on their way: the browser asks before the page is closed
  const sending = adding.length > 0;
  useEffect(() => {
    if (!sending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  // Stays current: checks every 20 s and when the window comes back, so a status changed by the desk shows here
  useEffect(() => {
    const check = async () => {
      const cur = aRef.current;
      if (!cur || inFlight.current || document.hidden) return;
      const r = await api<Article>("GET", `/api/newsroom/articles/${id}`);
      const now = aRef.current;
      if (r.error || !now || inFlight.current || r.rev === now.rev) return;
      if (dirtyRef.current) return setNotice(t.changedElsewhere);
      setA(r);
      if (r.stage !== now.stage) setNotice(t.nowStage(t.stages[r.stage]));
    };
    const timer = window.setInterval(() => void check(), 20_000);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [id, t]);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [full]);

  if (!a) return <p className={`py-10 text-center ${error ? "text-warn" : "text-secondary"}`}>{error ? err(error) : t.loading}</p>;

  const open = canEdit(me, a);
  // Tracked changes: what the editors changed since the writer submitted it (none kept before 2026-12-23)
  const changes = (() => {
    if (!a.submitted) return null;
    const title = diffWords(a.submitted.title, a.title), summary = diffWords(a.submitted.summary, a.summary), body = diffWords(a.submitted.body, a.body);
    const count = changeCount(title) + changeCount(summary) + changeCount(body);
    return count ? { title, summary, body, count } : null;
  })();
  const plan = canPlan(me, a);
  /** What is still to fill in, in words; the date says which of the two it is. */
  const lacks = (code: string) => (code === "planned" ? t.needEdition : err(code));
  const online = a.channels.includes("web"), inPrint = a.channels.includes("print");
  // Who decides where it goes picks the newspapers there, after the check; a writer picks them beside the category
  const distribution = plan || (a.stage !== "draft" && a.stage !== "returned");
  const papersField = (
      <div id="f-papers">
        <p className="font-medium">{t.fPapers}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {SURFACES.filter((s) => s.kind === "web").map((s) => (
            <Chip key={s.id} disabled={!open} color={s.accent} on={a.papers.includes(s.id as PaperId)} onClick={() => set({ papers: flip(a.papers, s.id as PaperId) })}>
              {s.name}
            </Chip>
          ))}
        </div>
      </div>
  );
  function toggle(c: "web" | "print") {
    const next = withChannels(a!, withApp(flip(a!.channels, c)));
    // Going in print: its date becomes the edition it goes in, online too
    const snap = c === "print" && next.channels!.includes("print") && a!.planned;
    set(snap ? { ...next, planned: soonestEdition(rules, a!.papers.filter((p) => printPaper(p)), a!.planned) } : next);
  }
  const own = a.authorId === me.id;
  const set = (p: Partial<Article>) => {
    edits.current++;
    dirtyRef.current = true;
    setA((now) => (now ? { ...now, ...p } : now));
    setDirty(true);
  };
  const when = (iso: string) =>
    new Date(iso).toLocaleString(lang === "fr" ? "fr-CA" : "en-CA", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  /** Runs one request; its answer is the article as it now stands. */
  async function run(call: () => Promise<Article & { error?: string }>): Promise<Article | null> {
    setBusy(true);
    const r = await call();
    setBusy(false);
    setError(r.error ?? "");
    if (r.error) return null;
    setA(r);
    setDirty(false);
    setNotice("");
    return r;
  }

  /** Adds the chosen photos in order. One that cannot be used is named, and the others still go in. */
  async function uploadAll(files: File[]) {
    const room = Math.max(0, MAX_MEDIA - a!.media.length);
    const queue = files.slice(0, room).map((file, k) => ({ key: `${Date.now()}-${k}`, url: URL.createObjectURL(file), file }));
    crossed.current.clear();
    setPhotoErrs(files.length > room ? [t.photosOver(files.length - room, MAX_MEDIA)] : []);
    if (!queue.length) return;
    setAdding(queue);
    setBusy(true);
    setError("");
    for (const q of queue) {
      const why = crossed.current.has(q.key) ? "" : await upload(q.file).catch(() => "server");
      if (why) setPhotoErrs((x) => [...x, `${q.file.name} : ${err(why)}`]);
      URL.revokeObjectURL(q.url);
      setAdding((x) => x.filter((y) => y.key !== q.key));
    }
    setBusy(false);
  }

  /** One photo into the article; the reason when it did not go in. */
  async function upload(file: File): Promise<string> {
    // Phone photos are often 3 to 8 MB, or HEIC on iPhones: the host refuses uploads over 4.5 MB. Shrunk here to
    // print size (3000 px on the long side is 10 inches at 300 dpi), as JPEG.
    const photo = await shrinkPhoto(file);
    if (!photo) return "fileType";
    if (photo.size > 4_000_000) return "photoSize";
    if (dirtyRef.current && !(await save())) return "server";
    while (inFlight.current) await inFlight.current;
    const cur = aRef.current!;
    const f = new FormData();
    f.set("file", photo, "photo.jpg");
    f.set("rev", String(cur.rev));
    // Counted as a save on its way: the autosave waits for it, and words typed meanwhile are kept
    const p = api<Article>("POST", `/api/newsroom/articles/${id}/media`, f);
    inFlight.current = p;
    const r = await p.finally(() => (inFlight.current = null));
    if (r.error) return r.error;
    const now = aRef.current;
    const next = dirtyRef.current && now ? { ...r, ...typed(now), media: [...now.media, ...r.media.filter((m) => !cur.media.some((x) => x.file === m.file))] } : r;
    aRef.current = next;
    setA(next);
    setNotice("");
    return "";
  }

  /** Brings a field that is still to fill into view, ready to use. */
  function show(code: string) {
    const el = document.getElementById(`f-${code === "tooLong" ? "body" : code}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    (el.matches("input,select,textarea") ? el : el.querySelector<HTMLElement>("input,select,textarea,button"))?.focus({ preventScroll: true });
    el.animate([{ outline: "3px solid #b45309", outlineOffset: "6px" }, { outline: "3px solid #b45309", outlineOffset: "6px", offset: 0.7 }, { outline: "3px solid transparent", outlineOffset: "6px" }], 2200);
  }

  async function move(m: Move) {
    if ((m === "return" || m === "reject") && returning !== m) {
      setReturning(m);
      noteRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return noteRef.current?.focus();
    }
    if (m === "approve" && !a?.channels.length) return setError("channels");
    if (m === "approve" && !confirming) {
      setConfirming(true);
      if (a?.channels.includes("web")) void api<{ connected: string[] }>("GET", "/api/publish").then((r) => !r.error && setConnected(r.connected));
      return;
    }
    setConfirming(false);
    const base = dirty ? await save() : a;
    if (!base) return;
    const done = await run(() =>
      api<Article>("POST", `/api/newsroom/articles/${id}/move`, {
        move: m,
        rev: base.rev,
        note: m === "return" || m === "reject" ? note : "",
      }),
    );
    if (!done) return;
    setReturning(false);
    if (m === "return") setNote("");
    if (m === "approve") setNotice(outcome(done.releases ?? {}, done.channels.includes("web")));
  }

  /** What really happened at approval, never "published" when nothing went out. */
  function outcome(releases: Partial<Record<PaperId, Release>>, web: boolean) {
    if (!web) return t.outcome.print;
    const at = (s: string) => Object.entries(releases).filter(([, r]) => r!.state === s).map(([p]) => surface(p as PaperId).name).join(", ");
    if (at("error")) return t.outcome.error(at("error"));
    return at("notConnected") ? t.outcome.notConnected(at("notConnected")) : t.outcome.ok;
  }

  const release = (action: "retry" | "offline" | "online") =>
    run(() =>
      api<Article>("POST", `/api/newsroom/articles/${id}/release`, {
        action,
        rev: a.rev,
      }),
    );
  const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "long" });
  const releases = Object.entries(a.releases ?? {});
  const approveNotes = lengthNotes(a).filter((k) => k === "noPhoto" || a.channels.includes("print"));

  async function discard() {
    setBusy(true);
    const r = await api("DELETE", `/api/newsroom/articles/${id}`, { rev: a!.rev });
    setBusy(false);
    if (r.error) return setError(r.error);
    setDirty(false);
    router.push("/newsroom");
  }

  async function comment() {
    const base = dirty ? await save() : a;
    if (
      base &&
      (await run(() =>
        api<Article>("POST", `/api/newsroom/articles/${id}/notes`, {
          text: note,
        }),
      ))
    )
      setNote("");
  }

  return (
    <>
      <Link href="/newsroom" className="text-sm text-secondary hover:underline">
        ← {t.back}
      </Link>
      <div className="mb-4 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl">{a.title || t.untitled}</h1>
        <StageTag stage={a.stage} />
        <span className="text-sm text-secondary">{a.authorName}</span>
      </div>
      {notice && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink bg-panel px-4 py-3 text-sm font-semibold">
          <span>{notice}</span>
          {notice === t.changedElsewhere && (
            <button onClick={() => window.location.reload()} className={btnGhost}>
              {t.reload}
            </button>
          )}
        </div>
      )}
      {a.stage === "rejected" && a.rejection && (
        <div role="status" className="mb-4 rounded-xl border border-[#7a1f1f] bg-[#efe9e9] px-4 py-3 text-sm">
          <p className="font-semibold text-[#7a1f1f]">{t.rejectedBy(a.rejection.by, when(a.rejection.at))}</p>
          <p className="mt-1 whitespace-pre-wrap">{a.rejection.text}</p>
        </div>
      )}
      {a.stage === "returned" && a.lastReturn && (
        <div role="status" className="mb-4 rounded-xl border border-warn bg-warn-tint px-4 py-3 text-sm">
          <p className="font-semibold text-warn">{t.sentBackBy(a.lastReturn.by, when(a.lastReturn.at))}</p>
          <p className="mt-1 whitespace-pre-wrap">{a.lastReturn.text}</p>
          {own && <p className="mt-2 text-secondary">{t.fixThen}</p>}
        </div>
      )}
      {!own && a.stage === "submitted" && a.lastReturn && (
        <div role="status" className="mb-4 rounded-xl border border-rule bg-panel px-4 py-3 text-sm">
          <p className="font-semibold">{t.resubmitted(a.lastReturn.by, when(a.lastReturn.at))}</p>
          <p className="mt-1 whitespace-pre-wrap">{a.lastReturn.text}</p>
          <p className="mt-2 text-secondary">{t.checkFixed}</p>
        </div>
      )}
      {own && a.stage === "submitted" && !plan && (
        <p className="mb-4 rounded-xl bg-panel px-4 py-3 text-sm">
          <span className="font-semibold">
            {t.status[a.stage]}
            {a.planned ? ` ${t.forDate(day(a.planned))}` : ""}.
          </span>{" "}
          {a.planned ? t.withDesk : t.waitingDesk}
        </p>
      )}
      {a.stage === "approved" && a.channels.includes("web") && !(a.distributed ?? a.channels).some((c) => c !== "print") && !a.heldBack && (
        <p className="mb-4 rounded-xl bg-panel px-4 py-3 text-sm">{t.notPublished}</p>
      )}
      {a.stage === "approved" && a.channels.includes("print") && <p className="mb-4 rounded-xl bg-ok-tint px-4 py-3 text-sm">{canUse(me, "print") ? t.notLive : t.waitLayout}</p>}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="space-y-4 text-sm">
          {!open && <p className="text-secondary">{t.locked}</p>}
          <label id="f-title" className="block font-medium">
            {t.fTitle}
            <input disabled={!open} maxLength={200} value={a.title} onChange={(e) => set({ title: e.target.value })} className={`mt-1 font-normal ${inputCls} text-base!`} />
            {open && <span className={`mt-0.5 block text-right text-xs font-normal tabular ${a.title.length >= 190 ? "text-warn" : "text-secondary"}`}>{t.chars(a.title.length, 200)}</span>}
          </label>
          <label className="block font-medium">
            {t.fSummary}
            <textarea disabled={!open} rows={2} maxLength={600} value={a.summary} onChange={(e) => set({ summary: e.target.value })} className={`mt-1 font-normal ${inputCls}`} />
            {open && <span className={`mt-0.5 block text-right text-xs font-normal tabular ${a.summary.length >= 570 ? "text-warn" : "text-secondary"}`}>{t.chars(a.summary.length, 600)}</span>}
          </label>
          <div id="f-body" className={full ? "fixed inset-0 z-50 flex flex-col gap-3 overflow-auto bg-paper px-4 py-4 sm:px-[max(1.5rem,calc((100vw-52rem)/2))]" : ""}>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="body" className="font-medium">
                {full ? a.title || t.untitled : t.fBody}
              </label>
              <span className="flex items-center gap-3 text-xs text-secondary">
                {full && <span>{saving ? t.autosaving : dirty ? t.unsaved : savedAt ? t.savedAt(savedAt) : t.saved}</span>}
                {changes && !full && (
                  <button type="button" onClick={() => setShowChanges(!showChanges)} className={`rounded-full border px-3 py-1 font-semibold ${showChanges ? "border-ink bg-ink text-paper" : "border-rule text-ink hover:bg-panel"}`}>
                    {showChanges ? t.hideChanges : t.showChanges(changes.count)}
                  </button>
                )}
                {open && !full && (
                  <label className="cursor-pointer rounded-full border border-rule px-3 py-1 font-semibold text-ink hover:bg-panel">
                    {t.word}
                    <input
                      type="file"
                      accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (!f) return;
                        setWordErr("");
                        readDocx(f).then(setWord, (err: Error) => {
                          setWord(null);
                          setWordErr(t.wordErr[err.message] ?? t.wordErr.notDocx);
                        });
                      }}
                    />
                  </label>
                )}
                <button type="button" onClick={() => setFull(!full)} className="rounded-full border border-rule px-3 py-1 font-semibold text-ink hover:bg-panel">
                  {full ? t.exitFull : t.fullScreen}
                </button>
              </span>
            </div>
            {wordErr && <p className="rounded-lg bg-warn-tint px-3 py-2 text-sm text-warn">{wordErr}</p>}
            {word && (
              <div className="space-y-1.5 rounded-lg border border-rule bg-panel px-4 py-3 text-sm">
                <p className="font-medium">{t.wordFound(word.paragraphs, countWords(word.body))}</p>
                <p>
                  <span className="text-secondary">{t.wordTitle}</span> {word.title || <em className="text-secondary">{t.wordNone}</em>}
                </p>
                <p>
                  <span className="text-secondary">{t.wordSummary}</span> {word.summary || <em className="text-secondary">{t.wordNone}</em>}
                </p>
                {word.pictures > 0 && <p className="text-warn">{t.wordPics(word.pictures)}</p>}
                {(a.title || a.summary || a.body) && <p className="text-secondary">{t.wordReplace}</p>}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    className={btnPrimary}
                    onClick={() => {
                      set({ title: word.title || a.title, summary: word.summary || a.summary, body: word.body });
                      setWord(null);
                    }}
                  >
                    {t.wordUse}
                  </button>
                  <button type="button" className={btnGhost} onClick={() => setWord(null)}>
                    {t.wordCancel}
                  </button>
                </div>
              </div>
            )}
            {showChanges && changes && a.submitted && (
              <div className="space-y-3 rounded-lg border border-rule bg-panel px-4 py-3">
                <p className="text-xs text-secondary">{t.changesSince(a.submitted.by, when(a.submitted.at))}</p>
                {changes.title.some((p) => p.op !== "=") && <Changes parts={changes.title} className="font-display text-xl" />}
                {changes.summary.some((p) => p.op !== "=") && <Changes parts={changes.summary} className="italic" />}
                <Changes parts={changes.body} className="text-[15px] leading-relaxed" />
              </div>
            )}
            <textarea id="body" disabled={!open} hidden={showChanges && !!changes} rows={18} value={a.body} onChange={(e) => set({ body: e.target.value })} className={`font-normal leading-relaxed ${inputCls} text-[15px]! ${full ? "min-h-0 flex-1 text-[17px]!" : "min-h-[24rem] [field-sizing:content]"}`} />
            <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-secondary">
              <span>{open && t.bodyHint}</span>
              <span className="tabular whitespace-nowrap">
                {countWords(a.body)} {t.words} · {t.target(wordTarget(a.papers).min, wordTarget(a.papers).max)}
              </span>
            </p>
          </div>
          {lengthNotes({ ...a, words: countWords(a.body) }).length > 0 && (
            <ul className="space-y-1 rounded-lg bg-warn-tint px-3 py-2 text-xs text-warn">
              {lengthNotes({ ...a, words: countWords(a.body) }).map((k) => (
                <li key={k}>{t.lenNote[k](countWords(a.body), k === "short" ? wordTarget(a.papers).min : wordTarget(a.papers).max)}</li>
              ))}
            </ul>
          )}

          <div>
            <p className="font-medium">
              {t.fPhotos}
              {a.media.length > 0 && <span className="font-normal text-secondary"> · {a.media.length}</span>}
            </p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {a.media.map((m) => {
                const edit = (p: object) =>
                  set({
                    media: a.media.map((x) => (x.file === m.file ? { ...x, ...p } : x)),
                  });
                const alone = a.media.length + adding.length === 1;
                return (
                  <div key={m.file} data-photo={m.file} className={`relative rounded-lg border border-rule p-2 ${alone ? "sm:col-span-2 xl:col-span-3" : ""}`}>
                    {/* The whole photo, never cropped; a click opens it full size */}
                    <a href={`/api/newsroom/media/${m.file}`} target="_blank" rel="noopener" title={t.openPhoto} aria-label={t.openPhoto} className="block cursor-zoom-in rounded bg-panel">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/newsroom/media/${m.file}`} alt={m.caption} className={`w-full rounded object-contain ${alone ? "h-80" : "h-40"}`} />
                    </a>
                    {open && <CrossButton label={t.removePhoto} onClick={() => set({ media: a.media.filter((x) => x.file !== m.file) })} />}
                    <input disabled={!open} aria-label={t.caption} placeholder={t.caption} value={m.caption} onChange={(e) => edit({ caption: e.target.value })} className={`mt-2 ${inputCls}`} />
                    <input disabled={!open} aria-label={t.credit} placeholder={t.credit} value={m.credit} onChange={(e) => edit({ credit: e.target.value })} className={`mt-1.5 ${inputCls}`} />
                  </div>
                );
              })}
              {adding.map((q, k) => (
                <div key={q.key} className="relative flex h-44 items-center justify-center overflow-hidden rounded-lg border border-rule bg-panel">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={q.url} alt="" onError={(e) => (e.currentTarget.hidden = true)} className="absolute inset-0 h-full w-full object-contain opacity-40" />
                  <span className="relative flex items-center gap-2 rounded-full bg-paper px-3 py-1.5 text-xs font-semibold shadow">
                    {k === 0 && <Spinner />} {k === 0 ? t.addingPhoto : t.photoWaits}
                  </span>
                  {k > 0 && <CrossButton label={t.removePhoto} onClick={() => (crossed.current.add(q.key), setAdding((x) => x.filter((y) => y.key !== q.key)))} />}
                </div>
              ))}
            </div>
            {photoErrs.length > 0 && (
              <ul role="alert" className="mt-2 space-y-0.5 text-xs text-warn">
                {photoErrs.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
            )}
            {open && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <label className={`inline-flex items-center gap-2 rounded-full border border-ink px-4 py-1.5 font-semibold ${busy ? "cursor-wait opacity-50" : "cursor-pointer hover:bg-panel"}`}>
                  {sending && <Spinner />}
                  {sending ? t.addingPhotos(adding.length) : t.addPhoto}
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    className="sr-only"
                    disabled={busy}
                    onChange={(e) => {
                      const files = [...(e.target.files ?? [])];
                      e.target.value = "";
                      if (files.length) void uploadAll(files);
                    }}
                  />
                </label>
                {!sending && <span className="text-xs text-secondary">{t.photosHint(MAX_MEDIA)}</span>}
              </div>
            )}
          </div>
        </Card>

        <Follow className="space-y-4 text-sm">

          {(releases.length > 0 || a.heldBack) && (
            <Card className="space-y-2">
              <p className="font-semibold">{t.online}</p>
              {a.heldBack && <p className="text-warn">{t.heldBack}</p>}
              {releases.map(([p, r]) => (
                <div key={p} className="border-t border-rule pt-2 first:border-0 first:pt-0">
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{surface(p as PaperId).name}</span>
                    <span className={r!.state === "error" ? "text-warn" : r!.state === "published" || r!.state === "scheduled" ? "text-good" : "text-secondary"}>
                      {t.release[r!.state]}
                      {r!.state === "scheduled" && r!.when ? ` · ${when(r!.when)}` : ""}
                    </span>
                  </p>
                  {r!.link && r!.state !== "offline" && (
                    <a href={r!.link} target="_blank" rel="noreferrer" className="text-xs underline">
                      {t.view} ↗
                    </a>
                  )}
                  {r!.message && <p className="text-xs text-secondary">{r!.message}</p>}
                </div>
              ))}
              <div className="flex flex-wrap gap-2 pt-1">
                {canRelease(me) && a.stage === "approved" && releases.some(([, r]) => r!.state === "error") && (
                  <button disabled={busy} onClick={() => void release("retry")} className={btnGhost}>
                    {t.tryAgain}
                  </button>
                )}
                {canTakeOffline(me) && !a.heldBack && releases.some(([, r]) => r!.state === "published" || r!.state === "scheduled") && (
                  <button disabled={busy} onClick={() => void release("offline")} className={btnGhost}>
                    {t.takeOffline}
                  </button>
                )}
                {canRelease(me) && a.heldBack && a.stage === "approved" && (
                  <button disabled={busy} onClick={() => void release("online")} className={btnGhost}>
                    {t.backOnline}
                  </button>
                )}
              </div>
            </Card>
          )}

          <Card className="space-y-3">
            <label id="f-category" className="block font-medium">
              {t.fCategory}
              <select disabled={!open} value={a.category} onChange={(e) => set({ category: e.target.value })} className={`mt-1 font-normal ${inputCls}`}>
                <option value="">{t.choose}</option>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            {!distribution && papersField}
          </Card>

          {distribution && (
            <Card className="space-y-3">
              <p className="font-semibold">{t.desk}</p>
              <div id="f-checks" className="space-y-3">
                <label className="flex items-center gap-2">
                  <input type="checkbox" disabled={!plan} checked={a.proofread && a.factChecked} onChange={(e) => set({ proofread: e.target.checked, factChecked: e.target.checked })} /> {t.checksDone}
                </label>
              </div>
              {papersField}
              <div id="f-channels" className="space-y-2">
                <p className="font-medium">{t.channels}</p>
                <div className="grid gap-2">
                  {([["web", t.onlineBoth], ["print", t.channel.print]] as const).map(([c, label]) => (
                    <label key={c} className="flex items-center gap-2">
                      <input type="checkbox" name={c} disabled={!plan} checked={a.channels.includes(c)} onChange={() => toggle(c)} /> {label}
                    </label>
                  ))}
                </div>
                {/* The edition fills in by itself once a place is ticked; one line, to change if needed */}
                {(online || inPrint) && a.papers.length > 0 && (
                  <div id="f-planned">
                    <EditionPicker rules={rules} planned={a.planned} papers={a.papers} print={inPrint} webOnly={online && !inPrint} lang={lang} disabled={!plan} onDate={(planned) => set({ planned, webDate: inPrint && a.webDate && a.webDate <= today() ? a.webDate : "" })} />
                  </div>
                )}
                {a.planned && online && (
                  <div id="when" className="space-y-1.5 rounded-lg bg-panel px-3 py-2 text-xs">
                    {online && <p>{onlineDate(a) > today() ? t.whenOnline(longDay(onlineDate(a), lang), clock(rules.webTime, lang)) : t.whenNow}</p>}
                    {/* Online with the edition, or right away: never a calendar */}
                    {inPrint && plan && a.planned > today() && (
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.whenWeb}>
                        <Chip on={onlineDate(a) === a.planned} onClick={() => set({ webDate: "" })}>
                          {t.webSame}
                        </Chip>
                        <Chip on={onlineDate(a) <= today()} onClick={() => set({ webDate: today() })}>
                          {t.webNow}
                        </Chip>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Card>
          )}

          <Card className="space-y-3">
            <p className="font-semibold">{t.notes}</p>
            {a.notes.map((n, i) => (
              <div key={i} className="rounded-lg bg-panel px-3 py-2">
                <p className="whitespace-pre-wrap">{n.text}</p>
                <p className="mt-1 text-xs text-secondary">
                  {n.by} · {when(n.at)}
                </p>
              </div>
            ))}
            <textarea
              ref={noteRef}
              rows={3}
              aria-label={returning === "reject" ? t.rejectWhy : returning ? t.returnWhy : t.notePlaceholder}
              placeholder={returning === "reject" ? t.rejectWhy : returning ? t.returnWhy : t.notePlaceholder}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={`${inputCls} ${returning ? "border-warn!" : ""}`}
            />
            {returning === "reject" && <p className="text-xs text-[#7a1f1f]">{t.rejectHint}</p>}
            <button disabled={busy || !note.trim()} onClick={() => void (returning ? move(returning) : comment())} className={btnGhost}>
              {returning ? t.moves[returning] : t.send}
            </button>
          </Card>

          <Card>
            <p className="font-semibold">{t.history}</p>
            <ul className="mt-2 space-y-1 text-xs text-secondary">
              {[...a.history].reverse().map((h, i) => (
                <li key={i}>
                  <span className="text-ink">{t.log[h.move] ?? h.move}</span> · {h.by} · {when(h.at)}
                </li>
              ))}
            </ul>
          </Card>
        </Follow>
      </div>
      {(open || error || confirming || movesFor(me, a).length > 0 || canDiscard(me, a)) && (
        <div className="sticky bottom-3 z-20 mt-4 rounded-xl border border-rule bg-paper px-5 py-3 text-sm shadow-[0_4px_20px_rgba(0,0,0,0.12)]">
          {error && (
            <p role="alert" className="mb-2 text-warn">
              {err(error)}
            </p>
          )}
          {returning && <p className="mb-2 text-xs text-warn">{t.writeReason}</p>}
          {confirming ? (
            <div className="space-y-2">
              <p className="font-semibold">{a.channels.includes("web") ? t.confirmWeb : t.confirmTitle}</p>
              <ul className="list-disc space-y-1 pl-4">
                {a.channels.includes("web") ? (
                  a.papers.map((p) => (
                    <li key={p}>
                      {connected && !connected.includes(p) ? t.willNot(surface(p).name) : t.willWeb(surface(p).name, onlineDate(a) > today() ? t.onDate(day(onlineDate(a)), clock(rules.webTime, lang)) : t.now, a.channels.includes("app"))}
                    </li>
                  ))
                ) : (
                  <li>{t.noWeb}</li>
                )}
                {a.channels.includes("print") && <li>{t.willPrint(day(a.planned))}</li>}
              </ul>
              {own && <p className="text-xs text-warn">{t.ownApproveNote}</p>}
              {approveNotes.length > 0 && (
                <div className="rounded-lg bg-warn-tint px-3 py-2 text-xs text-warn">
                  <p className="font-semibold">{t.approveNotes}</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {approveNotes.map((k) => (
                      <li key={k}>{t.lenNote[k](a.words, k === "short" ? wordTarget(a.papers).min : wordTarget(a.papers).max)}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button disabled={busy} onClick={() => void move("approve")} className={btnPrimary}>
                  {a.channels.includes("web") ? t.goWeb : t.confirmGo}
                </button>
                <button onClick={() => setConfirming(false)} className={btnGhost}>
                  {t.cancel}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {open && (
                <span className="flex min-w-40 items-center gap-2 text-xs text-secondary" title={t.autoNote} role="status">
                  {saving && <Spinner className="size-3" />}
                  {saving ? t.autosaving : dirty ? t.unsaved : `✓ ${savedAt ? t.savedAt(savedAt) : t.saved}`}
                  {dirty && !saving && (
                    <button disabled={busy} onClick={() => void save()} className="font-semibold text-ink underline">
                      {t.save}
                    </button>
                  )}
                </span>
              )}

              {canDiscard(me, a) &&
                (discarding ? (
                  <span className="flex items-center gap-2 rounded-lg border border-warn px-2 py-1">
                    <span className="text-xs">{t.discardSure}</span>
                    <button disabled={busy} onClick={() => void discard()} className={`${btnGhost} border-warn! text-warn`}>
                      {t.discard}
                    </button>
                    <button onClick={() => setDiscarding(false)} className={btnGhost}>
                      {t.cancel}
                    </button>
                  </span>
                ) : (
                  <button onClick={() => setDiscarding(true)} className="px-2 text-xs text-warn underline">
                    {t.discard}
                  </button>
                ))}
              {/* Turning down and sending back sit on the left; the step forward stays alone on the right */}
              {[...movesFor(me, a)].sort((x, y) => RANK[x] - RANK[y]).map((m, k, all) => (
                <span key={m} style={RANK[m] === 9 && (k === 0 || RANK[all[k - 1]] !== 9) ? { marginLeft: "auto" } : undefined} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {/* What is still to fill in, beside the button it holds back: a click goes to the field */}
                  {missing(m, a) && (
                    <button type="button" aria-label={`${t.before(t.moves[m])} ${lacks(missing(m, a)!)}`} onClick={() => show(missing(m, a)!)} className="text-left font-semibold text-warn underline">
                      {lacks(missing(m, a)!)}
                    </button>
                  )}
                  <button disabled={busy} onClick={() => (missing(m, a) ? show(missing(m, a)!) : void move(m))} title={m === "reject" ? t.rejectHint : missing(m, a) ? lacks(missing(m, a)!) : undefined} className={`${m === "reject" ? `${btnGhost} border-[#7a1f1f]! text-[#7a1f1f]` : m === "return" || m === "reopen" || m === "withdraw" || m === "restore" ? btnGhost : btnPrimary} disabled:opacity-40`}>
                    {m === "submit" && a.stage === "returned" ? t.resubmit : m === "approve" && a.channels.includes("web") ? t.goWeb : t.moves[m]}
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** The cross on a photo's corner. */
function CrossButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-ink text-paper shadow hover:bg-warn">
      <svg viewBox="0 0 16 16" className="size-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M3 3l10 10M13 3L3 13" />
      </svg>
    </button>
  );
}

/** The fields a person fills in, apart from the photos: kept when an answer comes back while they type. */
const typed = (x: Article) => ({ title: x.title, summary: x.summary, body: x.body, category: x.category, papers: x.papers, planned: x.planned, webDate: x.webDate ?? "", channels: x.channels, proofread: x.proofread, factChecked: x.factChecked });

/** The photo, at most 3000 px on its long side, as JPEG under 3.5 MB. Small JPEG, PNG and WebP files go as they are. null: not a picture the browser can read. */
async function shrinkPhoto(file: File): Promise<Blob | null> {
  if (file.size <= 3_000_000 && /^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    let out: Blob | null = null;
    // Smaller and lighter until it fits under 3.5 MB: real photos fit at the first try.
    for (const [side, q] of [[3000, 0.88], [3000, 0.75], [2400, 0.75], [1800, 0.7], [1400, 0.65]]) {
      const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
      if (out && out.size <= 3_500_000) break;
    }
    bmp.close();
    return out;
  } catch {
    return /^image\/(jpeg|png|webp)$/.test(file.type) ? file : null;
  }
}

/** Website, app or print ticked or unticked. One date for all of them: `planned`, the edition. `webDate` is only set when a
    printed article goes online another day; taken out of print, the article keeps the day it was going online. */
const withChannels = (a: Article, channels: Channel[]): Partial<Article> => {
  const print = channels.includes("print"), web = channels.includes("web");
  if (print && web) return { channels };
  return { channels, webDate: "", ...(a.channels.includes("print") && !print && web ? { planned: onlineDate(a) } : {}) };
};

/** "Which edition?": the next editions from the publishing rules, by number, then a list of the later ones, and one short line saying where that leads for the article's papers. */
function EditionPicker({ rules, planned, papers, print, webOnly, lang, disabled, onDate }: { rules: Rules; planned: string; papers: PaperId[]; print: boolean; webOnly: boolean; lang: "fr" | "en"; disabled: boolean; onDate: (date: string) => void }) {
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void api<{ issues: Issue[] }>("GET", "/api/print/issues").then((r) => live && !r.error && setIssues(r.issues));
    return () => {
      live = false;
    };
  }, []);
  const fr = lang === "fr";
  const withPaper = papers.filter((p) => printPaper(p)), printed = print ? withPaper : [];
  // Bonjour Ontario alone has no printed paper, so no edition: a day is all it needs
  const noPaper = papers.length > 0 && !withPaper.length;
  /** Any day is possible only when nothing is printed; otherwise only the days a newspaper comes out are offered. */
  const anyDay = webOnly || noPaper;
  const pool: string[] = withPaper.length ? withPaper : ["metropolitain"];
  const coming = (p: string, from: string) => editionFrom(ruleOf(rules, p), from);
  /** The first date on or after this one when at least one of the article's papers comes out. */
  const soonest = (from: string) => soonestEdition(rules, pool, from);
  // Website only: any day will do. An edition created on a day of its own counts too.
  const special = (d: string) => (issues ?? []).some((i) => i.date === d && printed.includes(i.paper as PaperId));
  const chosen = planned && (print && !special(planned) ? soonest(planned) : planned);
  const due = chosen && pool.map((p) => articlesDue(ruleOf(rules, p), chosen)).sort()[0];
  // The next dates, for as long as each of its papers has come out at least once (at least three)
  const days: string[] = [];
  for (let d = soonest(today()); !noPaper && days.length < 6 && (days.length < 3 || pool.some((p) => coming(p, today()) > days.at(-1)!)); d = soonest(shiftDate(d, 1))) days.push(d);
  // No printed paper, so no edition: the coming week, and the weeks after in the list
  if (noPaper) for (let k = 0; k < 7; k++) days.push(shiftDate(today(), k));
  if (chosen && !days.includes(chosen)) days.push(chosen);
  days.sort();
  // The later editions, about six months of them: real dates only, so nobody guesses in a calendar
  const later: string[] = noPaper ? Array.from({ length: 53 }, (_, k) => shiftDate(today(), k + 7)) : [];
  if (!noPaper) {
    const end = shiftDate(today(), 190);
    for (let d = soonest(today()); d <= end; d = soonest(shiftDate(d, 1))) later.push(d);
    for (const i of issues ?? []) if (i.date >= today() && withPaper.includes(i.paper as PaperId) && !later.includes(i.date)) later.push(i.date);
    later.sort();
  }
  const no = (p: string, d: string) => editionName(numberOf(ruleOf(rules, p), d), lang);
  /** What a date is: the edition's number for one newspaper, or which of the article's newspapers come out that day. */
  const about = (d: string) => {
    if (withPaper.length === 1) return no(withPaper[0], d);
    const out = withPaper.filter((p) => isEditionDay(ruleOf(rules, p), d) || (issues ?? []).some((i) => i.paper === p && i.date === d));
    return out.length === withPaper.length && out.length ? (fr ? `les ${out.length} journaux` : `all ${out.length} newspapers`) : out.map((p) => printPaper(p)!.name).join(", ");
  };
  const where = (p: PaperId, date: string) => {
    const own = (issues ?? []).filter((i) => i.paper === p);
    const fits = own.filter((i) => inEditionOf(date, i.date, ruleOf(rules, p), own.map((x) => x.date))).sort((x, y) => x.date.localeCompare(y.date));
    return fits.find((x) => !x.released) ?? fits[0];
  };
  const dateOf = (p: PaperId) => where(p, planned)?.date ?? coming(p, planned);
  // A paper that comes out on another day than the one chosen is said, not hidden
  const name = (p: PaperId) => {
    const extra = [no(p, dateOf(p)), dateOf(p) !== chosen || withPaper.length > 1 ? longDay(dateOf(p), lang) : ""].filter(Boolean).join(" · ");
    return printPaper(p)!.name + (extra ? ` · ${extra}` : "");
  };
  const list = (ps: PaperId[]) => ps.map(name).join(", ");
  const late = planned ? printed.filter((p) => where(p, planned)?.released) : [];
  const none = planned ? printed.filter((p) => !where(p, planned)) : [];
  const ready = printed.filter((p) => !late.includes(p) && !none.includes(p));
  // Too late: the first date after it that is still open for every paper
  let next = "";
  if (late.length && chosen) {
    next = soonest(shiftDate(chosen, 1));
    for (let k = 0; k < 60 && printed.some((p) => where(p, next)?.released); k++) next = soonest(shiftDate(next, 1));
  }
  // Nothing chosen yet: the next edition still open, or today for the website only
  const first = !issues || planned || disabled ? "" : anyDay ? today() : (later.find((d) => !printed.some((p) => where(p, d)?.released) && pool.every((p) => articlesDue(ruleOf(rules, p), d) >= today())) ?? "");
  useEffect(() => {
    if (first) onDate(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per missing date
  }, [first]);
  const what = chosen && !anyDay ? about(chosen) : "";
  if (!open)
    return (
      <div className="space-y-1">
        <p data-edition={chosen || ""}>
          <b>{chosen ? [what, longDay(chosen, lang)].filter(Boolean).join(" · ") : fr ? "Aucune date" : "No date"}</b>
          {!disabled && (
            <button type="button" aria-expanded={false} onClick={() => setOpen(true)} className="ml-2 font-semibold underline">
              {fr ? "Changer" : "Change"}
            </button>
          )}
        </p>
        {issues && late.length > 0 && (
          <p className="text-xs text-warn">
            {list(late)} : {fr ? "trop tard, déjà envoyé à l'imprimeur" : "too late, already sent to the printer"}
            {!disabled && (
              <button type="button" onClick={() => onDate(next)} className="ml-1 font-semibold underline">
                {fr ? `Choisir le ${longDay(next, lang)}` : `Use ${longDay(next, lang)}`}
              </button>
            )}
          </p>
        )}
      </div>
    );
  return (
    <div className="space-y-2">
      <p className="flex items-baseline justify-between gap-2 font-medium">
        {noPaper ? (fr ? "Quel jour ?" : "Which day?") : fr ? "Quelle édition ?" : "Which edition?"}
        <button type="button" aria-expanded onClick={() => setOpen(false)} className="font-semibold underline">
          {fr ? "Terminé" : "Done"}
        </button>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {days.map((d) => {
          const what = about(d), [top, under] = withPaper.length === 1 && what ? [what, longDay(d, lang)] : [longDay(d, lang), what];
          return (
            <button key={d} type="button" data-date={d} disabled={disabled} aria-pressed={d === chosen} onClick={() => onDate(d)} className={`rounded-xl border px-3.5 py-1.5 text-left text-sm disabled:cursor-not-allowed ${d === chosen ? "border-ink bg-ink text-paper" : "border-chip bg-paper text-ink hover:border-secondary disabled:opacity-40"}`}>
              <span className="block font-semibold">{top}</span>
              {under && <span className="block text-xs opacity-80">{under}</span>}
            </button>
          );
        })}
        {!disabled && anyDay && !days.includes(today()) && <Chip on={false} onClick={() => onDate(today())}>{fr ? "Aujourd'hui" : "Today"}</Chip>}
      </div>
      {!disabled && later.some((d) => !days.includes(d)) && (
        <select aria-label={noPaper ? (fr ? "Autres jours" : "More days") : fr ? "Autres éditions" : "More editions"} value="" onChange={(e) => onDate(e.target.value)} className={`font-normal ${inputCls}`}>
          <option value="" disabled>
            {noPaper ? (fr ? "Autres jours…" : "More days…") : fr ? "Autres éditions…" : "More editions…"}
          </option>
          {later.filter((d) => !days.includes(d)).map((d) => (
            <option key={d} value={d}>
              {[about(d), longDay(d, lang)].filter(Boolean).join(" · ")}
            </option>
          ))}
        </select>
      )}
      {!anyDay && !print && !disabled && <p className="text-xs text-secondary">{fr ? "Ce sont les jours où vos journaux paraissent." : "These are the days your newspapers come out."}</p>}
      {webOnly && !noPaper && chosen && !withPaper.some((p) => isEditionDay(ruleOf(rules, p), chosen)) && withPaper.length > 0 && (
        <p className="text-xs text-secondary">
          {fr ? `Aucun journal ne paraît ce jour-là : l'article va en ligne seulement. Prochaine parution : ${longDay(soonest(chosen), lang)}.` : `No newspaper comes out that day: the article only goes online. Next newspaper: ${longDay(soonest(chosen), lang)}.`}
        </p>
      )}
      {print && due && chosen >= today() && (
        <p className={`text-xs ${due < today() ? "text-warn" : "text-secondary"}`}>
          {fr ? "Articles à remettre" : "Articles due"} {longDay(due, lang)}{fr ? ", fin de journée" : ", end of day"}
        </p>
      )}
      {print && papers.length > printed.length && (
        <p className="text-xs text-secondary">
          {papers.filter((p) => !printPaper(p)).map((p) => surface(p).name).join(", ")} : {fr ? "pas de version imprimée" : "has no printed paper"}
        </p>
      )}
      {issues && planned && printed.length > 0 && (
        <div className="space-y-1 text-xs">
          {/* One line per newspaper: its edition, and whether it exists */}
          {ready.map((p) => (
            <p key={p} className="text-good">
              ✓ {name(p)}
            </p>
          ))}
          {none.map((p) => (
            <p key={p} className="text-secondary">
              ○ {name(p)}
            </p>
          ))}
          {none.length > 0 && <p className="text-secondary">{fr ? "○ = édition à créer, dans la page Éditions." : "○ = edition still to create, on the Editions page."}</p>}
          {late.length > 0 && (
            <p className="text-warn">
              ✕ {list(late)} : {fr ? "trop tard, déjà envoyé à l'imprimeur" : "too late, already sent to the printer"}
              {!disabled && (
                <button type="button" onClick={() => onDate(next)} className="ml-1 font-semibold underline">
                  {fr ? `Choisir le ${longDay(next, lang)}` : `Use ${longDay(next, lang)}`}
                </button>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** One text with the editors' changes marked: removed words struck through, added words highlighted. */
function Changes({ parts, className }: { parts: Part[]; className?: string }) {
  return (
    <p className={`whitespace-pre-wrap ${className ?? ""}`}>
      {parts.map((p, k) =>
        p.op === "=" ? (
          <span key={k}>{p.text}</span>
        ) : p.op === "-" ? (
          <del key={k} className="rounded-sm bg-warn-tint text-warn decoration-warn">
            {p.text}
          </del>
        ) : (
          <ins key={k} className="rounded-sm bg-ok-tint text-good no-underline">
            {p.text}
          </ins>
        ),
      )}
    </p>
  );
}
