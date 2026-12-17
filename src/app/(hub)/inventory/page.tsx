"use client";

import Link from "next/link";
import { addDays, advertiserName, bookedAll, monthRange, revenue, slotName, soldShare, statusOf, SURFACES, upcomingWeeks, type Space, type Surface } from "@/lib/data";
import { fmtDate, fmtMoney, fmtNum, fmtPct } from "@/lib/i18n";
import { useHub } from "@/lib/store";
import { Card, Kpi, PageTitle, StatusText, useData, Where } from "@/components/ui";

export default function Inventory() {
  const { t, lang, scope } = useHub();
  const { today, slots, campaigns, advertisers } = useData();
  const surfaces = SURFACES.filter((s) => scope === "all" || s.id === scope);
  const weeks = upcomingWeeks(today);

  return (
    <>
      <PageTitle kicker={t.inventory.kicker} title={t.inventory.title} filter />
      <Summary surfaces={surfaces} />

      <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3">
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
    </>
  );
}

/** What is sold and what is still open, for the papers chosen in the header. */
function Summary({ surfaces }: { surfaces: Surface[] }) {
  const { t, lang, scope } = useHub();
  const { today, slots, campaigns, advertisers } = useData();
  const T = t.inventory;

  const spacesOf = (list: Surface[], slotId?: string): Space[] =>
    list.flatMap((s) => slots.filter((sl) => sl.kind === s.kind && (!slotId || sl.id === slotId)).map((sl) => ({ surface: s.id, slot: sl.id })));
  const here = campaigns.filter((c) => c.surfaces.some((id) => surfaces.some((s) => s.id === id)));

  const [from, to] = monthRange(today);
  const sold = soldShare(here, spacesOf(surfaces), from, to);
  const soldBefore = soldShare(here, spacesOf(surfaces), ...monthRange(today, -1));
  // Round each side first, so the change always matches the percentages on screen.
  const points = Math.round(sold * 100) - Math.round(soldBefore * 100);

  const booked = here.filter((c) => c.end >= today).sort((a, b) => a.end.localeCompare(b.end));
  const running = booked.filter((c) => c.start <= today);
  const unpriced = campaigns.filter((c) => c.price === null && c.start <= to && c.end >= from).length;
  const pct = (n: number) => fmtPct(n, lang, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label={T.sold} value={pct(sold)} note={T.vsLast(points)} />
        <Kpi label={T.free} value={pct(1 - Math.round(sold * 100) / 100)} note={T.ofMonth} />
        <Kpi label={T.active} value={fmtNum(running.length, lang)} />
        <Kpi label={T.ending} value={fmtNum(running.filter((c) => statusOf(c, today) === "renewSoon").length, lang)} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <h2 className="text-sm font-semibold">{T.bySlot}</h2>
          <p className="text-[12.5px] text-secondary">{T.bySlotSub}</p>
          <table className="tabular mt-3 w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-divider text-secondary">
                <th className="py-2 pr-2.5 font-medium">{T.placement}</th>
                <th className="px-2.5 py-2 font-medium">{T.type}</th>
                <th className="px-2.5 py-2 text-right font-medium">{T.soldCol}</th>
                <th className="py-2 pl-2.5 text-right font-medium">{T.unsoldCol}</th>
              </tr>
            </thead>
            <tbody>
              {slots
                .filter((sl) => surfaces.some((s) => s.kind === sl.kind))
                .map((sl) => {
                  const share = Math.round(soldShare(here, spacesOf(surfaces, sl.id), from, to) * 100) / 100;
                  return (
                    <tr key={sl.id} className="border-b border-rule last:border-0">
                      <td className="py-[9px] pr-2.5">
                        {slotName(sl, lang)} ({sl.width}×{sl.height})
                      </td>
                      <td className="px-2.5 py-[9px]">
                        <span className="rounded-full bg-panel px-2 py-[3px] text-[11.5px] text-secondary">{T.banner}</span>
                      </td>
                      <td className="px-2.5 py-[9px]">
                        <span className="flex items-center justify-end gap-2">
                          <span className="h-1.5 rounded-full bg-leaf" style={{ width: share * 70 }} />
                          {pct(share)}
                        </span>
                      </td>
                      <td className="py-[9px] pl-2.5 text-right">{pct(1 - share)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </Card>
        <Card className="xl:col-span-5">
          <h2 className="text-sm font-semibold">{T.byPaper}</h2>
          <p className="text-[12.5px] text-secondary">{T.byPaperSub}</p>
          <ul className="mt-4 space-y-3">
            {surfaces.map((s) => (
              <Bar key={s.id} label={s.name} color={s.accent} share={soldShare(here, spacesOf([s]), today, addDays(today, 29))} text={pct} />
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">{T.booked}</h2>
            <p className="text-[12.5px] text-secondary">{T.bookedSub}</p>
          </div>
          {/* A price covers the whole campaign, so it cannot be split honestly by paper. */}
          {scope === "all" && (
            <p className="text-right text-[12.5px] text-secondary">
              {T.revenue}: <span className="tabular font-semibold text-ink">{fmtMoney(Math.round(revenue(campaigns, from, to)), lang)}</span>
              <span className="block">{T.noPrice(unpriced)}</span>
            </p>
          )}
        </div>
        {booked.length === 0 ? (
          <p className="mt-4 text-sm text-secondary">{T.none}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-divider text-secondary">
                  {[T.advertiser, T.where, T.slot, T.ends, T.status].map((h) => (
                    <th key={h} className="py-2 pr-3 font-medium">
                      {h}
                    </th>
                  ))}
                  <th className="py-2 text-right font-medium">{T.price}</th>
                </tr>
              </thead>
              <tbody>
                {booked.map((c) => (
                  <tr key={c.id} className="border-b border-rule last:border-0">
                    <td className="py-3 pr-3">
                      <Link href={`/campaigns/${c.id}`} className="font-medium hover:underline">
                        {advertiserName(advertisers, c.advertiserId)}
                      </Link>
                      <span className="block text-xs text-secondary">{c.name}</span>
                    </td>
                    <td className="py-3 pr-3">
                      <Where ids={c.surfaces} />
                    </td>
                    <td className="py-3 pr-3">
                      {slots
                        .filter((sl) => c.slots.includes(sl.id))
                        .map((sl) => slotName(sl, lang))
                        .join(", ")}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-3">{fmtDate(c.end, t, true)}</td>
                    <td className="whitespace-nowrap py-3 pr-3">
                      <StatusText s={statusOf(c, today)} />
                    </td>
                    <td className="tabular whitespace-nowrap py-3 text-right">{c.price === null ? "—" : fmtMoney(c.price, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Bar({ label, share, text, color }: { label: string; share: number; text: (n: number) => string; color?: string }) {
  return (
    <li className="grid grid-cols-[8.5rem_1fr_3rem] items-center gap-3 text-[13.5px]">
      <span>{label}</span>
      <span className="h-3 overflow-hidden rounded-full bg-panel">
        <span className={`block h-full rounded-full ${color ? "" : "bg-leaf"}`} style={{ width: `${share * 100}%`, background: color }} />
      </span>
      <span className="tabular text-right font-medium">{text(share)}</span>
    </li>
  );
}
