import { handle } from "@/server/http";
import { getPackage } from "@/server/print";

export const dynamic = "force-dynamic";

/** The print package's contents: texts, captions, ads and where the page plan put them (the browser makes the .zip). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handle(() => getPackage(id));
}
