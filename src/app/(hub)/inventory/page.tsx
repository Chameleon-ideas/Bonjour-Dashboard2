"use client";

import Link from "next/link";
import { addDays, advertiserName, bookedBy, monthRange, revenue, slotName, soldShare, statusOf, SURFACES, upcomingWeeks, type Space, type Surface } from "@/lib/data";
import { fmtDate, fmtMoney, fmtNum, fmtPct } from "@/lib/i18n";
import { useHub } from "@/lib/store";
import { Card, PageTitle, StatusText, useData, Where } from "@/components/ui";

export default function Inventory() {
  const { t, lang, scope } = useHub();
  const { today, slots, campaigns, advertisers } = useData();
  const surfaces = SURFACES.filter((s) => scope === "all" || s.id === scope);
  const weeks = upcomingWeeks(today);

  return (
    <>
      <PageTitle kicker={t.nav.inventory} title={t.inventory.title} />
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
                          const c = bookedBy(campaigns, s.id, sl.id, w);
                          const name = c ? advertiserName(advertisers, c.advertiserId) : "";
                          return (
                            <td key={w} className="px-0.5 py-1">
                              {c ? (
                                <Link href={`/campaigns/${c.id}`} className="block truncate rounded-md bg-brand px-2 py-1.5 text-paper hover:bg-brand-2" title={`${name} · ${c.name}`}>
                                  {name}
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
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Figure label={T.sold} value={pct(sold)} note={T.vsLast(points)} />
        <Figure label={T.free} value={pct(1 - Math.round(sold * 100) / 100)} note={T.ofMonth} />
        <Figure label={T.active} value={fmtNum(running.length, lang)} />
        <Figure label={T.ending} value={fmtNum(running.filter((c) => statusOf(c, today) === "renewSoon").length, lang)} />
        {/* A price covers the whole campaign, so it cannot be split honestly by paper. */}
        {scope === "all" && <Figure label={T.revenue} value={fmtMoney(Math.round(revenue(campaigns, from, to)), lang)} note={T.noPrice(unpriced)} wide />}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">{T.bySlot}</h2>
          <p className="text-sm text-secondary">{T.bySlotSub}</p>
          <ul className="mt-4 space-y-3">
            {slots
              .filter((sl) => surfaces.some((s) => s.kind === sl.kind))
              .map((sl) => (
                <Bar key={sl.id} label={slotName(sl, lang)} share={soldShare(here, spacesOf(surfaces, sl.id), from, to)} text={pct} />
              ))}
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">{T.byPaper}</h2>
          <p className="text-sm text-secondary">{T.byPaperSub}</p>
          <ul className="mt-4 space-y-3">
            {surfaces.map((s) => (
              <Bar key={s.id} label={s.name} color={s.accent} share={soldShare(here, spacesOf([s]), today, addDays(today, 29))} text={pct} />
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <h2 className="font-semibold">{T.booked}</h2>
        <p className="text-sm text-secondary">{T.bookedSub}</p>
        {booked.length === 0 ? (
          <p className="mt-4 text-sm text-secondary">{T.none}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-rule text-secondary">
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

function Figure({ label, value, note, wide }: { label: string; value: string; note?: string; wide?: boolean }) {
  return (
    <Card className={wide ? "col-span-2 lg:col-span-4" : ""}>
      <p className="text-sm text-secondary">{label}</p>
      <p className="tabular mt-1 text-3xl font-semibold">{value}</p>
      {note && <p className="mt-1 text-sm text-secondary">{note}</p>}
    </Card>
  );
}

function Bar({ label, share, text, color }: { label: string; share: number; text: (n: number) => string; color?: string }) {
  return (
    <li className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_3rem]">
      <span>{label}</span>
      <span className="h-2.5 overflow-hidden rounded-full bg-desk">
        <span className={`block h-full rounded-full ${color ? "" : "bg-brand-2"}`} style={{ width: `${share * 100}%`, background: color }} />
      </span>
      <span className="tabular text-right font-medium">{text(share)}</span>
    </li>
  );
}
