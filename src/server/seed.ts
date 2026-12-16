import type { Firestore } from "firebase-admin/firestore";
import { addDays, todayIso } from "@/lib/data";

// First-run records. The ad slots go into every new database: publishing to WordPress
// relies on their ids. Everything else is SAMPLE DATA (invented advertisers, campaigns
// and traffic) and is written to the local emulator only.

const SLOTS = [
  ["header", "web", 728, 90, "Bannière d'en-tête", "Header banner"],
  ["sidebar", "web", 300, 250, "Barre latérale", "Sidebar"],
  ["inArticle", "web", 300, 250, "Dans l'article", "In-article"],
  ["appFeed", "app", 320, 100, "App · fil d'accueil", "App · home feed"],
  ["appArticle", "app", 300, 250, "App · sous l'article", "App · below article"],
] as const;

const ADVERTISERS = [
  ["lacroix", "Pharmacie Lacroix", "Julie Lacroix", "marketing@pharmacie-lacroix.example", "fr", 1],
  ["horizon", "Caisse Horizon", "Marc Bélanger", "communications@caisse-horizon.example", "fr", 1],
  ["nord", "Théâtre du Nord", "Sophie Tremblay", "billetterie@theatredunord.example", "fr", 0],
  ["riverain", "Collège Riverain", "Daniel Okafor", "recrutement@college-riverain.example", "en", 1],
  ["boulangerie", "Boulangerie Saint-Jean", "Amélie Roy", "info@boulangerie-stjean.example", "fr", 0],
  ["garage", "Garage Poirier & Fils", "Luc Poirier", "service@garagepoirier.example", "en", 1],
] as const;

interface SeedCampaign {
  id: string;
  adv: string;
  name: string;
  surfaces: string[];
  slots: string[];
  start: string;
  end: string;
  type: "image" | "tag";
  w: number;
  h: number;
  /** Rough monthly impressions and click-through rate used to generate daily rows. */
  monthly: Record<string, number>;
  ctr: number;
  price: number;
}

const CAMPAIGNS: SeedCampaign[] = [
  { id: "lacroix-fall", adv: "lacroix", name: "Campagne d'automne", surfaces: ["regional", "app"], slots: ["sidebar", "appArticle"], start: "2026-08-01", end: "2026-11-30", type: "image", w: 300, h: 250, monthly: { "2026-08": 61200, "2026-09": 72900, "2026-10": 86400, "2026-11": 84000 }, ctr: 0.0135, price: 4800 },
  { id: "horizon-epargne", adv: "horizon", name: "Épargne 2026", surfaces: ["laction", "metropolitain", "regional", "rempart", "bonjour", "app"], slots: ["header", "appFeed"], start: "2026-09-01", end: "2026-11-28", type: "image", w: 728, h: 90, monthly: { "2026-09": 131000, "2026-10": 148200, "2026-11": 141000 }, ctr: 0.013, price: 14500 },
  { id: "nord-saison", adv: "nord", name: "Saison d'hiver", surfaces: ["rempart"], slots: ["sidebar"], start: "2026-10-15", end: "2026-12-15", type: "tag", w: 300, h: 250, monthly: { "2026-10": 21800, "2026-11": 34000, "2026-12": 30000 }, ctr: 0.0128, price: 2200 },
  { id: "riverain-portes", adv: "riverain", name: "Portes ouvertes", surfaces: ["bonjour"], slots: ["header"], start: "2026-12-01", end: "2027-01-31", type: "image", w: 728, h: 90, monthly: { "2026-12": 9000, "2027-01": 9500 }, ctr: 0.011, price: 1900 },
  { id: "boulangerie-fetes", adv: "boulangerie", name: "Bûches des fêtes", surfaces: ["laction", "app"], slots: ["inArticle", "appArticle"], start: "2026-11-01", end: "2026-12-24", type: "image", w: 300, h: 250, monthly: { "2026-11": 48000, "2026-12": 52000 }, ctr: 0.0155, price: 2600 },
  { id: "garage-pneus", adv: "garage", name: "Pneus d'hiver", surfaces: ["metropolitain", "regional"], slots: ["header"], start: "2026-10-01", end: "2026-11-15", type: "tag", w: 728, h: 90, monthly: { "2026-10": 54100, "2026-11": 26900 }, ctr: 0.0112, price: 2400 },
];

/** Small deterministic PRNG so every fresh database looks the same. */
function rng(seedStr: string) {
  let h = 2166136261;
  for (const ch of seedStr) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const daysInMonth = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export async function seed(fs: Firestore, sample: boolean) {
  const done = fs.collection("meta").doc("setup");
  if ((await done.get()).exists) return;
  const today = todayIso();
  const w = fs.batch();

  SLOTS.forEach(([id, kind, width, height, nameFr, nameEn], position) =>
    w.set(fs.collection("slots").doc(id), { kind, width, height, nameFr, nameEn, position }),
  );

  if (sample) {
    for (const [id, name, contactName, contactEmail, reportLang, monthly] of ADVERTISERS) {
      w.set(fs.collection("advertisers").doc(id), { name, contactName, contactEmail, reportLang, monthlyEmail: !!monthly });
    }

    CAMPAIGNS.forEach((c, n) => {
      const tag = c.type === "tag" ? `<ins class="dcmads" data-dcm-placement="N0000.SAMPLE/${c.id}" sz=${c.w}x${c.h}></ins>` : null;
      w.set(fs.collection("campaigns").doc(c.id), {
        advertiserId: c.adv,
        name: c.name,
        surfaces: c.surfaces,
        slots: c.slots,
        start: c.start,
        end: c.end,
        creative: { type: c.type, width: c.w, height: c.h, tag, file: null },
        price: c.price,
        linkUrl: `https://${c.adv}.example`,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
      });

      // Daily traffic up to yesterday. App traffic grows week on week, like a new app should.
      const rand = rng(c.id);
      const months = new Map<string, { campaignId: string; surface: string; month: string; days: Record<string, { i: number; c: number }> }>();
      for (let day = c.start; day <= c.end && day < today; day = addDays(day, 1)) {
        const month = day.slice(0, 7);
        const perDay = (c.monthly[month] ?? 0) / daysInMonth(month);
        const weeksSinceLaunch = Math.max(0, (Date.parse(day) - Date.parse("2026-09-07")) / (7 * 86_400_000));
        const weights = c.surfaces.map((s) => (s === "app" ? 0.3 + 0.08 * weeksSinceLaunch : 1));
        const total = weights.reduce((a, b) => a + b, 0);
        c.surfaces.forEach((surface, i) => {
          const imp = Math.round(((perDay * weights[i]) / total) * (0.85 + rand() * 0.3));
          const clk = Math.round(imp * c.ctr * (0.8 + rand() * 0.4));
          if (imp <= 0) return;
          const key = `${c.id}_${surface}_${month}`;
          const doc = months.get(key) ?? { campaignId: c.id, surface, month, days: {} };
          doc.days[day.slice(8)] = { i: imp, c: clk };
          months.set(key, doc);
        });
      }
      for (const [key, doc] of months) w.set(fs.collection("stats").doc(key), doc);
    });
  }

  w.set(done, { at: new Date().toISOString(), sample });
  await w.commit(); // all or nothing
}
