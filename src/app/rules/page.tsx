"use client";

import { useEffect, useState } from "react";
import { useNews } from "@/components/Newsroom";
import { longDay, today } from "@/components/printUi";
import { btnGhost, btnPrimary, Card, inputCls } from "@/components/ui";
import { canUse } from "@/lib/newsroom";
import { PAGE_COUNTS, PRINT_PAPERS, shiftDate } from "@/lib/print";
import { clock, editionFrom, editionName, isRegular, numberOf, ruleOf, type PaperRule, type Rules } from "@/lib/rules";
import { api } from "@/lib/store";

// The admin's publishing rules: when each newspaper comes out, and when articles go online. Every screen that
// offers a date follows them.

type Used = Record<string, Record<string, { edition: boolean; ads: number }>>;

const T = {
  fr: {
    title: "Règles de parution", intro: "Quand chaque journal paraît, et à quelle heure les articles vont en ligne. Le Hub propose seulement ces dates.",
    web: "Articles en ligne", webTime: "Heure de publication", webHint: (c: string) => `Un article daté va en ligne à ${c} le jour choisi. Les articles déjà programmés gardent leur heure.`,
    comesOut: "Paraît", every: ["", "chaque semaine", "toutes les 2 semaines", "toutes les 3 semaines", "toutes les 4 semaines"],
    start: "Une date de parution", startHint: (d: string) => `Paraît le ${d}.`, number: "Numéro de cette édition", numberHint: "Les autres sont comptées à partir d'elle.", pages: "Pages", arts: "Articles à remettre", ads: "Annonces à remettre", printer: "Fichier à l'imprimeur", before: "jours avant, fin de journée",
    next: "Prochaines parutions", skip: "Pas de journal", put: "Remettre", none: "Pas de journal", extra: "date ajoutée", remove: "Retirer", add: "Ajouter une date", addBtn: "Ajouter", more: "Voir plus de dates",
    edition: "édition déjà créée", booked: (n: number) => `${n} annonce${n > 1 ? "s" : ""} réservée${n > 1 ? "s" : ""}`, warn: "Déplacez-les : elles restent à cette date.",
    save: "Enregistrer les règles", saved: "Règles enregistrées.", unsaved: "Modifications non enregistrées", loading: "Chargement…",
    err: { conflict: "Quelqu'un d'autre a changé les règles. Rechargez la page.", order: "Les articles et les annonces doivent arriver avant l'envoi du fichier à l'imprimeur.", start: "Choisissez une date de parution pour chaque journal.", webTime: "Choisissez une heure.", number: "Le numéro d'édition va de 1 à 99999.", deadline: "Les délais vont de 0 à 30 jours.", forbidden: "Vous n'avez pas accès à cette action." } as Record<string, string>, server: "Une erreur est survenue.",
  },
  en: {
    title: "Publishing rules", intro: "When each newspaper comes out, and what time articles go online. The Hub only offers these dates.",
    web: "Articles online", webTime: "Publishing time", webHint: (c: string) => `A dated article goes online at ${c} on its day. Articles already scheduled keep their time.`,
    comesOut: "Comes out", every: ["", "every week", "every 2 weeks", "every 3 weeks", "every 4 weeks"],
    start: "One publication date", startHint: (d: string) => `Comes out on ${d}.`, number: "Number of that edition", numberHint: "The others are counted from it.", pages: "Pages", arts: "Articles due", ads: "Ads due", printer: "File to the printer", before: "days before, end of day",
    next: "Next editions", skip: "No paper", put: "Put back", none: "No paper", extra: "added date", remove: "Remove", add: "Add a date", addBtn: "Add", more: "Show more dates",
    edition: "edition already created", booked: (n: number) => `${n} ad${n > 1 ? "s" : ""} booked`, warn: "Move them: they stay on this date.",
    save: "Save the rules", saved: "Rules saved.", unsaved: "Unsaved changes", loading: "Loading…",
    err: { conflict: "Someone else changed the rules. Reload the page.", order: "Articles and ads must be due before the file goes to the printer.", start: "Choose a publication date for each paper.", webTime: "Choose a time.", number: "The edition number goes from 1 to 99999.", deadline: "Deadlines go from 0 to 30 days.", forbidden: "You don't have access to this action." } as Record<string, string>, server: "Something went wrong.",
  },
};

