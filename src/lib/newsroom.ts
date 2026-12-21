// The newsroom's rules: who may do what, and when. Pure, so the browser shows
// exactly the buttons the server will accept. The server checks again.

import type { PaperId } from "./data";

export const ROLES = ["writer", "sales", "layout", "subeditor", "editor", "chief", "owner"] as const;
export type Role = (typeof ROLES)[number];

export const STAGES = ["draft", "returned", "submitted", "selected", "checked", "approved"] as const;
export type Stage = (typeof STAGES)[number];

export const CHANNELS = ["print", "web", "app"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Spelled exactly as on the five papers' websites (read 2026-12-18), so posts and ads match by name. */
export const CATEGORIES = ["Actualités", "Société", "Culture", "Éducation", "Affaires", "Santé", "Politique", "Sports & Loisirs", "Ontario & Canada", "Jeunesse", "Emplois"] as const;

export const MOVES = ["submit", "withdraw", "select", "return", "check", "approve", "reopen"] as const;
export type Move = (typeof MOVES)[number];

export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
}

export interface Media {
  file: string;
  caption: string;
  credit: string;
}

export interface Note {
  by: string;
  at: string;
  text: string;
}

export interface Article {
  id: string;
  /** Goes up with every change. A save carrying an old one is refused. */
  rev: number;
  stage: Stage;
  authorId: string;
  authorName: string;
  title: string;
  summary: string;
  body: string;
  words: number;
  category: string;
  papers: PaperId[];
  media: Media[];
  channels: Channel[];
  /** The day it should come out, YYYY-MM-DD, or "". */
  planned: string;
  proofread: boolean;
  factChecked: boolean;
  notes: Note[];
  history: { by: string; at: string; move: string }[];
  updatedAt: string;
  /** Why it was last sent back to the writer, kept after it is submitted again. */
  lastReturn?: Note;
  /** Thrown away by its writer before it was ever with the editors. Hidden, not deleted. */
  deletedAt?: string;
  /** Taken off the websites by hand; stays off until put back. */
  heldBack?: boolean;
  /** Where it stands on each paper's website. Written by the server only. */
  releases?: Partial<Record<PaperId, Release>>;
}

export type ReleaseState = "scheduled" | "published" | "offline" | "notConnected" | "error";
export interface Release {
  state: ReleaseState;
  /** The WordPress post, once there is one. */
  postId?: number;
  link?: string;
  /** When it goes or went out, site time. */
  when?: string;
  message?: string;
  at: string;
  /** Our photo file → WordPress media id, so a photo is uploaded once. */
  media?: Record<string, number>;
}

export type ArticleRow = Omit<Article, "body" | "notes" | "history">;

const DESK: Role[] = ["subeditor", "editor", "chief"];
const LEAD: Role[] = ["editor", "chief"];
type Me = Pick<Person, "id" | "role">;

const RULES: Record<Move, { from: Stage[]; to: Stage; roles: Role[] }> = {
  submit: { from: ["draft", "returned"], to: "submitted", roles: ["writer", "subeditor", "editor", "chief"] },
  // Until an editor picks it up, the writer may take it back to change it.
  withdraw: { from: ["submitted"], to: "draft", roles: ["writer", "subeditor", "editor", "chief"] },
  select: { from: ["submitted"], to: "selected", roles: LEAD },
  return: { from: ["submitted", "selected", "checked"], to: "returned", roles: DESK },
  check: { from: ["selected"], to: "checked", roles: DESK },
  approve: { from: ["checked"], to: "approved", roles: LEAD },
  reopen: { from: ["approved"], to: "selected", roles: ["chief"] },
};

export const target = (m: Move) => RULES[m].to;

/** Moves this person may make now. What the article still lacks is `missing`. */
export function movesFor(me: Me, a: Pick<Article, "stage" | "authorId">): Move[] {
  return MOVES.filter((m) => {
    const r = RULES[m];
    if (!r.from.includes(a.stage) || !r.roles.includes(me.role)) return false;
    if (m === "submit" || m === "withdraw") return a.authorId === me.id;
    // Nobody checks or approves their own article.
    if (m === "check" || m === "approve") return a.authorId !== me.id;
    return true;
  });
}

