"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay, perr, pt, today } from "@/components/printUi";
import { btnGhost, btnPrimary, Card, inputCls } from "@/components/ui";
import { PAGE_COUNTS, PLANNERS, PRINT_PAPERS, printPaper, type Issue } from "@/lib/print";
import { editionsFrom, inEditionOf, ruleOf, DEFAULT_RULES } from "@/lib/rules";
import { useRules } from "@/lib/useRules";
import { api } from "@/lib/store";

type Waiting = { id: string; title: string; author: string; planned: string; paper: string; issueDate: string; exists: boolean; into: { id: string; date: string } | null };

type Contents = Record<string, { articles: { title: string; ready: boolean }[]; ads: string[] }>;
/** Titles shown per edition in the list; the rest are counted. */
const TITLES = 4;

export default function Issues() {
  const { me, lang } = useNews();
  const t = pt(lang);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [contents, setContents] = useState<Contents>({});
  const [error, setError] = useState("");
  const rules = useRules() ?? DEFAULT_RULES;
  // Date and pages: empty until chosen by hand, then the paper's next free date and its usual pages (publishing rules)
  const [f, setF] = useState({ paper: PRINT_PAPERS[0].id as string, date: "", pages: 0 });
  const [otherDay, setOtherDay] = useState(false);
  const [busy, setBusy] = useState(false);
  const canPlan = PLANNERS.includes(me.role);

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
    void load();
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

  // One click, then straight to the edition.
  async function createFor(w: Waiting) {
    setBusy(true);
    const e = await createWith(w);
    setBusy(false);
    if (e) return setError(e);
    window.location.assign(`/print/${w.paper}-${w.issueDate}`);
  }

  async function addTo(w: Waiting, issue: string) {
    setBusy(true);
    const r = await putIn(w, issue);
    setBusy(false);
    if (r.error) return setError(r.error);
    window.location.assign(`/print/${issue}`);
  }

  // Every issue the waiting articles need, in one go (an article for three papers needs three issues).
  async function createAll() {
    setBusy(true);
    for (const w of toCreate) {
      const e = await createWith(w);
      if (e) {
        setBusy(false);
        return setError(e);
      }
    }
    setBusy(false);
    await load();
  }

  const rule = ruleOf(rules, f.paper);
  const taken = (d: string) => (issues ?? []).some((i) => i.paper === f.paper && i.date === d);
  const dates = editionsFrom(rule, today(), 12);
  const date = f.date || (otherDay ? "" : (dates.find((d) => !taken(d)) ?? ""));
  const pages = f.pages || rule.pages;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ id: string }>("POST", "/api/print/issues", { paper: f.paper, date, pages });
    setBusy(false);
    setError(r.error ?? "");
    if (!r.error) window.location.assign(`/print/${r.id}`);
  }

  const now = today();
  const toCreate = waiting.filter((w) => !w.exists);
  const groups = issues && [
    { label: t.upcoming, list: issues.filter((i) => i.date >= now).reverse() },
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
      {canPlan && waiting.length > 0 && (
        <Card className="mb-5 border-l-4 border-l-brand">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">
              {t.waitingTitle} · {waiting.length}
            </h2>
            {toCreate.length > 1 && (
              <button onClick={() => void createAll()} disabled={busy} className={btnPrimary}>
                {t.waitingAll(new Set(toCreate.map((w) => `${w.paper}-${w.issueDate}`)).size)}
              </button>
            )}
          </div>
          <p className="mt-1 text-sm text-secondary">{t.waitingHint}</p>
          <ul className="mt-3 divide-y divide-rule text-sm">
            {waiting.map((w) => (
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
                    <button onClick={() => void addTo(w, w.into!.id)} disabled={busy} className={w.exists ? btnPrimary : btnGhost}>
                      {t.waitingInto(longDay(w.into.date, lang))}
                    </button>
                  )}
                  {!w.exists && (
                    <button onClick={() => void createFor(w)} disabled={busy} className={btnPrimary}>
                      {t.waitingCreate(printPaper(w.paper)!.name, longDay(w.issueDate, lang))}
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
                      {longDay(d, lang)}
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
                  {g.list.map((i) => (
                    <li key={i.id}>
                      <Link href={`/print/${i.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3 hover:bg-panel">
                        <span className="w-44 font-semibold">{printPaper(i.paper)?.name}</span>
                        <span className="w-48">{longDay(i.date, lang)}</span>
                        <span className="text-secondary">
                          {i.pages} {t.pages.toLowerCase()} · {t.adDeadline} {longDay(i.adDeadline, lang)}
                        </span>
                        {i.released && <span className="rounded-full bg-ok-tint px-2.5 py-0.5 text-xs font-semibold text-good">{t.sent}</span>}
                        <Holds c={contents[i.id]} t={t} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ),
      )}
    </>
  );
}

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
        </span>
      )}
    </span>
  );
}
