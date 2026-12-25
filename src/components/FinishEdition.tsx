"use client";

import { useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay, perr, today } from "@/components/printUi";
import { btnGhost, btnPrimary } from "@/components/ui";
import type { Issue, PagesDone } from "@/lib/print";
import { api } from "@/lib/store";

// The four steps of an edition, in order: articles, ads, pages, printer. Articles and ads open under their line. The last one is a person's
// word: the Hub does not send the PDF, so it cannot check that it left.

const s = (n: number) => (n === 1 ? "" : "s");
const T = {
  fr: {
    left: (n: number, d: string) => (n < 0 ? `Le fichier devait partir le ${d}.` : n === 0 ? "Le fichier part chez l'imprimeur aujourd'hui." : `Encore ${n} jour${s(n)} avant l'envoi à l'imprimeur (${d}).`),
    articles: "Articles", noArticles: "Aucun pour l'instant", artLeft: (n: number, of: number) => `${n} sur ${of} à approuver`, artOk: (n: number) => `${n} prêt${s(n)}`, open1: "Ouvrir", close1: "Fermer",
    ads: "Annonces", noAds: "Aucune réservée (facultatif)", adLeft: (n: number, of: number) => `${n} fichier${s(n)} manquant${s(n)} sur ${of}`, adOk: (n: number) => `${n} annonce${s(n)}, fichier${s(n)} reçu${s(n)}`, adDue: (d: string) => `à remettre le ${d}, fin de journée`,
    pages: "Pages", notSaved: "Pas encore mises en page", pgs: (a: number, n: number) => `${a} sur ${n} approuvées`, open: "Mettre en page",
    send: "Imprimeur", sendHow: "Envoyez-lui le PDF des pages, puis marquez l'édition comme envoyée.", mark: "Marquer comme envoyée", sent: (by: string, at: string) => `Marquée comme envoyée par ${by} (${at}). Les pages sont verrouillées.`, reopen: "Rouvrir",
    sure: "Il reste des étapes à finir. Marquer quand même comme envoyée ?", yes: "Oui, marquer comme envoyée", cancel: "Annuler", done: "fait", todo: "à faire", none: "rien à faire",
  },
  en: {
    left: (n: number, d: string) => (n < 0 ? `The file was due at the printer on ${d}.` : n === 0 ? "The file goes to the printer today." : `${n} day${s(n)} left before it goes to the printer (${d}).`),
    articles: "Articles", noArticles: "None yet", artLeft: (n: number, of: number) => `${n} of ${of} still to approve`, artOk: (n: number) => `${n} ready`, open1: "Open", close1: "Close",
    ads: "Ads", noAds: "None booked (optional)", adLeft: (n: number, of: number) => `${n} of ${of} file${s(of)} missing`, adOk: (n: number) => `${n} ad${s(n)}, file${s(n)} received`, adDue: (d: string) => `due ${d}, end of day`,
    pages: "Pages", notSaved: "Not laid out yet", pgs: (a: number, n: number) => `${a} of ${n} approved`, open: "Lay out pages",
    send: "Printer", sendHow: "Email them the PDF of the pages, then mark the edition as sent.", mark: "Mark as sent", sent: (by: string, at: string) => `Marked as sent by ${by} (${at}). The pages are locked.`, reopen: "Reopen",
    sure: "Some steps are not finished. Mark it as sent anyway?", yes: "Yes, mark as sent", cancel: "Cancel", done: "done", todo: "to do", none: "nothing to do",
  },
};

