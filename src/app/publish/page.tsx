"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay } from "@/components/printUi";
import { btnGhost, btnPrimary, Card } from "@/components/ui";
import { SURFACES } from "@/lib/data";
import { isOnline, type Channel, type Release } from "@/lib/newsroom";
import { printPaper } from "@/lib/print";
import { api } from "@/lib/store";

// The distributor's page: approved articles go out to the websites and the app from here, and finished print issues
// are released to the printer. The desk approves; this is the separate step that publishes.

type Row = {
  id: string; rev: number; title: string; summary: string; author: string; papers: string[]; category: string; planned: string; onlineOn: string; words: number; photo: string;
  asked: Channel[]; published: Channel[]; heldBack: boolean; releases: Record<string, Release>;
};
type IssueRow = { id: string; paper: string; date: string; printerDeadline: string; pages: number; approved: number; saved: boolean; released: { by: string; at: string } | null; upcoming: boolean };
type Data = { toPublish: Row[]; published: Row[]; notOnline: Row[]; printOnly: Row[]; issues: IssueRow[]; connected: string[] };

const T = {
  fr: {
    title: "Diffusion", intro: "Les articles approuvés par la rédaction attendent ici. Choisissez où les publier : site web, app, et le journal imprimé passe par son édition.",
    toPublish: "À publier", none: "Aucun article approuvé n'attend.", published: "En ligne ou programmés", notOnline: "Pas en ligne", notOnlineHint: "Envoyés à la diffusion, mais les lecteurs ne les voient pas encore.", retry: "Réessayer", onlineOn: "En ligne le", printOnly: "Pour le journal imprimé seulement",
    web: "Site web", app: "App", print: "Imprimé", asked: "Demandé par la rédaction", publish: "Publier", update: "Mettre à jour", unpublish: "Retirer du web et de l'app",
    appNeedsWeb: "L'app lit les articles des sites web : cochez aussi le site.", notConnected: "site pas encore relié : rien ne partira", planned: "Parution",
    issues: "Éditions imprimées", issuesIntro: "Quand toutes les pages sont prêtes, exportez le PDF et envoyez-le vous-même à l'imprimeur. Marquez ensuite l'édition comme envoyée : ses pages sont alors verrouillées. Le Hub n'envoie pas le fichier.",
    pagesApproved: (a: number, n: number) => `${a} / ${n} pages approuvées`, notSaved: "pages pas encore enregistrées", openPages: "Voir les pages et le PDF",
    release: "Marquer comme envoyée à l'imprimeur", unready: (a: number, n: number) => `Seulement ${a} page${a > 1 ? "s" : ""} sur ${n} approuvée${a > 1 ? "s" : ""}.`, sureRelease: "Marquer quand même cette édition comme envoyée ?", reopen: "Rouvrir", releasedBy: (by: string, at: string) => `Marquée comme envoyée à l'imprimeur par ${by}, ${at}`, deadline: "Imprimeur",
    noIssue: "Aucune édition à venir.", inIssue: "Ira dans l'édition de sa semaine de parution.", state: { scheduled: "Programmé", published: "En ligne", offline: "Retiré", notConnected: "Site pas relié", error: "Erreur" } as Record<string, string>,
    done: "Publié.", doneNot: (p: string) => `Pas en ligne : le site web n'est pas relié au Hub (${p}).`, doneSome: (p: string) => `Publié, sauf sur : ${p} (site pas relié).`, doneErr: (p: string) => `Une erreur a empêché la publication sur : ${p}.`, off: "Retiré du web et de l'app.", sent: "Édition marquée comme envoyée : ses pages sont verrouillées.", reopened: "Édition rouverte : les pages peuvent changer.", heldBack: "Retiré à la main",
    err: { forbidden: "Vous n'avez pas accès à cette action.", conflict: "L'article a changé entre-temps : la liste est rechargée.", notApproved: "Cet article n'est plus approuvé.", appNeedsWeb: "L'app lit les articles des sites web : cochez aussi le site.", server: "Une erreur est survenue." } as Record<string, string>,
  },
  en: {
    title: "Publishing", intro: "Articles approved by the desk wait here. Choose where they go out: website, app; the printed paper goes through its edition.",
    toPublish: "To publish", none: "No approved article is waiting.", published: "Online or scheduled", notOnline: "Not online", notOnlineHint: "Sent for publishing, but readers can't see them yet.", retry: "Try again", onlineOn: "Online on", printOnly: "For the printed paper only",
    web: "Website", app: "App", print: "Print", asked: "Asked by the desk", publish: "Publish", update: "Update", unpublish: "Take off the web and the app",
    appNeedsWeb: "The app reads the websites' articles: tick the website too.", notConnected: "site not connected yet: nothing will go out", planned: "Publication",
    issues: "Print editions", issuesIntro: "When every page is ready, export the PDF and send it to the printer yourself. Then mark the edition as sent: its pages are locked. The Hub does not send the file.",
    pagesApproved: (a: number, n: number) => `${a} / ${n} pages approved`, notSaved: "pages not saved yet", openPages: "See the pages and the PDF",
    release: "Mark as sent to the printer", unready: (a: number, n: number) => `Only ${a} of ${n} pages approved.`, sureRelease: "Mark this edition as sent anyway?", reopen: "Reopen", releasedBy: (by: string, at: string) => `Marked as sent to the printer by ${by}, ${at}`, deadline: "Printer",
    noIssue: "No upcoming edition.", inIssue: "Goes in the edition of its publication week.", state: { scheduled: "Scheduled", published: "Online", offline: "Taken off", notConnected: "Site not connected", error: "Error" } as Record<string, string>,
    done: "Published.", doneNot: (p: string) => `Not online: the website isn't connected to the Hub (${p}).`, doneSome: (p: string) => `Published, except on: ${p} (website not connected).`, doneErr: (p: string) => `An error stopped publishing on: ${p}.`, off: "Taken off the web and the app.", sent: "Edition marked as sent: its pages are locked.", reopened: "Edition reopened: the pages can change.", heldBack: "Taken off by hand",
    err: { forbidden: "You don't have access to this action.", conflict: "The article changed meanwhile: the list is reloaded.", notApproved: "This article is no longer approved.", appNeedsWeb: "The app reads the websites' articles: tick the website too.", server: "Something went wrong." } as Record<string, string>,
  },
};

