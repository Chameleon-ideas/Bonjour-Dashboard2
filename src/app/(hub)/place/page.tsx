"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdPreview } from "@/components/AdPreview";
import { Follow } from "@/components/Follow";
import { longDay, perr, pt, today } from "@/components/printUi";
import { AdPicture, useFitted } from "@/components/AdPicture";
import { btnPrimary, Card, Chip, inputCls, PageTitle, Spinner, useData } from "@/components/ui";
import { addDays, slotName, SURFACES, type Slot, type SurfaceId } from "@/lib/data";
import { MAX_ORIGINAL, openPicture, PICTURE_TYPES, type FitMode, type Picture } from "@/lib/fitPicture";
import { errText } from "@/lib/i18n";
import { AD_POSITIONS, AD_SIZE_NAMES, adArea, printPaper, printPixels, printTooSmall, type AdPosition, type Issue } from "@/lib/print";
import { deadlinesOf, DEFAULT_RULES, editionName, numberOf, ruleOf, sharedEditions } from "@/lib/rules";
import { api, useHub } from "@/lib/store";
import { useRules } from "@/lib/useRules";

// One form for every ad, in the order of an article: who, where (newspapers, then website / app / printed newspaper),
// the ad itself (a picture for each place, adjusted to its space), when. Only what the ticked places need is shown. Online it makes a campaign, in print one
// booking per newspaper: the same records as before, listed under All ads and Print ads.

