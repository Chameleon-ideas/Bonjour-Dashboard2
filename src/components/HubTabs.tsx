"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { currentNav, navFor } from "@/lib/nav";
import type { Person } from "@/lib/newsroom";

/** The screens of the current menu entry, as tabs at the top of each of them. Nothing when there is only one. */
export function HubTabs({ me, lang }: { me: Person | null; lang: "fr" | "en" }) {
  const here = currentNav(me ? navFor(me, lang) : [], usePathname());
  if (!here || here.item.tabs.length < 2) return null;
  return (
    <nav aria-label={here.item.label} className="no-print mb-6 flex gap-x-6 overflow-x-auto overflow-y-hidden border-b border-chip">
      {here.item.tabs.map((x) => {
        const on = x === here.tab;
        return (
          <Link key={x.href} href={x.href} aria-current={on ? "page" : undefined} className={`whitespace-nowrap border-b-2 px-0.5 pb-2.5 pt-1 text-[15px] ${on ? "border-brand font-semibold text-brand" : "border-transparent text-secondary hover:text-ink"}`}>
            {x.label}
          </Link>
        );
      })}
    </nav>
  );
}
