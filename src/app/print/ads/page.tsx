"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay, perr, pt, today } from "@/components/printUi";
import { btnGhost, btnPrimary, Card, inputCls, Spinner } from "@/components/ui";
import { canUse } from "@/lib/newsroom";
import { AD_SIZES, AD_SIZE_NAMES, adArea, PRINT_PAPERS, printPaper, shiftDate, type Issue, type PrintAd, AD_POSITIONS, type AdPlace, type AdPosition } from "@/lib/print";
import { deadlinesOf, DEFAULT_RULES, editionName, isEditionDay, numberOf, ruleOf, sharedEditions } from "@/lib/rules";
import { api } from "@/lib/store";
import { useRules } from "@/lib/useRules";

type Ad = PrintAd & { places: Record<string, AdPlace> };
const PLACE_CLS: Record<AdPlace["state"], string> = {
  waiting: "bg-panel text-secondary", none: "bg-panel text-secondary", offPage: "bg-warn-tint text-warn", onPage: "bg-ok-tint text-good", sent: "bg-ok-tint text-good", missed: "bg-warn-tint text-warn",
};
type Form = { advertiser: string; papers: string[]; dates: string[]; size: string; colour: boolean; position: AdPosition; prices: Record<string, string>; notes: string };
const BLANK: Form = { advertiser: "", papers: [], dates: [], size: "1/4 page", colour: false, position: "any", prices: {}, notes: "" };
const FILE_TYPES = ".pdf,.jpg,.jpeg,.png,.tif,.tiff";
const MAX_FILE = 4 * 1024 * 1024; // as MAX_AD_FILE on the server

