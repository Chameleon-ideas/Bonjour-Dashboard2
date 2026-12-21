"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { currentHref, navFor } from "@/lib/nav";
import type { Person } from "@/lib/newsroom";
import { NEWS_TEXT } from "@/lib/newsroomText";
import { api } from "@/lib/store";

/** The Hub's menu: the same on every screen, showing only what this person's role may open. */
export function Sidebar({ me, lang, setLang }: { me: Person | null; lang: "fr" | "en"; setLang: (l: "fr" | "en") => void }) {
  const path = usePathname();
  const nt = NEWS_TEXT[lang];
  const sections = me ? navFor(me, lang) : [];
  const on = currentHref(sections, path);
  const cls = (active: boolean) =>
    `flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-[14.5px] transition-colors lg:py-[7px] ${
      active ? "bg-paper font-semibold text-brand" : "text-[#d9e4de] hover:bg-mint/10 hover:text-paper"
    }`;

  return (
    <aside className="no-print flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-brand px-4 py-4 text-paper lg:sticky lg:top-0 lg:h-screen lg:flex-col lg:flex-nowrap lg:items-stretch lg:justify-start lg:gap-4 lg:overflow-y-auto lg:px-[18px] lg:py-7">
      <Link href="/home" className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logos/bonjourontario-light.png" alt="Bonjour Ontario" width={568} height={240} className="h-auto w-[110px] lg:w-[150px]" />
        <span className="mt-2.5 hidden text-xs uppercase tracking-[0.06em] text-mint lg:block">Altomédia Hub</span>
      </Link>

      <nav aria-label="Menu" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto lg:order-none lg:mx-0 lg:w-auto lg:flex-col lg:gap-0.5 lg:overflow-visible">
        {sections.map((s, i) => (
          <div key={i} className="flex gap-1 lg:flex-col lg:gap-0.5">
            {s.title && <p className="mx-3 mb-1 mt-3 hidden text-[11px] uppercase tracking-[0.08em] text-mint/80 lg:block">{s.title}</p>}
            {s.items.map((n) =>
              n.external ? (
                // A plain link: "/" is the static figures page, outside the Next.js app.
                <a key={n.href} href={n.href} aria-current={on === n.href ? "page" : undefined} className={cls(on === n.href)}>
                  <span aria-hidden className="hidden h-1.5 w-1.5 rounded-full bg-current opacity-55 lg:block" />
                  {n.label}
                </a>
              ) : (
                <Link key={n.href} href={n.href} aria-current={on === n.href ? "page" : undefined} className={cls(on === n.href)}>
                  <span aria-hidden className="hidden h-1.5 w-1.5 rounded-full bg-current opacity-55 lg:block" />
                  {n.label}
                </Link>
              ),
            )}
          </div>
        ))}
      </nav>

      <div className="text-[12.5px] lg:mt-auto lg:border-t lg:border-mint/25 lg:pt-4">
        <div className="inline-flex rounded-full border border-paper/40 p-0.5 text-xs font-semibold">
          {(["fr", "en"] as const).map((l) => (
            <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} className={`rounded-full px-2.5 py-1 uppercase ${lang === l ? "bg-paper text-brand" : "text-paper/75"}`}>
              {l}
            </button>
          ))}
        </div>
        {me && (
          <p className="mt-3 text-[#d9e4de]">
            <span className="block font-semibold text-paper">{me.name}</span>
            <span className="block">{nt.roles[me.role]}</span>
            <Link href="/account" className="mr-3 underline hover:text-paper">
              {nt.myPassword}
            </Link>
            <button onClick={() => void api("POST", "/api/staff/logout").then(() => window.location.assign("/signin"))} className="underline hover:text-paper">
              {nt.signOut}
            </button>
          </p>
        )}
      </div>
    </aside>
  );
}