export function FinishEdition({ issue, articles, articlesDue, ads, pagesDone: p, canPlan, onChange, lists }: { issue: Issue; articles: { ready: boolean }[]; articlesDue: string; ads: { file: unknown }[]; pagesDone: PagesDone; canPlan: boolean; onChange: () => void; lists: { articles: React.ReactNode; ads: React.ReactNode } }) {
  const { lang } = useNews();
  const t = T[lang];
  const [open, setOpen] = useState<"" | "articles" | "ads">("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const desk = articles.filter((a) => !a.ready).length, noFile = ads.filter((a) => !a.file).length;
  const days = Math.round((Date.parse(issue.printerDeadline) - Date.parse(today())) / 86_400_000);
  const laidOut = p.saved && p.pages > 0 && p.approved >= p.pages;
  const ready = articles.length > 0 && !desk && !noFile && laidOut;
  const pagesUrl = `/print/${encodeURIComponent(issue.id)}/pages`;
  const toggle = (id: "articles" | "ads") => (
    <button type="button" aria-expanded={open === id} className="font-semibold underline" onClick={() => setOpen(open === id ? "" : id)}>
      {open === id ? t.close1 : t.open1}
    </button>
  );
  const steps = [
    { id: "articles", ok: articles.length > 0 && !desk, label: t.articles, note: !articles.length ? `${t.noArticles} · ${t.adDue(longDay(articlesDue, lang))}` : desk ? `${t.artLeft(desk, articles.length)} · ${t.adDue(longDay(articlesDue, lang))}` : t.artOk(articles.length), go: toggle("articles") },
    { id: "ads", ok: !noFile, label: t.ads, note: !ads.length ? t.noAds : noFile ? `${t.adLeft(noFile, ads.length)} · ${t.adDue(longDay(issue.adDeadline, lang))}` : t.adOk(ads.length), go: toggle("ads") },
    // A plain link: the page editor is a static page
    { id: "pages", ok: laidOut, label: t.pages, note: p.saved ? t.pgs(p.approved, p.pages) : t.notSaved, go: canPlan ? <a href={pagesUrl} className={ready ? btnGhost : btnPrimary}>{t.open}</a> : null },
  ];

  async function mark(action: "release" | "reopen") {
    if (action === "release" && !ready && !sure) return setSure(true);
    setBusy(true);
    const r = await api("POST", `/api/publish/issues/${encodeURIComponent(issue.id)}`, { action });
    setBusy(false);
    setSure(false);
    setError(r.error ?? "");
    if (!r.error) onChange();
  }

  const row = (id: string, ok: boolean, label: string, note: string, go: React.ReactNode) => (
    <li key={id} data-step={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
      <span role="img" aria-label={id === "ads" && !ads.length ? t.none : ok ? t.done : t.todo} className={`grid size-6 shrink-0 place-items-center rounded-full text-sm font-semibold ${ok && !(id === "ads" && !ads.length) ? "bg-ok-tint text-good" : "border border-chip text-secondary"}`}>
        {/* No ad booked is not "done": there is nothing to do */}
        {id === "ads" && !ads.length ? "–" : ok ? "✓" : ""}
      </span>
      <span className="min-w-0 flex-1 basis-60">
        <b>{label}</b> <span className="ml-1 text-secondary">{note}</span>
      </span>
      {go}
      {open === id && <div className="w-full pb-2 pl-9 pt-2">{lists[id as "articles" | "ads"]}</div>}
    </li>
  );

  return (
    <div className="mb-4 text-sm">
      {!issue.released && <p className={`mt-0.5 ${days <= 1 ? "font-semibold text-warn" : "text-secondary"}`}>{t.left(days, longDay(issue.printerDeadline, lang))}</p>}
      <ol className="mt-1 divide-y divide-rule">
        {steps.map((x) => row(x.id, x.ok, x.label, x.note, x.go))}
        {row(
          "send",
          !!issue.released,
          t.send,
          issue.released ? t.sent(issue.released.by, new Date(issue.released.at).toLocaleString(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "medium", timeStyle: "short" })) : t.sendHow,
          canPlan &&
            (issue.released ? (
              <button type="button" className={btnGhost} disabled={busy} onClick={() => void mark("reopen")}>
                {t.reopen}
              </button>
            ) : (
              !sure && (
                <button type="button" className={ready ? btnPrimary : "font-semibold underline disabled:opacity-40"} disabled={busy || !p.saved} onClick={() => void mark("release")}>
                  {t.mark}
                </button>
              )
            )),
        )}
      </ol>
      {sure && (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-3 rounded-lg bg-warn-tint px-3 py-2.5">
          <span className="flex-1 basis-60">{t.sure}</span>
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => void mark("release")}>
            {t.yes}
          </button>
          <button type="button" className="underline" onClick={() => setSure(false)}>
            {t.cancel}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-warn">
          {perr(lang, error)}
        </p>
      )}
    </div>
  );
}
