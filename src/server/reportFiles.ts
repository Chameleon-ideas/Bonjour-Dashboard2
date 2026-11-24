import "server-only";
import fs from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import ExcelJS from "exceljs";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { surface, type Campaign, type SurfaceId } from "@/lib/data";
import { DICTS, fmtNum, fmtPct, type Lang } from "@/lib/i18n";
import { periodLabel, whereLine } from "@/components/ReportCard";

// The campaign report as real files: a PDF and an .xlsx workbook. Built on the
// server so the monthly email can attach the same files the team downloads.
// Same content as the on-screen report (Growth Plan p. 12), in the advertiser's language.

const FONT_DIR = path.join(process.cwd(), "src", "fonts");
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { ink: hex("#14130f"), secondary: hex("#57544c"), faint: hex("#9a968c"), rule: hex("#e2ddd2"), brand2: hex("#00683d"), leaf: hex("#4f9e3f") };

export interface ReportInput {
  campaign: Campaign;
  advertiserName: string;
  lang: Lang;
  month: string;
}

const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function reportFileName({ campaign, advertiserName, month }: ReportInput, ext: "pdf" | "xlsx") {
  return `${slug(advertiserName)}-${slug(campaign.name)}-${month}.${ext}`;
}

/** Up to three months ending at `month`, for the trend. */
function trendMonths(c: Campaign, month: string) {
  return Object.keys(c.monthly).sort().filter((x) => x <= month).slice(-3);
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

export async function reportPdf(input: ReportInput): Promise<Uint8Array> {
  const { campaign: c, advertiserName, lang, month } = input;
  const R = DICTS[lang];
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const f = {
    display: await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, "LibreCaslonDisplay-Regular.ttf")), { subset: true }),
    regular: await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, "Archivo-Regular.ttf")), { subset: true }),
    semi: await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, "Archivo-SemiBold.ttf")), { subset: true }),
  };
  doc.setTitle(`${R.reports.report} · ${advertiserName} · ${c.name}`);
  doc.setAuthor("Altomédia");
  doc.setLanguage(lang === "fr" ? "fr-CA" : "en-CA");

  const page = doc.addPage([612, 792]); // US Letter, the Canadian office default
  const M = 56;
  const W = 612 - M * 2;
  let y = 792 - M;

  const text = (p: PDFPage, s: string, x: number, yy: number, font: PDFFont, size: number, color = C.ink) =>
    p.drawText(s, { x, y: yy, font, size, color });
  // Wraps to the width; returns the y below the last line.
  const para = (s: string, yy: number, font: PDFFont, size: number, color = C.ink, lh = 1.35) => {
    const words = s.split(/\s+/);
    let line = "";
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) > W && line) {
        text(page, line, M, yy, font, size, color);
        yy -= size * lh;
        line = w;
      } else line = next;
    }
    if (line) text(page, line, M, yy, font, size, color);
    return yy - size * lh;
  };

  // Masthead
  text(page, "Bonjour Ontario", M, y - 18, f.display, 22, C.leaf);
  const label = R.reports.report.toUpperCase();
  text(page, label, M + W - f.semi.widthOfTextAtSize(label, 9), y - 12, f.semi, 9, C.secondary);
  y -= 70;

  y = para(`${advertiserName} · ${c.name}`, y, f.display, 24);
  y = para(`${periodLabel(month, lang)} · ${whereLine(c, lang)}`, y - 4, f.regular, 11, C.secondary);
  y -= 22;

  // Three figures
  const d = c.monthly[month] ?? { impressions: 0, clicks: 0 };
  const figures: [string, string][] = [
    [R.overview.impressions, fmtNum(d.impressions, lang)],
    [R.overview.clicks, fmtNum(d.clicks, lang)],
    [R.overview.ctr, fmtPct(d.impressions ? d.clicks / d.impressions : 0, lang)],
  ];
  const colW = (W - 2 * 20) / 3;
  figures.forEach(([k, v], i) => {
    const x = M + i * (colW + 20);
    page.drawLine({ start: { x, y }, end: { x: x + colW, y }, thickness: 2, color: C.brand2 });
    text(page, k, x, y - 18, f.regular, 10, C.secondary);
    text(page, v, x, y - 46, f.semi, 24);
  });
  y -= 90;

  // Clicks over three months
  const months = trendMonths(c, month);
  if (months.length > 1) {
    text(page, R.reports.clicksOver, M, y, f.semi, 12);
    y -= 20;
    const h = 110;
    const vals = months.map((x) => c.monthly[x].clicks);
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    const span = max - min || 1;
    const base = y - h;
    page.drawLine({ start: { x: M, y: base }, end: { x: M + W, y: base }, thickness: 0.75, color: C.rule });
    const pts = vals.map((v, i) => ({ x: M + 20 + (i * (W - 40)) / (vals.length - 1), y: base + 12 + ((v - min) / span) * (h - 30) }));
    for (let i = 1; i < pts.length; i++) page.drawLine({ start: pts[i - 1], end: pts[i], thickness: 2, color: C.brand2 });
    pts.forEach((p, i) => page.drawCircle({ x: p.x, y: p.y, size: i === pts.length - 1 ? 5 : 4, color: i === pts.length - 1 ? C.ink : C.brand2 }));
    months.forEach((x, i) => {
      const s = `${R.monthsLong[Number(x.slice(5)) - 1]} · ${fmtNum(c.monthly[x].clicks, lang)}`;
      const font = i === months.length - 1 ? f.semi : f.regular;
      const wdt = font.widthOfTextAtSize(s, 10);
      const cx = Math.min(Math.max(pts[i].x - wdt / 2, M), M + W - wdt);
      text(page, s, cx, base - 18, font, 10, i === months.length - 1 ? C.ink : C.secondary);
    });
    y = base - 50;
  }

  // By paper and app, for the month
  const rows = (Object.entries(c.bySurface) as [SurfaceId, Record<string, { impressions: number; clicks: number }>][])
    .map(([s, m]) => [surface(s).name, m[month]] as const)
    .filter(([, t]) => t && (t.impressions || t.clicks));
  if (rows.length > 1) {
    text(page, R.reports.bySurface, M, y, f.semi, 12);
    y -= 22;
    const cols = [M, M + W * 0.5, M + W * 0.72, M + W];
    const right = (s: string, xr: number, yy: number, font = f.regular) => text(page, s, xr - font.widthOfTextAtSize(s, 10), yy, font, 10);
    text(page, R.reports.where, cols[0], y, f.regular, 10, C.secondary);
    right(R.overview.impressions, cols[2], y);
    right(R.overview.clicks, cols[3], y);
    y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: M + W, y }, thickness: 0.75, color: C.rule });
    for (const [name, t] of rows) {
      y -= 16;
      text(page, name, cols[0], y, f.regular, 10);
      right(fmtNum(t.impressions, lang), cols[2], y);
      right(fmtNum(t.clicks, lang), cols[3], y);
    }
    y -= 20;
  }

  // Footer
  const foot = `${R.reports.sharedBy} · ${new Date().toLocaleDateString(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "long" })}`;
  text(page, foot, M, M - 20, f.regular, 9, C.faint);

  return doc.save();
}

