"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { btnGhost, btnPrimary, Card } from "@/components/ui";
import { addDays, statusOf, todayIso } from "@/lib/data";
import { canUse, FORWARD, movesFor, type ArticleRow } from "@/lib/newsroom";
import { FILERS, LAYOUT, PAGE_VIEWERS, PLANNERS, printPaper, type Issue, type PrintAd } from "@/lib/print";
import { api } from "@/lib/store";

// Home: the first page after signing in, for every role. What is waiting for this person, each one click away,
// and the one or two things they usually start. Built only from what their role may read.

const T = {
  fr: {
    hello: "Bonjour", intro: "Voici ce qui vous attend.", nothing: "Rien en attente.", toPublish: "À publier", toPublishHint: "Approuvés par la rédaction : choisissez site web et app.", publish: "Publier", seePages: "Voir les pages", sent: "envoyé à l'imprimeur",
    writeFailed: "L'article n'a pas pu être créé. Vérifiez votre connexion et réessayez.",
    write: "Écrire un article", plan: "Planifier une édition", place: "Placer une annonce",
    toFix: "À corriger", toFixHint: "Renvoyés par la rédaction, avec la raison en haut de l'article.",
    drafts: "Vos brouillons", submitted: "Envoyés, en attente de la rédaction",
    mine: "Vos articles", withDesk: "Chez la rédaction", approved: "Approuvés (14 derniers jours)", rejected: "Refusés (14 derniers jours)",
    coming: "À venir", comingHint: "Dates de parution choisies par la rédaction, dans les deux prochaines semaines.",
    desk: "À traiter par vous", moves: { select: "À sélectionner", check: "À vérifier", approve: "À approuver" } as Record<string, string>,
    issues: "Prochaines éditions", printer: "imprimeur", layout: "Mettre en page", plan2: "Voir le plan",
    noIssue: "Aucune édition planifiée dans les trois prochaines semaines.",
    missing: "Annonces imprimées sans fichier", missingHint: "L'espace est réservé, le fichier manque.",
    ending: "Campagnes à renouveler", ends: "se termine le",
    all: "Tout voir", loading: "Chargement…",
    noIssueYet: "Approuvés pour l'impression, sans édition", noIssueYetHint: "Créez leur édition d'un clic dans Impression → Numéros.",
  },
  en: {
    hello: "Hello", intro: "Here is what is waiting for you.", nothing: "Nothing waiting.", toPublish: "To publish", toPublishHint: "Approved by the desk: choose website and app.", publish: "Publish", seePages: "See the pages", sent: "sent to the printer",
    writeFailed: "The article could not be created. Check your connection and try again.", write: "Write an article", plan: "Plan an edition", place: "Place an ad",
    toFix: "To correct", toFixHint: "Sent back by the desk, with the reason at the top of the article.",
    drafts: "Your drafts", submitted: "Submitted, waiting for the desk",
    mine: "Your articles", withDesk: "With the desk", approved: "Approved (last 14 days)", rejected: "Rejected (last 14 days)",
    coming: "Coming up", comingHint: "Publication dates set by the desk, in the next two weeks.",
    desk: "Waiting for you", moves: { select: "To select", check: "To check", approve: "To approve" } as Record<string, string>,
    issues: "Next editions", printer: "printer", layout: "Lay out pages", plan2: "See the plan",
    noIssue: "No edition planned in the next three weeks.",
    missing: "Print ads without their file", missingHint: "The space is held; the file is missing.",
    ending: "Campaigns to renew", ends: "ends",
    all: "See all", loading: "Loading…",
    noIssueYet: "Approved for print, not in an edition yet", noIssueYetHint: "Create their edition in one click under Print → Editions.",
  },
};

type Camp = { id: string; name: string; advertiserId: string; start: string; end: string };
type Adv = { id: string; name: string };

type Item = { key: string; href: string; title: string; sub?: string };

function List({ items }: { items: Item[] }) {
  return (
    <ul className="mt-2 divide-y divide-chip/60">
      {items.map((i) => (
        <li key={i.key} className="py-2">
          <Link href={i.href} className="font-medium hover:underline">
            {i.title}
          </Link>
          {i.sub && <span className="text-sm text-secondary"> · {i.sub}</span>}
        </li>
      ))}
    </ul>
  );
}

function Box({ title, hint, children, more, moreLabel }: { title: string; hint?: string; children: React.ReactNode; more?: string; moreLabel?: string }) {
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {more && (
          <Link href={more} className="text-sm underline">
            {moreLabel}
          </Link>
        )}
      </div>
      {hint && <p className="mt-1 text-sm text-secondary">{hint}</p>}
      {children}
    </Card>
  );
}