const paperName = (id: string) => SURFACES.find((s) => s.id === id)?.name ?? id;

export default function Publishing() {
  const { lang } = useNews();
  const t = T[lang];
  const [d, setD] = useState<Data | null>(null);
  const [pick, setPick] = useState<Record<string, Channel[]>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const r = await api<Data>("GET", "/api/publish");
    if (r.error) return setMsg(t.err[r.error] ?? t.err.server);
    setD(r as Data);
    // Start from what the desk asked (website, app), or from where it already is
    setPick(Object.fromEntries([...r.toPublish, ...r.published, ...r.notOnline].map((a) => [a.id, a.published.length ? a.published : a.asked.filter((c) => c !== "print")])));
  }, [t]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function toggle(id: string, c: Channel) {
    const cur = pick[id] ?? [];
    let next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c];
    if (c === "app" && next.includes("app") && !next.includes("web")) next = [...next, "web"];
    if (c === "web" && !next.includes("web")) next = next.filter((x) => x !== "app");
    setPick({ ...pick, [id]: next });
  }

  /** What really happened on the websites, never "Published" when nothing went out. */
  function outcome(releases: Record<string, Release>) {
    const at = (s: string) => Object.keys(releases).filter((p) => releases[p].state === s).map(paperName).join(", ");
    if (at("error")) return t.doneErr(at("error"));
    if (!at("notConnected")) return t.done;
    return isOnline({ releases }) ? t.doneSome(at("notConnected")) : t.doneNot(at("notConnected"));
  }
  async function publish(a: Row, channels: Channel[]) {
    setBusy(a.id);
    const r = await api<{ releases: Record<string, Release> }>("POST", `/api/publish/articles/${a.id}`, { rev: a.rev, channels });
    setBusy("");
    setMsg(r.error ? (t.err[r.error] ?? t.err.server) : channels.length ? outcome(r.releases) : t.off);
    await load();
  }
  async function issueAction(i: IssueRow, action: "release" | "reopen") {
    if (action === "release" && i.approved < i.pages && !window.confirm(`${t.unready(i.approved, i.pages)} ${t.sureRelease}`)) return;
    setBusy(i.id);
    const r = await api("POST", `/api/publish/issues/${i.id}`, { action });
    setBusy("");
    setMsg(r.error ? (t.err[r.error] ?? t.err.server) : action === "release" ? t.sent : t.reopened);
    await load();
  }

  const when = (iso: string) => new Date(iso).toLocaleString(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "medium", timeStyle: "short" });

  const article = (a: Row, isOut: boolean) => {
    const sel = pick[a.id] ?? [];
    const same = sel.length === a.published.length && sel.every((c) => a.published.includes(c));
    // Sent, but on no website: worth another try once a site is connected
    const stuck = isOut && !isOnline(a);
    const sites = a.papers.filter((p) => SURFACES.some((s) => s.id === p && s.kind === "web"));
    return (
      <li key={a.id} className="grid gap-3 py-4 sm:grid-cols-[96px_1fr]">
        {a.photo ? <img src={`/api/newsroom/media/${a.photo}`} alt="" className="h-20 w-24 rounded object-cover" /> : <span className="hidden sm:block" />}
        <div>
          <p className="font-semibold">{a.title || "—"}</p>
          <p className="text-sm text-secondary">
            {a.author} · {a.papers.map(paperName).join(", ")} · {a.category} · {a.words} {lang === "fr" ? "mots" : "words"}{a.planned ? ` · ${t.planned} ${longDay(a.planned, lang)}` : ""}{a.onlineOn ? ` · ${t.onlineOn} ${longDay(a.onlineOn, lang)}` : ""}
          </p>
          {a.summary && <p className="mt-1 line-clamp-2 text-sm">{a.summary}</p>}
          <p className="mt-1 text-xs text-secondary">
            {t.asked}: {a.asked.map((c) => t[c]).join(", ") || "—"}
            {a.asked.includes("print") ? ` · ${t.print}: ${t.inIssue}` : ""}
          </p>
          {isOut && (
            <p className="mt-1 text-xs">
              {a.heldBack && <span className="mr-2 text-warn">{t.heldBack}</span>}
              {Object.entries(a.releases).map(([p, r]) => (
                <span key={p} className={`mr-3 ${r.state === "error" ? "text-warn" : ""}`}>
                  {paperName(p)}: {t.state[r.state] ?? r.state}
                  {r.link && (r.state === "published" || r.state === "scheduled") && (
                    <a href={r.link} target="_blank" rel="noreferrer" className="ml-1 underline">
                      ↗
                    </a>
                  )}
                </span>
              ))}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
            {(["web", "app"] as Channel[]).map((c) => (
              <label key={c} className="flex items-center gap-1.5">
                <input type="checkbox" checked={sel.includes(c)} onChange={() => toggle(a.id, c)} /> {t[c]}
              </label>
            ))}
            <button className={btnPrimary} disabled={busy === a.id || !sel.length || (isOut && same && !a.heldBack && !(stuck && sites.some((p) => d!.connected.includes(p))))} onClick={() => void publish(a, sel)}>
              {stuck && same ? t.retry : isOut ? t.update : t.publish}
            </button>
            {isOut && (a.published.length > 0 || a.heldBack) && (
              <button className={btnGhost} disabled={busy === a.id} onClick={() => void publish(a, [])}>
                {t.unpublish}
              </button>
            )}
          </div>
          {sel.includes("web") && sites.some((p) => !d!.connected.includes(p)) && (
            <p className="mt-1 text-xs text-secondary">
              {sites.filter((p) => !d!.connected.includes(p)).map(paperName).join(", ")} : {t.notConnected}
            </p>
          )}
        </div>
      </li>
    );
  };

  return (
    <>
      <div className="mb-2">
        <h1 className="font-display text-3xl">{t.title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-secondary">{t.intro}</p>
      </div>
      {msg && (
        <p role="status" className="mb-3 text-sm font-semibold">
          {msg}
        </p>
      )}
      {!d ? (
        <p className="text-sm text-secondary">…</p>
      ) : (
        <div className="grid gap-5">
          <Card className="border-l-4 border-l-brand">
            <h2 className="font-semibold">
              {t.toPublish} · {d.toPublish.length}
            </h2>
            {d.toPublish.length ? <ul className="divide-y divide-rule">{d.toPublish.map((a) => article(a, false))}</ul> : <p className="mt-2 text-sm text-secondary">{t.none}</p>}
          </Card>
          <Card>
            <h2 className="font-semibold">{t.issues}</h2>
            <p className="mt-1 text-sm text-secondary">{t.issuesIntro}</p>
            {d.issues.filter((i) => i.upcoming || !i.released).length ? (
              <ul className="mt-2 divide-y divide-rule text-sm">
                {d.issues
                  .filter((i) => i.upcoming || !i.released)
                  .map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span>
                        <b>{printPaper(i.paper)?.name ?? i.paper}</b> · {longDay(i.date, lang)}
                        <span className="text-secondary">
                          {" "}
                          · {i.saved ? t.pagesApproved(i.approved, i.pages) : t.notSaved}
                          {i.printerDeadline ? ` · ${t.deadline} ${longDay(i.printerDeadline, lang)}` : ""}
                        </span>
                        {!i.released && i.saved && i.approved < i.pages && <span className="block text-xs text-warn">{t.unready(i.approved, i.pages)}</span>}
                        {i.released && <span className="block text-xs text-brand">{t.releasedBy(i.released.by, when(i.released.at))}</span>}
                      </span>
                      <span className="flex flex-wrap gap-2">
                        <Link href={`/print/${i.id}/pages`} className={btnGhost}>
                          {t.openPages}
                        </Link>
                        {i.released ? (
                          <button className={btnGhost} disabled={busy === i.id} onClick={() => void issueAction(i, "reopen")}>
                            {t.reopen}
                          </button>
                        ) : (
                          <button className={btnPrimary} disabled={busy === i.id || !i.saved} onClick={() => void issueAction(i, "release")}>
                            {t.release}
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-secondary">{t.noIssue}</p>
            )}
          </Card>
          {d.notOnline.length > 0 && (
            <Card className="border-l-4 border-l-warn">
              <h2 className="font-semibold">
                {t.notOnline} · {d.notOnline.length}
              </h2>
              <p className="mt-1 text-sm text-secondary">{t.notOnlineHint}</p>
              <ul className="divide-y divide-rule">{d.notOnline.map((a) => article(a, true))}</ul>
            </Card>
          )}
          <Card>
            <h2 className="font-semibold">
              {t.published} · {d.published.length}
            </h2>
            {d.published.length ? <ul className="divide-y divide-rule">{d.published.map((a) => article(a, true))}</ul> : <p className="mt-2 text-sm text-secondary">—</p>}
          </Card>
          {d.printOnly.length > 0 && (
            <Card>
              <h2 className="font-semibold">
                {t.printOnly} · {d.printOnly.length}
              </h2>
              <ul className="mt-2 divide-y divide-rule text-sm">
                {d.printOnly.map((a) => (
                  <li key={a.id} className="py-2">
                    <b>{a.title}</b> <span className="text-secondary">· {a.papers.map(paperName).join(", ")} · {t.inIssue}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
