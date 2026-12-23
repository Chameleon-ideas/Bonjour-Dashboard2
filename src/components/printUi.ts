import type { Lang } from "@/lib/i18n";
import { PRINT_TEXT } from "@/lib/printText";
import { ontarioToday } from "@/lib/print";

export const pt = (lang: Lang) => PRINT_TEXT[lang];
export const perr = (lang: Lang, code: string) => PRINT_TEXT[lang].errors[code] ?? PRINT_TEXT[lang].errors.server;
/** "Thu, Dec 24, 2026" / "jeu. 24 déc. 2026" */
export const longDay = (iso: string, lang: Lang) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const today = () => ontarioToday();