export default function PrintAds() {
  const { me, lang } = useNews();
  const t = pt(lang);
  const [ads, setAds] = useState<Ad[] | null>(null);
  const [rights, setRights] = useState({ canBook: false, canFile: false, canPlan: false, canSeePages: false });
  const [issues, setIssues] = useState<Issue[]>([]);
  const [advertisers, setAdvertisers] = useState<string[]>([]);
  const [paper, setPaper] = useState("all");
  const [form, setForm] = useState<Form | null>(null);
  const prefilled = useRef(false);
  const [editing, setEditing] = useState<PrintAd | null>(null);
  const [other, setOther] = useState<number | null>(null); // the date line showing a calendar ("Another day…")
  const [error, setError] = useState("");
  const [picture, setPicture] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(""); // the booking whose file is on its way, or "form"

  const rules = useRules() ?? DEFAULT_RULES;

  const load = useCallback(async () => {
    const [a, i] = await Promise.all([
      api<{ ads: Ad[]; canBook: boolean; canFile: boolean; canPlan: boolean; canSeePages: boolean }>("GET", "/api/print/ads"),
      api<{ issues: Issue[] }>("GET", "/api/print/issues"),
    ]);
    if (a.error || i.error) {
      setError(a.error || i.error || "");
    } else {
      setAds(a.ads);
      setRights({ canBook: a.canBook, canFile: a.canFile, canPlan: a.canPlan, canSeePages: a.canSeePages });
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
      setForm({ ...BLANK, papers: [m[1]], dates: [m[2]] });
    }
  }, [rights.canBook]);

  // One line per edition the ad runs in: the coming dates from the publishing rules, whether or not the edition exists yet
  const now = today();
  const datesFor = (ps: string[]) => sharedEditions(rules, ps, now);
  const regular = (ps: string[], d: string) => ps.every((p) => isEditionDay(ruleOf(rules, p), d));
  const issueOf = (p: string, d: string) => issues.find((i) => i.paper === p && i.date === d);
  // For an ad in several papers: true as soon as one of them is concerned
  const sentOut = (ps: string[], d: string) => ps.some((p) => issueOf(p, d)?.released);
  const isLate = (ps: string[], d: string) => (ps.length ? ps : [""]).some((p) => (issueOf(p, d)?.adDeadline ?? deadlinesOf(ruleOf(rules, p), d).adDeadline) < now);
  /** The first date still open for ads. */
  const firstOpen = (ps: string[]) => datesFor(ps).find((d) => !sentOut(ps, d) && !isLate(ps, d)) ?? "";
  /** The date after the last one chosen. */
  const nextFree = (ps: string[], dates: string[]) => {
    const last = [...dates].sort().at(-1) ?? "";
    return sharedEditions(rules, ps, shiftDate(last > now ? last : now, 1)).find((d) => !sentOut(ps, d)) ?? "";
  };
  /** The papers chosen: the dates stay, except those already at the printer for one of them, or when one of
      them does not come out (a day typed by hand stays). */
  function setPapers(papers: string[], prices = form?.prices ?? {}) {
    if (!form) return;
    const dates = form.dates.filter((d) => !sentOut(papers, d) && (regular(papers, d) || !regular(form.papers.length ? form.papers : ["metropolitain"], d)));
    if (dates.length !== form.dates.length) setOther(null);
    // A price typed before any paper was ticked goes to the first one
    if (prices[""] && papers.length) prices = { [papers[0]]: prices[""] };
    setForm({ ...form, papers, prices, dates: dates.length ? dates : [firstOpen(papers)] });
  }
  const setDate = (n: number, d: string) => form && setForm({ ...form, dates: form.dates.map((x, k) => (k === n ? d : x)) });

  function open(ad: PrintAd | null) {
    setEditing(ad);
    setOther(null);
    setPicture(null);
    setError("");
    setForm(ad ? { advertiser: ad.advertiser, papers: [ad.paper], dates: ad.dates, size: ad.size, colour: ad.colour, position: ad.position ?? "any", prices: { [ad.paper]: ad.price == null ? "" : String(ad.price) }, notes: ad.notes } : { ...BLANK, dates: [firstOpen([])] });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = form!;
    if (!f.papers.length) return setError("paper");
    if (picture && picture.size > MAX_FILE) return setError("adFileSize"); // said before anything is booked
    setBusy(true);
    const { papers, prices, ...rest } = f;
    const of = (p: string) => ({ paper: p, price: (prices[p] ?? "").trim() });
    const r: { error?: string; ids?: string[] } = editing
      ? await api("PATCH", `/api/print/ads/${editing.id}`, { ...rest, ...of(papers[0]), rev: editing.rev })
      : await api<{ ids: string[] }>("POST", "/api/print/ads", { ...rest, papers: papers.map(of) });
    // One picture for every booking; if it fails, the bookings stay and "Upload file" is next to each
    let failed = false;
    if (!r.error && picture) setSending("form");
    if (!r.error && picture && r.ids) for (const id of r.ids) failed = !!(await sendFile(id, 1, picture)).error || failed;
    setSending("");
    setBusy(false);
    setError(r.error ?? (failed ? "adFileLater" : ""));
    // Booked from an edition's page (&back=1): return to it
    const back = new URLSearchParams(window.location.search).get("back") && !editing && f.papers.length && issueOf(f.papers[0], f.dates[0]);
    if (!r.error && !failed && back) return window.location.assign(`/print?open=${back.id}`);
    if (!r.error) {
      setForm(null);
      await load();
    }
  }

  /** Creates the missing edition, then opens it (its number of pages can be changed there). */
  async function createEdition(p: string, date: string) {
    setBusy(true);
    const r = await api<{ id: string }>("POST", "/api/print/issues", { paper: p, date });
    setBusy(false);
    if (r.error) {
      setError(r.error);
      return load();
    }
    window.location.assign(`/print/${r.id}`);
  }

  async function cancel(ad: PrintAd) {
    if (!window.confirm(t.cancelSure)) return;
    const r = await api("DELETE", `/api/print/ads/${ad.id}`, { rev: ad.rev });
    setError(r.error ?? "");
    await load();
  }

  const sendFile = (id: string, rev: number, file: File): Promise<{ error?: string }> => {
    const body = new FormData();
    body.set("file", file);
    body.set("rev", String(rev));
    return fetch(`/api/print/ads/${id}/file`, { method: "POST", body })
      .then(async (x) => (x.ok ? {} : ((await x.json().catch(() => ({ error: x.status === 413 ? "adFileSize" : "server" }))) as { error?: string })))
      .catch(() => ({ error: "network" }));
  };
  async function upload(ad: PrintAd, file: File) {
    setBusy(true);
    setSending(ad.id);
    const r = await sendFile(ad.id, ad.rev, file);
    setSending("");
    setBusy(false);
    setError(r.error ?? "");
    await load();
  }

  const shown = (ads ?? []).filter((a) => paper === "all" || a.paper === paper);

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
          <form onSubmit={submit} onChange={() => setError("")} className="grid gap-3 text-sm sm:grid-cols-2">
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
            {editing ? (
              <label className="grid gap-1">
                {t.paper}
                <select className={inputCls} value={form.papers[0]} onChange={(e) => setPapers([e.target.value], { [e.target.value]: form.prices[form.papers[0]] ?? "" })}>
                  {PRINT_PAPERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <fieldset className="grid content-start gap-1">
                <legend className="mb-1">{t.papersPick}</legend>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                  {PRINT_PAPERS.map((p) => (
                    <label key={p.id} className="flex items-center gap-2">
                      <input type="checkbox" value={p.id} checked={form.papers.includes(p.id)} onChange={(e) => setPapers(PRINT_PAPERS.map((x) => x.id as string).filter((x) => (x === p.id ? e.target.checked : form.papers.includes(x))))} />
                      {p.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset className="grid gap-2 sm:col-span-2">
              <legend className="mb-1">{t.dates}</legend>
              {form.dates.map((d, n) => (
                <div key={n} className="flex flex-wrap items-center gap-3">
                  {other === n ? (
                    <input type="date" required min={now} className={`${inputCls} sm:w-80`} value={d} onChange={(e) => setDate(n, e.target.value)} aria-label={t.otherDay} />
                  ) : (
                    <select required className={`${inputCls} sm:w-80`} value={d} onChange={(e) => (e.target.value === "other" ? (setOther(n), setDate(n, "")) : setDate(n, e.target.value))} aria-label={`${t.dates} ${n + 1}`}>
                      <option value="" disabled>
                        {t.pickDate}
                      </option>
                      {[...new Set([...datesFor(form.papers), d])].filter(Boolean).sort().map((x) => (
                        <option key={x} value={x} disabled={x !== d && (sentOut(form.papers, x) || form.dates.includes(x))}>
                          {[form.papers.length === 1 && editionName(numberOf(ruleOf(rules, form.papers[0]), x), lang), longDay(x, lang)].filter(Boolean).join(" · ")}
                          {sentOut(form.papers, x) ? ` · ${t.dateSent}` : x >= now && isLate(form.papers, x) ? ` · ${t.dateLate}` : ""}
                        </option>
                      ))}
                      <option value="other">{t.otherDay}</option>
                    </select>
                  )}
                  {form.dates.length > 1 && (
                    <button type="button" className="text-xs underline" onClick={() => (setOther(null), setForm({ ...form, dates: form.dates.filter((_, k) => k !== n) }))} aria-label={`${t.removeDate} ${d && longDay(d, lang)}`}>
                      {t.removeDate}
                    </button>
                  )}
                  {d && form.papers.some((p) => !regular([p], d)) && <span className="text-xs text-warn">{t.notRegular(form.papers.filter((p) => !regular([p], d)).map((p) => printPaper(p)?.name).join(", "))}</span>}
                </div>
              ))}
              {form.papers.length > 1 && <span className="text-xs text-secondary">{t.sharedOnly}</span>}
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={`${btnGhost} !px-3 !py-1.5 text-xs`} disabled={form.dates.length >= 60 || form.dates.includes("")} onClick={() => (setOther(null), setForm({ ...form, dates: [...form.dates, nextFree(form.papers, form.dates)] }))}>
                  {t.addWeek}
                </button>
                <span className="text-xs text-secondary">{t.runs(new Set(form.dates.filter(Boolean)).size)}{form.papers.length > 1 && ` ${t.inEach(form.papers.length)}`}</span>
              </div>
            </fieldset>
            <div className="flex items-start gap-4">
              <label className="grid min-w-0 flex-1 gap-1">
                {t.size}
                <select className={inputCls} value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })}>
                  {AD_SIZE_NAMES.map((s) => (
                    <option key={s} value={s}>
                      {t.sizeNames[s] ?? s}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-secondary">{t.sizeHint(Math.round(adArea(form.size) / 20))}</span>
              </label>
              <SizePicture size={form.size} />
            </div>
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
            {form.papers.length > 1 ? (
              <fieldset className="grid gap-2">
                <legend className="mb-1">{t.priceEach}</legend>
                {form.papers.map((p) => (
                  <label key={p} className="flex items-center gap-3">
                    <span className="w-32 shrink-0">{printPaper(p)?.name}</span>
                    <input className={inputCls} inputMode="decimal" value={form.prices[p] ?? ""} onChange={(e) => setForm({ ...form, prices: { ...form.prices, [p]: e.target.value } })} />
                  </label>
                ))}
              </fieldset>
            ) : (
              <label className="grid gap-1">
                {t.price}
                <input className={inputCls} inputMode="decimal" value={form.prices[form.papers[0] ?? ""] ?? ""} onChange={(e) => setForm({ ...form, prices: { [form.papers[0] ?? ""]: e.target.value } })} />
              </label>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.checked })} />
              {t.colour}
            </label>
            <label className="grid gap-1 sm:col-span-2">
              {t.notes}
              <textarea className={inputCls} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            {!editing && (
              <label className="grid gap-1 sm:col-span-2">
                {t.adPicture}
                <input type="file" className="text-sm file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-solid file:border-ink file:bg-transparent file:px-3 file:py-1.5 file:text-xs file:font-semibold" accept={FILE_TYPES} onChange={(e) => setPicture(e.target.files?.[0] ?? null)} />
                <span className="text-xs text-secondary">{t.adPictureHint}</span>
              </label>
            )}
            <div className="flex gap-3 sm:col-span-2">
              <button className={`${btnPrimary} inline-flex items-center gap-2`} disabled={busy}>
                {busy && <Spinner />}
                {sending === "form" ? t.uploading : busy ? t.savingAd : t.save}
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
                  {a.dates.map((d) => {
                    const at = a.places[d];
                    return (
                      <span key={d} className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-secondary">{longDay(d, lang)}</span>
                        {at && (
                          <span data-state={at.state} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PLACE_CLS[at.state]}`}>
                            {t.places[at.state](at.pages.join(", "))}
                          </span>
                        )}
                        {at?.state === "waiting" && rights.canPlan && (
                          <button className="text-xs underline" disabled={busy} onClick={() => void createEdition(a.paper, d)}>
                            {t.createEdition}
                          </button>
                        )}
                        {at && rights.canSeePages && !["waiting", "none"].includes(at.state) && (
                          <Link className="text-xs underline" href={`/print/${at.issue}/pages`} prefetch={false}>
                            {t.seePages}
                          </Link>
                        )}
                      </span>
                    );
                  })}
                </span>
                {a.file ? (
                  <a href={`/api/print/ads/${a.id}/file`} className="rounded-full bg-ok-tint px-2.5 py-0.5 text-xs font-semibold text-good hover:underline">
                    {t.fileOk} · {t.download}
                  </a>
                ) : (
                  <span className="rounded-full bg-warn-tint px-2.5 py-0.5 text-xs font-semibold text-warn">{t.fileMissing}</span>
                )}
                {rights.canFile && (
                  <label className={`${btnGhost} inline-flex items-center gap-2 ${busy ? "cursor-wait opacity-50" : "cursor-pointer"} !px-3 !py-1.5 text-xs`} title={t.fileHint}>
                    {sending === a.id && <Spinner />}
                    {sending === a.id ? t.uploading : a.file ? t.replaceFile : t.uploadFile}
                    <input type="file" className="sr-only" accept={FILE_TYPES} disabled={busy} onChange={(e) => e.target.files?.[0] && void upload(a, e.target.files[0])} />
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

/** A small newspaper page with the ad's share of it filled in: 10 ad columns by 200 agate lines, 11 × 15 in. */
function SizePicture({ size }: { size: string }) {
  const [w, h] = AD_SIZES[size]?.[0] ?? [0, 0];
  return (
    <svg viewBox="0 0 110 150" className="h-24 w-auto shrink-0" aria-hidden="true" data-size={size}>
      <rect x="0.5" y="0.5" width="109" height="149" rx="2" fill="#fff" stroke="#9a978f" />
      {Array.from({ length: 17 }, (_, k) => (
        <line key={k} x1="6" x2="104" y1={10 + k * 8} y2={10 + k * 8} stroke="#dedbd2" strokeWidth="2" />
      ))}
      <rect x="5" y={145 - h * 0.7} width={w * 10} height={h * 0.7} fill="#1f3a2e" />
    </svg>
  );
}
