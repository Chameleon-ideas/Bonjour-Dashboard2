"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { SizePicture } from "@/components/SizePicture";
import { longDay, perr, pt, today } from "@/components/printUi";
import { btnPrimary, Card, Chip, inputCls, PageTitle, Spinner, useData } from "@/components/ui";
import { addDays, slotName, SURFACES, type Slot, type SurfaceId } from "@/lib/data";
import { errText } from "@/lib/i18n";
import { AD_POSITIONS, AD_SIZE_NAMES, adArea, printPaper, type AdPosition, type Issue } from "@/lib/print";
import { deadlinesOf, DEFAULT_RULES, editionName, numberOf, ruleOf, sharedEditions } from "@/lib/rules";
import { api, useHub } from "@/lib/store";
import { useRules } from "@/lib/useRules";

// One form for every ad, in the order of an article: who, where (newspapers, then website / app / printed newspaper),
// the ad itself, when, price. Only what the ticked places need is shown. Online it makes a campaign, in print one
// booking per newspaper: the same records as before, listed under All ads and Print ads.

const T = {
  fr: {
    title: "Une seule réservation pour le site, l'app et le journal imprimé",
    who: "Annonceur", whoHint: "Choisissez dans la liste, ou écrivez un nouveau nom.", isNew: "Nouvel annonceur : il sera ajouté.",
    papers: "Journaux", where: "Où la publier", web: "Site web", app: "App mobile", print: "Journal imprimé",
    noPrint: (n: string) => `${n} n'a pas de version imprimée.`,
    ad: "L'annonce", onlineAd: "Pour le site et l'app", printAd: "Pour l'impression",
    printFile: "PDF, JPG ou PNG de bonne qualité, 4 Mo au plus. Vous pouvez l'ajouter plus tard.", sameFile: "Une petite image du web serait floue une fois imprimée.",
    codeNoApp: "L'app accepte seulement des images. Pour coller le code d'une agence, décochez App mobile.",
    link: "Site ouvert par un clic", slotWeb: "Emplacement sur le site", slotApp: "Emplacement dans l'app",
    when: "Quand", online: "En ligne", printed: "Dans le journal", change: "Changer", done: "Terminé", more: "Autres éditions…", pick: "Cochez une ou plusieurs éditions.", none: "Choisissez une édition.", late: "date limite passée",
    price: "Prix (CAD, avant taxes)", optional: "Facultatif", priceOnline: "En ligne, au total", priceEach: "Imprimé, par journal et pour toutes ses éditions", differ: "Un prix différent par journal", same: "Le même prix partout",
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
    papers: "Newspapers", where: "Where to publish", web: "Website", app: "Mobile app", print: "Printed newspaper",
    noPrint: (n: string) => `${n} has no printed paper.`,
    ad: "The ad", onlineAd: "For the website and app", printAd: "For print",
    printFile: "A good quality PDF, JPG or PNG, up to 4 MB. You can add it later.", sameFile: "A small web picture would be blurry once printed.",
    codeNoApp: "The app accepts pictures only. To paste code from an ad agency, untick Mobile app.",
    link: "Website it opens when clicked", slotWeb: "Place on the website", slotApp: "Place in the app",
    when: "When", online: "Online", printed: "In the newspaper", change: "Change", done: "Done", more: "More editions…", pick: "Tick one or more editions.", none: "Choose an edition.", late: "past the deadline",
    price: "Price (CAD, before tax)", optional: "Optional", priceOnline: "Online, in total", priceEach: "Print, per newspaper for all its editions", differ: "A different price for each newspaper", same: "The same price everywhere",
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
const money = (v: string) => v.trim().replace(/\s/g, "").replace(",", ".");
type Place = "web" | "app" | "print";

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
  const [img, setImg] = useState<{ file: File; url: string; w: number; h: number } | null>(null);
  const [link, setLink] = useState("");
  const [slotOf, setSlotOf] = useState({ web: "", app: "" }); // chosen by hand; otherwise the smallest one the ad fits
  const [start, setStart] = useState(addDays(hubToday, 1));
  const [end, setEnd] = useState(addDays(hubToday, 30));
  const [printFile, setPrintFile] = useState<File | null>(null);
  const [size, setSize] = useState("1/4 page");
  const [position, setPosition] = useState<AdPosition>("any");
  const [colour, setColour] = useState(false);
  const [picked, setPicked] = useState<string[] | null>(null); // editions chosen by hand; otherwise the next one open
  const [picking, setPicking] = useState(false);
  const [price, setPrice] = useState("");
  const [each, setEach] = useState("");
  const [own, setOwn] = useState<Record<string, string> | null>(null); // one price per newspaper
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
    /* eslint-disable react-hooks/set-state-in-effect */
    if (m && printPaper(m[1])) {
      setPapers([m[1] as SurfaceId]);
      setPicked([m[2]]);
      if (q.get("back")) back.current = `${m[1]}-${m[2]}`;
    }
    if (m || q.get("on") === "print") setOn(["print"]);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const web = on.includes("web"), app = on.includes("app"), print = on.includes("print"), online = web || app;
  const printed = papers.filter((x) => printPaper(x));
  const useCode = code && !app; // the app takes pictures only
  const known = advertisers.find((a) => a.name.trim().toLowerCase() === who.trim().toLowerCase());

  // Online: the ad's size, and where it goes
  const dim = useMemo(() => (useCode ? sizeFromTag(tag) : img ? { w: img.w, h: img.h } : null), [useCode, tag, img]);
  const fits = (s: Slot) => !dim || (dim.w <= s.width && dim.h <= s.height);
  const slotFor = (kind: "web" | "app") => {
    const all = slots.filter((s) => s.kind === kind), byHand = all.find((s) => s.id === slotOf[kind]);
    return byHand ?? (dim ? all.filter(fits).sort((a, b) => a.width * a.height - b.width * b.height)[0] : undefined) ?? all[0];
  };
  const places = (["web", "app"] as const).filter((k) => on.includes(k)).map((kind) => ({ kind, slot: slotFor(kind) }));
  const misfit = dim ? places.find((x) => x.slot && !fits(x.slot)) : undefined;

  // In print: the editions, from the publishing rules, plus those created on a day of their own
  const sent = (d: string) => issues.some((i) => i.date === d && printed.includes(i.paper) && i.released);
  const late = (d: string) => printed.some((x) => (issues.find((i) => i.paper === x && i.date === d)?.adDeadline ?? deadlinesOf(ruleOf(rules, x), d).adDeadline) < now);
  const editions = printed.length ? [...new Set([...sharedEditions(rules, printed, now), ...issues.filter((i) => i.date >= now && printed.includes(i.paper)).map((i) => i.date), ...(picked ?? [])])].sort().filter((d) => !sent(d)) : [];
  const next = editions.find((d) => !late(d));
  const dates = (picked ?? (next ? [next] : [])).filter((d) => editions.includes(d)).sort();
  const edition = (d: string) => [printed.length === 1 && editionName(numberOf(ruleOf(rules, printed[0]), d), lang), longDay(d, lang)].filter(Boolean).join(" · ");
  const flipDate = (d: string) => setPicked(dates.includes(d) ? dates.filter((x) => x !== d) : [...dates, d]);
  const nearby = [...new Set([...editions.slice(0, 6), ...dates])].sort();

  function onPicture(f: File | undefined) {
    if (!f) return;
    setError("");
    if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(f.type)) return setError(errText(h, "fileType"));
    if (f.size > 2 * 1024 * 1024) return setError(errText(h, "fileSize"));
    const url = URL.createObjectURL(f), i = new Image();
    i.onload = () => setImg({ file: f, url, w: i.naturalWidth, h: i.naturalHeight });
    i.onerror = () => {
      URL.revokeObjectURL(url);
      setError(errText(h, "fileType"));
    };
    i.src = url;
  }

  /** What is missing, in the order of the form; "" when it can be booked. */
  function missing() {
    if (!who.trim()) return t.needWho;
    if (!on.length) return t.needWhere;
    if (web && !papers.length) return t.needPaper;
    if (print && !printed.length) return t.needPrintPaper;
    if (online && !half) {
      if (!dim) return errText(h, !useCode ? "file" : !tag.trim() ? "tag" : isCode(tag) ? "tagSize" : "notTag");
      if (useCode && !isCode(tag)) return errText(h, "notTag");
      if (misfit) return h.errors.noFit;
      if (!start || !end || end < start) return t.needDays;
    }
    if (print && !dates.length) return t.needDate;
    if (print && printFile && printFile.size > MAX_PRINT_FILE) return perr(lang, "adFileSize");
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
      f.set("price", money(price));
      f.set("creativeType", useCode ? "tag" : "image");
      f.set("width", String(dim!.w));
      f.set("height", String(dim!.h));
      f.set("start", start);
      f.set("end", end);
      if (web) papers.forEach((x) => f.append("surfaces", x));
      if (app) f.append("surfaces", "app");
      places.forEach((x) => f.append("slots", x.slot.id));
      if (useCode) f.set("tag", tag);
      else f.set("file", img!.file);
      const r = await api<{ id: string }>("POST", "/api/campaigns", f);
      if (r.error) return stop(errText(h, r.error));
      campaign = r.id;
    }
    let fileFailed = false;
    if (print) {
      const r = await api<{ ids: string[] }>("POST", "/api/print/ads", { advertiser: advertiser!.name, papers: printed.map((x) => ({ paper: x, price: money(own ? (own[x] ?? "") : each) })), dates, size, position, colour, notes });
      if (r.error) {
        setHalf(campaign ?? null);
        return stop(perr(lang, r.error) + (campaign ? ` ${t.half}` : ""));
      }
      // One file for every newspaper; if it fails the bookings stay, and it can be added in Print ads
      if (printFile)
        for (const id of r.ids) {
          const body = new FormData();
          body.set("file", printFile);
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
      <Card className="max-w-3xl">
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
            {(["web", "app", "print"] as const).map((c) => (
              <label key={c} className="flex items-center gap-2">
                <input type="checkbox" name={c} disabled={!!half} checked={on.includes(c)} onChange={(e) => setOn((x) => (e.target.checked ? [...x, c] : x.filter((y) => y !== c)))} /> {t[c]}
              </label>
            ))}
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
                    <div className="flex flex-wrap items-center gap-4">
                      <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), onPicture(e.dataTransfer.files?.[0]))} className="flex min-w-56 cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-chip px-5 py-4 text-center hover:border-ink">
                        <span className="rounded-full bg-ink px-4 py-2 font-semibold text-paper">{h.place.chooseImage}</span>
                        <span className="text-xs text-secondary">{img ? img.file.name : h.place.dropHint}</span>
                        <input type="file" name="picture" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" onChange={(e) => { onPicture(e.target.files?.[0]); e.target.value = ""; }} />
                      </label>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {img && <img src={img.url} alt="" className="max-h-24 max-w-full rounded border border-rule" />}
                    </div>
                  )}
                  {app ? (
                    <p className="text-xs text-secondary">{t.codeNoApp}</p>
                  ) : (
                    <button type="button" onClick={() => (setError(""), setCode(!code))} className="font-semibold underline">
                      {code ? h.place.useImage : h.place.haveCode}
                    </button>
                  )}
                  {dim && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {places.map(({ kind, slot }) => (
                        <label key={kind} className="grid gap-1">
                          {kind === "web" ? t.slotWeb : t.slotApp}
                          <select className={inputCls} value={slot?.id ?? ""} onChange={(e) => setSlotOf({ ...slotOf, [kind]: e.target.value })}>
                            {slots.filter((s) => s.kind === kind).map((s) => (
                              <option key={s.id} value={s.id}>
                                {slotName(s, lang)} · {s.width} × {s.height}
                              </option>
                            ))}
                          </select>
                          {slot && !fits(slot) ? (
                            <span className="text-xs text-warn">
                              {h.place.fitBad(slotName(slot, lang))} ({dim.w} × {dim.h}). {!slots.some((s) => s.kind === kind && fits(s)) && h.place.noSuggestion}
                            </span>
                          ) : (
                            <span className="text-xs text-good">✓ {dim.w} × {dim.h}</span>
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                  <label className="grid gap-1">
                    {t.link}
                    <input className={inputCls} inputMode="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
                  </label>
                </div>
              )}
              {print && (
                <div className="space-y-3">
                  <p className={label}>{t.printAd}</p>
                  <label className="grid gap-1">
                    <input type="file" name="printFile" aria-label={t.printAd} className={fileCls} accept={PRINT_TYPES} onChange={(e) => setPrintFile(e.target.files?.[0] ?? null)} />
                    <span className="text-xs text-secondary">
                      {t.printFile} {online && t.sameFile}
                    </span>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex items-start gap-4">
                      <label className="grid min-w-0 flex-1 gap-1">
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
                      <SizePicture size={size} />
                    </div>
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
                </div>
              )}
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
            <div id="f-price" className="space-y-3 border-t border-rule pt-5">
              <p className="text-base font-semibold">
                {t.price} <span className="text-sm font-normal text-secondary">· {t.optional}</span>
              </p>
              <div className="grid items-start gap-3 sm:grid-cols-2">
                {online && !half && (
                  <label className="grid gap-1">
                    {t.priceOnline}
                    <input className={inputCls} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                  </label>
                )}
                {print && (
                  <div className="grid gap-2">
                    {own ? (
                      printed.map((x) => (
                        <label key={x} className="flex items-center gap-3">
                          <span className="w-32 shrink-0">{printPaper(x)?.name}</span>
                          <input className={inputCls} inputMode="decimal" value={own[x] ?? ""} onChange={(e) => setOwn({ ...own, [x]: e.target.value })} />
                        </label>
                      ))
                    ) : (
                      <label className="grid gap-1">
                        {t.priceEach}
                        <input className={inputCls} inputMode="decimal" value={each} onChange={(e) => setEach(e.target.value)} />
                      </label>
                    )}
                    {printed.length > 1 && (
                      <button type="button" className="justify-self-start text-xs underline" onClick={() => setOwn(own ? null : Object.fromEntries(printed.map((x) => [x, each])))}>
                        {own ? t.same : t.differ}
                      </button>
                    )}
                  </div>
                )}
              </div>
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
            {on.length > 0 && papers.length + (app ? 1 : 0) > 0 && (
              <ul id="sum" className="space-y-1 rounded-lg bg-panel px-3 py-2 text-xs">
                {online && !half && <li>{[web && papers.length > 0 && `${t.web} : ${SURFACES.filter((s) => papers.includes(s.id)).map((s) => s.name).join(", ")}`, app && t.app].filter(Boolean).join(" + ").replace(/ :/g, lang === "fr" ? " :" : ":")} · {t.days(longDay(start, lang), longDay(end, lang))}</li>}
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
    </>
  );
}
