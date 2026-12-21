import { body, handle } from "@/server/http";
import { updateTemplate } from "@/server/printTemplates";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Rename ({ name }) or hide ({ hidden: true }) one of the team's templates. */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => updateTemplate(id, await body(req)));
}
