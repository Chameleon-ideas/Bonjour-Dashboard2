"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StageTag, useNews } from "@/components/Newsroom";
import { Card, Chip } from "@/components/ui";
import { addDays, surface, SURFACES, todayIso } from "@/lib/data";
import { DICTS, fmtDate } from "@/lib/i18n";
import { onlineDate } from "@/lib/newsroom";
import type { ArticleRow } from "@/lib/newsroom";
import { api } from "@/lib/store";
import { clock, DEFAULT_RULES } from "@/lib/rules";
import { useRules } from "@/lib/useRules";

// What goes out when: pending, scheduled (by day), published, and what needs attention. For the desk.

const TAG: Record<string, string> = {
  published: "bg-ok-tint text-good",
  scheduled: "bg-[#e6eef8] text-[#0A3268]",
  notConnected: "bg-panel text-secondary",
  offline: "bg-warn-tint text-warn",
  error: "bg-warn-tint text-warn",
};

export default function Schedule() {
  const { t, lang, err } = useNews();
  const [rows, setRows] = useState<ArticleRow[] | null>(null);
  const [error, setError] = useState("");
  const rules = useRules() ?? DEFAULT_RULES;
  const [paper, setPaper] = useState("");
  const [channel, setChannel] = useState<"" | "web" | "print">("");

  useEffect(() => {
    void api<{ articles: ArticleRow[] }>("GET", "/api/newsroom/articles").then((r) => (r.error ? setError(r.error) : setRows(r.articles)));
  }, []);

  if (error) return <p role="alert" className="py-10 text-center text-warn">{err(error)}</p>;
  if (!rows) return <p className="py-10 text-center text-secondary">{t.loading}</p>;

  const today = todayIso();
  const day = (d: string) => (d === today ? t.today : d === addDays(today, 1) ? t.tomorrow : fmtDate(d, DICTS[lang], true));
  const ago = (iso: string) => {
    const n = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
    return lang === "fr" ? (n <= 0 ? "aujourd'hui" : `${n} j`) : n <= 0 ? "today" : `${n} d`;
  };
  const pool = rows.filter((a) => (!paper || a.papers.includes(paper as never)) && (!channel || a.stage !== "approved" || a.channels.includes(channel)));
  const states = (a: ArticleRow) => a.papers.map((p) => a.releases?.[p]?.state).filter(Boolean) as string[];

  const approved = pool.filter((a) => a.stage === "approved");
  const attention = approved.filter((a) => a.heldBack || states(a).some((s) => s === "error" || s === "offline"));
  const rest = approved.filter((a) => !attention.includes(a));
  const scheduled = rest.filter((a) => onlineDate(a) > today || states(a).includes("scheduled")).sort((a, b) => onlineDate(a).localeCompare(onlineDate(b)));
  const published = rest.filter((a) => !scheduled.includes(a)).sort((a, b) => onlineDate(b).localeCompare(onlineDate(a))).slice(0, 40);
  const pending = pool
    .filter((a) => a.stage === "submitted")
    .sort((a, b) => (a.planned || "9999").localeCompare(b.planned || "9999") || a.updatedAt.localeCompare(b.updatedAt));
  const days = [...new Set(scheduled.map(onlineDate))];

  const row = (a: ArticleRow, extra?: React.ReactNode) => (
    <li key={a.id}>
      <Link href={`/newsroom/${a.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3 hover:bg-panel/60">
        <span className="min-w-0 flex-1 basis-72">
          <span className="block font-semibold">{a.title || t.untitled}</span>
          <span className="text-[13px] text-secondary">
            {a.authorName}
            {a.category ? ` · ${a.category}` : ""}
            {extra}
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5 text-[12px]">
          {a.stage === "approved" && !a.channels.includes("web") ? (
            <span className="rounded-full bg-panel px-2 py-0.5 text-secondary">{t.printOnly}</span>
          ) : (
            a.papers.map((p) => {
              const st = a.stage === "approved" ? (a.releases?.[p]?.state ?? "notConnected") : "";
              return (
                <span key={p} className={`rounded-full px-2 py-0.5 ${st ? TAG[st] : "bg-panel text-secondary"}`}>
                  {surface(p).name}
                  {st && ` · ${t.release[st]}`}
                </span>
              );
            })
          )}
          {a.stage === "approved" && a.channels.includes("print") && a.channels.includes("web") && <span className="rounded-full bg-[#fff4d6] px-2 py-0.5 text-[#6a4d00]">{t.channel.print}</span>}
        </span>
        {a.stage !== "approved" && <StageTag stage={a.stage} />}
      </Link>
    </li>
  );
  const section = (title: string, hint: string, count: number, body: React.ReactNode) => (
    <section className="mb-6">
      <h2 className="font-semibold">
        {title} <span className="text-secondary">({count})</span>
      </h2>
      <p className="mb-2 text-sm text-secondary">{hint}</p>
      <Card>{count ? body : <p className="py-4 text-center text-sm text-secondary">{t.sEmpty}</p>}</Card>
    </section>
  );

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-display text-3xl">{t.schedule}</h1>
        <Chip on={!channel} onClick={() => setChannel("")}>
          {t.all}
        </Chip>
        <Chip on={channel === "web"} onClick={() => setChannel("web")}>
          {t.channel.web}
        </Chip>
        <Chip on={channel === "print"} onClick={() => setChannel("print")}>
          {t.channel.print}
        </Chip>
        <select aria-label={t.fPapers} value={paper} onChange={(e) => setPaper(e.target.value)} className="rounded-lg border border-chip bg-paper px-3 py-2 text-sm">
          <option value="">{t.allPapers}</option>
          {SURFACES.filter((s) => s.kind === "web").map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {attention.length > 0 && section(t.sAttention, t.sAttentionHint, attention.length, <ul className="divide-y divide-rule">{attention.map((a) => row(a))}</ul>)}
      {section(
        t.sScheduled,
        t.sScheduledHint(clock(rules.webTime, lang)),
        scheduled.length,
        days.map((d) => (
          <div key={d} className="border-b border-rule py-2 last:border-0">
            <h3 className="pt-1 text-sm font-semibold uppercase tracking-wide text-secondary">{d ? day(d) : t.noDate}</h3>
            <ul className="divide-y divide-rule">{scheduled.filter((a) => onlineDate(a) === d).map((a) => row(a))}</ul>
          </div>
        )),
      )}
      {section(
        t.sPending,
        t.sPendingHint,
        pending.length,
        <ul className="divide-y divide-rule">{pending.map((a) => row(a, <> · {a.planned ? day(a.planned) : t.noDate} · {t.waiting(ago(a.updatedAt))}</>))}</ul>,
      )}
      {section(t.sPublished, t.sPublishedHint, published.length, <ul className="divide-y divide-rule">{published.map((a) => row(a, onlineDate(a) ? <> · {day(onlineDate(a))}</> : null))}</ul>)}
    </>
  );
}
