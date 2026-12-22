import "server-only";
import nodemailer from "nodemailer";
import { addDays, todayIso, type Campaign } from "@/lib/data";
import type { Lang } from "@/lib/i18n";
import { periodLabel } from "@/components/ReportCard";
import { db, getMeta, saveFile, setMeta, stamp } from "./db";
import { advertiserById, createReportLink, hubData } from "./repo";
import { roleOf, type Article, type Move, type Person, type Role } from "@/lib/newsroom";
import { printPaper, type Issue, type PrintAd } from "@/lib/print";
import { reportFileName, reportPdf, reportXlsx } from "./reportFiles";

// Emails the Growth Plan promises (p. 10 and 12):
//   1. The monthly campaign report, to the advertiser's contact, team copied,
//      with the PDF and Excel files attached and a secure link.
//   2. A reminder to the team before each campaign ends.
//
// SAFE BY DEFAULT. Nothing leaves this machine unless BOTH are set:
//   HUB_SMTP_URL=smtps://user:pass@host:465   and   HUB_EMAIL_LIVE=1
// Otherwise every email is kept in Firebase Storage under outbox/ as an .eml file (opens
// in Mail or Outlook) and listed on the Outbox page. Advertisers are real people:
// switching HUB_EMAIL_LIVE on is an outward-facing action — ask first.
//
// Other settings: HUB_EMAIL_FROM, HUB_STAFF_EMAIL (copied on reports, receives
// reminders), HUB_PUBLIC_URL (base of links in emails).

export const REMIND_DAYS = 7;

const cfg = () => ({
  live: process.env.HUB_EMAIL_LIVE === "1" && !!process.env.HUB_SMTP_URL,
  smtp: process.env.HUB_SMTP_URL ?? "",
  from: process.env.HUB_EMAIL_FROM ?? "Altomédia <no-reply@localhost>",
  staff: process.env.HUB_STAFF_EMAIL ?? "",
  base: (process.env.HUB_PUBLIC_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
});

export function emailMode() {
  const c = cfg();
  return { live: c.live, staff: c.staff, from: c.from };
}

const COPY = {
  fr: {
    reportSubject: (camp: string, period: string) => `Votre rapport de campagne · ${camp} · ${period}`,
    reportBody: (name: string, camp: string, period: string, link: string, expires: string) =>
      `Bonjour${name ? " " + name : ""},\n\nVoici les résultats de votre campagne « ${camp} » pour la période du ${period}.\n\n` +
      `Le rapport est joint en PDF et en Excel. Vous pouvez aussi le consulter en ligne, sans connexion :\n${link}\n(lien valide jusqu'au ${expires})\n\n` +
      `Merci de votre confiance,\nL'équipe Altomédia`,
    remindSubject: (adv: string, camp: string, end: string) => `Fin de campagne le ${end} · ${adv} · ${camp}`,
    remindBody: (adv: string, camp: string, end: string, link: string) =>
      `La campagne « ${camp} » de ${adv} se termine le ${end}.\n\nC'est le moment de proposer un renouvellement.\n\nOuvrir la campagne : ${link}`,
  },
  en: {
    reportSubject: (camp: string, period: string) => `Your campaign report · ${camp} · ${period}`,
    reportBody: (name: string, camp: string, period: string, link: string, expires: string) =>
      `Hello${name ? " " + name : ""},\n\nHere are the results of your campaign "${camp}" for ${period}.\n\n` +
      `The report is attached as a PDF and an Excel file. You can also view it online, no login needed:\n${link}\n(link valid until ${expires})\n\n` +
      `Thank you for advertising with us,\nThe Altomédia team`,
    remindSubject: (adv: string, camp: string, end: string) => `Campaign ends ${end} · ${adv} · ${camp}`,
    remindBody: (adv: string, camp: string, end: string, link: string) =>
      `${adv}'s campaign "${camp}" ends on ${end}.\n\nA good time to offer a renewal.\n\nOpen the campaign: ${link}`,
  },
} satisfies Record<Lang, unknown>;

export interface EmailLog {
  key: string;
  kind: "report" | "reminder" | "alert";
  to: string;
  subject: string;
  mode: "outbox" | "sent" | "error";
  message: string;
  file: string;
  at: string;
}

const logs = async () => (await db()).collection("emailLog");

const logged = async (key: string) => (await (await logs()).doc(key).get()).exists;

/**
 * Takes the right to send this email. False if it was already taken: several copies of
 * the Hub can run at once, and an advertiser must never get the same report twice.
 * The entry reads as an error until deliver() finishes, so an interrupted send is visible.
 */
async function claim(m: Mail) {
  try {
    const entry: EmailLog = { key: m.key, kind: m.kind, to: m.to, subject: m.subject, mode: "error", message: "Interrupted before sending.", file: "", at: stamp() };
    await (await logs()).doc(m.key).create(entry);
    return true;
  } catch (e) {
    if ((e as { code?: number }).code === 6) return false; // ALREADY_EXISTS
    throw e;
  }
}

async function log(m: Mail, mode: EmailLog["mode"], message: string, file: string) {
  await (await logs()).doc(m.key).update({ mode, message, file, at: stamp() });
}

export async function emailLog(): Promise<EmailLog[]> {
  return (await (await logs()).orderBy("at", "desc").limit(200).get()).docs.map((d) => d.data() as EmailLog);
}

interface Mail {
  key: string;
  kind: EmailLog["kind"];
  to: string;
  cc?: string;
  subject: string;
  text: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}

/** Returns false if another run already has this email. */
async function deliver(m: Mail): Promise<boolean> {
  if (!(await claim(m))) return false;
  const c = cfg();
  const msg = { from: c.from, to: m.to, cc: m.cc || undefined, subject: m.subject, text: m.text, attachments: m.attachments };
  // The outbox copy is always written, live or not, so the team can see what went out.
  const built = await nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" }).sendMail(msg);
  const file = `${new Date().toISOString().replace(/[:.]/g, "-")}-${m.key.replace(/[^A-Za-z0-9_-]/g, "_")}.eml`;
  await saveFile("outbox", file, built.message as Buffer, "message/rfc822");

  if (!c.live) {
    await log(m, "outbox", "", file);
    return true;
  }
  try {
    await nodemailer.createTransport(c.smtp).sendMail(msg);
  } catch (e) {
    await log(m, "error", e instanceof Error ? e.message : String(e), file);
    return true;
  }
  await log(m, "sent", "", file);
  return true;
}

const longDate = (iso: string, lang: Lang) =>
  new Date(iso + (iso.length === 10 ? "T12:00:00Z" : "")).toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "long" });

