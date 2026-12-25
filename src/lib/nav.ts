import { canManageStaff, canUse, SHOW_TEAM, type Person } from "./newsroom";

// The Hub's one menu, the same on every screen and for every role: a few places, each with its screens as tabs
// (src/components/HubTabs.tsx). Each person sees only the parts their role may open (AREAS in ./newsroom.ts).
// The static figures page (public/live.js) draws the same menu from GET /api/staff/me's `nav`.

export type NavLang = "fr" | "en";
export interface NavTab {
  href: string;
  label: string;
  /** Pages under this one that also mark it as the current one. */
  also?: string[];
}
export interface NavItem {
  /** Where the menu entry goes: its first tab. */
  href: string;
  label: string;
  tabs: NavTab[];
  /** A plain link: the page is outside the Next.js app (the static figures page at "/", which draws its own tabs). */
  external?: boolean;
}

const L = {
  fr: {
    home: "Accueil", articles: "Articles", schedule: "Calendrier", publish: "Diffusion", print: "Impression", issues: "Éditions", printAds: "Annonces imprimées",
    ads: "Publicité", campaigns: "Toutes les annonces", place: "Placer une annonce", advertisers: "Annonceurs", inventory: "Inventaire",
    reports: "Rapports", figures: "Chiffres", settings: "Réglages", team: "Équipe", rules: "Règles de parution",
  },
  en: {
    home: "Home", articles: "Articles", schedule: "Schedule", publish: "Publish", print: "Print", issues: "Editions", printAds: "Print ads",
    ads: "Advertising", campaigns: "All ads", place: "Place an ad", advertisers: "Advertisers", inventory: "Inventory",
    reports: "Reports", figures: "Figures", settings: "Settings", team: "Team", rules: "Publishing rules",
  },
};

export function navFor(me: Pick<Person, "id" | "role">, lang: NavLang): NavItem[] {
  const t = L[lang], ads = canUse(me, "ads");
  const out: NavItem[] = [];
  const add = (label: string, tabs: (NavTab | false)[], external?: boolean) => {
    const mine = tabs.filter((x) => x !== false);
    if (mine.length) out.push({ href: mine[0].href, label, tabs: mine, external });
  };
  const printAds = canUse(me, "print") && { href: "/print/ads", label: t.printAds };

  add(t.home, [{ href: "/home", label: t.home }]);
  add(t.articles, [
    canUse(me, "newsroom") && { href: "/newsroom", label: t.articles },
    canUse(me, "newsroom") && me.role !== "writer" && { href: "/newsroom/schedule", label: t.schedule },
    canUse(me, "publish") && { href: "/publish", label: t.publish },
  ]);
  // Print ads sit with the other ads; for an editor, who has no Advertising, with the editions
  add(t.print, [canUse(me, "print") && { href: "/print", label: t.issues }, !ads && printAds]);
  if (ads)
    add(t.ads, [
      { href: "/campaigns", label: t.campaigns },
      { href: "/place", label: t.place },
      printAds,
      { href: "/advertisers", label: t.advertisers },
      // Slot settings and the emails sent open from inside Inventory and Reports
      { href: "/inventory", label: t.inventory, also: ["/placements"] },
      { href: "/reports", label: t.reports, also: ["/outbox"] },
    ]);
  add(t.figures, [canUse(me, "dashboard") && { href: "/", label: t.figures }], true);
  const team = SHOW_TEAM && canManageStaff(me) && { href: "/newsroom/team", label: t.team };
  add(team ? t.settings : t.rules, [canUse(me, "settings") && { href: "/rules", label: t.rules }, team]);
  return out;
}

/** The menu entry and the tab a path belongs to: the longest matching address wins (so /print/ads is not "Editions"). */
export function currentNav(items: NavItem[], path: string): { item: NavItem; tab: NavTab } | null {
  let best: { item: NavItem; tab: NavTab; n: number } | null = null;
  for (const item of items)
    for (const tab of item.tabs)
      for (const h of [tab.href, ...(tab.also ?? [])]) {
        const hit = h === "/" ? path === "/" : path === h || path.startsWith(h + "/");
        if (hit && (!best || h.length > best.n)) best = { item, tab, n: h.length };
      }
  return best;
}
