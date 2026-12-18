import { body, handle } from "@/server/http";
import { cancelPrintAd, updatePrintAd } from "@/server/print";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => updatePrintAd(id, await body(req)));
}
/** Cancels the booking. The record is kept, hidden. */
export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => cancelPrintAd(id, await body(req)));
}
