"use client";

import { useState } from "react";
import { PaperLogo, paperLogo } from "@/components/PaperLogo";
import type { SurfaceId } from "@/lib/data";
import { AD_SIZES, type AdPosition } from "@/lib/print";

// How an ad will look: drawings of a website page, the app on a phone and a printed page, with the real picture in its
// space, in proportion. Before there is a picture, the space shows the size to make.

const T = {
  fr: { web: "Site web", app: "App mobile", print: "Journal imprimé", yours: "Votre annonce", code: "Code de l'agence", file: (x: string) => `Fichier ${x}`, places: { header: "En haut de toutes les pages du site.", inArticle: "Sur la page d'accueil : première annonce de la colonne de droite.", sidebar: "Sur la page d'accueil : plus bas dans la colonne de droite.", appFeed: "Dans chaque article de l'app : au-dessus du texte.", appArticle: "Dans chaque article de l'app : après le texte." } as Record<string, string>, example: "Le site est montré tel qu'il est sur un ordinateur ; ses articles et photos sont des exemples. L'app et la page imprimée sont des dessins." },
  en: { web: "Website", app: "Mobile app", print: "Printed newspaper", yours: "Your ad", code: "Agency code", file: (x: string) => `${x} file`, places: { header: "At the top of every page of the website.", inArticle: "On the homepage: first ad in the right column.", sidebar: "On the homepage: lower in the right column.", appFeed: "In every article in the app: above the text.", appArticle: "In every article in the app: after the text." } as Record<string, string>, example: "The website is shown as it is laid out on a computer; its articles and photos are examples. The app and the printed page are drawings." },
};
type Lang = "fr" | "en";
type Box = { x: number; y: number; w: number; h: number };

const INK = "#dedbd2";
/** Grey lines standing for text. */
function Lines({ x, y, w, n, gap = 16, s = 6 }: { x: number; y: number; w: number; n: number; gap?: number; s?: number }) {
  return <>{Array.from({ length: Math.max(0, n) }, (_, k) => <rect key={k} x={x} y={y + k * gap} width={k === n - 1 ? w * 0.6 : w} height={s} rx={s / 2} fill={INK} />)}</>;
}

/** The ad's space: its picture, or a box saying what goes there. */
function Space({ box: b, url, text, sub, font, grey }: { box: Box; url?: string; text: string; sub: string; font: number; grey?: boolean }) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const [broken, setBroken] = useState<string>();
  return url && url !== broken ? (
    <g data-ad="picture">
      <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#fff" stroke="#9a978f" strokeWidth={font / 12} />
      <image href={url} x={b.x} y={b.y} width={b.w} height={b.h} preserveAspectRatio="xMidYMid meet" onError={() => setBroken(url)} style={grey ? { filter: "grayscale(1)" } : undefined} />
    </g>
  ) : (
    <g data-ad="empty">
      <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#e4efe8" stroke="#1f3a2e" strokeWidth={font / 9} strokeDasharray={`${font / 2} ${font / 3}`} />
      <text x={cx} y={cy - font * 0.15} textAnchor="middle" fontSize={font} fontWeight="600" fill="#1f3a2e">{text}</text>
      <text x={cx} y={cy + font * 1.05} textAnchor="middle" fontSize={font * 0.85} fill="#1f3a2e">{sub}</text>
    </g>
  );
}

const MENU: [number, string][] = [[359, "ACTUALITÉS"], [485, "CULTURE"], [590, "JEUNESSE"], [702, "ÉDUCATION"], [823, "SANTÉ"], [914, "AFFAIRES"], [1020, "SOCIÉTÉ"], [1122, "SPORTS & LOISIRS"], [1280, "PUBLICITÉ"], [1391, "NOUS JOINDRE"]];
const SERIF = "Georgia, 'Times New Roman', serif";
/** A photo to come: a landscape in soft colours. */
function Picture({ x, y, w, h }: Box) {
  return (
    <svg x={x} y={y} width={w} height={h} viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="320" fill="#cfdde3" />
      <circle cx="300" cy="80" r="34" fill="#f3e6bd" />
      <path d="M0 240 L110 130 L200 215 L280 150 L400 250 V320 H0Z" fill="#9db4a8" />
      <path d="M0 275 Q120 225 240 268 T400 262 V320 H0Z" fill="#7f9c8d" />
    </svg>
  );
}

