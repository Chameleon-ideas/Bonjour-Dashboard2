"use client";

import { useState } from "react";
import { PaperLogo, paperLogo } from "@/components/PaperLogo";
import type { SurfaceId } from "@/lib/data";
import { AD_SIZES, type AdPosition } from "@/lib/print";

// How an ad will look: drawings of a website page, the app on a phone and a printed page, with the real picture in its
// space, in proportion. Before there is a picture, the space shows the size to make.

const T = {
  fr: { web: "Site web", app: "App mobile", print: "Journal imprimé", yours: "Votre annonce", code: "Code de l'agence", file: (x: string) => `Fichier ${x}`, example: "Exemple : la vraie page et ses textes changent." },
  en: { web: "Website", app: "Mobile app", print: "Printed newspaper", yours: "Your ad", code: "Agency code", file: (x: string) => `${x} file`, example: "Example: the real page and its text will differ." },
};
type Lang = "fr" | "en";
type Box = { x: number; y: number; w: number; h: number };

const INK = "#dedbd2";
/** Grey lines standing for text. */
function Lines({ x, y, w, n, gap = 16, s = 6 }: { x: number; y: number; w: number; n: number; gap?: number; s?: number }) {
  return <>{Array.from({ length: Math.max(0, n) }, (_, k) => <rect key={k} x={x} y={y + k * gap} width={k === n - 1 ? w * 0.6 : w} height={s} rx={s / 2} fill={INK} />)}</>;
}
const Photo = ({ x, y, w, h }: Box) => <rect x={x} y={y} width={w} height={h} rx="4" fill="#e9e6de" />;

/** The ad's space: its picture, or a box saying what goes there. */
function Space({ box: b, url, text, sub, font, grey }: { box: Box; url?: string; text: string; sub: string; font: number; grey?: boolean }) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  return url ? (
    <g data-ad="picture">
      <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#fff" stroke="#9a978f" strokeWidth={font / 12} />
      <image href={url} x={b.x} y={b.y} width={b.w} height={b.h} preserveAspectRatio="xMidYMid meet" style={grey ? { filter: "grayscale(1)" } : undefined} />
    </g>
  ) : (
    <g data-ad="empty">
      <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#e4efe8" stroke="#1f3a2e" strokeWidth={font / 9} strokeDasharray={`${font / 2} ${font / 3}`} />
      <text x={cx} y={cy - font * 0.15} textAnchor="middle" fontSize={font} fontWeight="600" fill="#1f3a2e">{text}</text>
      <text x={cx} y={cy + font * 1.05} textAnchor="middle" fontSize={font * 0.85} fill="#1f3a2e">{sub}</text>
    </g>
  );
}

function WebPage({ slot, w, h, paper, ...ad }: { slot: string; w: number; h: number; paper?: SurfaceId; url?: string; text: string; sub: string }) {
  const side = slot === "sidebar", inText = slot === "inArticle", top = !side && !inText;
  const y0 = top ? 100 + h + 24 : 110, sx = side ? 960 - w : 700, col = sx - 80;
  const box = side ? { x: sx, y: y0, w, h } : inText ? { x: 40 + (col - w) / 2, y: y0 + 230, w, h } : { x: (1000 - w) / 2, y: 100, w, h };
  return (
    <svg viewBox="0 0 1000 660" className="block w-full rounded-lg border border-rule bg-white" aria-hidden="true">
      <rect width="1000" height="34" fill="#ece9e1" />
      {[20, 40, 60].map((x) => <circle key={x} cx={x} cy="17" r="6" fill="#cbc7bc" />)}
      {paper && <image href={paperLogo(paper)} x="40" y="46" width="240" height="40" preserveAspectRatio="xMinYMid meet" />}
      <rect x="40" y="92" width="920" height="1.5" fill={INK} />
      <rect x="40" y={y0} width="520" height="22" rx="4" fill="#bdb9ae" />
      <Photo x={40} y={y0 + 40} w={col} h={inText ? 120 : 220} />
      {inText ? <><Lines x={40} y={y0 + 176} w={col} n={3} /><Lines x={40} y={y0 + 230 + h + 20} w={col} n={4} /></> : <Lines x={40} y={y0 + 280} w={col} n={10} />}
      {!side && <Photo x={700} y={y0} w={260} h={140} />}
      <Lines x={sx} y={side ? y0 + h + 24 : y0 + 160} w={960 - sx} n={side ? 10 : 14} />
      <Space box={box} font={h < 120 ? 26 : 30} {...ad} />
    </svg>
  );
}

function Phone({ slot, w, h, ...ad }: { slot: string; w: number; h: number; url?: string; text: string; sub: string }) {
  const below = slot === "appArticle", x = (360 - w) / 2;
  return (
    <svg viewBox="-8 -8 376 656" className="mx-auto block w-44" aria-hidden="true">
      <rect x="-6" y="-6" width="372" height="652" rx="34" fill="#14130f" />
      <rect width="360" height="640" rx="28" fill="#fff" />
      <rect x="130" y="10" width="100" height="16" rx="8" fill="#14130f" />
      <rect x="20" y="44" width="150" height="16" rx="4" fill="#1e3a2e" />
      {below ? (
        <><Photo x={20} y={76} w={320} h={110} /><Lines x={20} y={202} w={320} n={7} /><Space box={{ x, y: 330, w, h }} font={24} {...ad} /></>
      ) : (
        <>
          <Photo x={20} y={76} w={320} h={150} /><Lines x={20} y={242} w={320} n={3} />
          <Space box={{ x, y: 300, w, h }} font={24} {...ad} />
          {[0, 1].map((k) => <g key={k}><Photo x={20} y={300 + h + 24 + k * 96} w={100} h={76} /><Lines x={136} y={300 + h + 32 + k * 96} w={204} n={4} /></g>)}
        </>
      )}
    </svg>
  );
}

/** The page: 10 ad columns by 200 agate lines on 11 × 15 in, as the page editor lays it out. */
function PaperPage({ size, position, paper, ...ad }: { size: string; position: AdPosition; paper?: SurfaceId; url?: string; text: string; sub: string; grey: boolean }) {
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
        return part(t[o.kind], `${o.name} · ${o.w} × ${o.h} pixels`, o.kind === "web" ? <WebPage {...ad} paper={paper} /> : <Phone {...ad} />);
      })}
      {print && part(t.print, print.label, <PaperPage size={print.size} position={print.position} paper={paper} url={print.url} grey={!print.colour} text={print.file ? t.file(print.file) : t.yours} sub={print.file ? "✓" : print.pixels} />)}
      <p className="text-xs text-secondary">{t.example}</p>
    </div>
  );
}
