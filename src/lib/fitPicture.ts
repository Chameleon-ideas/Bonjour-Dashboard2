// Makes an ad picture exactly the size of its space, in the browser, before it is sent.
// "whole": the whole picture, the rest filled with its own edge colour. "fill": the space is full, the edges are cut.
// A picture is never enlarged (it would be blurry), and an animated GIF is never redrawn (it would stop moving).

export type FitMode = "whole" | "fill";
export interface Picture {
  file: File;
  url: string;
  w: number;
  h: number;
}
export interface Fitted extends Picture {
  /** The picture was redrawn; false when it is sent as it came. */
  changed: boolean;
  /** Share of the space the picture covers, 0 to 1. */
  cover: number;
}
export type FitProblem = "small" | "gif" | "heavy";

export const PICTURE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
/** What the server takes for one online picture (MAX_UPLOAD). */
export const MAX_ONLINE = 2 * 1024 * 1024;
/** A bigger original is fine: it is made smaller before it is sent. */
export const MAX_ORIGINAL = 10 * 1024 * 1024;

type Size = { w: number; h: number };
export const canFill = (p: Size, s: Size) => p.w >= s.w && p.h >= s.h;

export function openPicture(file: File): Promise<Picture | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file), i = new Image();
    i.onload = () => resolve({ file, url, w: i.naturalWidth, h: i.naturalHeight });
    i.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    i.src = url;
  });
}

const toBlob = (c: HTMLCanvasElement, type: string) => new Promise<Blob | null>((r) => c.toBlob(r, type, 0.92));

export async function fitPicture(p: Picture, s: Size, mode: FitMode): Promise<Fitted | FitProblem> {
  const inside = p.w <= s.w && p.h <= s.h;
  if ((p.w === s.w && p.h === s.h) || (p.file.type === "image/gif" && inside))
    return p.file.size > MAX_ONLINE ? "heavy" : { ...p, changed: false, cover: (p.w * p.h) / (s.w * s.h) };
  if (p.file.type === "image/gif") return "gif";
  if (p.w < s.w && p.h < s.h) return "small";

  const fill = mode === "fill" && canFill(p, s);
  const k = (fill ? Math.max : Math.min)(s.w / p.w, s.h / p.h), w = p.w * k, h = p.h * k;
  const img = new Image();
  img.src = p.url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = s.w;
  c.height = s.h;
  const g = c.getContext("2d")!;
  // The colour of the picture's corner continues around it; white behind anything see-through
  g.fillStyle = "#fff";
  g.fillRect(0, 0, s.w, s.h);
  g.drawImage(img, 0, 0, 1, 1, 0, 0, s.w, s.h);
  g.imageSmoothingQuality = "high";
  g.drawImage(img, (s.w - w) / 2, (s.h - h) / 2, w, h);

  let blob = await toBlob(c, p.file.type === "image/jpeg" ? "image/jpeg" : "image/png");
  if (blob && blob.size > MAX_ONLINE) blob = await toBlob(c, "image/jpeg");
  if (!blob || blob.size > MAX_ONLINE) return "heavy";
  const name = `${p.file.name.replace(/\.[^.]+$/, "")}-${s.w}x${s.h}.${blob.type === "image/jpeg" ? "jpg" : "png"}`;
  return { file: new File([blob], name, { type: blob.type }), url: URL.createObjectURL(blob), w: s.w, h: s.h, changed: true, cover: fill ? 1 : (w * h) / (s.w * s.h) };
}
