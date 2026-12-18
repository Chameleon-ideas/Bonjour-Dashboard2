"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { canUse, type Person } from "@/lib/newsroom";
import { NEWS_TEXT } from "@/lib/newsroomText";
import { api, useHub } from "@/lib/store";

// Frame of the Hub's working pages. The dashboard itself ("/") is the static demo in public/.
export function Shell({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang, data, loadError, refresh } = useHub();
  const path = usePathname();
  const [me, setMe] = useState<Person | null>(null);
  const nt = NEWS_TEXT[lang];
  useEffect(() => {
    void api<{ me: Person | null }>("GET", "/api/staff/me").then((r) => setMe(r.me ?? null));
  }, []);

  const groups = [
    {
      title: t.nav.groupSell,
      items: [
        { href: "/campaigns", label: t.nav.campaigns },
        { href: "/inventory", label: t.nav.inventory },
        { href: "/place", label: t.nav.place },
        { href: "/advertisers", label: t.nav.advertisers },
        { href: "/placements", label: t.nav.placements },
      ],
    },
    {
      title: t.nav.groupShare,
      items: [
        { href: "/reports", label: t.nav.reports },
        { href: "/outbox", label: t.nav.outbox },
      ],
    },
  ];
  const active = (href: string) => path === href || path.startsWith(href + "/");

  return (
    <div className="hub min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)] print:block">
      <aside className="no-print flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-brand px-4 py-4 text-paper lg:sticky lg:top-0 lg:h-screen lg:flex-col lg:flex-nowrap lg:items-stretch lg:justify-start lg:gap-5 lg:overflow-y-auto lg:px-[18px] lg:py-7">
        {/* A plain link: "/" is a static page, outside the Next.js app. */}
        <a href="/" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logos/bonjourontario-light.png" alt="Bonjour Ontario" width={568} height={240} className="h-auto w-[110px] lg:w-[150px]" />
          <span className="mt-2.5 hidden text-xs uppercase tracking-[0.06em] text-mint lg:block">Altomédia · {t.hub}</span>
          <span className="mt-3 block text-[13px] text-[#d9e4de] hover:text-paper">← {t.nav.dashboard}</span>
        </a>
        {me && canUse(me, "newsroom") && (
          <Link href="/newsroom" className="block text-[13px] text-[#d9e4de] hover:text-paper">
            → {nt.title}
          </Link>
        )}
        {me && canUse(me, "print") && (
          <Link href="/print" className="block text-[13px] text-[#d9e4de] hover:text-paper">
            → {nt.printTitle}
          </Link>
        )}

        <nav aria-label={t.nav.menu} className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto lg:order-none lg:mx-0 lg:w-auto lg:flex-col lg:gap-0.5 lg:overflow-visible">
          {groups.map((g, i) => (
            <div key={i} className="flex gap-1 lg:flex-col lg:gap-0.5">
              {g.title && <p className="mx-3 mb-1.5 mt-3.5 hidden text-[11px] uppercase tracking-[0.08em] text-mint/80 lg:block">{g.title}</p>}
              {g.items.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active(n.href) ? "page" : undefined}
                  className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-[14.5px] transition-colors lg:py-[7px] ${
                    active(n.href) ? "bg-paper font-semibold text-brand" : "text-[#d9e4de] hover:bg-mint/10 hover:text-paper"
                  }`}
                >
                  <span aria-hidden className="hidden h-1.5 w-1.5 rounded-full bg-current opacity-55 lg:block" />
                  {n.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="text-[12.5px] lg:mt-auto lg:border-t lg:border-mint/25 lg:pt-4">
          <div className="inline-flex rounded-full border border-paper/40 p-0.5 text-xs font-semibold">
            {(["fr", "en"] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`rounded-full px-2.5 py-1 uppercase ${lang === l ? "bg-paper text-brand" : "text-paper/75"}`}
              >
                {l}
              </button>
            ))}
          </div>
          {me && (
            <p className="mt-3 text-[#d9e4de]">
              <Link href="/account" title={nt.myPassword} className="hover:text-paper">
                {me.name} · {nt.roles[me.role]}
              </Link>
              <button onClick={() => void api("POST", "/api/staff/logout").then(() => window.location.assign("/signin"))} className="ml-3 underline hover:text-paper">
                {nt.signOut}
              </button>
            </p>
          )}
          <p className="mt-3 hidden text-[#b5c7be] lg:block">{t.teamOnly}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col px-4 py-6 sm:px-6 lg:px-9 lg:pb-10 lg:pt-7 print:p-0">
        <main className="flex-1">
          {data ? (
            children
          ) : loadError ? (
            <div className="rounded-xl bg-paper p-6 text-center">
              <p className="text-secondary">{t.common.loadError}</p>
              <button onClick={() => void refresh()} className="mt-3 rounded-full bg-ink px-5 py-2 text-sm font-semibold text-paper">
                {t.common.retry}
              </button>
            </div>
          ) : (
            <p className="py-16 text-center text-secondary">{t.common.loading}</p>
          )}
        </main>
        <footer className="no-print mt-8 text-xs text-secondary">{t.prototype}</footer>
      </div>
    </div>
  );
}
