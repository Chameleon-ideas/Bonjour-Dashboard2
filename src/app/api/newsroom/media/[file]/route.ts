import { readPhoto } from "@/server/newsroom";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const p = await readPhoto(file).catch(() => null);
  if (!p) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(p.bytes), { headers: { "Content-Type": p.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
