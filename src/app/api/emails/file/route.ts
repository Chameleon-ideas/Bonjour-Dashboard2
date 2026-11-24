import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { emailLog, OUTBOX_DIR } from "@/server/email";

/** Download one outbox email as .eml. Only names that are in the log. */
export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  if (!emailLog().some((e) => e.file === name) || path.basename(name) !== name) {
    return NextResponse.json({ error: "notFound" }, { status: 404 });
  }
  return new NextResponse(fs.readFileSync(path.join(OUTBOX_DIR, name)), {
    headers: { "content-type": "message/rfc822", "content-disposition": `attachment; filename="${name}"` },
  });
}
