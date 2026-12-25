"use client";

import Link from "next/link";
import { useState } from "react";
import { PaperPage, Phone, WebPage } from "@/components/AdPreview";
import { longDay } from "@/components/printUi";
import { PaperLogo } from "@/components/PaperLogo";
import { SURFACES, type Status, type SurfaceId } from "@/lib/data";
import type { AdPosition } from "@/lib/print";
import { useHub } from "@/lib/store";

export type AdSource = "web" | "app" | "print";

/** One place where the ad appears. */
export interface AdPlace {
  kind: "web" | "app";
  slot: string;
  /** The space's own name, said when it is not one of the usual five. */
  name: string;
  w: number;
  h: number;
  url?: string;
}

/** One ad as shown in All ads: online campaigns and print bookings in the same shape. */
export interface AdItem {
  id: string;
  href: string;
  advertiser: string;
  /** The campaign's name, when it says more than the advertiser's. */
  name: string;
  on: AdSource[];
  surfaces: SurfaceId[];
  places: AdPlace[];
  /** Said in the ad's space when there is no picture to show: the agency's code, a PDF… */
  note: string;
  print?: { size: string; position: AdPosition; colour: boolean; url?: string; fileMissing: boolean; dates: string[] };
  start: string;
  end: string;
  status: Status;
}

const ICON: Record<AdSource, React.ReactNode> = {
  web: <path d="M1.5 3h13v10h-13zM1.5 6h13" />,
  app: <path d="M4.5 1.5h7v13h-7zM7 12.5h2" />,
  print: <path d="M2 2.5h9.5v11H3.5A1.5 1.5 0 0 1 2 12zM11.5 6H14v6a1.5 1.5 0 0 1-1.5 1.5M4.5 5.5H9M4.5 8H9M4.5 10.5H7" />,
};

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** An ad shown in its place on the page, then in words: whose it is, where it appears and when. */
export function AdCard({ ad, today }: { ad: AdItem; today: string }) {
  const { t, lang } = useHub();
  const o = t.overview;
  const date = (d: string) => longDay(d, lang);
  const running = ad.status === "live" || ad.status === "renewSoon";
  const done = Math.min(100, Math.max(3, ((days(ad.start, today) + 1) / (days(ad.start, ad.end) + 1)) * 100));
  const next = ad.print?.dates.find((d) => d >= today);
  const more = ad.print && next ? ad.print.dates.filter((d) => d > next).length : 0;
  const when = ad.print ? (next ? o.comesOut(date(next)) : o.cameOut(date(ad.end))) : running ? o.until(date(ad.end)) : ad.status === "booked" ? o.starts(date(ad.start)) : o.endedOn(date(ad.end));
  const also = ad.print ? (more ? o.moreEditions(more) : "") : running ? o.daysLeft(days(today, ad.end)) : ad.status === "booked" ? o.until(date(ad.end)) : "";
  const where: [AdSource, string, string][] = ad.print
    ? [["print", o.onPrint, o.sizeNames[ad.print.size] ?? ad.print.size]]
    : ad.places.map((p) => [p.kind, p.kind === "web" ? o.onWeb : o.onApp, o.slotPlaces[p.slot] ?? p.name]);

  return (
    <Link
      href={ad.href}
      className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-divider bg-white transition-shadow hover:shadow-[0_6px_20px_rgb(20_19_15/0.10)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-2"
    >
      <div className="flex h-52 items-center justify-center gap-4 overflow-hidden bg-panel p-4">
        <InPlace ad={ad} />
      </div>
      {ad.print?.fileMissing && <p className="bg-warn px-4 py-1.5 text-[13px] font-medium text-white">{o.fileMissing}</p>}

      <div className="flex flex-1 flex-col p-4">
        <h3 className="truncate text-lg font-semibold leading-tight group-hover:underline" title={ad.advertiser}>
          {ad.advertiser}
        </h3>
        {ad.name && (
          <p className="mt-0.5 truncate text-sm text-secondary" title={ad.name}>
            {ad.name}
          </p>
        )}

        <ul className="mt-3 space-y-1.5 text-sm">
          {where.map(([kind, label, place]) => (
            <li key={label + place} className="flex items-start gap-2">
              <svg viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0 text-brand-2" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
                {ICON[kind]}
              </svg>
              <span>
                <b className="font-semibold">{label}</b>
                {lang === "fr" ? " : " : ": "}
                {place}
              </span>
            </li>
          ))}
        </ul>

        <div className="mb-4 mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {SURFACES.filter((s) => s.id !== "app" && ad.surfaces.includes(s.id)).map((s) => (
            <PaperLogo key={s.id} id={s.id} />
          ))}
        </div>

        <div className="mt-auto border-t border-rule pt-3 text-sm">
          <p className="flex flex-wrap justify-between gap-x-3">
            <span className="font-semibold">{when}</span>
            {also && <span className={ad.status === "renewSoon" && !ad.print ? "font-semibold text-warn" : "text-secondary"}>{also}</span>}
          </p>
          {running && !ad.print && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden="true">
              <div className={`h-full rounded-full ${ad.status === "renewSoon" ? "bg-[#d9a300]" : "bg-brand-2"}`} style={{ width: `${done}%` }} />
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

/** The page, the phone or the newspaper with the ad in its space; beside a newspaper page, the ad itself, larger. */
function InPlace({ ad }: { ad: AdItem }) {
  const [broken, setBroken] = useState(false);
  const paper = ad.surfaces.find((s) => s !== "app");
  if (ad.print) {
    const { size, position, colour, url } = ad.print;
    return (
      <>
        <div className="w-32 shrink-0">
          <PaperPage size={size} position={position} paper={paper} url={url} grey={!colour} text="" sub="" />
        </div>
        {url && !broken && size !== "Full page" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" loading="lazy" onError={() => setBroken(true)} className={`max-h-36 min-w-0 max-w-[50%] object-contain shadow-[0_1px_5px_rgb(20_19_15/0.18)] ${colour ? "" : "grayscale"}`} />
        ) : (
          !url && ad.note && <span className="text-xs text-secondary">{ad.note}</span>
        )}
      </>
    );
  }
  const web = ad.places.find((p) => p.kind === "web"), app = ad.places.find((p) => p.kind === "app");
  const size = (p: AdPlace) => ({ slot: p.slot, w: p.w, h: p.h, url: p.url, text: ad.note, sub: `${p.w} × ${p.h}` });
  return (
    <>
      {web && (
        <div className="min-w-0 max-w-[360px] flex-1">
          <WebPage {...size(web)} paper={paper} close />
        </div>
      )}
      {app && (
        <div className="w-[100px] shrink-0">
          <Phone {...size(app)} />
        </div>
      )}
    </>
  );
}
