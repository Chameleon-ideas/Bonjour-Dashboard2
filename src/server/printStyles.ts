import "server-only";
import { PLANNERS, printPaper } from "@/lib/print";
import { cleanStyles, DEFAULT_STYLES, STYLE_FONTS } from "@/lib/printStyles";
import { db } from "./db";
import { InputError } from "./repo";
import { requireArea } from "./staff";

// printStyles/{paper}: { styles, updatedBy, updatedAt }. A paper without saved styles uses the defaults.

export async function getStyles(paper: string) {
  await requireArea("print");
  if (!printPaper(paper)) throw new InputError("paper");
  const s = await (await db()).collection("printStyles").doc(paper).get();
  const d = s.exists ? (s.data() as { styles: unknown; updatedBy?: string; updatedAt?: string }) : null;
  return { styles: d ? cleanStyles(d.styles) : DEFAULT_STYLES, defaults: DEFAULT_STYLES, fonts: STYLE_FONTS, updatedBy: d?.updatedBy ?? "", updatedAt: d?.updatedAt ?? "" };
}

export async function saveStyles(paper: string, input: unknown) {
  const me = await requireArea("print");
  if (!PLANNERS.includes(me.role)) throw new InputError("forbidden");
  if (!printPaper(paper)) throw new InputError("paper");
  const styles = cleanStyles((input as { styles?: unknown })?.styles);
  await (await db()).collection("printStyles").doc(paper).set({ styles, updatedBy: me.name, updatedAt: new Date().toISOString() });
  return getStyles(paper);
}
