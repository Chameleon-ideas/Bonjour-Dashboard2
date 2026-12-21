import { navFor } from "@/lib/nav";
import { currentStaff } from "@/server/staff";
import { handle } from "@/server/http";

/** Who is signed in, and the Hub's menu for them (the static figures page and page editor draw it from this). */
export async function GET() {
  return handle(async () => {
    const me = await currentStaff();
    return { me, nav: me ? { fr: navFor(me, "fr"), en: navFor(me, "en") } : null };
  });
}