/** The top of every page of the newspapers' websites: 1326 of the page's pixels across, 237 down. */
function Header({ paper }: { paper?: SurfaceId }) {
  const date = new Date().toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return (
    <>
      <rect x="270" width="1326" height="40" fill="#000" />
      <text x="1577" y="25" textAnchor="end" fontSize="13" fill="#fff" fontWeight="600">{date}</text>
      <rect x="270" y="40" width="1326" height="197" fill="#f8f7f7" />
      <rect x="270" y="166" width="1326" height="2" fill="#e8e6e6" />
      {paper && <image href={paperLogo(paper)} x="309" y="76" width="232" height="54" preserveAspectRatio="xMinYMid meet" />}
      {[1467, 1493, 1520, 1548, 1576].map((x) => <circle key={x} cx={x} cy="103" r="7" fill="#14130f" />)}
      {[190, 200, 210].map((y, k) => <rect key={y} x="309" y={y} width={k === 2 ? 20 : 32} height="3" fill="#14130f" />)}
      {MENU.map(([x, name]) => <text key={name} x={x} y="206" fontSize="12" fontWeight="600" fill="#14130f">{name}</text>)}
      <circle cx="1585" cy="201" r="6" fill="none" stroke="#14130f" strokeWidth="2" />
    </>
  );
}
export const SiteHeader = ({ paper }: { paper?: SurfaceId }) => (
  <svg viewBox="270 0 1326 237" className="block w-full" aria-hidden="true">
    <Header paper={paper} />
  </svg>
);

/** The newspapers' homepage, at the measures of the real one on a computer (they all share one design; measured on
 *  Bonjour Ontario's). The header's ad is on every page; the two others are in the homepage's right column. */
export function WebPage({ slot, w, h, paper, close, ...ad }: { slot: string; w: number; h: number; paper?: SurfaceId; /** Only the part of the page around the ad. */ close?: boolean; url?: string; text: string; sub: string }) {
  const first = { x: 1138, y: 365, w: 419, h: 349 }, second = { ...first, y: 732 }, low = { ...first, y: 1101 };
  const box = slot === "sidebar" ? low : slot === "inArticle" ? first : { x: 632 + (728 - w) / 2, y: 58 + (90 - h) / 2, w, h };
  const H = slot === "sidebar" ? 1500 : 900;
  return (
    <svg viewBox={close ? `270 ${slot === "sidebar" ? 950 : slot === "inArticle" ? 200 : 0} 1326 640` : `270 0 1326 ${H}`} className="block w-full rounded-lg border border-rule bg-white" aria-hidden="true" data-slot={slot}>
      <Header paper={paper} />
      <text x="357" y="328" fontSize="30" fontWeight="700" fontFamily={SERIF} fill="#14130f">Actualités</text>
      <rect x="357" y="365" width="371" height="460" rx="4" fill="#161616" />
      <Picture x={727} y={365} w={391} h={460} />
      <text x="387" y="530" fontSize="25" fontWeight="700" fontFamily={SERIF} fill="#fff">Le titre de l&apos;article</text>
      <text x="387" y="562" fontSize="25" fontWeight="700" fontFamily={SERIF} fill="#fff">à la une</text>
      <Lines x={387} y={588} w={290} n={3} gap={20} s={5} />
      {[357, 748].map((x) => (
        <g key={x}>
          <Picture x={x} y={844} w={371} h={300} />
          <text x={x} y="1186" fontSize="23" fontWeight="700" fontFamily={SERIF} fill="#14130f">Un autre article</text>
          <Lines x={x} y={1208} w={340} n={3} gap={22} s={6} />
          <Picture x={x} y={1310} w={371} h={300} />
        </g>
      ))}
      {[first, second, low].filter((o) => o.y !== box.y).map((o) => <rect key={o.y} x={o.x} y={o.y} width={o.w} height={o.h} fill="#eeece6" />)}
      <Space box={box} font={h < 120 ? 28 : 34} {...ad} />
    </svg>
  );
}

