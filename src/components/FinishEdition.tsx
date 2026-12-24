"use client";

import Link from "next/link";
import { useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay, perr, today } from "@/components/printUi";
import { btnGhost, btnPrimary, Card } from "@/components/ui";
import type { Issue, PagesDone } from "@/lib/print";
import { api } from "@/lib/store";

// The steps left before an edition goes to the printer, in order, at the top of its page. The last one is a person's
// word: the Hub does not send the PDF, so it cannot check that it left.

const s = (n: number) => (n === 1 ? "" : "s");
const T = {
  fr: {
    title: "Terminer cette édition", left: (n: number, d: string) => (n < 0 ? `Le fichier devait partir le ${d}.` : n === 0 ? "Le fichier part chez l'imprimeur aujourd'hui." : `Encore ${n} jour${s(n)} avant l'envoi à l'imprimeur (${d}).`),
    articles: "Articles approuvés", noArticles: "Aucun article dans cette édition", artLeft: (n: number, of: number) => `${n} sur ${of} à approuver`, artOk: (n: number) => `${n} prêt${s(n)}`, see: "Voir les articles",
    ads: "Fichiers des annonces reçus", noAds: "Aucune annonce réservée", adLeft: (n: number, of: number) => `${n} fichier${s(n)} manquant${s(n)} sur ${of}`, adOk: (n: number) => `${n} reçu${s(n)}`, adDue: (d: string) => `à remettre le ${d}, fin de journée`, addFiles: "Ajouter les fichiers",
    pages: "Pages approuvées", notSaved: "Mise en page pas encore enregistrée", pgs: (a: number, n: number) => `${a} sur ${n}`, open: "Mettre en page",
    send: "PDF envoyé à l'imprimeur", sendHow: "Ouvrez les pages, cliquez sur Export PDF, envoyez le fichier vous-même, puis marquez l'édition comme envoyée.", mark: "Marquer comme envoyée", sent: (by: string, at: string) => `Marquée comme envoyée par ${by} (${at}). Les pages sont verrouillées.`, reopen: "Rouvrir",
    sure: "Il reste des étapes à finir. Marquer quand même comme envoyée ?", yes: "Oui, marquer comme envoyée", cancel: "Annuler", done: "fait", todo: "à faire",
  },
  en: {
    title: "Finish this edition", left: (n: number, d: string) => (n < 0 ? `The file was due at the printer on ${d}.` : n === 0 ? "The file goes to the printer today." : `${n} day${s(n)} left before it goes to the printer (${d}).`),
    articles: "Articles approved", noArticles: "No article in this edition", artLeft: (n: number, of: number) => `${n} of ${of} still to approve`, artOk: (n: number) => `${n} ready`, see: "See the articles",
    ads: "Ad files received", noAds: "No ad booked", adLeft: (n: number, of: number) => `${n} of ${of} file${s(of)} missing`, adOk: (n: number) => `${n} received`, adDue: (d: string) => `due ${d}, end of day`, addFiles: "Add the files",
    pages: "Pages approved", notSaved: "Pages not laid out and saved yet", pgs: (a: number, n: number) => `${a} of ${n}`, open: "Lay out pages",
    send: "PDF sent to the printer", sendHow: "Open the pages, click Export PDF, send the file yourself, then mark the edition as sent.", mark: "Mark as sent", sent: (by: string, at: string) => `Marked as sent by ${by} (${at}). The pages are locked.`, reopen: "Reopen",
    sure: "Some steps are not finished. Mark it as sent anyway?", yes: "Yes, mark as sent", cancel: "Cancel", done: "done", todo: "to do",
  },
};

export function FinishEdition({ issue, articles, articlesDue, ads, pagesDone: p, canPlan, onChange }: { issue: Issue; articles: { ready: boolean }[]; articlesDue: string; ads: { file: unknown }[]; pagesDone: PagesDone; canPlan: boolean; onChange: () => void }) {
  const { lang } = useNews();
  const t = T[lang];
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const desk = articles.filter((a) => !a.ready).length, noFile = ads.filter((a) => !a.file).length;
  const days = Math.round((Date.parse(issue.printerDeadline) - Date.parse(today())) / 86_400_000);
  const pagesUrl = `/print/${encodeURIComponent(issue.id)}/pages`;
  const steps = [
    { id: "articles", ok: articles.length > 0 && !desk, label: t.articles, note: !articles.length ? `${t.noArticles} · ${t.adDue(longDay(articlesDue, lang))}` : desk ? `${t.artLeft(desk, articles.length)} · ${t.adDue(longDay(articlesDue, lang))}` : t.artOk(articles.length), go: articles.length ? <a href="#articles" className="underline">{t.see}</a> : null },
    { id: "ads", ok: !noFile, label: t.ads, note: !ads.length ? t.noAds : noFile ? `${t.adLeft(noFile, ads.length)} · ${t.adDue(longDay(issue.adDeadline, lang))}` : t.adOk(ads.length), go: noFile ? <Link href="/print/ads" className="underline">{t.addFiles}</Link> : null },
    // A plain link: the page editor is a static page
    { id: "pages", ok: p.saved && p.pages > 0 && p.approved >= p.pages, label: t.pages, note: p.saved ? t.pgs(p.approved, p.pages) : t.notSaved, go: canPlan ? <a href={pagesUrl} className="underline">{t.open}</a> : null },
  ];
  const ready = steps.every((x) => x.ok);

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
      <span role="img" aria-label={ok ? t.done : t.todo} className={`grid size-6 shrink-0 place-items-center rounded-full text-sm font-semibold ${ok ? "bg-ok-tint text-good" : "border border-chip text-secondary"}`}>
        {ok ? "✓" : ""}
      </span>
      <span className="min-w-0 flex-1 basis-60">
        <b>{label}</b>
        <span className="block text-secondary">{note}</span>
      </span>
      {go}
    </li>
  );

  return (
    <Card className="mb-5 text-sm">
      <h2 className="text-base font-semibold">{t.title}</h2>
      {!issue.released && <p className={`mt-0.5 ${days <= 1 ? "font-semibold text-warn" : "text-secondary"}`}>{t.left(days, longDay(issue.printerDeadline, lang))}</p>}
      <ol className="mt-2 divide-y divide-rule">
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
                <button type="button" className={ready ? btnPrimary : btnGhost} disabled={busy || !p.saved} onClick={() => void mark("release")}>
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
    </Card>
  );
}