export default function Home() {
  const { me, lang, t: nt } = useNews();
  const t = T[lang];
  const [articles, setArticles] = useState<ArticleRow[] | null>(null);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [noIssue, setNoIssue] = useState<{ id: string; title: string; paper: string }[]>([]);
  const [ads, setAds] = useState<PrintAd[] | null>(null);
  const [camps, setCamps] = useState<{ campaigns: Camp[]; advertisers: Adv[] } | null>(null);
  const [pub, setPub] = useState<{ id: string; title: string; author: string }[] | null>(null);
  const news = canUse(me, "newsroom"), print = canUse(me, "print"), sell = canUse(me, "ads"), publishes = canUse(me, "publish");
  const today = todayIso();

  useEffect(() => {
    if (news) void api<{ articles: ArticleRow[] }>("GET", "/api/newsroom/articles").then((r) => setArticles(r.articles ?? []));
    if (print)
      void api<{ issues: Issue[]; waiting: { id: string; title: string; paper: string }[] }>("GET", "/api/print/issues").then((r) => {
        setIssues(r.issues ?? []);
        setNoIssue(r.waiting ?? []);
      });
    if (print && FILERS.includes(me.role)) void api<{ ads: PrintAd[] }>("GET", "/api/print/ads").then((r) => setAds(r.ads ?? []));
    if (publishes) void api<{ toPublish: { id: string; title: string; author: string }[] }>("GET", "/api/publish").then((r) => setPub(r.toPublish ?? []));
    if (sell) void api<{ campaigns: Camp[]; advertisers: Adv[] }>("GET", "/api/hub").then((r) => setCamps(r.campaigns ? r : { campaigns: [], advertisers: [] }));
  }, [news, print, sell, publishes, me.role]);

  const [writeFailed, setWriteFailed] = useState(false);
  async function write() {
    setWriteFailed(false);
    const r = await api<{ id: string }>("POST", "/api/newsroom/articles");
    if (r.id) window.location.assign(`/newsroom/${r.id}`);
    else setWriteFailed(true);
  }

  const day = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
  const mine = (articles ?? []).filter((a) => a.authorId === me.id);
  const toFix = mine.filter((a) => a.stage === "returned");
  const drafts = mine.filter((a) => a.stage === "draft");
  const sent = mine.filter((a) => a.stage === "submitted" || a.stage === "selected" || a.stage === "checked");
  const recent = (a: ArticleRow) => a.updatedAt.slice(0, 10) >= addDays(today, -14);
  const approved = mine.filter((a) => a.stage === "approved" && recent(a));
  const rejected = mine.filter((a) => a.stage === "rejected" && recent(a));
  const coming = mine.filter((a) => a.planned && a.planned >= today && a.planned <= addDays(today, 14) && a.stage !== "rejected").sort((x, y) => x.planned.localeCompare(y.planned));
  const groups = [
    { key: "drafts", title: t.drafts, list: drafts.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || "—" })) },
    { key: "desk", title: t.withDesk, list: sent.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || "—", sub: nt.stages[a.stage] + (a.planned ? ` · ${day(a.planned)}` : "") })) },
    { key: "ok", title: t.approved, list: approved.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || "—", sub: a.planned ? day(a.planned) : undefined })) },
    { key: "no", title: t.rejected, list: rejected.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || "—", sub: a.rejection ? `${a.rejection.by}: ${a.rejection.text.slice(0, 120)}` : undefined })) },
  ].filter((g) => g.list.length);
  const desk = FORWARD.map((m) => ({ m, list: (articles ?? []).filter((a) => movesFor(me, a).includes(m)) })).filter((g) => g.list.length);
  const next = (issues ?? []).filter((i) => i.date >= today && i.date <= addDays(today, 21)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  const noFile = (ads ?? []).filter((a) => !a.file && !a.deletedAt && a.dates.some((d) => d >= today));
  const ending = (camps?.campaigns ?? []).filter((c) => statusOf(c, today) === "renewSoon");
  const advName = (id: string) => camps?.advertisers.find((a) => a.id === id)?.name ?? "";
  const isWriter = me.role === "writer";

  const empty = <p className="mt-2 text-sm text-secondary">{t.nothing}</p>;
  const loading = <p className="mt-2 text-sm text-secondary">{t.loading}</p>;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">
            {t.hello}, {me.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-secondary">{t.intro}</p>
        </div>
        {writeFailed && (
          <p role="alert" className="w-full text-sm text-warn">
            {t.writeFailed}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {news && (
            <button onClick={() => void write()} className={isWriter ? btnPrimary : btnGhost}>
              + {t.write}
            </button>
          )}
          {publishes && (
            <Link href="/publish" className={me.role === "distributor" ? btnPrimary : btnGhost}>
              {t.publish}
            </Link>
          )}
          {print && LAYOUT.includes(me.role) && (
            <Link href="/print" className={me.role === "designer" ? btnPrimary : btnGhost}>
              {PLANNERS.includes(me.role) ? t.plan : t.issues}
            </Link>
          )}
          {sell && (
            <Link href="/place" className={me.role === "sales" ? btnPrimary : btnGhost}>
              {t.place}
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {publishes && (
          <Box title={`${t.toPublish}${pub ? ` · ${pub.length}` : ""}`} hint={t.toPublishHint} more="/publish" moreLabel={t.all}>
            {!pub ? loading : pub.length ? <List items={pub.slice(0, 6).map((a) => ({ key: a.id, href: "/publish", title: a.title || "—", sub: a.author }))} /> : empty}
          </Box>
        )}
        {news && toFix.length > 0 && (
          <Box title={`${t.toFix} · ${toFix.length}`} hint={t.toFixHint}>
            <List items={toFix.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || "—", sub: a.lastReturn ? `${a.lastReturn.by}: ${a.lastReturn.text.slice(0, 160)}` : undefined }))} />
          </Box>
        )}
        {news && !isWriter && (
          <Box title={t.desk} more="/newsroom" moreLabel={t.all}>
            {!articles ? loading : desk.length ? (
              desk.map((g) => (
                <div key={g.m} className="mt-3">
                  <p className="text-xs uppercase tracking-[0.06em] text-secondary">
                    {t.moves[g.m]} · {g.list.length}
                  </p>
                  <List items={g.list.slice(0, 4).map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || "—", sub: a.authorName }))} />
                </div>
              ))
            ) : (
              empty
            )}
          </Box>
        )}
        {news && (isWriter || groups.length > 0) && (
          <Box title={t.mine} more="/newsroom" moreLabel={t.all}>
            {!articles ? loading : groups.length ? (
              groups.map((g) => (
                <div key={g.key} className="mt-3">
                  <p className="text-xs uppercase tracking-[0.06em] text-secondary">
                    {g.title} · {g.list.length}
                  </p>
                  <List items={g.list.slice(0, 6)} />
                </div>
              ))
            ) : (
              empty
            )}
          </Box>
        )}
        {news && coming.length > 0 && (
          <Box title={`${t.coming} · ${coming.length}`} hint={t.comingHint}>
            <List items={coming.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: `${day(a.planned)} · ${a.title || "—"}`, sub: nt.stages[a.stage] }))} />
          </Box>
        )}
        {print && PLANNERS.includes(me.role) && noIssue.length > 0 && (
          <Box title={`${t.noIssueYet} · ${noIssue.length}`} hint={t.noIssueYetHint} more="/print" moreLabel={t.all}>
            <List items={noIssue.slice(0, 6).map((w) => ({ key: w.id + w.paper, href: "/print", title: w.title || "—", sub: printPaper(w.paper)?.name }))} />
          </Box>
        )}
        {print && (
          <Box title={t.issues} more="/print" moreLabel={t.all}>
            {!issues ? loading : next.length ? (
              <ul className="mt-2 divide-y divide-chip/60">
                {next.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <Link href={`/print/${i.id}`} className="font-medium hover:underline">
                        {printPaper(i.paper)?.name} · {day(i.date)}
                      </Link>
                      <span className="text-sm text-secondary">
                        {" "}
                        · {t.printer} {day(i.printerDeadline)}
                        {i.released ? ` · ${t.sent}` : ""}
                      </span>
                    </span>
                    {PAGE_VIEWERS.includes(me.role) && (
                      <a href={`/print/${i.id}/pages`} className="text-sm font-semibold underline">
                        {LAYOUT.includes(me.role) && !i.released ? t.layout : t.seePages} →
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-secondary">{t.noIssue}</p>
            )}
          </Box>
        )}
        {print && FILERS.includes(me.role) && (
          <Box title={t.missing} hint={t.missingHint} more="/print/ads" moreLabel={t.all}>
            {!ads ? loading : noFile.length ? (
              <List items={noFile.slice(0, 6).map((a) => ({ key: a.id, href: "/print/ads", title: a.advertiser, sub: `${printPaper(a.paper)?.name} · ${a.size} · ${day(a.dates.filter((d) => d >= today).sort()[0])}` }))} />
            ) : (
              empty
            )}
          </Box>
        )}
        {sell && (
          <Box title={t.ending} more="/campaigns" moreLabel={t.all}>
            {!camps ? loading : ending.length ? (
              <List items={ending.map((c) => ({ key: c.id, href: `/campaigns/${c.id}`, title: advName(c.advertiserId) || c.name, sub: `${c.name} · ${t.ends} ${day(c.end)}` }))} />
            ) : (
              empty
            )}
          </Box>
        )}
      </div>
    </>
  );
}