export default function RulesPage() {
  const { me, lang } = useNews();
  const t = T[lang];
  const [r, setR] = useState<Rules | null>(null);
  const [used, setUsed] = useState<Used>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ bad: boolean; code: string } | null>(null);
  const allowed = canUse(me, "settings");

  useEffect(() => {
    if (!allowed) return void window.location.replace("/home");
    void api<{ rules: Rules; used: Used }>("GET", "/api/rules").then((x) => {
      if (x.error) return setMsg({ bad: true, code: x.error });
      setR(x.rules);
      setUsed(x.used ?? {});
    });
  }, [allowed]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!allowed) return null;
  const change = (next: Rules) => {
    setR(next);
    setDirty(true);
    setMsg(null);
  };
  async function save() {
    setBusy(true);
    const x = await api<{ rules: Rules; used: Used }>("PUT", "/api/rules", r);
    setBusy(false);
    if (x.error) return setMsg({ bad: true, code: x.error });
    setR(x.rules);
    setUsed(x.used ?? {});
    setDirty(false);
    setMsg({ bad: false, code: "" });
  }

  return (
    <>
      <h1 className="font-display text-3xl">{t.title}</h1>
      <p className="mb-5 mt-1 max-w-3xl text-sm text-secondary">{t.intro}</p>
      {!r && !msg && <p className="text-secondary">{t.loading}</p>}
      {r && (
        <div className="grid gap-4 text-sm lg:grid-cols-2">
          <Card className="lg:col-span-2">
            <h2 className="text-base font-semibold">{t.web}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex items-center gap-3">
                {t.webTime}
                <input type="time" value={r.webTime} onChange={(e) => change({ ...r, webTime: e.target.value })} className={`${inputCls} w-32!`} />
              </label>
              {r.webTime && <span className="text-secondary">{t.webHint(clock(r.webTime, lang))}</span>}
            </div>
          </Card>
          {PRINT_PAPERS.map((p) => (
            <Paper key={p.id} id={p.id} name={p.name} rule={ruleOf(r, p.id)} used={used[p.id] ?? {}} t={t} lang={lang} onChange={(rule) => change({ ...r, papers: { ...r.papers, [p.id]: rule } })} />
          ))}
        </div>
      )}
      {(r || msg) && (
        <div className="sticky bottom-3 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule bg-paper px-5 py-3 text-sm shadow-[0_4px_20px_rgba(0,0,0,0.12)]">
          <span role="status" className={msg?.bad ? "text-warn" : msg ? "text-good" : "text-secondary"}>
            {msg?.bad ? (t.err[msg.code] ?? t.server) : msg ? t.saved : dirty ? t.unsaved : ""}
          </span>
          <button className={btnPrimary} disabled={!dirty || busy} onClick={() => void save()}>
            {t.save}
          </button>
        </div>
      )}
    </>
  );
}

