"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StageTag, useNews } from "@/components/Newsroom";
import { btnPrimary, Card, Chip, inputCls } from "@/components/ui";
import { addDays, mondayOf, surface, SURFACES, todayIso } from "@/lib/data";
import { DICTS, fmtDate } from "@/lib/i18n";
import { FORWARD, movesFor, STAGES, type ArticleRow, type Stage } from "@/lib/newsroom";
import { api } from "@/lib/store";

export default function Articles() {
  const { me, t, lang, err } = useNews();
  const router = useRouter();
  const [rows, setRows] = useState<ArticleRow[] | null>(null);
  const [error, setError] = useState("");
  const [stage, setStage] = useState<Stage | "all">("all");
  const [paper, setPaper] = useState("");
  const [week, setWeek] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    void api<{ articles: ArticleRow[] }>("GET", "/api/newsroom/articles").then((r) => (r.error ? setError(r.error) : setRows(r.articles)));
  }, []);

  async function create() {
    const r = await api<{ id: string }>("POST", "/api/newsroom/articles");
    if (r.error) setError(r.error);
    else router.push(`/newsroom/${r.id}`);
  }

  if (error) return <p role="alert" className="py-10 text-center text-warn">{err(error)}</p>;
  if (!rows) return <p className="py-10 text-center text-secondary">{t.loading}</p>;

  const from = mondayOf(todayIso());
  const until = addDays(from, 6);
  // "This week": planned this week, or still in progress with no date yet (writers never set one)
  const thisWeek = (a: ArticleRow) => (a.planned ? a.planned >= from && a.planned <= until : a.stage !== "approved" && a.stage !== "rejected");
  const words = q.trim().toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/\s+/).filter(Boolean);
  const hay = (a: ArticleRow) => [a.title, a.summary, a.authorName, a.category].join(" ").toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const pool = rows.filter((a) => (!paper || a.papers.includes(paper as never)) && (!week || thisWeek(a)) && (!words.length || words.every((w) => hay(a).includes(w))));
  const shown = pool.filter((a) => stage === "all" || a.stage === stage);
  const toFix = rows.filter((a) => a.authorId === me.id && a.stage === "returned");
  // The desk's next moves, oldest first: what has waited longest comes first.
  const waiting = FORWARD.map((m) => ({ m, list: rows.filter((a) => movesFor(me, a).includes(m)).sort((x, y) => x.updatedAt.localeCompare(y.updatedAt)) })).filter((g) => g.list.length);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl">{t.articles}</h1>
        {me.role !== "owner" && (
          <button onClick={() => void create()} className={btnPrimary}>
            + {t.newArticle}
          </button>
        )}
      </div>
      {toFix.length > 0 && (
        <section className="mb-5 rounded-xl border border-warn bg-warn-tint px-4 py-3">
          <h2 className="font-semibold text-warn">
            {t.yourTurn} · {toFix.length}
          </h2>
          <ul className="mt-2 space-y-2">
            {toFix.map((a) => (
              <li key={a.id}>
                <Link href={`/newsroom/${a.id}`} className="block rounded-lg bg-paper px-3 py-2 hover:underline">
                  <span className="font-semibold">{a.title || t.untitled}</span>
                  {a.lastReturn && (
                    <span className="mt-0.5 line-clamp-2 block text-[13px] text-secondary">
                      {a.lastReturn.by}: {a.lastReturn.text}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {waiting.length > 0 && (
        <section className="mb-5 rounded-xl border border-rule bg-paper px-4 py-3">
          <h2 className="font-semibold">
            {t.waitingYou} · {waiting.reduce((n, g) => n + g.list.length, 0)}
          </h2>
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            {waiting.map((g) => (
              <div key={g.m}>
                <p className="text-xs uppercase tracking-[0.06em] text-secondary">
                  {t.todo[g.m]} · {g.list.length}
                </p>
                <ul className="mt-1 space-y-1 text-sm">
                  {g.list.map((a) => (
                    <li key={a.id}>
                      <Link href={`/newsroom/${a.id}`} className="hover:underline">
                        {a.title || t.untitled}
                      </Link>
                      <span className="text-[13px] text-secondary">
                        {" "}
                        · {a.authorName}
                        {a.planned ? ` · ${fmtDate(a.planned, DICTS[lang], true)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} className={`mb-3 ${inputCls}`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select aria-label={t.status_} value={stage} onChange={(e) => setStage(e.target.value as Stage | "all")} className={`${inputCls} w-auto! sm:hidden`}>
          <option value="all">
            {t.all} {pool.length}
          </option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {t.stages[s]} {pool.filter((a) => a.stage === s).length}
            </option>
          ))}
        </select>
        <span className="hidden flex-wrap items-center gap-2 sm:flex">
        <Chip on={stage === "all"} onClick={() => setStage("all")}>
          {t.all} {pool.length}
        </Chip>
        {STAGES.map((s) => (
          <Chip key={s} on={stage === s} onClick={() => setStage(s)}>
            {t.stages[s]} {pool.filter((a) => a.stage === s).length}
          </Chip>
        ))}
        </span>
        <span className="ml-auto flex items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={week} onChange={(e) => setWeek(e.target.checked)} /> {t.week}
          </label>
          <select aria-label={t.fPapers} value={paper} onChange={(e) => setPaper(e.target.value)} className={`${inputCls} w-auto!`}>
            <option value="">{t.allPapers}</option>
            {SURFACES.filter((s) => s.kind === "web").map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </span>
      </div>
      <Card>
        {!shown.length && <p className="py-8 text-center text-secondary">{t.none}</p>}
        <ul className="divide-y divide-rule">
          {shown.map((a) => (
            <li key={a.id}>
              <Link href={`/newsroom/${a.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3.5 hover:bg-panel/60">
                <span className="min-w-0 flex-1 basis-72">
                  <span className="block font-semibold">{a.title || t.untitled}</span>
                  <span className="text-[13px] text-secondary">
                    {a.authorName} · {a.words} {t.words}
                    {a.media.length ? ` · ${a.media.length} ${t.photos}` : ""}
                    {a.category ? ` · ${a.category}` : ""}
                  </span>
                  {a.authorId === me.id && <span className={`block text-[13px] ${a.stage === "returned" ? "text-warn" : "text-ink"}`}>{t.status[a.stage]}</span>}
                </span>
                <span className="text-[13px] text-secondary">{a.papers.map((p) => surface(p).name).join(", ")}</span>
                {a.planned && <span className="tabular text-[13px]">{fmtDate(a.planned, DICTS[lang], true)}</span>}
                <StageTag stage={a.stage} />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
