import { NextResponse } from "next/server";
import { advertiserById, campaignById } from "@/server/repo";
import { reportFileName, reportPdf, reportXlsx } from "@/server/reportFiles";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** GET /api/reports/<campaign>?month=YYYY-MM&format=pdf|xlsx — the report as a file, in the advertiser's language. */
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const q = new URL(req.url).searchParams;
  const month = q.get("month") ?? "";
  const format = q.get("format") === "xlsx" ? "xlsx" : "pdf";
  const c = await campaignById(id);
  if (!c || !/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ error: "notFound" }, { status: 404 });
  const adv = await advertiserById(c.advertiserId);
  const input = { campaign: c, advertiserName: adv?.name ?? "", lang: adv?.reportLang ?? "fr", month } as const;

  const bytes = format === "pdf" ? await reportPdf(input) : await reportXlsx(input);
  const type = format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": type,
      "content-disposition": `attachment; filename="${reportFileName(input, format)}"`,
      "cache-control": "no-store",
    },
  });
}
