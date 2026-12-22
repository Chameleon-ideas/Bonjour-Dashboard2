"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay, perr, pt, today } from "@/components/printUi";
import { btnGhost, btnPrimary, Card, inputCls } from "@/components/ui";
import { canUse } from "@/lib/newsroom";
import { AD_SIZE_NAMES, PRINT_PAPERS, printPaper, type Issue, type PrintAd, AD_POSITIONS, type AdPosition } from "@/lib/print";
import { api } from "@/lib/store";

type Form = { advertiser: string; paper: string; dates: string[]; size: string; colour: boolean; position: AdPosition; price: string; notes: string };
const BLANK: Form = { advertiser: "", paper: PRINT_PAPERS[0].id, dates: [], size: "1/4 page", colour: false, position: "any", price: "", notes: "" };

export default function PrintAds() {
  const { me, lang } = useNews();
  const t = pt(lang);
  const [ads, setAds] = useState<PrintAd[] | null>(null);
  const [rights, setRights] = useState({ canBook: false, canFile: false });
  const [issues, setIssues] = useState<Issue[]>([]);
  const [advertisers, setAdvertisers] = useState<string[]>([]);
  const [paper, setPaper] = useState("all");
  const [form, setForm] = useState<Form | null>(null);
  const prefilled = useRef(false);
  const [editing, setEditing] = useState<PrintAd | null>(null);
  const [extra, setExtra] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [a, i] = await Promise.all([
      api<{ ads: PrintAd[]; canBook: boolean; canFile: boolean }>("GET", "/api/print/ads"),
      api<{ issues: Issue[] }>("GET", "/api/print/issues"),
    ]);
    if (a.error || i.error) {
      setError(a.error || i.error || "");
    } else {
      setAds(a.ads);
      setRights({ canBook: a.canBook, canFile: a.canFile });
      setIssues(i.issues);
    }
  }, []);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    void load();
    // Ad sales and the admin pick from the advertisers already in the Hub.
    if (canUse(me, "ads")) void api<{ advertisers: { name: string }[] }>("GET", "/api/hub").then((r) => !r.error && setAdvertisers(r.advertisers.map((x) => x.name)));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [load, me]);
  // From the page editor's "Book a print ad →": the form opens with that edition's paper and date (?book=paper~date)
  useEffect(() => {
    const m = /^([a-z]+)~(\d{4}-\d{2}-\d{2})$/.exec(new URLSearchParams(window.location.search).get("book") ?? "");
    if (m && rights.canBook && !prefilled.current && printPaper(m[1])) {
      prefilled.current = true; // once: closing the form does not reopen it
      setForm({ ...BLANK, paper: m[1] as Form["paper"], dates: [m[2]] });
    }
  }, [rights.canBook]);

  function open(ad: PrintAd | null) {
    setEditing(ad);
    setExtra("");
    setError("");
    setForm(ad ? { advertiser: ad.advertiser, paper: ad.paper, dates: ad.dates, size: ad.size, colour: ad.colour, position: ad.position ?? "any", price: ad.price == null ? "" : String(ad.price), notes: ad.notes } : BLANK);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = form!;
    setBusy(true);
    const payload = { ...f, price: f.price === "" ? null : Number(f.price) };
    const r = editing ? await api("PATCH", `/api/print/ads/${editing.id}`, { ...payload, rev: editing.rev }) : await api("POST", "/api/print/ads", payload);
    setBusy(false);
    setError(r.error ?? "");
    if (!r.error) {
      setForm(null);
      await load();
    }
  }

  async function cancel(ad: PrintAd) {
    if (!window.confirm(t.cancelSure)) return;
    const r = await api("DELETE", `/api/print/ads/${ad.id}`, { rev: ad.rev });
    setError(r.error ?? "");
    await load();
  }

  async function upload(ad: PrintAd, file: File) {
    const body = new FormData();
    body.set("file", file);
    body.set("rev", String(ad.rev));
    setBusy(true);
    const r = await fetch(`/api/print/ads/${ad.id}/file`, { method: "POST", body })
      .then(async (x) => (x.ok ? {} : ((await x.json().catch(() => ({ error: x.status === 413 ? "adFileSize" : "server" }))) as { error?: string })))
      .catch(() => ({ error: "network" }));
    setBusy(false);
    setError(r.error ?? "");
    await load();
  }

  const shown = (ads ?? []).filter((a) => paper === "all" || a.paper === paper);
  const now = today();
  const pickable = form ? issues.filter((i) => i.paper === form.paper && i.date >= now).sort((a, b) => a.date.localeCompare(b.date)) : [];
  const toggle = (d: string) => form && setForm({ ...form, dates: form.dates.includes(d) ? form.dates.filter((x) => x !== d) : [...form.dates, d].sort() });

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-3xl">{t.printAds}</h1>
        {rights.canBook && !form && (
          <button className={btnPrimary} onClick={() => open(null)}>
            {t.book}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mb-3 text-sm text-warn">
          {perr(lang, error)}
        </p>
      )}

      {form && (
        <Card className="mb-5">
          <form onSubmit={submit} className="grid gap-3 text-sm sm:grid-cols-2">
            <h2 className="font-semibold sm:col-span-2">{editing ? t.edit : t.book}</h2>
            <label className="grid gap-1">
              {t.advertiser}
              <input className={inputCls} list="advertisers" value={form.advertiser} onChange={(e) => setForm({ ...form, advertiser: e.target.value })} required />
              <datalist id="advertisers">
                {advertisers.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </label>
            <label className="grid gap-1">
              {t.paper}
              <select className={inputCls} value={form.paper} onChange={(e) => setForm({ ...form, paper: e.target.value, dates: [] })}>
                {PRINT_PAPERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="grid gap-2 sm:col-span-2">
              <legend className="mb-1">{t.dates}</legend>
              <p className="text-xs text-secondary">{t.datesHint}</p>
              <div className="flex flex-wrap gap-2">
                {[...new Set([...pickable.map((i) => i.date), ...form.dates])].sort().map((d) => (
                  <label key={d} className={`cursor-pointer rounded-full border px-3 py-1 ${form.dates.includes(d) ? "border-ink bg-ink text-paper" : "border-chip"}`}>
                    <input type="checkbox" className="sr-only" checked={form.dates.includes(d)} onChange={() => toggle(d)} />
                    {longDay(d, lang)}
                  </label>
                ))}
                <span className="flex items-center gap-1">
                  <input type="date" className={`${inputCls} w-40`} value={extra} onChange={(e) => setExtra(e.target.value)} aria-label={t.addDate} />
                  <button type="button" className={btnGhost} disabled={!extra} onClick={() => (form.dates.includes(extra) || toggle(extra), setExtra(""))}>
                    {t.addDate}
                  </button>
                </span>
              </div>
            </fieldset>
            <label className="grid gap-1">
              {t.size}
              <select className={inputCls} value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })}>
                {AD_SIZE_NAMES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              {t.position}
              <select className={inputCls} value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value as AdPosition })}>
                {AD_POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {t.positions[p]}
                  </option>
                ))}
              </select>
              <span className="text-xs text-secondary">{t.positionHint}</span>
            </label>
            <label className="grid gap-1">
              {t.price}
              <input className={inputCls} inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.checked })} />
              {t.colour}
            </label>
            <label className="grid gap-1 sm:col-span-2">
              {t.notes}
              <textarea className={inputCls} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            <div className="flex gap-3 sm:col-span-2">
              <button className={btnPrimary} disabled={busy}>
                {t.save}
              </button>
              <button type="button" className={btnGhost} onClick={() => setForm(null)}>
                {t.close}
              </button>
            </div>
          </form>
        </Card>
      )}

      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {[{ id: "all", name: t.all }, ...PRINT_PAPERS].map((p) => (
          <button key={p.id} onClick={() => setPaper(p.id)} aria-pressed={paper === p.id} className={`rounded-full border px-3 py-1 ${paper === p.id ? "border-ink bg-ink text-paper" : "border-chip"}`}>
            {p.name}
          </button>
        ))}
      </div>

      {ads && !shown.length && <p className="text-secondary">{t.noPrintAds}</p>}
      {shown.length > 0 && (
        <Card>
          <ul className="divide-y divide-rule text-sm">
            {shown.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
                <span className="min-w-0 flex-1 basis-64">
                  <span className="block font-semibold">{a.advertiser}</span>
                  <span className="text-secondary">
                    {printPaper(a.paper)?.name} · {a.size} · {a.colour ? t.colour : t.bw}
                    {a.position && a.position !== "any" && <> · <b>{t.positions[a.position]}</b></>}
                    {a.price != null && ` · ${a.price.toLocaleString(lang === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD" })}`}
                  </span>
                  <span className="block text-secondary">{a.dates.map((d) => longDay(d, lang)).join(" · ")}</span>
                </span>
                {a.file ? (
                  <a href={`/api/print/ads/${a.id}/file`} className="rounded-full bg-ok-tint px-2.5 py-0.5 text-xs font-semibold text-good hover:underline">
                    {t.fileOk} · {t.download}
                  </a>
                ) : (
                  <span className="rounded-full bg-warn-tint px-2.5 py-0.5 text-xs font-semibold text-warn">{t.fileMissing}</span>
                )}
                {rights.canFile && (
                  <label className={`${btnGhost} cursor-pointer !px-3 !py-1.5 text-xs`} title={t.fileHint}>
                    {a.file ? t.replaceFile : t.uploadFile}
                    <input type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff" disabled={busy} onChange={(e) => e.target.files?.[0] && void upload(a, e.target.files[0])} />
                  </label>
                )}
                {rights.canBook && (
                  <span className="flex gap-3 text-xs">
                    <button className="underline" onClick={() => open(a)}>
                      {t.edit}
                    </button>
                    <button className="text-warn underline" onClick={() => void cancel(a)}>
                      {t.cancelAd}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
