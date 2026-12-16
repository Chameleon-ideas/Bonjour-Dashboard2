import { campaignById, deleteCampaign, InputError, updateCampaign } from "@/server/repo";
import { body, handle } from "@/server/http";
import { publishCampaign, unpublishCampaign } from "@/server/wordpress";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const b = await body(req);
  return handle(async () => {
    await updateCampaign(id, b);
    // Re-sync every connected site: new dates, link, papers or slots take effect there too.
    return { publish: await publishCampaign((await campaignById(id))!) };
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => {
    // Remove from WordPress first. If that fails, keep the campaign so it can be
    // retried — deleting it would leave a live ad the Hub can no longer remove.
    const failures = await unpublishCampaign(id);
    if (failures.length) {
      console.error("unpublish failed", id, failures);
      throw new InputError("unpublish");
    }
    await deleteCampaign(id);
  });
}
