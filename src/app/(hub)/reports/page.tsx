"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { advertiserName } from "@/lib/data";
import { errText, type Lang } from "@/lib/i18n";
import { api, useHub } from "@/lib/store";
import { btnGhost, btnPrimary, Card, inputCls, PageTitle, SubTabs, useData } from "@/components/ui";
import { ReportCard } from "@/components/ReportCard";

function ReportsInner() {
  const { t, lang, refresh } = useHub();
  const { today, campaigns, advertisers } = useData();
  const params = useSearchParams();

  const withData = campaigns.filter((c) => Object.keys(c.monthly).length);
  const [cid, setCid] = useState(params.get("c") ?? withData[0]?.id ?? campaigns[0]?.id ?? "");
  const [month, setMonth] = useState("");
  const [link, setLink] = useState<{ url: string; expiresAt: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  const c = campaigns.find((x) => x.id === cid) ?? campaigns[0];
  if (!c) return <p className="text-secondary">{t.overview.none}</p>;

  const months = Object.keys(c.monthly).sort();
  // Default to the last complete month; the current one is still running.
  const full = months.filter((x) => x < today.slice(0, 7));
  const m = months.includes(month) ? month : (full[full.length - 1] ?? months[months.length - 1] ?? null);
  const adv = advertisers.find((a) => a.id === c.advertiserId);
  const rl: Lang = adv?.reportLang ?? "fr";
  const linkKey = `${c.id}:${m}`;

  async function patchAdvertiser(patch: Record<string, unknown>) {
    if (!adv) return;
    const r = await api("PATCH", `/api/advertisers/${adv.id}`, patch);
    if (r.error) setError(r.error);
    await refresh();
  }

  async function createLink() {
    if (!m) return;
    const r = await api<{ token: string; expiresAt: string }>("POST", "/api/report-links", { campaignId: c.id, month: m });
    if (r.error) return setError(r.error);
    setLink({ url: `${window.location.origin}/r/${r.token}`, expiresAt: r.expiresAt, key: linkKey });
  }

  async function sendNow() {
    if (!m) return;
    setSending(true);
    setSent(null);
    const r = await api("POST", "/api/emails/send", { campaignId: c.id, month: m });
    setSending(false);
    if (r.error) return setError(r.error);
    setSent(adv?.contactEmail ?? "");
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the link is still visible to select by hand */
    }
  }

  const shownLink = link?.key === linkKey ? link : null;

  return (
    <>
      <div className="no-print">
        <PageTitle kicker={t.nav.reports} title={t.reports.title}>
          <div className="flex flex-wrap gap-2">
            {months.length > 0 && (
              <select aria-label={t.reports.period} value={m ?? ""} onChange={(e) => setMonth(e.target.value)} className="rounded-lg border border-chip bg-paper px-3 py-2 text-sm">
                {months.map((x) => (
                  <option key={x} value={x}>
                    {t.monthsLong[Number(x.slice(5)) - 1]} {x.slice(0, 4)}
                  </option>
                ))}
              </select>
            )}
          </div>
        </PageTitle>
        <SubTabs current="/reports" items={[{ href: "/reports", label: t.nav.reports }, { href: "/outbox", label: t.nav.sent }]} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Card className="no-print xl:col-span-3">
          <h2 className="text-sm font-semibold">{t.nav.advertisers}</h2>
          <p className="mb-2 text-[12.5px] text-secondary">{t.reports.pick}</p>
          {campaigns.map((x) => (
            <button
              key={x.id}
              aria-pressed={x.id === c.id}
              onClick={() => {
                setCid(x.id);
                setMonth("");
                setError(null);
              }}
              className={`block w-full rounded-lg p-3 text-left ${x.id === c.id ? "bg-ok-tint" : "hover:bg-panel"}`}
            >
              <span className="block font-semibold">{advertiserName(advertisers, x.advertiserId)}</span>
              <span className="block text-[12.5px] text-secondary">{x.name}</span>
            </button>
          ))}
        </Card>
        <Card className="print-page p-6 shadow-md sm:p-8 xl:col-span-6">
          <ReportCard campaign={c} advertiserName={adv?.name ?? "—"} lang={rl} month={m} />
        </Card>

        <Card className="no-print space-y-5 xl:col-span-3">
          <h2 className="text-sm font-semibold">{t.reports.howSend}</h2>
          <div className="flex flex-wrap gap-2">
            {m ? (
              <>
                <a href={`/api/reports/${c.id}?month=${m}&format=pdf`} download className={btnPrimary}>
                  {t.reports.pdf}
                </a>
                <a href={`/api/reports/${c.id}?month=${m}&format=xlsx`} download className={btnGhost}>
                  {t.reports.excel}
                </a>
              </>
            ) : (
              <>
                <button disabled className={btnPrimary}>{t.reports.pdf}</button>
                <button disabled className={btnGhost}>{t.reports.excel}</button>
              </>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold">{t.reports.secure}</p>
            {shownLink ? (
              <>
                <div className="mt-1.5 flex items-center rounded-lg border border-chip">
                  <span className="min-w-0 flex-1 truncate px-3 py-2 text-sm">{shownLink.url}</span>
                  <a href={shownLink.url} target="_blank" rel="noreferrer" className="px-2 py-2 text-sm font-semibold text-secondary">
                    {t.reports.open}
                  </a>
                  <button onClick={() => copy(shownLink.url)} className="px-3 py-2 text-sm font-semibold text-good">
                    {copied ? t.reports.copied : t.reports.copy}
                  </button>
                </div>
                <p className="mt-1.5 text-sm text-secondary">{t.reports.expires(new Date(shownLink.expiresAt).toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA"))}</p>
              </>
            ) : (
              <button onClick={createLink} disabled={!m} className={`mt-1.5 ${btnGhost}`}>
                {t.reports.createLink}
              </button>
            )}
            <p className="mt-1.5 text-sm text-secondary">{t.reports.secureNote}</p>
          </div>

          {adv && (
            <>
              <div>
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" className="peer sr-only" checked={adv.monthlyEmail} onChange={(e) => void patchAdvertiser({ monthlyEmail: e.target.checked })} />
                  <span className="relative h-6 w-11 rounded-full bg-chip transition-colors peer-checked:bg-good peer-focus-visible:ring-2 peer-focus-visible:ring-brand after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-paper after:transition-transform peer-checked:after:translate-x-5" />
                  <span className="text-sm font-semibold">{t.reports.monthly}</span>
                </label>
                <p className="mt-1.5 text-sm text-secondary">{adv.contactEmail ? t.reports.monthlyNote(adv.contactEmail) : t.reports.noEmail}</p>
                <p className="mt-1 text-xs text-faint">{t.reports.monthlyWhen}</p>
                {adv.contactEmail && m && (
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <button onClick={() => void sendNow()} disabled={sending} className={btnGhost}>
                      {sending ? t.reports.sending : t.reports.sendNow}
                    </button>
                    {sent && (
                      <Link href="/outbox" className="text-sm text-secondary underline">
                        {t.reports.sentTo(sent)}
                      </Link>
                    )}
                  </div>
                )}
              </div>

              <label className="block text-sm">
                <span className="font-semibold">{t.reports.lang}</span>
                <select value={rl} onChange={(e) => void patchAdvertiser({ reportLang: e.target.value })} className={`mt-1.5 block w-auto ${inputCls}`}>
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
              </label>
            </>
          )}
          {error && <p className="text-sm text-warn">{errText(t, error)}</p>}
        </Card>
      </div>
    </>
  );
}

export default function Reports() {
  return (
    <Suspense>
      <ReportsInner />
    </Suspense>
  );
}
