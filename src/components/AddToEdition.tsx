"use client";

import Link from "next/link";
import { useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay, perr, pt } from "@/components/printUi";
import { btnGhost } from "@/components/ui";
import { printPaper, type Issue, type PrintAd } from "@/lib/print";
import type { PaperId } from "@/lib/data";
import { api } from "@/lib/store";

// Everything for one edition is gathered on its page: approved articles and ads are added from here.

const T = {
  fr: {
    addArticle: "+ Ajouter un article", addAd: "+ Ajouter une annonce", close: "Fermer", add: "Ajouter", loading: "Chargement…",
    artHint: "Articles approuvés qui ne sont pas encore dans cette édition.", noArt: "Aucun autre article approuvé.", otherPaper: "autre journal",
    newAd: "Réserver une nouvelle annonce", adHint: "Réservez une nouvelle annonce, ou repassez-en une déjà réservée dans ce journal. Son prix ne change pas : corrigez-le dans Annonces imprimées au besoin.", noAd: "Aucune autre annonce réservée dans ce journal.", runs: (d: string) => `dernière parution le ${d}`,
    onlySales: "Seuls l'admin et les ventes réservent des annonces.",
  },
  en: {
    addArticle: "+ Add an article", addAd: "+ Add an ad", close: "Close", add: "Add", loading: "Loading…",
    artHint: "Approved articles that are not in this edition yet.", noArt: "No other approved article.", otherPaper: "another newspaper",
    newAd: "Book a new ad", adHint: "Book a new ad, or run one already booked in this newspaper again. The booked ad's price stays the same: change it in Print ads if needed.", noAd: "No other ad booked in this newspaper.", runs: (d: string) => `last date ${d}`,
    onlySales: "Only the Admin and ad sales book ads.",
  },
};

type Choice = { id: string; title: string; author: string; words: number; papers: PaperId[]; thisPaper: boolean };

export function AddToEdition({ issue, kind, onAdded }: { issue: Issue; kind: "article" | "ad"; onAdded: () => void }) {
  const { lang } = useNews();
  const t = T[lang], p = pt(lang);
  const [open, setOpen] = useState(false);
  const [articles, setArticles] = useState<Choice[] | null>(null);
  const [ads, setAds] = useState<PrintAd[] | null>(null);
  const [canBook, setCanBook] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = `/api/print/issues/${encodeURIComponent(issue.id)}/articles`;

  async function load() {
    if (kind === "article") {
      const r = await api<{ choices: Choice[] }>("GET", url);
      return r.error ? setError(r.error) : setArticles(r.choices);
    }
    const r = await api<{ ads: PrintAd[]; canBook: boolean }>("GET", "/api/print/ads");
    if (r.error) return setError(r.error);
    setCanBook(r.canBook);
    setAds(r.ads.filter((a) => a.paper === issue.paper && !a.dates.includes(issue.date)).sort((a, b) => b.dates.at(-1)!.localeCompare(a.dates.at(-1)!)).slice(0, 40));
  }
  async function add(call: Promise<{ error?: string }>) {
    setBusy(true);
    const r = await call;
    setBusy(false);
    setError(r.error ?? "");
    await load();
    if (!r.error) onAdded();
  }

  if (!open)
    return (
      <button type="button" className={`${btnGhost} px-3! py-1.5! text-xs`} onClick={() => (setOpen(true), void load())}>
        {kind === "article" ? t.addArticle : t.addAd}
      </button>
    );
  const line = (id: string, title: string, note: string, call: () => Promise<{ error?: string }>) => (
    <li key={id} className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <b className="block truncate">{title}</b>
        <span className="text-secondary">{note}</span>
      </span>
      <button type="button" className="shrink-0 font-semibold underline" disabled={busy} onClick={() => void add(call())} aria-label={`${t.add}: ${title}`}>
        {t.add}
      </button>
    </li>
  );
  const list = kind === "article" ? articles : ads;
  return (
    <div data-add={kind} className="w-full rounded-lg border border-rule p-3 text-sm">
      <div className="mb-1 flex items-start justify-between gap-3">
        <span className="text-secondary">{kind === "article" ? t.artHint : canBook ? t.adHint : list ? t.onlySales : ""}</span>
        <button type="button" className="shrink-0 underline" onClick={() => setOpen(false)}>
          {t.close}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-warn">
          {perr(lang, error)}
        </p>
      )}
      {!list && !error && <p className="text-secondary">{t.loading}</p>}
      {kind === "ad" && canBook && (
        <Link href={`/print/ads?book=${issue.paper}~${issue.date}&back=1`} className={`${btnGhost} my-2 inline-block px-3! py-1.5! text-xs`}>
          {t.newAd}
        </Link>
      )}
      {list && !list.length && (kind === "article" || canBook) && <p className="text-secondary">{kind === "article" ? t.noArt : t.noAd}</p>}
      <ul className="max-h-72 divide-y divide-rule overflow-y-auto pr-2">
        {kind === "article"
          ? articles?.map((a) => line(a.id, a.title || p.untitled, [a.author, `${a.words} ${p.words}`, a.thisPaper ? "" : `${t.otherPaper} (${a.papers.map((x) => printPaper(x)?.name ?? "Bonjour Ontario").join(", ")})`].filter(Boolean).join(" · "), () => api("POST", url, { article: a.id, add: true })))
          : canBook && ads?.map((a) => line(a.id, a.advertiser, `${a.size} · ${t.runs(longDay(a.dates.at(-1)!, lang))}`, () => api("PATCH", `/api/print/ads/${a.id}`, { rev: a.rev, dates: [...a.dates, issue.date] })))}
      </ul>
    </div>
  );
}
