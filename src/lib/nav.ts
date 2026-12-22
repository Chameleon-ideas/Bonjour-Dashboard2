import { canManageStaff, canUse, type Person } from "./newsroom";

// The Hub's one menu, the same on every screen and for every role: each person sees only the parts their role may
// open (AREAS in ./newsroom.ts), always in this order. The static figures page (public/live.js) draws the same menu
// from GET /api/staff/me's `nav`.

export type NavLang = "fr" | "en";
export interface NavItem {
  href: string;
  label: string;
  /** Pages under this one that also mark it as the current one. */
  also?: string[];
  /** A plain link: the page is outside the Next.js app (the static figures page at "/"). */
  external?: boolean;
}
export interface NavSection {
  title?: string;
  items: NavItem[];
}

const L = {
  fr: {
    home: "Accueil", articles: "Articles", schedule: "Calendrier", print: "Impression", issues: "Éditions", printAds: "Annonces imprimées",
    ads: "Publicité", campaigns: "Campagnes", place: "Placer une annonce", advertisers: "Annonceurs", inventory: "Inventaire",
    placements: "Emplacements", reports: "Rapports", outbox: "Courriels", figures: "Chiffres", team: "Équipe", newsroom: "Rédaction", publish: "Diffusion", toPublish: "À publier",
  },
  en: {
    home: "Home", articles: "Articles", schedule: "Schedule", print: "Print", issues: "Editions", printAds: "Print ads",
    ads: "Advertising", campaigns: "Campaigns", place: "Place an ad", advertisers: "Advertisers", inventory: "Inventory",
    placements: "Placements", reports: "Reports", outbox: "Emails", figures: "Figures", team: "Team", newsroom: "Newsroom", publish: "Publishing", toPublish: "To publish",
  },
};

export function navFor(me: Pick<Person, "id" | "role">, lang: NavLang): NavSection[] {
  const t = L[lang];
  const out: NavSection[] = [{ items: [{ href: "/home", label: t.home }] }];
  if (canUse(me, "newsroom")) {
    out.push({
      title: t.newsroom,
      items: [
        { href: "/newsroom", label: t.articles },
        ...(me.role !== "writer" ? [{ href: "/newsroom/schedule", label: t.schedule }] : []),
      ],
    });
  }
  if (canUse(me, "publish")) {
    out.push({ title: t.publish, items: [{ href: "/publish", label: t.toPublish }] });
  }
  if (canUse(me, "print")) {
    // Print ads: booked by ad sales; their files handled by the desk and the designer. The distributor only releases.
    const ads = ["sales", "editor", "owner", "designer"].includes(me.role);
    out.push({ title: t.print, items: [{ href: "/print", label: t.issues }, ...(ads ? [{ href: "/print/ads", label: t.printAds }] : [])] });
  }
  if (canUse(me, "ads")) {
    out.push({
      title: t.ads,
      items: [
        { href: "/campaigns", label: t.campaigns },
        { href: "/place", label: t.place },
        { href: "/advertisers", label: t.advertisers },
        // Slot settings and the emails sent are tabs of Inventory and Reports (2026-12-22): fewer entries, same pages
        { href: "/inventory", label: t.inventory, also: ["/placements"] },
        { href: "/reports", label: t.reports, also: ["/outbox"] },
      ],
    });
  }
  const more: NavItem[] = [];
  if (canUse(me, "dashboard")) more.push({ href: "/", label: t.figures, external: true });
  if (canManageStaff(me)) more.push({ href: "/newsroom/team", label: t.team });
  if (more.length) out.push({ items: more });
  return out;
}

/** The one item a path belongs to: the longest matching href wins (so /print/ads is not "Issues"). */
export function currentHref(sections: NavSection[], path: string): string | null {
  let best: string | null = null;
  for (const s of sections)
    for (const i of s.items) {
      const under = (h: string) => path === h || path.startsWith(h + "/");
      const hit = i.href === "/" ? path === "/" : under(i.href) || (i.also ?? []).some(under);
      if (hit && (!best || i.href.length > best.length)) best = i.href;
    }
  return best;
}
