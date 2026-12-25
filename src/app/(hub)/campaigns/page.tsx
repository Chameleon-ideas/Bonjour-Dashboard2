"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdCard, type AdItem } from "@/components/AdCard";
import { advertiserName, statusOf, SURFACES, type Campaign, type Status } from "@/lib/data";
import { fmtNum } from "@/lib/i18n";
import type { PrintAd } from "@/lib/print";
import { api, useHub, type Scope } from "@/lib/store";
import { btnPrimary, Card, Chip, PageTitle, useData } from "@/components/ui";

/** The boxes on top. Each counts its ads and, clicked, shows only those. */
const GROUPS: Record<"running" | "booked" | "ending" | "ended", Status[]> = {
  running: ["live", "renewSoon"],
  booked: ["booked"],
  ending: ["renewSoon"],
  ended: ["ended"],
};
type Group = keyof typeof GROUPS;

/** The same print ad booked in several papers is one record per paper, and one card here. */
function groupPrint(ads: PrintAd[]) {
  const by = new Map<string, PrintAd[]>();
  for (const a of ads) {
    const key = JSON.stringify([a.advertiser, a.size, a.dates, a.colour, a.position ?? "any", a.file && [a.file.name, a.file.size]]);
    by.set(key, [...(by.get(key) ?? []), a]);
  }
  return [...by.values()];
}

export default function Overview() {
  const { t, lang, scope, setScope, refresh } = useHub();
  const { today, campaigns, advertisers } = useData();
  const o = t.overview;
  const [group, setGroup] = useState<Group | null>(null);
  const [source, setSource] = useState<"all" | "online" | "print">("all");
  // Print ads are booked apart; here every ad is together, wherever it appears
  const [printAds, setPrintAds] = useState<PrintAd[]>([]);
  useEffect(() => {
    let live = true;
    void api<{ ads: PrintAd[] }>("GET", "/api/print/ads").then((r) => live && !r.error && setPrintAds(r.ads));
    return () => {
      live = false;
    };
  }, []);
  const [sim, setSim] = useState<string | null>(null);

  const online = (c: Campaign): AdItem => {
    const { type, file, app, width, height } = c.creative;
    return {
      id: c.id,
      href: `/campaigns/${c.id}`,
      advertiser: advertiserName(advertisers, c.advertiserId),
      name: c.name,
      on: [...(c.surfaces.some((s) => s !== "app") ? (["web"] as const) : []), ...(c.surfaces.includes("app") ? (["app"] as const) : [])],
      surfaces: c.surfaces,
      pictures: [file, app?.file].filter((f) => !!f).map((f) => `/api/creatives/${f}`),
      note: `${type === "tag" ? o.agencyCode : o.noPicture} · ${width} × ${height}`,
      start: c.start,
      end: c.end,
      status: statusOf(c, today),
    };
  };
  const printed = (same: PrintAd[]): AdItem => {
    const a = same[0], start = a.dates[0], end = a.dates.at(-1)!;
    return {
      id: a.id,
      href: "/print/ads",
      advertiser: a.advertiser,
      name: a.size,
      on: ["print"],
      surfaces: same.map((x) => x.paper),
      pictures: a.file && a.file.type !== "pdf" && a.file.type !== "tif" ? [`/api/print/ads/${a.id}/file`] : [],
      note: a.file ? o.fileReceived(a.file.type.toUpperCase()) : "",
      size: a.size,
      fileMissing: !a.file && end >= today,
      dates: a.dates,
      start,
      end,
      status: end < today ? "ended" : start < today ? "live" : "booked",
    };
  };

  const ads = [
    ...campaigns.filter((c) => scope === "all" || c.surfaces.includes(scope)).map(online),
    ...groupPrint(printAds).filter((g) => scope === "all" || g.some((a) => a.paper === scope)).map(printed),
  ].filter((a) => source === "all" || a.on.includes("print") === (source === "print"));
  const shown = ads
    .filter((a) => (group ? GROUPS[group].includes(a.status) : a.status !== "ended"))
    .sort((a, b) => (group === "ended" ? b.end.localeCompare(a.end) : a.end.localeCompare(b.end)));

  async function simulate() {
    const r = await api<{ impressions: number }>("POST", "/api/simulate");
    if (!r.error) {
      setSim(o.simulated(fmtNum(r.impressions, lang)));
      await refresh();
    }
  }

  return (
    <>
      <PageTitle kicker={t.nav.campaigns} title={o.title}>
        <Link href="/place" className={btnPrimary}>
          + {o.placeAd}
        </Link>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" role="group" aria-label={o.table.status}>
        {(Object.keys(GROUPS) as Group[]).map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={group === g}
            onClick={() => setGroup(group === g ? null : g)}
            className={`rounded-xl px-5 py-4 text-left transition-colors ${group === g ? "bg-brand text-paper" : "bg-paper hover:bg-white"}`}
          >
            <span className="tabular block font-display text-[34px] leading-none">{ads.filter((a) => GROUPS[g].includes(a.status)).length}</span>
            <span className="mt-2 block text-sm font-medium">{o.groups[g]}</span>
            <span className={`block text-xs ${group === g ? "text-mint" : "text-secondary"}`}>{o.groupNotes[g]}</span>
          </button>
        ))}
      </div>

      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={o.appears}>
            {(["all", "online", "print"] as const).map((s) => (
              <Chip key={s} on={source === s} onClick={() => setSource(s)}>
                {o.sources[s]}
              </Chip>
            ))}
          </div>
          <select
            aria-label={t.scope.label}
            value={scope}
            onChange={(e) => setScope(e.target.value as Scope)}
            className="min-w-[200px] rounded-lg border border-divider bg-white px-2.5 py-2 text-sm"
          >
            <option value="all">{t.scope.all}</option>
            {SURFACES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {shown.length ? (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((a) => (
              <AdCard key={`${a.on[0]}-${a.id}`} ad={a} today={today} />
            ))}
          </div>
        ) : (
          <p className="py-14 text-center text-secondary">{o.none}</p>
        )}
      </Card>

      <div className="mt-5 text-sm text-secondary">
        <p>
          {o.figuresNote}{" "}
          <a href="/#inventory" className="font-medium text-ink underline">
            {o.figuresLink} →
          </a>
        </p>
        <SiteCounts />
        <button onClick={simulate} className="mt-1 text-xs text-secondary underline">
          {o.simulate}
        </button>
        {sim && <p className="mt-1 text-xs">{sim}</p>}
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
  if (!info.enabled) return <p className="mt-3 text-xs">{t.overview.countsSample}</p>;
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
