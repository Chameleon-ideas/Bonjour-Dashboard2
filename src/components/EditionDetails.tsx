"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AddToEdition } from "@/components/AddToEdition";
import { FinishEdition } from "@/components/FinishEdition";
import { useNews } from "@/components/Newsroom";
import { perr, pt } from "@/components/printUi";
import { btnGhost, btnPrimary, Card, inputCls } from "@/components/ui";
import { canUse } from "@/lib/newsroom";
import { FILERS, PAGE_COUNTS, type Issue, type PagesDone, type PrintAdFile, type AdPosition } from "@/lib/print";
import { buildPackage, type PackageData } from "@/lib/printPackage";
import { api } from "@/lib/store";

interface Plan {
  issue: Issue;
  canPlan: boolean;
  /** May open the pages (and the package). */
  canOpen: boolean;
  pagesDone: PagesDone;
  articlesDue: string;
  articles: { id: string; title: string; author: string; category: string; words: number; photos: number; planned: string; added: boolean; ready: boolean; stage?: string; area: number }[];
  ads: { id: string; rev: number; advertiser: string; size: string; colour: boolean; position?: AdPosition; file: PrintAdFile | null; area: number }[];
  space: { capacity: number; ads: number; ready: number; atDesk: number; colourAds: number; missingFiles: number };
}

/** An article's words and photos, as the page editor gets them. */
type Words = { id: string; summary: string; body: string; media: { file: string; caption: string; credit: string }[] };

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

