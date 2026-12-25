"use client";

import { useEffect, useState } from "react";
import { canFill, fitPicture, type FitMode, type FitProblem, type Fitted, type Picture } from "@/lib/fitPicture";

const T = {
  fr: {
    choose: "Choisir une image", other: "Choisir une autre image", drop: "ou glissez-la ici",
    rule: (w: number, h: number) => `Idéal : ${w} × ${h}. PNG, JPG, WebP ou GIF, 10 Mo au plus.`,
    asIs: "Taille exacte", asIsSmall: "Envoyée telle quelle", adjusted: (a: string, b: string) => `Ajustée de ${a} à ${b}`, borrowed: "Même image, ajustée à cet espace. Vous pouvez en choisir une autre.",
    whole: "Image entière", fill: "Remplir (bords coupés)",
    empty: (n: number) => `Forme très différente : ${n} % de l'espace reste vide. Une image faite pour cet espace serait mieux.`,
    small: (a: string, b: string) => `Image trop petite (${a}). Il faut ${b} ; agrandie, elle serait floue.`,
    gif: (a: string, b: string) => `Un GIF ne peut pas être ajusté (${a}). Envoyez-le en ${b}, ou utilisez un PNG ou JPG.`,
    heavy: () => "Image trop lourde pour être mise en ligne (2 Mo au plus).",
  },
  en: {
    choose: "Choose an image", other: "Choose another image", drop: "or drop it here",
    rule: (w: number, h: number) => `Best size: ${w} × ${h}. PNG, JPG, WebP or GIF, up to 10 MB.`,
    asIs: "Exact size", asIsSmall: "Sent as it is", adjusted: (a: string, b: string) => `Adjusted from ${a} to ${b}`, borrowed: "Same picture, adjusted to this space. You can choose another one.",
    whole: "Whole picture", fill: "Fill (edges cut)",
    empty: (n: number) => `Very different shape: ${n}% of the space stays empty. A picture made for this space would look better.`,
    small: (a: string, b: string) => `Picture too small (${a}). It needs ${b}; enlarged, it would be blurry.`,
    gif: (a: string, b: string) => `A GIF can't be adjusted (${a}). Send it at ${b}, or use a PNG or JPG.`,
    heavy: () => "Picture too heavy to put online (2 MB at most).",
  },
};

type Space = { width: number; height: number };

/** The picture as it will be sent for one space. null while there is none, or while it is being made. */
export function useFitted(src: Picture | null, space: Space | undefined, mode: FitMode): Fitted | FitProblem | null {
  const w = space?.width ?? 0, h = space?.height ?? 0;
  const key = src && w ? `${src.url} ${w} ${h} ${mode}` : "";
  const [made, setMade] = useState<{ key: string; out: Fitted | FitProblem } | null>(null);
  useEffect(() => {
    if (!src || !key) return;
    let stale = false;
    void fitPicture(src, { w, h }, mode)
      .catch(() => "heavy" as const)
      .then((out) => !stale && setMade({ key, out }));
    return () => {
      stale = true;
    };
  }, [src, key, w, h, mode]);
  return made && made.key === key ? made.out : null;
}

export function AdPicture({ name, src, own, space, out, mode, lang, error, onPick, onMode }: {
  name: string;
  src: Picture | null;
  /** false: borrowed from the other place */
  own: boolean;
  space: Space;
  out: Fitted | FitProblem | null;
  mode: FitMode;
  lang: "fr" | "en";
  error?: string;
  onPick: (f: File | undefined) => void;
  onMode: (m: FitMode) => void;
}) {
  const t = T[lang], need = `${space.width} × ${space.height}`, has = src ? `${src.w} × ${src.h}` : "";
  const ready = out && typeof out === "object" ? out : null;
  return (
    <div className="space-y-2" id={`pic-${name}`}>
      <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), onPick(e.dataTransfer.files?.[0]))} className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-chip px-4 py-3 text-center hover:border-ink">
        <span className="rounded-full bg-ink px-4 py-2 font-semibold text-paper">{src ? t.other : t.choose}</span>
        <span className="max-w-full break-words text-xs text-secondary">{src && own ? src.file.name : t.drop}</span>
        <input type="file" name={`picture-${name}`} accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <p className="text-xs text-secondary">{t.rule(space.width, space.height)}</p>
      {error && <p role="alert" className="text-xs text-warn">{error}</p>}
      {typeof out === "string" && <p role="alert" className="text-xs text-warn">{t[out](has, need)}</p>}
      {ready && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ready.url} alt="" data-size={`${ready.w}x${ready.h}`} className="max-w-full rounded border border-rule" />
          <p className="text-xs text-good">✓ {ready.changed ? t.adjusted(has, need) : ready.cover === 1 ? t.asIs : t.asIsSmall}</p>
          {ready.changed && ready.cover < 0.6 && <p className="text-xs text-warn">{t.empty(Math.round((1 - ready.cover) * 100))}</p>}
          {src && ready.changed && canFill(src, { w: space.width, h: space.height }) && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {(["whole", "fill"] as const).map((m) => (
                <label key={m} className="flex items-center gap-1.5">
                  <input type="radio" name={`fit-${name}`} checked={mode === m} onChange={() => onMode(m)} /> {t[m]}
                </label>
              ))}
            </div>
          )}
        </>
      )}
      {src && !own && <p className="text-xs text-secondary">{t.borrowed}</p>}
    </div>
  );
}
