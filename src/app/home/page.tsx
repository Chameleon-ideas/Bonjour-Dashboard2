"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { PaperLogo } from "@/components/PaperLogo";
import { btnGhost, btnPrimary, Card } from "@/components/ui";
import { addDays, statusOf, surface, todayIso } from "@/lib/data";
import { canUse, FORWARD, movesFor, type ArticleRow, type Stage } from "@/lib/newsroom";
import { FILERS, LAYOUT, PAGE_VIEWERS, PLANNERS, printPaper, type Issue, type PrintAd } from "@/lib/print";
import { api } from "@/lib/store";

// Home: the first page after signing in, for every role. What is waiting for this person, each one click away,
// and the one or two things they usually start. Built only from what their role may read.

const T = {
  fr: {
    hello: "Bonjour", intro: "Voici ce qui vous attend.", toPublish: "À publier", toPublishHint: "Approuvés, mais pas encore publiés en ligne.", seePages: "Voir les pages", sent: "envoyé à l'imprimeur",
    writeFailed: "L'article n'a pas pu être créé. Vérifiez votre connexion et réessayez.",
    write: "Écrire un article", plan: "Planifier une édition", place: "Placer une annonce",
    toFix: "À corriger", toFixHint: "Renvoyés par la rédaction, avec la raison en haut de l'article.",
    drafts: "Vos brouillons", submitted: "Envoyés, en attente de la rédaction",
    mine: "Vos articles", withDesk: "Chez la rédaction", approved: "Approuvés (14 derniers jours)", rejected: "Refusés (14 derniers jours)",
    coming: "À venir", comingHint: "Articles à paraître dans les deux prochaines semaines.", noComing: "Aucun article daté dans les deux prochaines semaines.",
    tiles: { desk: ["À approuver", "Articles qui vous attendent"], fix: ["À corriger", "Renvoyés par la rédaction"], drafts: ["Brouillons", "Pas encore envoyés"], sent: ["Chez la rédaction", "En attente de révision"], coming: ["À venir", "Articles, d'ici deux semaines"], running: ["Annonces en ligne", "Paraissent en ce moment"], missing: ["Fichiers manquants", "Annonces imprimées"], ending: ["À renouveler", "Finissent d'ici 14 jours"] } as Record<string, [string, string]>,
    others: "Vos autres articles", inDays: (n: number) => (n <= 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`), toPrinter: "À l'imprimeur", pagesOk: (a: number, n: number) => `${a} / ${n} pages approuvées`,
    desk: "À traiter par vous", moves: { approve: "À réviser et approuver" } as Record<string, string>,
    issues: "Prochaines éditions", printer: "imprimeur", layout: "Mettre en page", plan2: "Voir le plan",
    noIssue: "Aucune édition planifiée dans les trois prochaines semaines.",
    missing: "Annonces imprimées sans fichier", missingHint: "L'espace est réservé, le fichier manque.",
    ending: "Campagnes à renouveler", ends: "se termine le",
    all: "Tout voir", loading: "Chargement…",
    noIssueYet: "Approuvés pour l'impression, sans édition", noIssueYetHint: "Créez leur édition d'un clic dans Impression → Éditions.",
  },
  en: {
    hello: "Hello", intro: "Here is what is waiting for you.", toPublish: "To publish", toPublishHint: "Approved, but not published online yet.", seePages: "See the pages", sent: "sent to the printer",
    writeFailed: "The article could not be created. Check your connection and try again.", write: "Write an article", plan: "Plan an edition", place: "Place an ad",
    toFix: "To correct", toFixHint: "Sent back by the desk, with the reason at the top of the article.",
    drafts: "Your drafts", submitted: "Submitted, waiting for the desk",
    mine: "Your articles", withDesk: "With the desk", approved: "Approved (last 14 days)", rejected: "Rejected (last 14 days)",
    coming: "Coming up", comingHint: "Articles coming out in the next two weeks.", noComing: "No article dated in the next two weeks.",
    tiles: { desk: ["To approve", "Articles waiting for you"], fix: ["To correct", "Sent back by the desk"], drafts: ["Drafts", "Not submitted yet"], sent: ["With the desk", "Waiting for review"], coming: ["Coming up", "Articles, within two weeks"], running: ["Ads online", "Appearing at the moment"], missing: ["Files missing", "Print ads"], ending: ["To renew", "Ending within 14 days"] } as Record<string, [string, string]>,
    others: "Your other articles", inDays: (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`), toPrinter: "To the printer", pagesOk: (a: number, n: number) => `${a} / ${n} pages approved`,
    desk: "Waiting for you", moves: { approve: "To review and approve" } as Record<string, string>,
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

const STAGE_CLS: Record<Stage, string> = {
  draft: "bg-panel text-secondary", submitted: "bg-[#fff4d6] text-[#6a4d00]", returned: "bg-warn-tint text-warn", approved: "bg-ok-tint text-good", rejected: "bg-warn-tint text-warn",
};

/** An article with its first photo, the way readers will meet it. */
function ArticleLine({ a, title, date, stage, author }: { a: ArticleRow; title: string; date: string; stage: string; author: boolean }) {
  const photo = a.media?.[0]?.file;
  return (
    <li>
      <Link href={`/newsroom/${a.id}`} className="group flex items-center gap-4 py-3">
        <span className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-panel">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/newsroom/media/${photo}`} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <svg viewBox="0 0 16 16" className="size-6 text-faint" fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 2.5h9.5v11H3.5A1.5 1.5 0 0 1 2 12zM11.5 6H14v6a1.5 1.5 0 0 1-1.5 1.5M4.5 5.5H9M4.5 8H9M4.5 10.5H7" />
            </svg>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-display text-lg leading-snug group-hover:underline">{title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[13px] text-secondary">
            {date && <span className="font-medium text-ink">{date}</span>}
            {author && <span>{a.authorName}</span>}
            {a.papers.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: surface(p).accent }} />
                {surface(p).name}
              </span>
            ))}
          </span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STAGE_CLS[a.stage]}`}>{stage}</span>
      </Link>
    </li>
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
  const [pages, setPages] = useState<Record<string, number>>({}); // pages approved, by edition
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
    if (publishes) 
      void api<{ toPublish: { id: string; title: string; author: string }[]; issues: { id: string; approved: number }[] }>("GET", "/api/publish").then((r) => {
        setPub(r.toPublish ?? []);
        setPages(Object.fromEntries((r.issues ?? []).map((i) => [i.id, i.approved])));
      });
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
  const sent = mine.filter((a) => a.stage === "submitted");
  const recent = (a: ArticleRow) => a.updatedAt.slice(0, 10) >= addDays(today, -14);
  const approved = mine.filter((a) => a.stage === "approved" && recent(a));
  const rejected = mine.filter((a) => a.stage === "rejected" && recent(a));
  const coming = (me.role === "writer" ? mine : (articles ?? [])).filter((a) => a.planned && a.planned >= today && a.planned <= addDays(today, 14) && a.stage !== "rejected").sort((x, y) => x.planned.localeCompare(y.planned));
  const inComing = new Set(coming.slice(0, 6).map((a) => a.id));
  const groups = [
    { key: "drafts", title: t.drafts, list: drafts.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || nt.untitled })) },
    { key: "desk", title: t.withDesk, list: sent.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || nt.untitled, sub: nt.stages[a.stage] + (a.planned ? ` · ${day(a.planned)}` : "") })) },
    { key: "ok", title: t.approved, list: approved.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || nt.untitled, sub: a.planned ? day(a.planned) : undefined })) },
    { key: "no", title: t.rejected, list: rejected.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || nt.untitled, sub: a.rejection ? `${a.rejection.by}: ${a.rejection.text.slice(0, 120)}` : undefined })) },
  ]
    .map((g) => ({ ...g, list: g.list.filter((x) => !inComing.has(x.key)) })) // shown once
    .filter((g) => g.list.length);
  const desk = FORWARD.map((m) => ({ m, list: (articles ?? []).filter((a) => a.stage !== "draft" && movesFor(me, a).includes(m)) })).filter((g) => g.list.length);
  const next = (issues ?? []).filter((i) => i.date >= today && i.date <= addDays(today, 21)).sort((a, b) => a.date.localeCompare(b.date)).filter((i, k, all) => all.findIndex((x) => x.paper === i.paper) === k); // each paper's next one
  const noFile = (ads ?? []).filter((a) => !a.file && !a.deletedAt && a.dates.some((d) => d >= today));
  const ending = (camps?.campaigns ?? []).filter((c) => statusOf(c, today) === "renewSoon");
  const advName = (id: string) => camps?.advertisers.find((a) => a.id === id)?.name ?? "";
  const isWriter = me.role === "writer";
  const running = (camps?.campaigns ?? []).filter((c) => ["live", "renewSoon"].includes(statusOf(c, today)));
  const daysTo = (iso: string) => Math.round((Date.parse(iso) - Date.parse(today)) / 86_400_000);
  // The day at a glance. `act`: something to do, so it stands out when it is not zero
  const count = <X,>(ready: X[] | null | undefined, n: number) => (ready ? n : null);
  const tiles = [
    ...(news && isWriter
      ? [
          { k: "fix", n: count(articles, toFix.length), href: "/newsroom", act: true },
          { k: "drafts", n: count(articles, drafts.length), href: "/newsroom" },
          { k: "sent", n: count(articles, sent.length), href: "/newsroom" },
        ]
      : news
        ? [{ k: "desk", n: count(articles, desk.reduce((x, g) => x + g.list.length, 0)), href: "/newsroom", act: true }]
        : []),
    ...(news ? [{ k: "coming", n: count(articles, coming.length), href: "/newsroom" }] : []),
    ...(sell && !news ? [{ k: "running", n: count(camps?.campaigns, running.length), href: "/campaigns" }] : []),
    ...(print && FILERS.includes(me.role) ? [{ k: "missing", n: count(ads, noFile.length), href: "/print/ads", act: true }] : []),
    ...(sell ? [{ k: "ending", n: count(camps?.campaigns, ending.length), href: "/campaigns", act: true }] : []),
  ] as { k: string; n: number | null; href: string; act?: boolean }[];
  const longToday = new Date(today + "T12:00:00Z").toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const loading = <p className="mt-2 text-sm text-secondary">{t.loading}</p>;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.09em] text-brand-2">{longToday}</p>
          <h1 className="mt-1 font-display text-3xl leading-[1.1] sm:text-[38px]">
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
            <button onClick={() => void write()} className={btnPrimary}>
              + {t.write}
            </button>
          )}
          {print && LAYOUT.includes(me.role) && (
            <Link href="/print" className={btnGhost}>
              {t.plan}
            </Link>
          )}
          {sell && (
            <Link href="/place" className={me.role === "sales" ? btnPrimary : btnGhost}>
              {t.place}
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {tiles.map(({ k, n, href, act }) => {
          const hot = act && !!n;
          return (
            <Link key={k} href={href} data-tile={k} className={`rounded-xl px-5 py-4 transition-colors ${hot ? "bg-brand text-paper hover:bg-brand-2" : "bg-paper hover:bg-white"}`}>
              <span className="tabular block font-display text-[34px] leading-none">{n ?? "…"}</span>
              <span className="mt-2 block text-sm font-medium">{t.tiles[k][0]}</span>
              <span className={`block text-xs ${hot ? "text-mint" : "text-secondary"}`}>{t.tiles[k][1]}</span>
            </Link>
          );
        })}
      </div>

      {print && (
        <section className="mt-7">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl">{t.issues}</h2>
            <Link href="/print" className="text-sm underline">
              {t.all}
            </Link>
          </div>
          {!issues ? loading : next.length ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {next.map((i) => {
                const left = daysTo(i.printerDeadline), done = pages[i.id];
                return (
                  <Card key={i.id} className="flex flex-col">
                    <Link href={`/print/${i.id}`} className="group block">
                      <span className="flex h-9 items-center">
                        <PaperLogo id={i.paper} large />
                      </span>
                      <span className="mt-3 block font-display text-2xl leading-tight group-hover:underline">{day(i.date)}</span>
                    </Link>
                    <p className={`mt-1 text-[13px] ${!i.released && left <= 1 ? "font-medium text-warn" : "text-secondary"}`}>{i.released ? `✓ ${t.sent}` : `${t.toPrinter} : ${day(i.printerDeadline)}, ${t.inDays(left)}`.replace(" :", lang === "fr" ? " :" : ":")}</p>
                    {done !== undefined && (
                      <div className="mt-3">
                        <div className="h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden="true">
                          <div className="h-full rounded-full bg-brand-2" style={{ width: `${Math.min(100, (done / i.pages) * 100)}%` }} />
                        </div>
                        <p className="mt-1.5 text-xs text-secondary">{t.pagesOk(done, i.pages)}</p>
                      </div>
                    )}
                    {PAGE_VIEWERS.includes(me.role) && (
                      <a href={`/print/${i.id}/pages`} className="mt-auto pt-4 text-sm font-semibold underline">
                        {LAYOUT.includes(me.role) && !i.released ? t.layout : t.seePages} →
                      </a>
                    )}
                  </Card>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-sm text-secondary">{t.noIssue}</p>
          )}
        </section>
      )}

      <div className={`mt-7 grid items-start gap-4 ${news ? "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:has-[>div:empty]:grid-cols-1" : ""}`}>
        {news && (
          <Card>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-2xl">{t.coming}</h2>
              <Link href="/newsroom" className="text-sm underline">
                {t.all}
              </Link>
            </div>
            <p className="mt-1 text-sm text-secondary">{!articles ? t.loading : coming.length ? t.comingHint : t.noComing}</p>
            <ul className="mt-2 divide-y divide-rule">
              {coming.slice(0, 6).map((a) => (
                <ArticleLine key={a.id} a={a} title={a.title || nt.untitled} date={day(a.planned)} stage={nt.stages[a.stage]} author={!isWriter} />
              ))}
            </ul>
          </Card>
        )}
        {/* Only what holds something: the boxes on top already say when there is nothing */}
        <div className={`grid gap-4 empty:hidden ${news ? "" : "items-start md:grid-cols-2"}`}>
          {news && toFix.length > 0 && (
            <Box title={`${t.toFix} · ${toFix.length}`} hint={t.toFixHint}>
              <List items={toFix.map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || nt.untitled, sub: a.lastReturn ? `${a.lastReturn.by}: ${a.lastReturn.text.slice(0, 160)}` : undefined }))} />
            </Box>
          )}
          {news && !isWriter &&
            desk.map((g) => (
              <Box key={g.m} title={`${t.moves[g.m] ?? t.desk} · ${g.list.length}`} more="/newsroom" moreLabel={t.all}>
                <List items={g.list.slice(0, 5).map((a) => ({ key: a.id, href: `/newsroom/${a.id}`, title: a.title || nt.untitled, sub: a.authorName }))} />
              </Box>
            ))}
          {publishes && !!pub?.length && (
            <Box title={`${t.toPublish} · ${pub.length}`} hint={t.toPublishHint} more="/publish" moreLabel={t.all}>
              <List items={pub.slice(0, 6).map((a) => ({ key: a.id, href: "/publish", title: a.title || nt.untitled, sub: a.author }))} />
            </Box>
          )}
          {print && PLANNERS.includes(me.role) && noIssue.length > 0 && (
            <Box title={`${t.noIssueYet} · ${noIssue.length}`} hint={t.noIssueYetHint} more="/print" moreLabel={t.all}>
              <List items={noIssue.slice(0, 6).map((w) => ({ key: w.id + w.paper, href: "/print", title: w.title || "—", sub: printPaper(w.paper)?.name }))} />
            </Box>
          )}
          {noFile.length > 0 && (
            <Box title={`${t.missing} · ${noFile.length}`} hint={t.missingHint} more="/print/ads" moreLabel={t.all}>
              <List items={noFile.slice(0, 6).map((a) => ({ key: a.id, href: "/print/ads", title: a.advertiser, sub: `${printPaper(a.paper)?.name} · ${a.size} · ${day(a.dates.filter((d) => d >= today).sort()[0])}` }))} />
            </Box>
          )}
          {ending.length > 0 && (
            <Box title={`${t.ending} · ${ending.length}`} more="/campaigns" moreLabel={t.all}>
              <List items={ending.map((c) => ({ key: c.id, href: `/campaigns/${c.id}`, title: advName(c.advertiserId) || c.name, sub: `${c.name} · ${t.ends} ${day(c.end)}` }))} />
            </Box>
          )}
          {news && groups.length > 0 && (
            <Box title={coming.some((a) => a.authorId === me.id) ? t.others : t.mine} more="/newsroom" moreLabel={t.all}>
              {groups.map((g) => (
                <div key={g.key} className="mt-3">
                  <p className="text-xs uppercase tracking-[0.06em] text-secondary">
                    {g.title} · {g.list.length}
                  </p>
                  <List items={g.list.slice(0, 6)} />
                </div>
              ))}
            </Box>
          )}
        </div>
      </div>
    </>
  );
}