/** An article in the app: its two ads are there, one above the text and one after it (none on the app's home screen). */
export function Phone({ slot, w, h, ...ad }: { slot: string; w: number; h: number; url?: string; text: string; sub: string }) {
  const end = slot === "appArticle", x = (360 - w) / 2;
  return (
    <svg viewBox="-8 -8 376 656" className="mx-auto block w-full max-w-44" aria-hidden="true" data-slot={slot}>
      <rect x="-6" y="-6" width="372" height="652" rx="34" fill="#14130f" />
      <rect width="360" height="640" rx="28" fill="#fff" />
      <rect x="130" y="10" width="100" height="16" rx="8" fill="#14130f" />
      {end ? (
        <><Lines x={20} y={52} w={320} n={14} gap={18} /><Space box={{ x, y: 330, w, h }} font={24} {...ad} /></>
      ) : (
        <>
          <Picture x={0} y={40} w={360} h={170} />
          <text x="20" y="246" fontSize="23" fontWeight="700" fontFamily={SERIF} fill="#14130f">Le titre de l&apos;article</text>
          <Lines x={20} y={262} w={150} n={1} />
          <Space box={{ x, y: 292, w, h }} font={24} {...ad} />
          <Lines x={20} y={292 + h + 26} w={320} n={11} gap={18} />
        </>
      )}
    </svg>
  );
}

/** The page: 10 ad columns by 200 agate lines on 11 × 15 in, as the page editor lays it out. */
export function PaperPage({ size, position, paper, ...ad }: { size: string; position: AdPosition; paper?: SurfaceId; url?: string; text: string; sub: string; grey: boolean }) {
  const [c, l] = AD_SIZES[size]?.[0] ?? [0, 0], w = c * 100, h = l * 7, box = { x: 50, y: 1450 - h, w, h };
  const front = position === "front", top = front ? 210 : 100, cols = [0, 1, 2, 3, 4];
  return (
    <svg viewBox="0 0 1100 1500" className="mx-auto block w-full max-w-60 border border-rule bg-white shadow-sm" aria-hidden="true" data-size={size}>
      {paper && h < 1350 && (front ? <image href={paperLogo(paper)} x="50" y="50" width="600" height="110" preserveAspectRatio="xMinYMid meet" /> : <image href={paperLogo(paper)} x="50" y="45" width="300" height="34" preserveAspectRatio="xMinYMid meet" />)}
      {box.y - top > 120 && <rect x="50" y={top} width="800" height="44" rx="6" fill="#bdb9ae" />}
      {cols.map((k) => {
        const x = 50 + k * 202, under = x < box.x + w - 20, end = under ? box.y - 20 : 1450;
        return <Lines key={k} x={x} y={top + 70} w={186} n={Math.floor((end - top - 70) / 20)} gap={20} s={7} />;
      })}
      <Space box={box} font={h < 250 ? 52 : 60} {...ad} />
    </svg>
  );
}

export interface OnlineSpace { kind: "web" | "app"; slot: string; name: string; w: number; h: number; url?: string }

export function AdPreview({ lang, papers, online, code, print }: { lang: Lang; papers: SurfaceId[]; online: OnlineSpace[]; code: boolean; print: { size: string; label: string; pixels: string; position: AdPosition; colour: boolean; url?: string; file?: string } | null }) {
  const t = T[lang];
  const [chosen, setChosen] = useState<SurfaceId | null>(null);
  const paper = chosen && papers.includes(chosen) ? chosen : papers[0];
  const part = (title: string, note: string, body: React.ReactNode) => (
    <figure key={title}>
      <figcaption className="mb-2">
        <b>{title}</b> <span className="text-secondary">· {note}</span>
      </figcaption>
      {body}
    </figure>
  );
  return (
    <div className="space-y-6 text-sm">
      {papers.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {papers.map((x) => (
            <button key={x} type="button" aria-pressed={x === paper} onClick={() => setChosen(x)} className={`flex h-10 items-center rounded-lg border px-3 ${x === paper ? "border-ink" : "border-rule opacity-60 hover:opacity-100"}`}>
              <PaperLogo id={x} />
            </button>
          ))}
        </div>
      )}
      {online.map((o) => {
        const ad = { slot: o.slot, w: o.w, h: o.h, url: o.url, text: code ? t.code : t.yours, sub: `${o.w} × ${o.h} pixels` };
        return part(t[o.kind], `${o.name} · ${o.w} × ${o.h} pixels`, <><p className="mb-2 text-xs text-secondary">{t.places[o.slot]}</p>{o.kind === "web" ? <WebPage {...ad} paper={paper} /> : <Phone {...ad} />}</>);
      })}
      {print && part(t.print, print.label, <PaperPage size={print.size} position={print.position} paper={paper} url={print.url} grey={!print.colour} text={print.file ? t.file(print.file) : t.yours} sub={print.file ? "✓" : print.pixels} />)}
      <p className="text-xs text-secondary">{t.example}</p>
    </div>
  );
}
