import { body, handle } from "@/server/http";
import { campaignById, InputError } from "@/server/repo";
import { sendReport } from "@/server/email";

/** Send one campaign-month report now, from the Reports page. */
export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => {
    const c = await campaignById(String(b.campaignId ?? ""));
    const month = String(b.month ?? "");
    if (!c || !/^\d{4}-\d{2}$/.test(month)) throw new InputError("notFound");
    if (!(await sendReport(c, month, `report-manual:${c.id}:${month}:${Date.now()}`))) throw new InputError("noEmail");
    return { ok: true };
  });
}