const T = {
  fr: {
    title: "Une seule réservation pour le site, l'app et le journal imprimé",
    who: "Annonceur", whoHint: "Choisissez dans la liste, ou écrivez un nouveau nom.", isNew: "Nouvel annonceur : il sera ajouté.",
    papers: "Journaux", where: "Où la publier", onlineBoth: "Site web et app mobile", web: "Site web", print: "Journal imprimé",
    noPrint: (n: string) => `${n} n'a pas de version imprimée.`,
    ad: "L'annonce", onlineAd: "Pour le site et l'app", printAd: "Pour l'impression",
    printFile: "PDF, JPG ou PNG, 4 Mo au plus. Vous pouvez l'ajouter plus tard.", look: "Aperçu de l'annonce",
    sharp: (s: string) => `Votre image : ${s} pixels. Elle sera nette.`, fair: (s: string, b: string) => `Votre image : ${s} pixels. Suffisant ; ${b} serait plus net.`, gaps: (n: number) => `Forme différente de l'espace : ${n} % reste blanc. Une image faite aux bonnes mesures serait mieux.`, sameFile: "Une petite image du web serait floue une fois imprimée.",
    codeNoApp: "Le code d'une agence paraît sur les sites web seulement : l'app accepte seulement des images.",
    tooHeavy: "Image trop lourde : 10 Mo au plus.", badPicture: "Une image ne convient pas à son emplacement. Voyez le message sous l'image.",
    blurry: (w: number, h: number) => `Image trop petite pour ce format : elle serait floue une fois imprimée. Il faut au moins ${w} pixels de large ou ${h} de haut, ou un PDF.`,
    link: "Site ouvert par un clic", slotWeb: "Emplacement sur le site", slotApp: "Emplacement dans l'app",
    when: "Quand", online: "En ligne", printed: "Dans le journal", change: "Changer", done: "Terminé", more: "Autres éditions…", pick: "Cochez une ou plusieurs éditions.", none: "Choisissez une édition.", late: "date limite passée",
    extra: "Nom et notes", name: "Nom de la campagne en ligne", notes: "Notes pour l'équipe (imprimé)",
    book: "Réserver l'annonce", busy: "Réservation…", days: (a: string, b: string) => `du ${a} au ${b}`,
    needWho: "Indiquez l'annonceur.", needWhere: "Cochez où publier l'annonce.", needPaper: "Choisissez au moins un journal.", needPrintPaper: "Choisissez au moins un journal imprimé.", needDate: "Choisissez une édition.", needDays: "Vérifiez les dates en ligne.",
    half: "L'annonce en ligne est réservée, mais pas celle du journal. Corrigez, puis réservez de nouveau : la partie en ligne ne sera pas refaite.",
    okOnline: "Réservée en ligne", okPrint: (n: number) => (n > 1 ? `Réservée dans ${n} journaux imprimés` : "Réservée dans le journal imprimé"), fileLater: "Le fichier n'est pas passé : ajoutez-le dans Annonces imprimées.",
    see: "Voir", again: "Placer une autre annonce",
  },
  en: {
    title: "One booking for the website, the app and the printed newspaper",
    who: "Advertiser", whoHint: "Choose from the list, or type a new name.", isNew: "New advertiser: it will be added.",
    papers: "Newspapers", where: "Where to publish", onlineBoth: "Website and mobile app", web: "Website", print: "Printed newspaper",
    noPrint: (n: string) => `${n} has no printed paper.`,
    ad: "The ad", onlineAd: "For the website and app", printAd: "For print",
    printFile: "PDF, JPG or PNG, up to 4 MB. You can add it later.", look: "How the ad will look",
    sharp: (s: string) => `Your picture: ${s} pixels. It will print sharp.`, fair: (s: string, b: string) => `Your picture: ${s} pixels. Good enough; ${b} would be sharper.`, gaps: (n: number) => `Different shape from the space: ${n}% stays white. A picture made to size would look better.`, sameFile: "A small web picture would be blurry once printed.",
    codeNoApp: "Agency code shows on the websites only: the app accepts pictures only.",
    tooHeavy: "Picture too heavy: 10 MB at most.", badPicture: "A picture doesn't suit its place. See the message under the picture.",
    blurry: (w: number, h: number) => `Picture too small for this size: it would be blurry once printed. It needs at least ${w} pixels across or ${h} down, or a PDF.`,
    link: "Website it opens when clicked", slotWeb: "Place on the website", slotApp: "Place in the app",
    when: "When", online: "Online", printed: "In the newspaper", change: "Change", done: "Done", more: "More editions…", pick: "Tick one or more editions.", none: "Choose an edition.", late: "past the deadline",
    extra: "Name and notes", name: "Online campaign name", notes: "Notes for the team (print)",
    book: "Book the ad", busy: "Booking…", days: (a: string, b: string) => `${a} to ${b}`,
    needWho: "Enter the advertiser.", needWhere: "Tick where to publish the ad.", needPaper: "Choose at least one newspaper.", needPrintPaper: "Choose at least one printed newspaper.", needDate: "Choose an edition.", needDays: "Check the online dates.",
    half: "The online ad is booked, but not the print one. Fix it, then book again: the online part will not be made twice.",
    okOnline: "Booked online", okPrint: (n: number) => (n > 1 ? `Booked in ${n} printed newspapers` : "Booked in the printed newspaper"), fileLater: "The file did not go through: add it in Print ads.",
    see: "View", again: "Place another ad",
  },
};

