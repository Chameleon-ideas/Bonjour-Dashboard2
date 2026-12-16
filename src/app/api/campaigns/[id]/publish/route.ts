import { campaignById, InputError } from "@/server/repo";
import { handle } from "@/server/http";
import { publishCampaign, publishEnabled, publishStatus } from "@/server/wordpress";

type Ctx = { params: Promise<{ id: string }> };

/** Per-site publish status for one campaign. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => ({ enabled: publishEnabled(), rows: await publishStatus(id) }));
}

/** Publish again to every connected site. */
export async function POST(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => {
    const c = await campaignById(id);
    if (!c) throw new InputError("notFound");
    return { enabled: publishEnabled(), rows: await publishCampaign(c) };
  });
}