/** One campaign-month report to the advertiser's contact. Returns false when it cannot be sent. */
export async function sendReport(c: Campaign, month: string, key = `report:${c.id}:${month}`) {
  const adv = await advertiserById(c.advertiserId);
  if (!adv?.contactEmail) return false;
  const lang = adv.reportLang;
  const T = COPY[lang];
  const input = { campaign: c, advertiserName: adv.name, lang, month };
  const link = await createReportLink(c.id, month);
  const period = periodLabel(month, lang);
  return deliver({
    key,
    kind: "report",
    to: adv.contactName ? `"${adv.contactName.replace(/"/g, "")}" <${adv.contactEmail}>` : adv.contactEmail,
    cc: cfg().staff,
    subject: T.reportSubject(c.name, period),
    text: T.reportBody(adv.contactName, c.name, period, `${cfg().base}/r/${link.token}`, longDate(link.expiresAt.slice(0, 10), lang)),
    attachments: [
      { filename: reportFileName(input, "pdf"), content: Buffer.from(await reportPdf(input)), contentType: "application/pdf" },
      {
        filename: reportFileName(input, "xlsx"),
        content: await reportXlsx(input),
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    ],
  });
}

/**
 * Everything due today, each email once (keyed in email_log):
 *  - from the 1st of a month, last month's report for each campaign with numbers,
 *    if its advertiser has "email it every month" on and a contact address;
 *  - from REMIND_DAYS before a campaign's end date, one reminder to the team.
 */
export async function runEmailJobs(today = todayIso()) {
  const { campaigns, advertisers } = await hubData();
  const [y, m] = today.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  let queued = 0;

  for (const c of campaigns) {
    const adv = advertisers.find((a) => a.id === c.advertiserId);
    if (adv?.monthlyEmail && adv.contactEmail && c.monthly[last] && !(await logged(`report:${c.id}:${last}`))) {
      if (await sendReport(c, last)) queued++;
    }
  }

  const staff = cfg().staff;
  if (staff) {
    for (const c of campaigns) {
      const key = `reminder:${c.id}:${c.end}`;
      if (today < addDays(c.end, -REMIND_DAYS) || today > c.end || (await logged(key))) continue;
      const adv = advertisers.find((a) => a.id === c.advertiserId);
      const lang: Lang = "fr"; // the team's language
      const T = COPY[lang];
      const end = longDate(c.end, lang);
      const sent = await deliver({
        key,
        kind: "reminder",
        to: staff,
        subject: T.remindSubject(adv?.name ?? "—", c.name, end),
        text: T.remindBody(adv?.name ?? "—", c.name, end, `${cfg().base}/campaigns/${c.id}`),
      });
      if (sent) queued++;
    }
  }

  queued += await adFileAlerts(today);

  await setMeta("email_jobs", new Date().toISOString());
  return { queued, live: cfg().live };
}

export const lastEmailRun = () => getMeta<string>("email_jobs");

// ---------- Alerts to the team (2026-12-23) ----------
// To staff only, never to advertisers, and through deliver(): kept in the outbox unless live sending is on.
// French first, English under it: the team works in both.

/** Active staff, read without a signed-in manager: only for addressing alerts. */
async function staffWhere(test: (p: Person) => boolean): Promise<Person[]> {
  const docs = (await (await db()).collection("staff").get()).docs;
  return docs
    .map((d) => ({ id: d.id, name: d.get("name"), email: d.get("email"), role: roleOf(d.get("role")), active: d.get("active") }) as Person)
    .filter((p) => p.active !== false && !!p.email && test(p));
}

const ARTICLE_ALERT: Partial<Record<Move, { fr: (t: string) => string; en: (t: string) => string; bodyFr: string; bodyEn: string }>> = {
  return: {
    fr: (t) => `Article renvoyé : ${t}`,
    en: (t) => `Article sent back: ${t}`,
    bodyFr: "Votre article vous a été renvoyé pour correction.",
    bodyEn: "Your article was sent back to you to fix.",
  },
  reject: {
    fr: (t) => `Article refusé : ${t}`,
    en: (t) => `Article rejected: ${t}`,
    bodyFr: "Votre article a été refusé.",
    bodyEn: "Your article was rejected.",
  },
  approve: {
    fr: (t) => `Article approuvé : ${t}`,
    en: (t) => `Article approved: ${t}`,
    bodyFr: "Votre article a été approuvé.",
    bodyEn: "Your article was approved.",
  },
};

/** Tells the writer when an editor sends their article back, rejects it or approves it. Never throws. */
export async function alertArticle(a: Article, move: Move, by: { id: string; name: string }, note: string) {
  try {
    const copy = ARTICLE_ALERT[move];
    if (!copy || a.authorId === by.id) return;
    const [writer] = await staffWhere((p) => p.id === a.authorId);
    if (!writer) return;
    const title = a.title || "Sans titre / Untitled";
    const link = `${cfg().base}/newsroom/${a.id}`;
    const where = move === "approve" ? `\n${a.channels.includes("print") ? "Imprimé / Print" : ""}${a.channels.includes("print") && a.channels.some((c) => c !== "print") ? " + " : ""}${a.channels.filter((c) => c !== "print").length ? "Web" : ""}` : "";
    const comment = note ? `\n\n« ${note} »\n— ${by.name}` : `\n\n— ${by.name}`;
    await deliver({
      key: `alert:article:${a.id}:${move}:${a.rev}`,
      kind: "alert",
      to: writer.email,
      subject: `${copy.fr(title)} / ${copy.en(title)}`,
      text:
        `Bonjour ${writer.name},\n\n${copy.bodyFr}${where}\n« ${title} »${comment}\n\nOuvrir l'article : ${link}\n\n———\n\n` +
        `Hello ${writer.name},\n\n${copy.bodyEn}\n"${title}"\n\nOpen the article: ${link}\n\nAltomédia Hub`,
    });
  } catch (e) {
    console.error("article alert failed:", e); // the move itself has succeeded: an alert must not undo it
  }
}

/** Days before an edition's ad deadline when ad sales hear about ads still without a file. */
export const AD_FILE_WARN_DAYS = 2;

/** Print ads with no file yet, for editions whose ad deadline is close: one email per ad and edition, to ad sales. */
async function adFileAlerts(today: string) {
  const fs = await db();
  const issues = (await fs.collection("printIssues").get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as Issue)
    .filter((i) => !i.released && i.adDeadline && today >= addDays(i.adDeadline, -AD_FILE_WARN_DAYS) && today <= i.date);
  if (!issues.length) return 0;
  const ads = (await fs.collection("printAds").get()).docs.map((d) => ({ ...d.data(), id: d.id }) as PrintAd).filter((a) => !a.deletedAt && !a.file);
  const sales = await staffWhere((p) => (["sales"] as Role[]).includes(p.role));
  const to = sales.map((p) => p.email).join(", ") || cfg().staff;
  if (!to) return 0;
  let n = 0;
  for (const i of issues)
    for (const ad of ads.filter((a) => a.paper === i.paper && a.dates.includes(i.date))) {
      const key = `alert:adfile:${ad.id}:${i.date}`;
      if (await logged(key)) continue;
      const paper = printPaper(i.paper)?.name ?? i.paper;
      const sent = await deliver({
        key,
        kind: "alert",
        to,
        subject: `Fichier d'annonce manquant · ${ad.advertiser} · ${paper} ${longDate(i.date, "fr")} / Ad file missing`,
        text:
          `L'annonce de ${ad.advertiser} (${ad.size}) pour ${paper} du ${longDate(i.date, "fr")} n'a pas encore de fichier.\n` +
          `Date limite des annonces : ${longDate(i.adDeadline, "fr")}.\n\nAjouter le fichier : ${cfg().base}/print/ads\n\n———\n\n` +
          `${ad.advertiser}'s ad (${ad.size}) for ${paper}, ${longDate(i.date, "en")}, has no file yet.\nAd deadline: ${longDate(i.adDeadline, "en")}.\n\n` +
          `Add the file: ${cfg().base}/print/ads\n\nAltomédia Hub`,
      });
      if (sent) n++;
    }
  return n;
}
