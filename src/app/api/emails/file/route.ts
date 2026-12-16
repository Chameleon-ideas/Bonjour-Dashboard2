import { NextResponse } from "next/server";
import { emailLog } from "@/server/email";
import { readFile } from "@/server/db";

/** Download one outbox email as .eml. Only names that are in the log. */
export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  const bytes = name && (await emailLog()).some((e) => e.file === name) ? await readFile("outbox", name) : null;
  if (!bytes) {
    return NextResponse.json({ error: "notFound" }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "content-type": "message/rfc822", "content-disposition": `attachment; filename="${name}"` },
  });
}
