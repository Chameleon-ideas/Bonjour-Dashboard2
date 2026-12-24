"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { advertiserName, statusOf, surface, type Campaign } from "@/lib/data";
import { fmtDate, fmtNum } from "@/lib/i18n";
import { printPaper, type PrintAd } from "@/lib/print";
import { api, useHub, type Scope } from "@/lib/store";
import { Card, Chip, PageTitle, StatusText, useData, Where } from "@/components/ui";

type Source = "all" | "web" | "app" | "print";

const inScope = (c: Campaign, scope: Scope) => scope === "all" || c.surfaces.includes(scope);

export default function Overview() {
  const { t, lang, scope, refresh } = useHub();
  const { today, campaigns, advertisers } = useData();
  const [showEnded, setShowEnded] = useState(false);
  const [source, setSource] = useState<Source>("all");
  // Print ads are booked on their own page; here every ad is in one list, wherever it appears
  const [printAds, setPrintAds] = useState<PrintAd[]>([]);
  useEffect(() => {
    let live = true;
    void api<{ ads: PrintAd[] }>("GET", "/api/print/ads").then((r) => live && !r.error && setPrintAds(r.ads));
    return () => {
      live = false;
    };
  }, []);
  const [sim, setSim] = useState<string | null>(null);

  const mine = campaigns.filter((c) => inScope(c, scope));
  const onWeb = (c: Campaign) => c.surfaces.some((s) => s !== "app"), onApp = (c: Campaign) => c.surfaces.includes("app");
  const rows = [
    ...mine.map((c) => ({ id: c.id, href: `/campaigns/${c.id}`, advertiser: advertiserName(advertisers, c.advertiserId), name: c.name, on: [onWeb(c) && "web", onApp(c) && "app"].filter(Boolean) as Source[], where: <Where ids={c.surfaces} />, end: c.end, status: statusOf(c, today) })),
    ...printAds.filter((a) => scope === "all" || a.paper === scope).map((a) => {
      const end = a.dates.at(-1)!, next = a.dates.find((d) => d >= today);
      return { id: a.id, href: "/print/ads", advertiser: a.advertiser, name: a.size, on: ["print"] as Source[], where: <>{printPaper(a.paper)?.name} · {t.overview.editions(a.dates.length)}</>, end, status: (!next ? "ended" : a.dates[0] < today ? "live" : "booked") as ReturnType<typeof statusOf> };
    }),
  ]
    .filter((r) => (showEnded || r.status !== "ended") && (source === "all" || r.on.includes(source)))
    .sort((a, b) => a.end.localeCompare(b.end));

  async function simulate() {
    const r = await api<{ impressions: number }>("POST", "/api/simulate");
    if (!r.error) {
      setSim(t.overview.simulated(fmtNum(r.impressions, lang)));
      await refresh();
    }
  }

  return (
    <>
      <PageTitle kicker={t.nav.campaigns} title={t.overview.title} filter />

      <p className="-mt-2 mb-4 text-sm text-secondary">
        {t.overview.figuresNote}{" "}
        <a href="/#inventory" className="font-medium text-ink underline">
          {t.overview.figuresLink} →
        </a>
      </p>
      <div className="grid grid-cols-1 gap-4">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.overview.appears}>
              {(["all", "web", "app", "print"] as const).map((s) => (
                <Chip key={s} on={source === s} onClick={() => setSource(s)}>
                  {t.overview.sources[s]}
                </Chip>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-secondary">
              <input type="checkbox" checked={showEnded} onChange={(e) => setShowEnded(e.target.checked)} className="h-4 w-4 accent-[#00683d]" />
              {t.overview.showEnded}
            </label>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-divider text-secondary">
                  <th className="py-2 pr-3 font-medium">{t.overview.table.advertiser}</th>
                  <th className="py-2 pr-3 font-medium">{t.overview.appears}</th>
                  <th className="py-2 pr-3 font-medium">{t.overview.table.where}</th>
                  <th className="py-2 pr-3 font-medium">{t.overview.table.ends}</th>
                  <th className="py-2 font-medium">{t.overview.table.status}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-b border-rule last:border-0">
                    <td className="py-2.5 pr-3">
                      <Link href={c.href} className="font-medium hover:underline">
                        {c.advertiser}
                      </Link>
                      <div className="text-xs text-secondary">{c.name}</div>
                    </td>
                    <td className="py-2.5 pr-3">{c.on.map((s) => t.overview.sources[s]).join(", ")}</td>
                    <td className="py-2.5 pr-3">{c.where}</td>
                    <td className="tabular py-2.5 pr-3">{fmtDate(c.end, t, c.end.slice(0, 4) !== today.slice(0, 4))}</td>
                    <td className="py-2.5">
                      <StatusText s={c.status} />
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-secondary">
                      {t.overview.none}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {scope !== "all" && (
            <p className="mt-3 flex items-center gap-2 text-xs text-secondary">
              <span className="h-2 w-2 rounded-full" style={{ background: surface(scope).accent }} />
              {surface(scope).name}
            </p>
          )}
        </Card>
        <Card>
          <div>
            <button onClick={simulate} className="text-sm font-medium text-brand-2 hover:underline">
              {t.overview.simulate}
            </button>
            {sim && <p className="mt-1 text-xs text-secondary">{sim}</p>}
            <SiteCounts />
          </div>
        </Card>
      </div>
    </>
  );
}

interface SyncInfo {
  enabled: boolean;
  last: { at: string; sites: { site: string; ok: boolean; message: string }[] } | null;
}

/** Where the numbers come from, when they were last read from the sites, and a button to read them now. */
function SiteCounts() {
  const { t, lang, refresh } = useHub();
  const [info, setInfo] = useState<SyncInfo | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void api<SyncInfo>("GET", "/api/stats/sync").then((r) => {
      if (live && !r.error) setInfo(r);
    });
    return () => {
      live = false;
    };
  }, []);

  async function syncNow() {
    setBusy(true);
    const r = await api<SyncInfo>("POST", "/api/stats/sync");
    if (!r.error) setInfo(r);
    await refresh();
    setBusy(false);
  }

  if (!info) return null;
  if (!info.enabled) return <p className="mt-3 text-xs text-faint">{t.overview.countsSample}</p>;
  const failed = info.last?.sites.filter((s) => !s.ok) ?? [];
  const when = info.last
    ? new Date(info.last.at).toLocaleString(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "medium", timeStyle: "short" })
    : null;
  return (
    <div className="mt-3 text-xs text-secondary">
      <p>{when ? t.overview.countsUpdated(when) : t.overview.countsNever}</p>
      {failed.map((f) => (
        <p key={f.site} className="text-warn">
          {f.site}: {f.message}
        </p>
      ))}
      <button onClick={syncNow} disabled={busy} className="mt-1 font-medium text-brand-2 hover:underline disabled:opacity-50">
        {busy ? t.overview.countsBusy : t.overview.countsNow}
      </button>
    </div>
  );
}