// ---------------------------------------------------------------------------
// Excel
// ---------------------------------------------------------------------------

export async function reportXlsx(input: ReportInput): Promise<Buffer> {
  const { campaign: c, advertiserName, lang, month } = input;
  const R = DICTS[lang];
  const wb = new ExcelJS.Workbook();
  wb.creator = "Altomédia";
  wb.created = new Date();
  const pct = lang === "fr" ? '0,00 %' : "0.00%";
  const header = (row: ExcelJS.Row) => {
    row.font = { bold: true };
    row.border = { bottom: { style: "thin", color: { argb: "FFE2DDD2" } } };
  };

  // Sheet 1: the month, as on the PDF.
  const s1 = wb.addWorksheet(R.reports.report.slice(0, 31));
  s1.columns = [{ width: 34 }, { width: 18 }, { width: 18 }, { width: 18 }];
  s1.addRow(["Bonjour Ontario · " + R.reports.report]).font = { bold: true, size: 14, color: { argb: "FF4F9E3F" } };
  s1.addRow([`${advertiserName} · ${c.name}`]).font = { bold: true, size: 12 };
  s1.addRow([`${periodLabel(month, lang)} · ${whereLine(c, lang)}`]).font = { color: { argb: "FF57544C" } };
  s1.addRow([]);
  const d = c.monthly[month] ?? { impressions: 0, clicks: 0 };
  header(s1.addRow([R.reports.where, R.overview.impressions, R.overview.clicks, R.overview.ctr]));
  const addLine = (name: string, t: { impressions: number; clicks: number }, bold = false) => {
    const r = s1.addRow([name, t.impressions, t.clicks, t.impressions ? t.clicks / t.impressions : 0]);
    r.getCell(2).numFmt = "#,##0";
    r.getCell(3).numFmt = "#,##0";
    r.getCell(4).numFmt = pct;
    if (bold) r.font = { bold: true };
  };
  for (const [s, m] of Object.entries(c.bySurface) as [SurfaceId, Record<string, { impressions: number; clicks: number }>][]) {
    if (m[month]) addLine(surface(s).name, m[month]);
  }
  addLine(R.reports.total, d, true);

  // Sheet 2: every month of the campaign.
  const s2 = wb.addWorksheet(R.reports.byMonth.slice(0, 31));
  s2.columns = [{ width: 14 }, { width: 18 }, { width: 18 }, { width: 18 }];
  header(s2.addRow([R.reports.month, R.overview.impressions, R.overview.clicks, R.overview.ctr]));
  for (const x of Object.keys(c.monthly).sort()) {
    const t = c.monthly[x];
    const r = s2.addRow([`${R.monthsLong[Number(x.slice(5)) - 1]} ${x.slice(0, 4)}`, t.impressions, t.clicks, t.impressions ? t.clicks / t.impressions : 0]);
    r.getCell(2).numFmt = "#,##0";
    r.getCell(3).numFmt = "#,##0";
    r.getCell(4).numFmt = pct;
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
