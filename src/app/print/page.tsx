"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay, perr, pt, today } from "@/components/printUi";
import { btnPrimary, Card, inputCls } from "@/components/ui";
import { PAGE_COUNTS, PLANNERS, PRINT_PAPERS, printPaper, type Issue } from "@/lib/print";
import { api } from "@/lib/store";

type Waiting = { id: string; title: string; author: string; planned: string; paper: string; issueDate: string };

/** The next Thursday on or after today: the papers come out on Thursdays. */
function nextThursday() {
  const d = new Date(today() + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}

export default function Issues() {
  const { me, lang } = useNews();
  const t = pt(lang);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [error, setError] = useState("");
  const [f, setF] = useState({ paper: PRINT_PAPERS[0].id as string, date: nextThursday(), pages: PRINT_PAPERS[0].pages });
  const [busy, setBusy] = useState(false);
  const canPlan = PLANNERS.includes(me.role);

  const load = useCallback(async () => {
    const r = await api<{ issues: Issue[]; waiting: Waiting[] }>("GET", "/api/print/issues");
    if (r.error) setError(r.error);
    else {
      setIssues(r.issues);
      setWaiting(r.waiting ?? []);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // One click: the issue that takes this article (its paper, the Thursday of its publication date), then straight to it.
  async function createFor(w: Waiting) {
    setBusy(true);
    const r = await api<{ id: string }>("POST", "/api/print/issues", { paper: w.paper, date: w.issueDate, pages: printPaper(w.paper)!.pages });
    setBusy(false);
    if (r.error && r.error !== "issueExists") return setError(r.error);
    window.location.assign(`/print/${w.paper}-${w.issueDate}`);
  }

  // Every issue the waiting articles need, in one go (an article for three papers needs three issues).
  async function createAll() {
    setBusy(true);
    const need = [...new Map(waiting.map((w) => [`${w.paper}-${w.issueDate}`, w])).values()];
    for (const w of need) {
      const r = await api<{ id: string }>("POST", "/api/print/issues", { paper: w.paper, date: w.issueDate, pages: printPaper(w.paper)!.pages });
      if (r.error && r.error !== "issueExists") {
        setBusy(false);
        return setError(r.error);
      }
    }
    setBusy(false);
    await load();
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ id: string }>("POST", "/api/print/issues", f);
    setBusy(false);
    setError(r.error ?? "");
    if (!r.error) window.location.assign(`/print/${r.id}`);
  }

  const now = today();
  const groups = issues && [
    { label: t.upcoming, list: issues.filter((i) => i.date >= now).reverse() },
    { label: t.past, list: issues.filter((i) => i.date < now) },
  ];

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl">{t.issues}</h1>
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
            {waiting.length > 1 && (
              <button onClick={() => void createAll()} disabled={busy} className={btnPrimary}>
                {t.waitingAll(new Set(waiting.map((w) => `${w.paper}-${w.issueDate}`)).size)}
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
                <button onClick={() => void createFor(w)} disabled={busy} className={btnPrimary}>
                  {t.waitingCreate(printPaper(w.paper)!.name, longDay(w.issueDate, lang))}
                </button>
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
              <select className={inputCls} value={f.paper} onChange={(e) => setF({ ...f, paper: e.target.value, pages: printPaper(e.target.value)!.pages })}>
                {PRINT_PAPERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              {t.date}
              <input type="date" className={inputCls} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required />
            </label>
            <label className="grid gap-1">
              {t.pages}
              <select className={inputCls} value={f.pages} onChange={(e) => setF({ ...f, pages: Number(e.target.value) })}>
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
