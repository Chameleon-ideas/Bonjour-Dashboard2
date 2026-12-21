import { body, handle } from "@/server/http";
import { publishArticle } from "@/server/publish";

/** { rev, channels: ["web", "app"] } publishes there; [] takes it off the websites and the app. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req);
  return handle(() => publishArticle(id, b));
}