function Paper({ id, name, rule: r, used, t, lang, onChange }: { id: string; name: string; rule: PaperRule; used: Used[string]; t: (typeof T)["fr"]; lang: "fr" | "en"; onChange: (r: PaperRule) => void }) {
  const [add, setAdd] = useState("");
  const [count, setCount] = useState(6);
  const now = today();
  const without = (list: string[], d: string) => list.filter((x) => x !== d);
  // The coming dates, the skipped ones among them, so a holiday can be put back
  const list: string[] = [];
  const whole = { ...r, skip: [] };
  for (let d = r.start && editionFrom(whole, now); d && list.length < count; d = editionFrom(whole, shiftDate(d, 1))) list.push(d);
  const num = (v: string) => (v === "" ? 0 : Math.max(0, Math.min(30, Math.round(Number(v)))));
  const weekday = r.start && new Date(r.start + "T12:00:00Z").toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { timeZone: "UTC", weekday: "long" });
  return (
    <Card>
      <h2 className="text-base font-semibold">{name}</h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="grid content-start gap-1">
          {t.comesOut}
          <select id={`${id}-every`} className={inputCls} value={r.every} onChange={(e) => onChange({ ...r, every: Number(e.target.value) })}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {t.every[n]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid content-start gap-1">
          {t.start}
          <input type="date" className={inputCls} value={r.start} onChange={(e) => onChange({ ...r, start: e.target.value, number: (e.target.value && numberOf(r, e.target.value)) || r.number })} />
          {weekday && <span className="text-xs text-secondary">{t.startHint(weekday)}</span>}
        </label>
        <label className="grid content-start gap-1">
          {t.number}
          <input id={`${id}-number`} type="number" min={1} max={99999} className={inputCls} value={r.number || ""} onChange={(e) => onChange({ ...r, number: Math.round(Number(e.target.value)) })} />
          <span className="text-xs text-secondary">{t.numberHint}</span>
        </label>
        <Days label={t.arts} unit={t.before} value={r.articleDays} onChange={(v) => onChange({ ...r, articleDays: num(v) })} />
        <Days label={t.ads} unit={t.before} value={r.adDays} onChange={(v) => onChange({ ...r, adDays: num(v) })} />
        <Days label={t.printer} unit={t.before} value={r.printerDays} onChange={(v) => onChange({ ...r, printerDays: num(v) })} />
        <label className="grid gap-1">
          {t.pages}
          <select className={inputCls} value={r.pages} onChange={(e) => onChange({ ...r, pages: Number(e.target.value) })}>
            {PAGE_COUNTS.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <h3 className="mt-4 font-semibold">{t.next}</h3>
      <ul className="mt-1 divide-y divide-rule">
        {list.map((d) => {
          const off = r.skip.includes(d) && !r.extra.includes(d), extra = r.extra.includes(d) && !isRegular(r, d), at = used[d];
          return (
            <li key={d} data-date={d} className="flex flex-wrap items-center justify-between gap-x-3 py-2">
              <span>
                <span className={off ? "text-secondary line-through" : "font-medium"}>{longDay(d, lang)}</span>
                {!off && numberOf(r, d) && <span className="ml-2 text-secondary">{editionName(numberOf(r, d), lang)}</span>}
                {off && <span className="ml-2 text-warn">{t.none}</span>}
                {extra && <span className="ml-2 text-secondary">({t.extra})</span>}
                {at && (
                  <span className={`block text-xs ${off ? "text-warn" : "text-secondary"}`}>
                    {[at.edition && t.edition, at.ads > 0 && t.booked(at.ads)].filter(Boolean).join(" · ")}
                    {off && ` : ${t.warn}`}
                  </span>
                )}
              </span>
              <button type="button" className="text-xs underline" onClick={() => onChange(extra ? { ...r, extra: without(r.extra, d) } : { ...r, skip: off ? without(r.skip, d) : [...r.skip, d] })}>
                {extra ? t.remove : off ? t.put : t.skip}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <input type="date" aria-label={`${t.add}: ${name}`} min={now} value={add} onChange={(e) => setAdd(e.target.value)} className={`${inputCls} w-40!`} />
          <button
            type="button"
            disabled={!add || add < now}
            className={`${btnGhost} px-3! py-1.5! text-xs`}
            onClick={() => {
              onChange(isRegular(r, add) ? { ...r, skip: without(r.skip, add) } : { ...r, extra: [...without(r.extra, add), add] });
              setAdd("");
            }}
          >
            {t.addBtn}
          </button>
        </span>
        {count < 52 && (
          <button type="button" className="text-xs underline" onClick={() => setCount(count + 12)}>
            {t.more}
          </button>
        )}
      </div>
    </Card>
  );
}

function Days({ label, unit, value, onChange }: { label: string; unit: string; value: number; onChange: (v: string) => void }) {
  return (
    <label className="grid content-start gap-1">
      {label}
      <span className="flex items-center gap-2">
        <input type="number" min={0} max={30} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} w-20!`} /> {unit}
      </span>
    </label>
  );
}