/** The first thing missing before this move, as an error code, or null. */
export function missing(m: Move, a: Article): string | null {
  if (m === "submit") {
    if (!a.title) return "title";
    if (!a.body) return "body";
    if (!a.papers.length) return "papers";
    if (!a.category) return "category";
  }
  if (m === "select" && !a.planned) return "planned";
  if (m === "check" && !(a.proofread && a.factChecked)) return "checks";
  if (m === "approve" && !a.channels.length) return "channels";
  return null;
}

export function canEdit(me: Me, a: Pick<Article, "stage" | "authorId">): boolean {
  if (a.stage === "approved") return false;
  if (a.stage === "draft" || a.stage === "returned") return a.authorId === me.id;
  return DESK.includes(me.role);
}

/** The desk's own fields: date, channels and checks. Writers never set them. */
export const canPlan = (me: Me, a: Pick<Article, "stage" | "authorId">) => DESK.includes(me.role) && canEdit(me, a) && a.stage !== "draft" && a.stage !== "returned";

/** A draft its writer may throw away: theirs, and never sent back by the editors. */
export const canDiscard = (me: Me, a: Pick<Article, "stage" | "authorId">) => a.stage === "draft" && a.authorId === me.id;

export function canSee(me: Me, a: Pick<Article, "stage" | "authorId">): boolean {
  if (a.authorId === me.id) return true;
  return me.role !== "writer" && a.stage !== "draft";
}

/** Who publishes to the websites (and so the app): the people who approve. */
export const canRelease = (me: Me) => LEAD.includes(me.role);
/** Taking an article off the websites is an emergency stop: the owner may too. */
export const canTakeOffline = (me: Me) => LEAD.includes(me.role) || me.role === "owner";

export const canManageStaff = (me: Me) => me.role === "chief" || me.role === "owner";

/** Roles this person may give. The chief editor runs the newsroom; only the owner gives access to the ads or makes owners. */
export const rolesToGive = (me: Me): Role[] => (me.role === "owner" ? [...ROLES] : me.role === "chief" ? ["writer", "layout", "subeditor", "editor", "chief"] : []);

/** Whether this person may change someone's role, access or password. Never their own here (see /account). */
export const canManagePerson = (me: Me, p: Pick<Person, "id" | "role">) => p.id !== me.id && rolesToGive(me).includes(p.role);

/** Forward moves: what the desk does to move an article on (not sending it back). */
export const FORWARD: Move[] = ["select", "check", "approve"];

// The Hub's parts, and who may open each. Checked for every request (src/proxy.ts) and
// again by the newsroom's own functions.
export const AREAS = {
  newsroom: ["writer", "subeditor", "editor", "chief", "owner"],
  /** Advertisers, campaigns, placing ads, reports, outbox. */
  ads: ["sales", "owner"],
  /** The dashboard at "/": readers, downloads, ad revenue. */
  dashboard: ["chief", "sales", "owner"],
  /** The dashboard's static page and scripts. Layout gets only its print pages there; the figures stay "dashboard". */
  board: ["chief", "sales", "owner", "layout"],
  /** Print issues and print ads: layout plans, ad sales books, the chief editor and owner oversee. */
  print: ["layout", "sales", "chief", "owner"],
} as const satisfies Record<string, readonly Role[]>;
export type Area = keyof typeof AREAS;

export const canUse = (me: Pick<Person, "role">, area: Area) => (AREAS[area] as readonly Role[]).includes(me.role);

/** Where someone lands after signing in, or when they open a part that is not theirs. */
export const homeFor = (me: Pick<Person, "role">) => (canUse(me, "newsroom") ? "/newsroom" : canUse(me, "ads") ? "/campaigns" : "/print");
export const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
