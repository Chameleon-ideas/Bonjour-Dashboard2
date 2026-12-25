"use client";

import Link from "next/link";
import { useState } from "react";
import { surface, SURFACES, type Status, type SurfaceId } from "@/lib/data";
import { fmtDate } from "@/lib/i18n";
import { useHub } from "@/lib/store";
import { SizePicture } from "@/components/SizePicture";
import { StatusText } from "@/components/ui";

export type AdSource = "web" | "app" | "print";

/** One ad as shown in All ads: online campaigns and print bookings in the same shape. */
export interface AdItem {
  id: string;
  href: string;
  advertiser: string;
  name: string;
  on: AdSource[];
  surfaces: SurfaceId[];
  /** Addresses of the pictures to show, the website's first. */
  pictures: string[];
  /** Said when there is no picture to show: the agency's code, a PDF… */
  note: string;
  /** Print only: the space on the page, drawn when there is no picture. */
  size?: string;
  /** Print only: no file received yet. */
  fileMissing?: boolean;
  /** Print only: the edition dates. */
  dates?: string[];
  start: string;
  end: string;
  status: Status;
}

const LOGO: Partial<Record<SurfaceId, string>> = {
  laction: "laction", metropolitain: "lemetropolitan", regional: "leregional", rempart: "lerempart", bonjour: "bonjourontario",
};

const ICON: Record<AdSource, React.ReactNode> = {
  web: <path d="M1.5 3h13v10h-13zM1.5 6h13" />,
  app: <path d="M4.5 1.5h7v13h-7zM7 12.5h2" />,
  print: <path d="M2 2.5h9.5v11H3.5A1.5 1.5 0 0 1 2 12zM11.5 6H14v6a1.5 1.5 0 0 1-1.5 1.5M4.5 5.5H9M4.5 8H9M4.5 10.5H7" />,
};

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export function AdCard({ ad, today }: { ad: AdItem; today: string }) {
  const { t } = useHub();
  const o = t.overview;
  const date = (d: string) => fmtDate(d, t, d.slice(0, 4) !== today.slice(0, 4));
  const next = ad.dates?.find((d) => d >= today);
  const running = ad.status === "live" || ad.status === "renewSoon";
  const left = days(today, ad.end);
  const done = Math.min(100, Math.max(3, ((days(ad.start, today) + 1) / (days(ad.start, ad.end) + 1)) * 100));

  return (
    <Link
      href={ad.href}
      className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-divider bg-white transition-shadow hover:shadow-[0_6px_20px_rgb(20_19_15/0.10)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-2"
    >
      <div className="relative flex h-44 items-center justify-center bg-panel px-5 pb-4 pt-11">
        <Pictures ad={ad} />
        <span className="absolute right-3 top-3 rounded-full bg-white">
          <StatusText s={ad.status} />
        </span>
        {ad.fileMissing && <span className="absolute left-3 top-3 rounded-full bg-warn px-2.5 py-1 text-xs font-medium text-white">{o.fileMissing}</span>}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h2 className="truncate font-display text-xl leading-tight group-hover:underline" title={ad.advertiser}>
          {ad.advertiser}
        </h2>
        <p className="mt-0.5 truncate text-sm text-secondary" title={ad.name}>
          {ad.name}
        </p>

        <p className="mt-3 text-[13px]">
          <span className="inline-flex items-center gap-1.5">
            {ad.on.map((s) => (
              <svg key={s} viewBox="0 0 16 16" className="size-4 text-brand-2" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
                {ICON[s]}
              </svg>
            ))}
            {ad.on.length > 1 ? o.sources.online : o.sources[ad.on[0]]}
          </span>
        </p>

        <div className="mb-4 mt-3 flex min-h-7 flex-wrap items-center gap-x-4 gap-y-2">
          {SURFACES.filter((s) => s.id !== "app" && ad.surfaces.includes(s.id)).map((s) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={s.id} src={`/logos/${LOGO[s.id]}.png`} alt={surface(s.id).name} title={surface(s.id).name} className={`w-auto ${s.id === "bonjour" ? "h-7" : "h-5"}`} />
          ))}
        </div>

        <div className="mt-auto border-t border-rule pt-3 text-[13px]">
          {ad.dates ? (
            <p className="flex justify-between gap-3">
              <span className="font-medium">{next ? o.nextEdition(date(next)) : o.lastEdition(date(ad.end))}</span>
              <span className="text-secondary">{o.editions(ad.dates.length)}</span>
            </p>
          ) : (
            <>
              <p className="flex justify-between gap-3">
                <span className="tabular font-medium">
                  {date(ad.start)} – {date(ad.end)}
                </span>
                {running && <span className="text-secondary">{o.daysLeft(left)}</span>}
              </p>
              {running && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden="true">
                  <div className={`h-full rounded-full ${ad.status === "renewSoon" ? "bg-[#d9a300]" : "bg-brand-2"}`} style={{ width: `${done}%` }} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Link>
  );
}

/** The ad's own pictures; without one, its space on a newspaper page or a line that says what it is. */
function Pictures({ ad }: { ad: AdItem }) {
  const [broken, setBroken] = useState<string[]>([]);
  const shown = ad.pictures.filter((p) => !broken.includes(p));
  if (shown.length)
    return (
      <div className="flex h-full w-full items-center justify-center gap-3">
        {shown.map((p) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={p} src={p} alt="" loading="lazy" onError={() => setBroken((b) => [...b, p])} className="max-h-full min-w-0 max-w-full object-contain shadow-[0_1px_5px_rgb(20_19_15/0.18)]" />
        ))}
      </div>
    );
  if (ad.size)
    return (
      <div className="flex items-center gap-4">
        <SizePicture size={ad.size} />
        {ad.note && <span className="text-xs text-secondary">{ad.note}</span>}
      </div>
    );
  return <span className="rounded-lg border border-dashed border-faint px-5 py-4 text-center text-xs text-secondary">{ad.note}</span>;
}
