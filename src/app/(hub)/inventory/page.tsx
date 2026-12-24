"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { addDays, advertiserName, bookedAll, slotName, SURFACES, upcomingWeeks } from "@/lib/data";
import { adArea, pageArea, PRINT_PAPERS, type AdPosition, type Issue, type PrintAd } from "@/lib/print";
import { DEFAULT_RULES, editionFrom, ruleOf } from "@/lib/rules";
import { useRules } from "@/lib/useRules";
import { fmtDate } from "@/lib/i18n";
import { api, useHub } from "@/lib/store";
import { Card, PageTitle, useData, SubTabs } from "@/components/ui";

export default function Inventory() {
  const { t, lang, scope } = useHub();
  const { today, slots, campaigns, advertisers } = useData();
  const surfaces = SURFACES.filter((s) => scope === "all" || s.id === scope);
  const weeks = upcomingWeeks(today);

  return (
    <>
      <PageTitle kicker={t.inventory.kicker} title={t.inventory.title} filter />
      <SubTabs current="/inventory" items={[{ href: "/inventory", label: t.nav.calendar }, { href: "/placements", label: t.nav.slots }]} />
      <p className="-mt-2 mb-4 text-sm text-secondary">
        {t.overview.figuresNote}{" "}
        <a href="/#inventory" className="font-medium text-ink underline">
          {t.overview.figuresLink} →
        </a>
      </p>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">{t.inventory.calendar}</h2>
        <div className="flex gap-4 text-sm text-secondary">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm bg-brand" /> {t.inventory.legendBooked}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm border border-good bg-ok-tint" /> {t.inventory.legendOpen}
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {surfaces.map((s) => (
          <Card key={s.id}>
            <h3 className="flex items-center gap-2 font-semibold">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.accent }} />
              {s.name}
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[760px] table-fixed text-left text-xs">
                <thead>
                  <tr className="text-secondary">
                    <th className="w-44 py-1.5 pr-2 font-medium">{t.inventory.week}</th>
                    {weeks.map((w) => (
                      <th key={w} className="px-0.5 py-1.5 font-medium">
                        {fmtDate(w, t)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {slots
                    .filter((sl) => sl.kind === s.kind)
                    .map((sl) => (
                      <tr key={sl.id}>
                        <td className="py-1 pr-2 text-sm">
                          {slotName(sl, lang)}{" "}
                          <span className="tabular text-faint">
                            {sl.width}×{sl.height}
                          </span>
                        </td>
                        {weeks.map((w) => {
                          const all = bookedAll(campaigns, s.id, sl.id, w);
                          const c = all[0];
                          const name = all.map((x) => advertiserName(advertisers, x.advertiserId)).join(" · ");
                          return (
                            <td key={w} className="px-0.5 py-1">
                              {c ? (
                                <Link href={`/campaigns/${c.id}`} className="block truncate rounded-md bg-brand px-2 py-1.5 text-paper hover:bg-brand-2" title={`${name} · ${c.name}`}>
                                  {all.length > 1 ? `${all.length} × ${name}` : name}
                                </Link>
                              ) : (
                                <div className="rounded-md border border-good/50 bg-ok-tint px-2 py-1.5 text-good">{t.place.open}</div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>

      <PrintCalendar weeks={weeks} />
    </>
  );
}

type Space = { label: string; cells: { key: string; text: string; href: string; booked: boolean; title?: string }[] };

/** Print ads per edition, in the same weeks as the websites: how much of each edition's pages ads take, and who has
 *  the premium places (front strip, page 3, back page). Read from the print bookings; nothing is stored here. */
function PrintCalendar({ weeks }: { weeks: string[] }) {
  const { t, scope } = useHub();
  const [data, setData] = useState<{ ads: PrintAd[]; issues: Issue[] } | null>(null);
  const rules = useRules() ?? DEFAULT_RULES;
  useEffect(() => {
    let live = true;
    void Promise.all([api<{ ads: PrintAd[] }>("GET", "/api/print/ads"), api<{ issues: Issue[] }>("GET", "/api/print/issues")]).then(([a, i]) => {
      if (live && !a.error && !i.error) setData({ ads: a.ads, issues: i.issues });
    });
    return () => {
      live = false;
    };
  }, []);
  const papers = PRINT_PAPERS.filter((p) => scope === "all" || p.id === scope);
  if (!data || !papers.length) return null;
  const T = t.inventory;
  const inWeek = (d: string, w: string) => d >= w && d <= addDays(w, 6);
  const rows = (paper: (typeof PRINT_PAPERS)[number]): Space[] => {
    const per = weeks.map((w) => {
      const issue = data.issues.find((i) => i.paper === paper.id && inWeek(i.date, w));
      const planned = editionFrom(ruleOf(rules, paper.id), w);
      const date = issue?.date ?? (inWeek(planned, w) ? planned : ""); // "": this paper does not come out that week
      const ads = data.ads.filter((a) => a.paper === paper.id && a.dates.some((d) => inWeek(d, w)));
      const book = date ? `/print/ads?book=${paper.id}~${date}` : "/print";
      return { w, issue, date, ads, book, plan: issue ? `/print/${issue.id}` : "/print/ads" };
    });
    const place = (pos: AdPosition, label: string): Space => ({
      label,
      cells: per.map((x) => {
        const sold = x.ads.filter((a) => a.position === pos);
        return { key: x.w, booked: sold.length > 0, text: sold.length ? sold.map((a) => a.advertiser).join(" · ") : x.date ? t.place.open : "—", href: sold.length ? x.plan : x.book };
      }),
    });
    return [
      {
        label: T.edition,
        cells: per.map((x) => ({ key: x.w, booked: false, text: x.issue ? fmtDate(x.date, t) : x.date ? T.noEdition : "—", href: x.issue ? x.plan : "/print" })),
      },
      {
        label: T.adSpace,
        cells: per.map((x) => {
          const pct = Math.round((x.ads.reduce((n, a) => n + adArea(a.size), 0) / pageArea(x.issue?.pages ?? paper.pages)) * 100);
          return x.ads.length
            ? { key: x.w, booked: true, text: T.ads(x.ads.length, pct), href: x.plan, title: [T.pctNote(pct), ...x.ads.map((a) => `${a.advertiser} · ${a.size}`)].join("\n") }
            : { key: x.w, booked: false, text: x.date ? t.place.open : "—", href: x.book };
        }),
      },
      place("back", T.back),
      place("p3", T.p3),
      place("front", T.front),
    ];
  };
  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl">{T.print}</h2>
      <p className="mb-3 text-sm text-secondary">{T.printSub}</p>
      <div className="space-y-4">
        {papers.map((paper) => (
          <Card key={paper.id}>
            <h3 className="font-semibold">{paper.name}</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[760px] table-fixed text-left text-xs">
                <thead>
                  <tr className="text-secondary">
                    <th className="w-44 py-1.5 pr-2 font-medium">{T.week}</th>
                    {weeks.map((w) => (
                      <th key={w} className="px-0.5 py-1.5 font-medium">
                        {fmtDate(w, t)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows(paper).map((r, k) => (
                    <tr key={r.label}>
                      <td className="py-1 pr-2 text-sm">{r.label}</td>
                      {r.cells.map((c) => (
                        <td key={c.key} className="px-0.5 py-1">
                          {k === 0 ? (
                            <Link href={c.href} className={`block truncate px-2 py-1.5 ${c.text === T.noEdition ? "text-faint" : "text-ink underline"}`}>
                              {c.text}
                            </Link>
                          ) : (
                            <Link
                              href={c.href}
                              title={c.title ?? c.text}
                              className={`block truncate rounded-md px-2 py-1.5 ${c.booked ? "bg-brand text-paper hover:bg-brand-2" : "border border-good/50 bg-ok-tint text-good hover:bg-good/10"}`}
                            >
                              {c.text}
                            </Link>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
