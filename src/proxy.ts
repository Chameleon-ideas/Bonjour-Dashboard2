import { NextResponse, type NextRequest } from "next/server";
import { canUse, homeFor, type Area } from "@/lib/newsroom";
import { COOKIE, staffForToken } from "@/server/staff";

// Every request passes here. Staff sign in once (/signin) and their role decides which
// parts of the Hub they may open (AREAS in src/lib/newsroom.ts). The functions behind
// the newsroom and the staff list check again.
//
// Left public on purpose: advertiser report links and the ad delivery/counting
// routes, which the websites, the app and advertisers reach without a login.
const PUBLIC = [/^\/r\//, /^\/api\/serve$/, /^\/api\/track$/, /^\/api\/creatives\//, /^\/logos\//, /^\/fonts\//];

/** Open without signing in: the sign-in page and its calls. Changing one's password checks the sign-in itself. */
const SIGN_IN = [/^\/signin$/, /^\/api\/staff\/(login|logout|me|password)$/];

const under = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(p + "/"));

/** Which part of the Hub a path belongs to. null: any signed-in person (the functions behind it decide). */
function areaOf(path: string): Area | null {
  // Article photos also appear on the print pages and the publishing page: the function checks who may see them.
  if (under(path, ["/api/newsroom/media"])) return null;
  if (under(path, ["/newsroom", "/api/newsroom"])) return "newsroom";
  if (under(path, ["/publish", "/api/publish"])) return "publish";
  if (under(path, ["/rules"])) return "settings"; // reading them (/api/rules) is for everyone signed in
  if (under(path, ["/print", "/api/print"])) return "print";
  // The figures page ("/") is static, in public/; its scripts are shared with the page editor (/print/<id>/pages).
  if (["/", "/index.html"].includes(path)) return "dashboard";
  if (["/app.js", "/live.js", "/prod.js", "/editor.js", "/tour.js", "/printlive.js", "/pages.html", "/pagesapp.js", "/typeset.js", "/styles.css"].includes(path)) return "board";
  if (["/api/dashboard", "/api/dashboard/articles", "/api/downloads", "/api/ads", "/api/report-links"].includes(path)) return "dashboard";
  // Report files: the dashboard's "Advertiser reports" page offers them too.
  if (under(path, ["/api/reports"])) return "dashboard";
  if (
    under(path, ["/advertisers", "/campaigns", "/inventory", "/outbox", "/place", "/placements", "/reports"]) ||
    under(path, ["/api/admanager", "/api/ads", "/api/advertisers", "/api/campaigns", "/api/emails", "/api/hub", "/api/simulate", "/api/slots", "/api/stats"])
  ) {
    return "ads";
  }
  return null;
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (PUBLIC.some((r) => r.test(path)) || SIGN_IN.some((r) => r.test(path))) return NextResponse.next();

  const api = path.startsWith("/api/");
  const me = await staffForToken(req.cookies.get(COOKIE)?.value);
  if (!me) {
    if (api) return NextResponse.json({ error: "signIn" }, { status: 401 });
    const to = new URL("/signin", req.url);
    to.searchParams.set("next", path + req.nextUrl.search);
    return NextResponse.redirect(to);
  }
  const area = areaOf(path);
  if (area && !canUse(me, area)) {
    if (api) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    return NextResponse.redirect(new URL(homeFor(me), req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
