import "server-only";
import crypto from "node:crypto";
import { LAYOUT, PAGE_VIEWERS, printPaper } from "@/lib/print";
import metropolitain from "@/lib/printTemplates/metropolitain.json";
import { db } from "./db";
import { InputError } from "./repo";
import { requireArea } from "./staff";

// Page templates for the print page editor (public/editor.js), in the editor's units: text columns t/w (0-5),
// ad columns x/w (0-10), agate rows y/h (0-200).
// - Built in: imported from a paper's InDesign issues (scripts/idml-templates.py), read-only, in the repo.
//   A paper without its own (its InDesign files have not come yet) is offered Le Métropolitain's: same design for now.
// - The team's: printTemplates/{id} { paper, name, slots, createdBy, createdAt, hidden }. Hidden, never deleted.

export type Frame = { t: number; w: number; y: number; h: number };
export type Slot = { kind: "story"; frames: Frame[] } | { kind: "ad"; x: number; w: number; y: number; h: number };
export interface Template {
  id: string;
  name: string;
  front: boolean;
  source: string;
  slots: Slot[];
  builtIn: boolean;
  /** Built in for another paper, offered until this paper has its own. */
  borrowedFrom?: string;
  createdBy?: string;
  createdAt?: string;
}

const BUILT_IN: Record<string, { templates: Omit<Template, "builtIn">[] }> = { metropolitain } as never;
const FALLBACK = "metropolitain";
const MAX_SLOTS = 24;

/** Page templates belong to layout: designers and editors make them; the distributor may only see them. */
const may = async (roles: readonly string[] = LAYOUT) => {
  const me = await requireArea("print");
  if (!roles.includes(me.role)) throw new InputError("forbidden");
  return me;
};
const col = async () => (await db()).collection("printTemplates");

export async function listTemplates(paper: string) {
  await may(PAGE_VIEWERS);
  if (!printPaper(paper)) throw new InputError("paper");
  const own = BUILT_IN[paper];
  const builtIn: Template[] = own
    ? own.templates.map((t) => ({ ...t, builtIn: true }))
    : (BUILT_IN[FALLBACK]?.templates ?? []).map((t) => ({ ...t, builtIn: true, borrowedFrom: printPaper(FALLBACK)!.name }));
  const team = (await (await col()).where("paper", "==", paper).get()).docs
    .map((d) => ({ ...d.data(), id: d.id }) as Template & { hidden?: boolean; paper: string })
    .filter((t) => !t.hidden)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
    .map((t) => ({ id: t.id, name: t.name, front: t.front, source: t.source, slots: t.slots, createdBy: t.createdBy, createdAt: t.createdAt, builtIn: false }));
  return { templates: [...team, ...builtIn], ownDesign: !!own };
}

const int = (v: unknown, lo: number, hi: number) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new InputError("template");
  return n;
};

/** A page's arrangement, checked cell by cell against the grid. */
function checkSlots(v: unknown): Slot[] {
  if (!Array.isArray(v) || !v.length || v.length > MAX_SLOTS) throw new InputError("template");
  return v.map((s: Record<string, unknown>) => {
    if (s?.kind === "story") {
      const fr = s.frames;
      if (!Array.isArray(fr) || !fr.length || fr.length > 8) throw new InputError("template");
      return {
        kind: "story" as const,
        frames: fr.map((f: Record<string, unknown>) => {
          const t = int(f?.t, 0, 4), w = int(f?.w, 1, 5 - t), y = int(f?.y, 0, 199), h = int(f?.h, 1, 200 - y);
          return { t, w, y, h };
        }),
      };
    }
    if (s?.kind === "ad") {
      const x = int(s.x, 0, 9), w = int(s.w, 1, 10 - x), y = int(s.y, 0, 199), h = int(s.h, 1, 200 - y);
      return { kind: "ad" as const, x, w, y, h };
    }
    throw new InputError("template");
  });
}

export async function createTemplate(i: Record<string, unknown>) {
  const me = await may();
  const paper = String(i.paper ?? "");
  if (!printPaper(paper)) throw new InputError("paper");
  const name = String(i.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) throw new InputError("name");
  const slots = checkSlots(i.slots);
  const id = `pt-${crypto.randomBytes(6).toString("hex")}`;
  const t = { paper, name, front: i.front === true, source: `Saved by ${me.name}`, slots, createdBy: me.name, createdAt: new Date().toISOString(), hidden: false };
  await (await col()).doc(id).create(t);
  return { id };
}

/** Rename or hide one of the team's templates. Built-in ones cannot be changed. */
export async function updateTemplate(id: string, i: Record<string, unknown>) {
  await may();
  if (!/^pt-[a-f0-9]{12}$/.test(id)) throw new InputError("notFound");
  const ref = (await col()).doc(id);
  const s = await ref.get();
  if (!s.exists || s.get("hidden")) throw new InputError("notFound");
  const patch: Record<string, unknown> = {};
  if (i.name !== undefined) {
    const name = String(i.name).replace(/\s+/g, " ").trim().slice(0, 80);
    if (!name) throw new InputError("name");
    patch.name = name;
  }
  if (i.hidden === true) patch.hidden = true;
  if (!Object.keys(patch).length) throw new InputError("template");
  await ref.update(patch);
  return { ok: true };
}