/** One edition, opened in its place on the Editions page: what is left to do, its articles, its ads, its space and notes. */
export function EditionDetails({ id, onChange }: { id: string; onChange: () => void }) {
  const { me, lang, t: nt } = useNews();
  const t = pt(lang);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [form, setForm] = useState<Pick<Issue, "pages" | "adDeadline" | "printerDeadline" | "notes"> | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const newsroom = canUse(me, "newsroom");
  const [pack, setPack] = useState<{ done: number; total: number } | null>(null);
  const [packMsg, setPackMsg] = useState<{ text: string; warn: boolean } | null>(null);

  // The print package for InDesign: the texts from the server, then each photo and ad file, zipped in the browser.
  async function download() {
    setError("");
    setPackMsg(null);
    setPack({ done: 0, total: 0 });
    const d = await api<PackageData>("GET", `/api/print/issues/${encodeURIComponent(id)}/package`);
    if (d.error) {
      setPack(null);
      return setError(d.error);
    }
    const r = await buildPackage(d, (done, total) => setPack({ done, total }));
    const url = URL.createObjectURL(r.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = r.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setPack(null);
    setPackMsg(r.missing.length ? { text: t.packMissing(r.missing.length), warn: true } : { text: t.packDone(d.articles.length, d.ads.length), warn: false });
  }

  // Reading an article here, for those without the newsroom (ad sales): its words come on the first click.
  const [texts, setTexts] = useState<Words[] | null>(null);
  const [reading, setReading] = useState("");
  async function read(article: string) {
    if (reading === article) return setReading("");
    if (!texts) {
      const r = await api<{ texts: Words[] }>("GET", `/api/print/issues/${encodeURIComponent(id)}/layout`);
      if (r.error) return setError(r.error);
      setTexts(r.texts);
    }
    setReading(article);
  }

  const [tick, setTick] = useState(0);
  /** Something changed here: read it again, and the list around it too. */
  const load = () => {
    setTick((n) => n + 1);
    onChange();
  };

  const [sending, setSending] = useState("");
  async function upload(ad: Plan["ads"][number], file: File) {
    setSending(ad.id);
    const body = new FormData();
    body.set("file", file);
    body.set("rev", String(ad.rev));
    const e = await fetch(`/api/print/ads/${ad.id}/file`, { method: "POST", body })
      .then(async (x) => (x.ok ? "" : (((await x.json().catch(() => ({}))) as { error?: string }).error ?? (x.status === 413 ? "adFileSize" : "server"))))
      .catch(() => "network");
    setSending("");
    setError(e);
    load();
  }
  useEffect(() => {
    let live = true;
    void api<Plan>("GET", `/api/print/issues/${encodeURIComponent(id)}`).then((r) => {
      if (!live) return;
      if (r.error) setError(r.error);
      else {
        setPlan(r);
        setForm({ pages: r.issue.pages, adDeadline: r.issue.adDeadline, printerDeadline: r.issue.printerDeadline, notes: r.issue.notes });
      }
    });
    return () => {
      live = false;
    };
  }, [id, tick]);

  // Back from the page editor, the browser may show this page as it was: read it again
  useEffect(() => {
    const again = (e: PageTransitionEvent) => e.persisted && setTick((n) => n + 1);
    window.addEventListener("pageshow", again);
    return () => window.removeEventListener("pageshow", again);
  }, []);

  /** Undoes "Add an article": only for those added by hand. */
  async function takeOut(article: string) {
    const r = await api("POST", `/api/print/issues/${encodeURIComponent(id)}/articles`, { article, add: false });
    setError(r.error ?? "");
    load();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api("PATCH", `/api/print/issues/${encodeURIComponent(id)}`, { ...form, rev: plan!.issue.rev });
    setBusy(false);
    setError(r.error ?? "");
    setNotice(r.error ? "" : t.saved);
    if (!r.error) load();
  }

  if (!plan || !form)
    return error ? (
      <p role="alert" className="text-warn">
        {perr(lang, error)}
      </p>
    ) : null;
  const { issue, space } = plan;
  const used = space.ads + space.ready + space.atDesk;
  const fill = pct(used, space.capacity);
  const bars = [
    { label: t.usedAds, value: space.ads, cls: "bg-[#0A3268]" },
    { label: t.usedReady, value: space.ready, cls: "bg-good" },
    { label: t.usedDesk, value: space.atDesk, cls: "bg-[#e0b84a]" },
  ];

  return (
    <div className="pb-5">
      <div className="mb-4 flex flex-wrap items-center justify-end gap-3">
        {plan.canOpen && (
          <div className="flex flex-wrap items-center gap-2">
            {/* The package is the backup for InDesign. "Lay out pages" is a plain link: the editor is a static page (public/pages.html). */}
            <button onClick={() => void download()} disabled={!!pack} className={btnGhost} title={t.packHint}>
              {pack ? t.packBusy(pack.done, pack.total) : t.pack}
            </button>
            <a href={`/print/${encodeURIComponent(issue.id)}/pages`} className={btnPrimary} title={t.openPagesHint}>
              {t.openPages}
            </a>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="mb-3 text-sm text-warn">
          {perr(lang, error)}
        </p>
      )}
      {packMsg && (
        <p role="status" className={`mb-4 rounded-xl px-4 py-3 text-sm ${packMsg.warn ? "bg-warn-tint" : "bg-ok-tint"}`}>
          {packMsg.text}
        </p>
      )}

      <FinishEdition issue={issue} articles={plan.articles} articlesDue={plan.articlesDue} ads={plan.ads} pagesDone={plan.pagesDone} canPlan={plan.canPlan} onChange={load} />

      <Card className="mb-5">
        <h2 id="articles" className="scroll-mt-4 font-semibold">
          {t.articles} ({plan.articles.length})
        </h2>
        <p className="mb-3 text-sm text-secondary">{t.articlesHint}</p>
        {plan.canPlan && !issue.released && (
          <div className="mb-3">
            <AddToEdition issue={issue} kind="article" onAdded={load} />
          </div>
        )}
        {plan.articles.length ? (
          <ul className="divide-y divide-rule text-sm">
            {plan.articles.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 py-2.5">
                <span className="min-w-0 flex-1 basis-64 font-semibold">
                  {newsroom ? <Link href={`/newsroom/${a.id}`} className="hover:underline">{a.title || t.untitled}</Link> : a.title || t.untitled}
                  <span className="block font-normal text-secondary">
                    {a.author}
                    {a.category && ` · ${a.category}`}
                  </span>
                </span>
                <span className="w-40 text-secondary">
                  {a.words} {t.words} · {a.photos} {t.photos}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${a.ready ? "bg-ok-tint text-good" : "bg-[#fff4d6] text-[#6a4d00]"}`}>{a.ready ? t.ready : (a.stage && nt.stages[a.stage as keyof typeof nt.stages]) || t.atDesk}</span>
                {plan.canOpen && (
                  <button type="button" onClick={() => void read(a.id)} aria-expanded={reading === a.id} className={btnGhost}>
                    {reading === a.id ? t.hide : t.read}
                  </button>
                )}
                {a.added && plan.canPlan && !issue.released && (
                  <button type="button" className="text-xs underline" onClick={() => void takeOut(a.id)}>
                    {t.takeOut}
                  </button>
                )}
                {reading === a.id && <Reader w={texts?.find((x) => x.id === a.id)} empty={t.noText} />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary">{t.noArticles}</p>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ads" className="scroll-mt-4 font-semibold">
            {t.ads} ({plan.ads.length})
          </h2>
          <Link href="/print/ads" className="text-sm underline">
            {t.printAds}
          </Link>
        </div>
        <p className="mb-3 text-sm text-secondary">{t.adsHint}</p>
        {!issue.released && (
          <div className="mb-3">
            <AddToEdition issue={issue} kind="ad" onAdded={load} />
          </div>
        )}
        {plan.ads.length ? (
          <ul className="divide-y divide-rule text-sm">
            {plan.ads.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 py-2.5">
                <span className="min-w-0 flex-1 basis-56 font-semibold">{a.advertiser}</span>
                <span className="w-24">{a.size}</span>
                <span className="w-32 text-secondary">
                  {a.colour ? t.colour : t.bw}
                  {a.position && a.position !== "any" && <b className="block text-ink">{t.positions[a.position]}</b>}
                </span>
                {a.file ? (
                  <a href={`/api/print/ads/${a.id}/file`} className="rounded-full bg-ok-tint px-2.5 py-0.5 text-xs font-semibold text-good hover:underline">
                    {t.fileOk} · {t.download}
                  </a>
                ) : (
                  <span className="rounded-full bg-warn-tint px-2.5 py-0.5 text-xs font-semibold text-warn">{t.fileMissing}</span>
                )}
                {FILERS.includes(me.role) && !issue.released && (
                  <label className={`${btnGhost} px-3! py-1.5! text-xs ${sending ? "cursor-wait opacity-50" : "cursor-pointer"}`} title={t.fileHint}>
                    {sending === a.id ? t.uploading : a.file ? t.replaceFile : t.uploadFile}
                    <input type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff" disabled={!!sending} onChange={(e) => e.target.files?.[0] && void upload(a, e.target.files[0])} />
                  </label>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary">{t.noAds}</p>
        )}
      </Card>

      <details className="mt-5 text-sm">
        <summary className="cursor-pointer font-semibold">{t.spaceAndNotes}</summary>
      <div className="mt-3 grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Card>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-semibold">{t.space}</h2>
            <span className={`text-sm font-semibold ${fill > 100 ? "text-warn" : ""}`}>{t.full(fill)}</span>
          </div>
          <div className="flex h-4 overflow-hidden rounded-full bg-panel" role="img" aria-label={t.full(fill)}>
            {bars.map((b) => (
              <span key={b.label} className={b.cls} style={{ width: `${Math.min(100, pct(b.value, space.capacity))}%` }} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-secondary">
            {bars.map((b) => (
              <li key={b.label}>
                <span className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full ${b.cls}`} />
                {b.label} {pct(b.value, space.capacity)} %
              </li>
            ))}
            <li>
              {t.free} {Math.max(0, 100 - fill)} %
            </li>
          </ul>
          <p className="mt-3 text-sm">{fill > 100 ? t.over : fill < 85 ? t.short(Math.floor(((100 - fill) / 100) * issue.pages), issue.pages) : ""}</p>
          <p className="mt-1 text-sm text-secondary">
            {[space.colourAds ? t.colourAds(space.colourAds) : "", space.missingFiles ? t.missingFiles(space.missingFiles) : ""].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-3 text-xs text-secondary">{t.spaceHint}</p>
        </Card>

        <Card>
          <form onSubmit={save} className="grid gap-3 text-sm">
            <h2 className="font-semibold">{t.deadlines}</h2>
            <label className="grid gap-1">
              {t.pages}
              <select className={inputCls} disabled={!plan.canPlan} value={form.pages} onChange={(e) => setForm({ ...form, pages: Number(e.target.value) })}>
                {PAGE_COUNTS.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            {/* The deadlines come from the publishing rules; only the admin changes them, for this edition alone */}
            {me.role === "owner" && plan.canPlan && (
              <details className="rounded-lg border border-rule px-3 py-2">
                <summary className="cursor-pointer">{t.deadlinesOnly}</summary>
                <div className="mt-3 grid gap-3">
            <label className="grid gap-1">
              {t.adDeadline}
              <input type="date" className={inputCls} disabled={!plan.canPlan} value={form.adDeadline} max={issue.date} onChange={(e) => setForm({ ...form, adDeadline: e.target.value })} />
              <span className="mt-1 block text-xs font-normal text-secondary">{t.adDeadlineHint}</span>
            </label>
            <label className="grid gap-1">
              {t.printerDeadline}
              <input type="date" className={inputCls} disabled={!plan.canPlan} value={form.printerDeadline} max={issue.date} onChange={(e) => setForm({ ...form, printerDeadline: e.target.value })} />
              <span className="mt-1 block text-xs font-normal text-secondary">{t.printerDeadlineHint}</span>
            </label>
                </div>
              </details>
            )}
            <label className="grid gap-1">
              {t.notes}
              <textarea className={inputCls} rows={3} disabled={!plan.canPlan} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            {plan.canPlan && (
              <div className="flex items-center gap-3">
                <button className={btnPrimary} disabled={busy}>
                  {t.save}
                </button>
                {notice && <span className="text-good">{notice}</span>}
              </div>
            )}
          </form>
        </Card>
      </div>
      </details>
    </div>
  );
}

/** The article to read: standfirst, text, then its photos with caption and credit. */
function Reader({ w, empty }: { w?: Words; empty: string }) {
  return (
    <div className="w-full rounded-lg bg-panel px-4 py-3">
      {w?.summary && <p className="mb-2 font-semibold">{w.summary}</p>}
      <p className="max-w-prose whitespace-pre-wrap leading-relaxed">{w?.body || empty}</p>
      {!!w?.media.length && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {w.media.map((m) => (
            <figure key={m.file}>
              <a href={`/api/newsroom/media/${m.file}`} target="_blank" rel="noopener" className="block cursor-zoom-in">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/newsroom/media/${m.file}`} alt={m.caption} className="h-56 w-full rounded object-contain" />
              </a>
              {(m.caption || m.credit) && <figcaption className="mt-1 text-xs text-secondary">{[m.caption, m.credit].filter(Boolean).join(" · ")}</figcaption>}
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