/** Pull a width × height out of a pasted ad tag. Campaign Manager tags carry sz=WxH or width/height attributes. */
function sizeFromTag(tag: string): { w: number; h: number } | null {
  const sz = tag.match(/sz=(\d{2,4})x(\d{2,4})/i) ?? tag.match(/\b(\d{2,4})\s*[x×]\s*(\d{2,4})\b/);
  if (sz) return { w: Number(sz[1]), h: Number(sz[2]) };
  const w = tag.match(/width=["']?(\d{2,4})/i);
  const h = tag.match(/height=["']?(\d{2,4})/i);
  return w && h ? { w: Number(w[1]), h: Number(h[1]) } : null;
}
/** Ad code is HTML; ordinary words are not. */
const isCode = (tag: string) => /<[a-z]/i.test(tag);

const MAX_PRINT_FILE = 4 * 1024 * 1024; // as MAX_AD_FILE on the server
const PRINT_TYPES = ".pdf,.jpg,.jpeg,.png,.tif,.tiff";
const fileCls = "text-sm file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-solid file:border-ink file:bg-transparent file:px-3 file:py-1.5 file:text-xs file:font-semibold";
type Place = "online" | "print";
type Online = "web" | "app";

export default function PlaceAd() {
  const { t: h, lang, refresh } = useHub();
  const { today: hubToday, slots, advertisers } = useData();
  const t = T[lang], p = pt(lang), now = today();
  const rules = useRules() ?? DEFAULT_RULES;
  const [issues, setIssues] = useState<Issue[]>([]);

  const [who, setWho] = useState("");
  const [papers, setPapers] = useState<SurfaceId[]>([]);
  const [on, setOn] = useState<Place[]>([]);
  const [code, setCode] = useState(false);
  const [tag, setTag] = useState("");
  const [pics, setPics] = useState<Record<Online, Picture | null>>({ web: null, app: null }); // one each; a missing one borrows the other
  const [modes, setModes] = useState<Record<Online, FitMode>>({ web: "whole", app: "whole" });
  const [picErr, setPicErr] = useState<Record<Online, string>>({ web: "", app: "" });
  const [link, setLink] = useState("");
  const [slotOf, setSlotOf] = useState({ web: "", app: "" }); // chosen by hand; otherwise the closest to the ad
  const [start, setStart] = useState(addDays(hubToday, 1));
  const [end, setEnd] = useState(addDays(hubToday, 30));
  const [printFile, setPrintFile] = useState<{ file: File; dim: Picture | null } | null>(null);
  const [size, setSize] = useState("1/4 page");
  const [position, setPosition] = useState<AdPosition>("any");
  const [colour, setColour] = useState(false);
  const [picked, setPicked] = useState<string[] | null>(null); // editions chosen by hand; otherwise the next one open
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [half, setHalf] = useState<string | null>(null); // online part booked, print part refused
  const [done, setDone] = useState<{ campaign?: string; print: number; fileFailed: boolean } | null>(null);
  const back = useRef("");

  useEffect(() => {
    void api<{ issues: Issue[] }>("GET", "/api/print/issues").then((r) => !r.error && setIssues(r.issues));
    // From an edition (?book=paper~date, &back=1 to return to it) or from Print ads (?on=print)
    const q = new URLSearchParams(window.location.search), m = /^([a-z]+)~(\d{4}-\d{2}-\d{2})$/.exec(q.get("book") ?? "");
    if (m && printPaper(m[1])) {
      setPapers([m[1] as SurfaceId]);
      setPicked([m[2]]);
      if (q.get("back")) back.current = `${m[1]}-${m[2]}`;
    }
    if (m || q.get("on") === "print") setOn(["print"]);
  }, []);

  // One choice for the website and the app. Agency code is the exception: the app takes pictures only
  const online = on.includes("online"), print = on.includes("print"), web = online, app = online && !code;
  const printed = papers.filter((x) => printPaper(x));
  const useCode = code;
  const known = advertisers.find((a) => a.name.trim().toLowerCase() === who.trim().toLowerCase());

  // Online: the ad's size, and where it goes
  const srcOf = (kind: Online) => pics[kind] ?? pics[kind === "web" ? "app" : "web"];
  const dim = useMemo(() => (useCode ? sizeFromTag(tag) : null), [useCode, tag]);
  const fits = (s: Slot) => !dim || (dim.w <= s.width && dim.h <= s.height);
  const slotFor = (kind: "web" | "app") => {
    const all = slots.filter((s) => s.kind === kind), byHand = all.find((s) => s.id === slotOf[kind]);
    if (byHand) return byHand;
    if (dim) return all.filter(fits).sort((a, b) => a.width * a.height - b.width * b.height)[0] ?? all[0];
    // The space of the picture's own size, or else of the nearest shape
    const pic = useCode ? null : pics[kind];
    const off = (s: Slot) => (s.width === pic!.w && s.height === pic!.h ? -1 : Math.abs(Math.log((s.width * pic!.h) / (s.height * pic!.w))));
    return pic ? [...all].sort((a, b) => off(a) - off(b))[0] : all[0];
  };
  const places = (["web", "app"] as const).filter((k) => (k === "web" ? web : app)).map((kind) => ({ kind, slot: slotFor(kind) }));
  const misfit = dim ? places.find((x) => x.slot && !fits(x.slot)) : undefined;
  const webOut = useFitted(web && !useCode ? srcOf("web") : null, slotFor("web"), modes.web);
  const appOut = useFitted(app ? srcOf("app") : null, slotFor("app"), modes.app);
  const outs = [web && webOut, app && appOut].filter((x) => x !== false);
  const blurry = printFile?.dim ? printTooSmall(size, printFile.dim.w, printFile.dim.h) : null;
  const need = printPixels(size), by = (x: { w: number; h: number }) => `${x.w} × ${x.h}`;
  const inches = `${need.inch.w} × ${need.inch.h.toLocaleString(lang === "fr" ? "fr-CA" : "en-CA", { maximumFractionDigits: 1 })}`;
  const heavy = !!printFile && printFile.file.size > MAX_PRINT_FILE, pd = printFile?.dim;
  // The share of the space left white by a picture of another shape (it is never cut or stretched)
  const shape = pd ? (pd.w / pd.h) / (need.inch.w / need.inch.h) : 1, white = Math.round((1 - Math.min(shape, 1 / shape)) * 100);
  const preview = () => (
    <AdPreview
      lang={lang}
      papers={papers.filter((x) => online || printPaper(x))}
      code={useCode}
      online={half ? [] : places.flatMap(({ kind, slot }) => {
        const out = kind === "web" ? webOut : appOut;
        return slot ? [{ kind, slot: slot.id, name: slotName(slot, lang), w: slot.width, h: slot.height, url: !useCode && out && typeof out === "object" ? out.url : undefined }] : [];
      })}
      print={print ? { size, label: `${p.sizeNames[size] ?? size} · ${inches} ${lang === "fr" ? "po" : "in"}`, pixels: `${by(need.best)} pixels`, position, colour, url: pd?.url, file: printFile && !pd ? printFile.file.name.split(".").pop()!.toUpperCase() : undefined } : null}
    />
  );
  const slotSelect = (kind: Online, slot: Slot | undefined) => (
    <label className="grid gap-1">
      {kind === "web" ? t.slotWeb : t.slotApp}
      <select className={inputCls} value={slot?.id ?? ""} onChange={(e) => setSlotOf({ ...slotOf, [kind]: e.target.value })}>
        {slots.filter((s) => s.kind === kind).map((s) => (
          <option key={s.id} value={s.id}>
            {slotName(s, lang)} · {s.width} × {s.height}
          </option>
        ))}
      </select>
    </label>
  );

  // In print: the editions, from the publishing rules, plus those created on a day of their own
  const sent = (d: string) => issues.some((i) => i.date === d && printed.includes(i.paper) && i.released);
  const late = (d: string) => printed.some((x) => (issues.find((i) => i.paper === x && i.date === d)?.adDeadline ?? deadlinesOf(ruleOf(rules, x), d).adDeadline) < now);
  const editions = printed.length ? [...new Set([...sharedEditions(rules, printed, now), ...issues.filter((i) => i.date >= now && printed.includes(i.paper)).map((i) => i.date), ...(picked ?? [])])].sort().filter((d) => !sent(d)) : [];
  const next = editions.find((d) => !late(d));
  const dates = (picked ?? (next ? [next] : [])).filter((d) => editions.includes(d)).sort();
  const edition = (d: string) => [printed.length === 1 && editionName(numberOf(ruleOf(rules, printed[0]), d), lang), longDay(d, lang)].filter(Boolean).join(" · ");
  const flipDate = (d: string) => setPicked(dates.includes(d) ? dates.filter((x) => x !== d) : [...dates, d]);
  const nearby = [...new Set([...editions.slice(0, 6), ...dates])].sort();

  async function onPicture(kind: Online, f: File | undefined) {
    if (!f) return;
    setError("");
    const bad = !PICTURE_TYPES.includes(f.type) ? "fileType" : f.size > MAX_ORIGINAL ? "tooHeavy" : "";
    const pic = bad ? null : await openPicture(f);
    setPicErr((x) => ({ ...x, [kind]: bad === "tooHeavy" ? t.tooHeavy : pic ? "" : errText(h, "fileType") }));
    if (pic) setPics((x) => ({ ...x, [kind]: pic }));
  }
  async function onPrintFile(f: File | undefined) {
    setPrintFile(f ? { file: f, dim: /^image\/(png|jpeg)$/.test(f.type) ? await openPicture(f) : null } : null);
  }

  /** What is missing, in the order of the form; "" when it can be booked. */
  function missing() {
    if (!who.trim()) return t.needWho;
    if (!on.length) return t.needWhere;
    if (web && !papers.length) return t.needPaper;
    if (print && !printed.length) return t.needPrintPaper;
    if (online && !half) {
      if (!useCode && !srcOf("web")) return errText(h, "file");
      if (!useCode && outs.some((x) => !x || typeof x === "string")) return t.badPicture;
      if (useCode && !dim) return errText(h, !tag.trim() ? "tag" : isCode(tag) ? "tagSize" : "notTag");
      if (useCode && !isCode(tag)) return errText(h, "notTag");
      if (misfit) return h.errors.noFit;
      if (!start || !end || end < start) return t.needDays;
    }
    if (print && !dates.length) return t.needDate;
    if (print && printFile && printFile.file.size > MAX_PRINT_FILE) return perr(lang, "adFileSize");
    if (print && blurry) return t.blurry(blurry.w, blurry.h);
    return "";
  }

  async function book(e: React.FormEvent) {
    e.preventDefault();
    const lack = missing();
    setError(lack);
    if (lack) return;
    setBusy(true);
    let campaign = half ?? undefined, advertiser = known;
    if (!advertiser) {
      const r = await api<{ id: string }>("POST", "/api/advertisers", { name: who.trim() });
      if (r.error) return stop(errText(h, r.error));
      advertiser = { id: r.id, name: who.trim() } as typeof known;
      await refresh(); // known from now on: a second try does not add it again
    }
    if (online && !campaign) {
      const f = new FormData();
      f.set("advertiserId", advertiser!.id);
      f.set("name", name.trim() || `${advertiser!.name} · ${longDay(start, lang)}`);
      f.set("linkUrl", link.trim() && !/^https?:\/\//i.test(link.trim()) ? `https://${link.trim()}` : link.trim());
      f.set("creativeType", useCode ? "tag" : "image");
      // The main picture is the website's; the app's own travels beside it
      const ready = outs.filter((x) => !!x && typeof x === "object");
      const main = useCode ? dim! : ready[0];
      f.set("width", String(main.w));
      f.set("height", String(main.h));
      f.set("start", start);
      f.set("end", end);
      if (web) papers.forEach((x) => f.append("surfaces", x));
      if (app) f.append("surfaces", "app");
      places.forEach((x) => f.append("slots", x.slot.id));
      if (useCode) f.set("tag", tag);
      else f.set("file", ready[0].file);
      if (ready[1]) {
        f.set("appFile", ready[1].file);
        f.set("appWidth", String(ready[1].w));
        f.set("appHeight", String(ready[1].h));
      }
      const r = await api<{ id: string }>("POST", "/api/campaigns", f);
      if (r.error) return stop(errText(h, r.error));
      campaign = r.id;
    }
    let fileFailed = false;
    if (print) {
      const r = await api<{ ids: string[] }>("POST", "/api/print/ads", { advertiser: advertiser!.name, papers: printed.map((x) => ({ paper: x })), dates, size, position, colour, notes });
      if (r.error) {
        setHalf(campaign ?? null);
        return stop(perr(lang, r.error) + (campaign ? ` ${t.half}` : ""));
      }
      // One file for every newspaper; if it fails the bookings stay, and it can be added in Print ads
      if (printFile)
        for (const id of r.ids) {
          const body = new FormData();
          body.set("file", printFile.file);
          body.set("rev", "1");
          fileFailed = !(await fetch(`/api/print/ads/${id}/file`, { method: "POST", body }).then((x) => x.ok).catch(() => false)) || fileFailed;
        }
      if (back.current && !fileFailed) return window.location.assign(`/print?open=${back.current}`);
    }
    setBusy(false);
    setDone({ campaign, print: print ? printed.length : 0, fileFailed });
    void refresh();
  }
  function stop(message: string) {
    setBusy(false);
    setError(message);
  }

  if (done)
    return (
      <>
        <PageTitle kicker={h.nav.place} title={t.title} />
        <Card className="max-w-3xl space-y-3 text-sm">
          <p className="text-base font-semibold">✓ {who.trim()}</p>
          {done.campaign && (
            <p>
              {t.okOnline} · <Link className="underline" href={`/campaigns/${done.campaign}`}>{t.see} →</Link>
            </p>
          )}
          {done.print > 0 && (
            <p>
              {t.okPrint(done.print)} · <Link className="underline" href="/print/ads">{t.see} →</Link>
            </p>
          )}
          {done.fileFailed && <p className="text-warn">{t.fileLater}</p>}
          <button className={btnPrimary} onClick={() => window.location.assign("/place")}>
            {t.again}
          </button>
        </Card>
      </>
    );

  const label = "font-semibold";
  return (
    <>
      <PageTitle kicker={h.nav.place} title={t.title} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,48rem)_minmax(18rem,26rem)]">
      <Card>
        <form onSubmit={book} onChange={() => setError("")} className="space-y-6 text-sm" noValidate>
          <label className="block" id="f-who">
            <span className={label}>{t.who}</span>
            <input className={`mt-1.5 ${inputCls}`} list="advertisers" value={who} disabled={!!half} onChange={(e) => setWho(e.target.value)} />
            <datalist id="advertisers">
              {advertisers.map((a) => (
                <option key={a.id} value={a.name} />
              ))}
            </datalist>
            <span className="mt-1 block text-xs text-secondary">{who.trim() && !known ? t.isNew : t.whoHint}</span>
          </label>

          <div id="f-papers">
            <p className={label}>{t.papers}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {SURFACES.filter((s) => s.kind === "web").map((s) => (
                <Chip key={s.id} color={s.accent} on={papers.includes(s.id)} onClick={() => (setError(""), setPapers((x) => (x.includes(s.id) ? x.filter((y) => y !== s.id) : [...x, s.id])))}>
                  {s.name}
                </Chip>
              ))}
            </div>
          </div>

          <div id="f-where" className="space-y-2">
            <p className={label}>{t.where}</p>
            <div className="grid gap-2">
              {(["online", "print"] as const).map((c) => (
                <label key={c} className="flex items-center gap-2">
                  <input type="checkbox" name={c} disabled={!!half} checked={on.includes(c)} onChange={(e) => setOn((x) => (e.target.checked ? [...x, c] : x.filter((y) => y !== c)))} /> {c === "online" ? t.onlineBoth : t.print}
                </label>
              ))}
            </div>
            {print && papers.length > printed.length && <p className="text-xs text-secondary">{t.noPrint(SURFACES.filter((s) => papers.includes(s.id) && !printPaper(s.id)).map((s) => s.name).join(", "))}</p>}
          </div>

          {on.length > 0 && (
            <div id="f-ad" className="space-y-4 border-t border-rule pt-5">
              <p className="text-base font-semibold">{t.ad}</p>
              {online && !half && (
                <div className="space-y-3">
                  <p className={label}>{t.onlineAd}</p>
                  {useCode ? (
                    <>
                      <p className="text-secondary">{h.place.codeHint}</p>
                      <textarea value={tag} onChange={(e) => setTag(e.target.value)} placeholder={h.place.tagPlaceholder} aria-label={h.place.tagPlaceholder} rows={3} spellCheck={false} className="w-full rounded-lg bg-ink p-3 font-mono text-xs text-[#a3d793] placeholder:text-faint" />
                    </>
                  ) : (
                    <div className="grid gap-5 sm:grid-cols-2">
                      {places.map(({ kind, slot }) => (
                        <div key={kind} className="space-y-2">
                          {slotSelect(kind, slot)}
                          {slot && <AdPicture name={kind} src={srcOf(kind)} own={!!pics[kind]} space={slot} out={kind === "web" ? webOut : appOut} mode={modes[kind]} lang={lang} error={picErr[kind]} onPick={(f) => void onPicture(kind, f)} onMode={(m) => setModes({ ...modes, [kind]: m })} />}
                        </div>
                      ))}
                    </div>
                  )}
                  {code && <p className="text-xs text-secondary">{t.codeNoApp}</p>}
                  <button type="button" onClick={() => (setError(""), setCode(!code))} className="font-semibold underline">
                    {code ? h.place.useImage : h.place.haveCode}
                  </button>
                  {useCode && dim && places.map(({ kind, slot }) => (
                    <div key={kind} className="grid gap-1">
                      {slotSelect(kind, slot)}
                      {slot && !fits(slot) ? (
                        <span className="text-xs text-warn">
                          {h.place.fitBad(slotName(slot, lang))} ({dim.w} × {dim.h}). {!slots.some((s) => s.kind === kind && fits(s)) && h.place.noSuggestion}
                        </span>
                      ) : (
                        <span className="text-xs text-good">✓ {dim.w} × {dim.h}</span>
                      )}
                    </div>
                  ))}
                  <label className="grid gap-1">
                    {t.link}
                    <input className={inputCls} inputMode="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
                  </label>
                </div>
              )}
              {print && (
                <div className="space-y-3">
                  <p className={label}>{t.printAd}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid content-start gap-1">
                        {p.size}
                        <select className={inputCls} value={size} onChange={(e) => setSize(e.target.value)}>
                          {AD_SIZE_NAMES.map((s) => (
                            <option key={s} value={s}>
                              {p.sizeNames[s] ?? s}
                            </option>
                          ))}
                        </select>
                        <span className="text-xs text-secondary">{p.sizeHint(Math.round(adArea(size) / 20))}</span>
                      </label>
                    <label className="grid content-start gap-1">
                      {p.position}
                      <select className={inputCls} value={position} onChange={(e) => setPosition(e.target.value as AdPosition)}>
                        {AD_POSITIONS.map((x) => (
                          <option key={x} value={x}>
                            {p.positions[x]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={colour} onChange={(e) => setColour(e.target.checked)} /> {p.colour}
                  </label>
                  <label className="grid gap-1">
                    <span className="mb-1">{p.pixelsHint(inches, by(need.best), by(need.min))}</span>
                    <input type="file" name="printFile" aria-label={t.printAd} className={fileCls} accept={PRINT_TYPES} onChange={(e) => void onPrintFile(e.target.files?.[0])} />
                    {heavy ? (
                      <span role="alert" className="text-xs text-warn">{perr(lang, "adFileSize")}</span>
                    ) : blurry ? (
                      <span role="alert" className="text-xs text-warn">{t.blurry(blurry.w, blurry.h)}</span>
                    ) : (
                      pd && <span className="text-xs text-good">✓ {pd.w >= need.best.w || pd.h >= need.best.h ? t.sharp(by(pd)) : t.fair(by(pd), by(need.best))}</span>
                    )}
                    {pd && !blurry && white > 15 && <span className="text-xs text-warn">{t.gaps(white)}</span>}
                    <span className="text-xs text-secondary">
                      {t.printFile} {online && t.sameFile}
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* On a phone the preview follows the ad; on a wide screen it stands beside the form */}
          {on.length > 0 && (
            <div className="border-t border-rule pt-5 lg:hidden">
              <p className="mb-4 text-base font-semibold">{t.look}</p>
              {preview()}
            </div>
          )}

          {on.length > 0 && (
            <div id="f-when" className="space-y-3 border-t border-rule pt-5">
              <p className="text-base font-semibold">{t.when}</p>
              {online && !half && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-32">{t.online}</span>
                  <input type="date" aria-label={h.place.from} value={start} onChange={(e) => setStart(e.target.value)} className="rounded-lg border border-chip bg-paper px-3 py-2" />
                  <span className="text-secondary">{h.place.to}</span>
                  <input type="date" aria-label={h.place.to} value={end} min={start} onChange={(e) => setEnd(e.target.value)} className="rounded-lg border border-chip bg-paper px-3 py-2" />
                </div>
              )}
              {print && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="w-32">{t.printed}</span>
                    <b className="min-w-0">{dates.length ? dates.map(edition).join(" + ") : printed.length ? t.none : t.needPrintPaper}</b>
                    {printed.length > 0 && (
                      <button type="button" aria-expanded={picking} className="font-semibold underline" onClick={() => setPicking(!picking)}>
                        {picking ? t.done : t.change}
                      </button>
                    )}
                  </div>
                  {picking && printed.length > 0 && (
                    <div className="space-y-2 rounded-lg bg-panel px-3 py-3">
                      <p className="text-xs text-secondary">{t.pick}</p>
                      {nearby.map((d) => (
                        <label key={d} className="flex items-center gap-2">
                          <input type="checkbox" checked={dates.includes(d)} onChange={() => flipDate(d)} /> {edition(d)}
                          {late(d) && <span className="text-xs text-warn">{t.late}</span>}
                        </label>
                      ))}
                      {editions.length > nearby.length && (
                        <select aria-label={t.more} className={inputCls} value="" onChange={(e) => flipDate(e.target.value)}>
                          <option value="">{t.more}</option>
                          {editions.filter((d) => !nearby.includes(d)).map((d) => (
                            <option key={d} value={d}>
                              {edition(d)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {on.length > 0 && (
            <div id="f-extra" className="border-t border-rule pt-5">
              <details>
                <summary className="cursor-pointer text-secondary">{t.extra}</summary>
                <div className="mt-3 grid gap-3">
                  {online && !half && (
                    <label className="grid gap-1">
                      {t.name}
                      <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
                    </label>
                  )}
                  {print && (
                    <label className="grid gap-1">
                      {t.notes}
                      <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </label>
                  )}
                </div>
              </details>
            </div>
          )}

          <div className="space-y-3 border-t border-rule pt-5">
            {/* What will be booked, before it is */}
            {on.length > 0 && papers.length > 0 && (
              <ul id="sum" className="space-y-1 rounded-lg bg-panel px-3 py-2 text-xs">
                {online && !half && <li>{`${app ? t.onlineBoth : t.web}${lang === "fr" ? " " : ""}: ${SURFACES.filter((s) => papers.includes(s.id)).map((s) => s.name).join(", ")}`} · {t.days(longDay(start, lang), longDay(end, lang))}</li>}
                {print && printed.length > 0 && <li>{`${t.print}${lang === "fr" ? " " : ""}: ${printed.map((x) => printPaper(x)!.name).join(", ")} · ${p.sizeNames[size] ?? size} · ${dates.map((d) => longDay(d, lang)).join(" + ") || t.none}`}</li>}
              </ul>
            )}
            {error && (
              <p role="alert" className="text-warn">
                {error}
              </p>
            )}
            <button className={`${btnPrimary} inline-flex items-center gap-2`} disabled={busy}>
              {busy && <Spinner />}
              {busy ? t.busy : t.book}
            </button>
          </div>
        </form>
      </Card>
      {on.length > 0 && (
        <Follow className="hidden lg:block">
          <Card>
            <h2 className="mb-4 text-base font-semibold">{t.look}</h2>
            {preview()}
          </Card>
        </Follow>
      )}
      </div>
    </>
  );
}
