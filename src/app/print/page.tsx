"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { EditionDetails } from "@/components/EditionDetails";
import { useNews } from "@/components/Newsroom";
import { longDay, perr, pt, today } from "@/components/printUi";
import { btnGhost, btnPrimary, Card, inputCls } from "@/components/ui";
import { PAGE_COUNTS, PLANNERS, PRINT_PAPERS, printPaper, type Issue, type PagesDone } from "@/lib/print";
import { editionName, editionsFrom, inEditionOf, numberOf, ruleOf, DEFAULT_RULES } from "@/lib/rules";
import { useRules } from "@/lib/useRules";
import { api } from "@/lib/store";

type Waiting = { id: string; title: string; author: string; planned: string; paper: string; issueDate: string; exists: boolean; into: { id: string; date: string } | null };

type Contents = Record<string, { no: number | null; pages: PagesDone | null; noFile: number; articles: { title: string; ready: boolean }[]; ads: string[] }>;
/** Titles shown per edition in the list; the rest are counted. */
const TITLES = 4;

export default function Issues() {
  const { me, lang } = useNews();
  const t = pt(lang);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [contents, setContents] = useState<Contents>({});
  const [error, setError] = useState("");
  const [made, setMade] = useState(0);
  const rules = useRules() ?? DEFAULT_RULES;
  // Date and pages: empty until chosen by hand, then the paper's next free date and its usual pages (publishing rules)
  const [f, setF] = useState({ paper: PRINT_PAPERS[0].id as string, date: "", pages: 0 });
  const [otherDay, setOtherDay] = useState(false);
  const [busy, setBusy] = useState(false);
  const canPlan = PLANNERS.includes(me.role);

  /** The edition open in the list, kept in the address so that coming back from its pages finds it open. */
  const [open, setOpen] = useState("");
  const show = (id: string, scroll = false) => {
    setOpen(id);
    window.history.replaceState(null, "", id ? `/print?open=${encodeURIComponent(id)}` : "/print");
    if (scroll) setTimeout(() => document.getElementById(`edition-${id}`)?.scrollIntoView({ block: "start" }), 100);
  };

  const load = useCallback(async () => {
    const r = await api<{ issues: Issue[]; waiting: Waiting[]; contents: Contents }>("GET", "/api/print/issues");
    if (r.error) setError(r.error);
    else {
      setIssues(r.issues);
      setWaiting(r.waiting ?? []);
      setContents(r.contents ?? {});
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load().then(() => {
      const id = new URLSearchParams(window.location.search).get("open");
      if (id) show(id, true);
    });
    // Back from the page editor, the browser may show this page as it was: read it again
    const again = (e: PageTransitionEvent) => e.persisted && void load();
    window.addEventListener("pageshow", again);
    return () => window.removeEventListener("pageshow", again);
  }, [load]);

  const putIn = (w: Waiting, issue: string) => api("POST", `/api/print/issues/${encodeURIComponent(issue)}/articles`, { article: w.id, add: true });

  /** Creates the edition for this article (its paper, the date its rules give) with the article in it.
      Returns an error code, or "". An article dated outside that edition's week is added by name. */
  async function createWith(w: Waiting) {
    const r = await api<{ id: string }>("POST", "/api/print/issues", { paper: w.paper, date: w.issueDate });
    if (r.error && r.error !== "issueExists") return r.error;
    if (inEditionOf(w.planned, w.issueDate, ruleOf(rules, w.paper), (issues ?? []).filter((i) => i.paper === w.paper).map((i) => i.date))) return "";
    return (await putIn(w, `${w.paper}-${w.issueDate}`)).error ?? "";
  }

  // One click: the edition with all its waiting articles, then straight to it.
  async function createFor(list: Waiting[]) {
    setBusy(true);
    for (const w of list) {
      const e = await createWith(w);
      if (e) {
        setBusy(false);
        setError(e);
        return void load();
      }
    }
    setBusy(false);
    await load();
    show(`${list[0].paper}-${list[0].issueDate}`, true);
  }

  async function addTo(w: Waiting, issue: string) {
    setBusy(true);
    const r = await putIn(w, issue);
    setBusy(false);
    if (r.error) return setError(r.error);
    await load();
    show(issue, true);
  }

  // Every issue the waiting articles need, in one go (an article for three papers needs three issues).
  async function createAll() {
    setBusy(true);
    setError("");
    const n = editions.length;
    for (const w of toCreate) {
      const e = await createWith(w);
      if (e) {
        setBusy(false);
        setError(e);
        return void load();
      }
    }
    setBusy(false);
    setMade(n);
    await load();
  }

  const rule = ruleOf(rules, f.paper);
  const taken = (d: string) => (issues ?? []).some((i) => i.paper === f.paper && i.date === d);
  const dates = editionsFrom(rule, today(), 26);
  /** "Edition 3 · Thu, Dec 31, 2026" */
  const label = (paper: string, d: string) => [editionName(numberOf(ruleOf(rules, paper), d), lang), longDay(d, lang)].filter(Boolean).join(" · ");
  const date = f.date || (otherDay ? "" : (dates.find((d) => !taken(d)) ?? ""));
  const pages = f.pages || rule.pages;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ id: string }>("POST", "/api/print/issues", { paper: f.paper, date, pages });
    setBusy(false);
    setError(r.error ?? "");
    if (r.error) return;
    setF({ ...f, date: "", pages: 0 });
    setOtherDay(false);
    await load();
    show(r.id, true);
  }

  const now = today();
  const toCreate = waiting.filter((w) => !w.exists);
  // One line per edition to create, with all its articles, not one per article
  const editions = [...new Set(toCreate.map((w) => `${w.paper}-${w.issueDate}`))].map((k) => toCreate.filter((w) => `${w.paper}-${w.issueDate}` === k));
  const groups = issues && [
    { label: t.upcoming, list: issues.filter((i) => i.date >= now).sort((a, b) => a.date.localeCompare(b.date) || a.paper.localeCompare(b.paper)) },
    { label: t.past, list: issues.filter((i) => i.date < now) },
  ];

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">{t.issues}</h1>
          <p className="mt-1 text-sm text-secondary">{t.listHint}</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="mb-3 text-sm text-warn">
          {perr(lang, error)}
        </p>
      )}
      {made > 0 && (
        <p role="status" className="mb-4 rounded-xl bg-ok-tint px-4 py-3 text-sm">
          {t.created(made)}
        </p>
      )}
      {canPlan && waiting.length > 0 && (
        <Card className="mb-5 border-l-4 border-l-brand">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">
              {t.waitingTitle} · {new Set(waiting.map((w) => w.id)).size}
            </h2>
            {editions.length > 1 && (
              <button onClick={() => void createAll()} disabled={busy} className={btnPrimary}>
                {t.waitingAll(editions.length)}
              </button>
            )}
          </div>
          <p className="mt-1 text-sm text-secondary">{t.waitingHint}</p>
          <ul className="mt-3 divide-y divide-rule text-sm">
            {editions.map((list) => (
              <li key={list[0].paper + list[0].issueDate} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">
                    {printPaper(list[0].paper)?.name} · {label(list[0].paper, list[0].issueDate)}
                  </p>
                  <ul className="mt-1 space-y-1">
                    {list.map((w) => (
                      <li key={w.id} className="flex flex-wrap items-center gap-x-3">
                        <Link href={`/newsroom/${w.id}`} className="hover:underline">
                          {w.title || "—"}
                        </Link>
                        {w.into && (
                          <button onClick={() => void addTo(w, w.into!.id)} disabled={busy} className="text-xs underline">
                            {t.waitingInto(label(w.paper, w.into.date))}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
                <button onClick={() => void createFor(list)} disabled={busy} className={editions.length > 1 ? btnGhost : btnPrimary}>
                  {t.createThis}
                </button>
              </li>
            ))}
            {waiting.filter((w) => w.exists).map((w) => (
              <li key={w.id + w.paper} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span>
                  <Link href={`/newsroom/${w.id}`} className="font-semibold hover:underline">
                    {w.title || "—"}
                  </Link>
                  <span className="text-secondary">
                    {" "}
                    · {w.author} · {printPaper(w.paper)?.name}
                  </span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {w.into && (
                    <button onClick={() => void addTo(w, w.into!.id)} disabled={busy} className={btnPrimary}>
                      {t.waitingInto(label(w.paper, w.into.date))}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {canPlan && (
        <Card className="mb-5">
          <form onSubmit={create} className="flex flex-wrap items-end gap-3 text-sm">
            <h2 className="w-full font-semibold">{t.newIssue}</h2>
            <label className="grid gap-1">
              {t.paper}
              <select className={inputCls} value={f.paper} onChange={(e) => (setOtherDay(false), setF({ paper: e.target.value, date: "", pages: 0 }))}>
                {PRINT_PAPERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              {t.date}
              {otherDay ? (
                <input type="date" className={inputCls} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required />
              ) : (
                <select className={inputCls} value={date} onChange={(e) => (e.target.value === "other" ? (setOtherDay(true), setF({ ...f, date: "" })) : setF({ ...f, date: e.target.value }))} required>
                  {dates.map((d) => (
                    <option key={d} value={d} disabled={taken(d)}>
                      {label(f.paper, d)}
                      {taken(d) ? ` · ${t.already}` : ""}
                    </option>
                  ))}
                  <option value="other">{t.otherDay}</option>
                </select>
              )}
            </label>
            <label className="grid gap-1">
              {t.pages}
              <select className={inputCls} value={pages} onChange={(e) => setF({ ...f, pages: Number(e.target.value) })}>
                {PAGE_COUNTS.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <button className={btnPrimary} disabled={busy}>
              {t.create}
            </button>
          </form>
        </Card>
      )}
      {issues && !issues.length && <p className="text-secondary">{canPlan ? t.noIssues : t.noIssuesView}</p>}
      {groups?.map(
        (g) =>
          g.list.length > 0 && (
            <section key={g.label} className="mb-6">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-secondary">{g.label}</h2>
              <Card>
                <ul className="divide-y divide-rule text-sm">
                  {g.list.map((i, k) => {
                    const same = g.list.filter((x) => x.date === i.date), c = contents[i.id];
                    return (
                      <Fragment key={i.id}>
                        {g.list[k - 1]?.date !== i.date && (
                          <li className={`pb-2 ${k ? "pt-6" : "pt-1"}`}>
                            <span className="text-base font-semibold">{longDay(i.date, lang)}</span>
                            <span className="ml-3 text-secondary">{t.papersOut(same.length, same.filter((x) => x.released).length)}</span>
                            {same.length > 1 && i.date >= now && <span className="block text-xs text-secondary">{t.eachPaper}</span>}
                          </li>
                        )}
                        <li id={`edition-${i.id}`} className="scroll-mt-4">
                          <button type="button" aria-expanded={open === i.id} onClick={() => show(open === i.id ? "" : i.id)} className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 py-3 text-left hover:bg-panel">
                            <span className="w-56 font-semibold">{[printPaper(i.paper)?.name, editionName(c?.no, lang)].filter(Boolean).join(" · ")}</span>
                            <span className="text-secondary">
                              {c?.pages ? t.pagesAt(c.pages.approved, c.pages.pages) : `${i.pages} ${t.pages.toLowerCase()}`} · {t.printerDeadline} {longDay(i.printerDeadline, lang)}
                            </span>
                            {i.released ? <span className="rounded-full bg-ok-tint px-2.5 py-0.5 text-xs font-semibold text-good">{t.sent}</span> : c?.pages && <span className="rounded-full bg-panel px-2.5 py-0.5 text-xs font-semibold">{t.nextStep}{lang === "fr" ? " : " : ": "}{t.steps[stepOf(c)]}</span>}
                            <span className="ml-auto text-xs font-semibold underline">{open === i.id ? t.closeIt : t.openIt}</span>
                            {open !== i.id && <Holds c={c} t={t} />}
                          </button>
                          {open === i.id && <EditionDetails id={i.id} onChange={() => void load()} />}
                        </li>
                      </Fragment>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ),
      )}
    </>
  );
}

/** The first thing still to do on an edition, in the order of its checklist. */
const stepOf = (c: Contents[string]) =>
  !c.articles.length ? "articles" : c.articles.some((a) => !a.ready) ? "approve" : c.noFile ? "files" : !c.pages?.saved || c.pages.approved < c.pages.pages ? "pages" : "send";

/** What an edition holds: how many articles and ads, then their names. */
function Holds({ c, t }: { c?: Contents[string]; t: ReturnType<typeof pt> }) {
  if (!c) return null;
  if (!c.articles.length && !c.ads.length) return <span className="w-full text-secondary">{t.emptyEdition}</span>;
  return (
    <span className="w-full">
      <b>{t.counts(c.articles.length, c.ads.length)}</b>
      {c.articles.slice(0, TITLES).map((a, k) => (
        <span key={k} className="block">
          {a.title || t.untitled}
          {!a.ready && <span className="text-[#6a4d00]"> ({t.notReady})</span>}
        </span>
      ))}
      {c.articles.length > TITLES && <span className="block text-secondary">{t.moreItems(c.articles.length - TITLES)}</span>}
      {c.ads.length > 0 && (
        <span className="block text-secondary">
          {t.ads}: {c.ads.slice(0, TITLES).join(", ")}
          {c.ads.length > TITLES && ` ${t.moreItems(c.ads.length - TITLES)}`}
          {c.noFile > 0 && <span className="text-[#6a4d00]"> ({t.filesMissing(c.noFile)})</span>}
        </span>
      )}
    </span>
  );
}
