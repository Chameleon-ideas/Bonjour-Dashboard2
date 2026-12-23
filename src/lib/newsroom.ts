// The newsroom's rules: who may do what, and when. Pure, so the browser shows
// exactly the buttons the server will accept. The server checks again.

import type { PaperId } from "./data";

// Six roles since 2026-12-22: writer, editor (the whole desk, and print layout as a backup), designer (print page
// layout only), distributor (publishes approved articles to the websites and the app, and releases print issues to the
// printer), ad sales, and owner, shown as "Admin" (everything). The id stays "owner" so existing accounts keep working.
export const ROLES = ["writer", "sales", "editor", "designer", "distributor", "owner"] as const;
export type Role = (typeof ROLES)[number];

/** Roles from before 2026-12-21, still stored on some accounts: read as the new ones (no database change needed). */
const LEGACY: Record<string, Role> = { subeditor: "editor", layout: "editor", chief: "owner" };
export const roleOf = (stored: unknown): Role => {
  const r = String(stored ?? "");
  return (ROLES as readonly string[]).includes(r) ? (r as Role) : (LEGACY[r] ?? "writer");
};

// "rejected" (2026-12-22): the desk turned it down for good, with a reason. It is kept, never published.
export const STAGES = ["draft", "returned", "submitted", "selected", "checked", "approved", "rejected"] as const;
export type Stage = (typeof STAGES)[number];

export const CHANNELS = ["print", "web", "app"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Spelled exactly as on the five papers' websites (read 2026-12-18), so posts and ads match by name. */
export const CATEGORIES = ["Actualités", "Société", "Culture", "Éducation", "Affaires", "Santé", "Politique", "Sports & Loisirs", "Ontario & Canada", "Jeunesse", "Emplois"] as const;

export const MOVES = ["submit", "withdraw", "select", "return", "check", "approve", "reject", "restore", "reopen"] as const;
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
  /** Printed and online: the day it goes online when that is not the newspaper's day, YYYY-MM-DD, or "". */
  webDate?: string;
  proofread: boolean;
  factChecked: boolean;
  notes: Note[];
  history: { by: string; at: string; move: string }[];
  updatedAt: string;
  /** Why it was last sent back to the writer, kept after it is submitted again. */
  lastReturn?: Note;
  /** Why the desk rejected it (stage "rejected"). */
  rejection?: Note;
  /** The writer's text as last submitted: the editors' changes are shown against it ("Show changes").
   *  Absent on articles submitted before 2026-12-23. */
  submitted?: { title: string; summary: string; body: string; at: string; by: string };
  /** Who marked it as checked: that person does not approve it too (a second person does; an Admin may, recorded). */
  checkedBy?: { id: string; name: string; at: string } | null;
  /** Thrown away by its writer before it was ever with the editors. Hidden, not deleted. */
  deletedAt?: string;
  /** Taken off the websites by hand; stays off until put back. */
  heldBack?: boolean;
  /** Where the distributor published it (web, app). Set to [] at approval; absent on articles approved before the
      distributor role (2026-12-22), which went out on approval: those count as published where they were chosen. */
  distributed?: Channel[];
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

export type ArticleRow = Omit<Article, "body" | "notes" | "history" | "submitted">;

/** The desk: every editor, and the admin. */
const DESK: Role[] = ["editor", "owner"];
/** Who publishes approved articles to the websites and the app, and releases print issues. */
export const PUBLISHERS: Role[] = ["distributor", "owner"];
/** Where an approved article is published online: what the distributor chose, or (approved before the distributor
    role existed) what the desk chose at approval. */
export const publishedTo = (a: Pick<Article, "distributed" | "channels">): Channel[] => (a.distributed ?? a.channels).filter((c) => c !== "print");
/** The day it goes online: its own online date when it is also printed, otherwise its publication date. */
export const onlineDate = (a: Pick<Article, "channels" | "planned" | "webDate">) => (a.channels.includes("print") && a.webDate) || a.planned;
/** On at least one paper's website, or set to appear there: "published" to a site that is not connected is not online. */
export const isOnline = (a: Pick<Article, "releases">) => Object.values(a.releases ?? {}).some((r) => r?.state === "published" || r?.state === "scheduled");
const LEAD = DESK;
type Me = Pick<Person, "id" | "role">;

const RULES: Record<Move, { from: Stage[]; to: Stage; roles: Role[] }> = {
  submit: { from: ["draft", "returned"], to: "submitted", roles: ["writer", "editor", "owner"] },
  // Until an editor picks it up, the writer may take it back to change it.
  withdraw: { from: ["submitted"], to: "draft", roles: ["writer", "editor", "owner"] },
  select: { from: ["submitted"], to: "selected", roles: LEAD },
  return: { from: ["submitted", "selected", "checked"], to: "returned", roles: DESK },
  check: { from: ["selected"], to: "checked", roles: DESK },
  approve: { from: ["checked"], to: "approved", roles: LEAD },
  // Turned down for good (with a reason for the writer); an editor may take it back to the desk if it was a mistake.
  reject: { from: ["submitted", "selected", "checked"], to: "rejected", roles: DESK },
  restore: { from: ["rejected"], to: "submitted", roles: DESK },
  reopen: { from: ["approved"], to: "selected", roles: ["owner"] },
};

export const target = (m: Move) => RULES[m].to;

/** Moves this person may make now. What the article still lacks is `missing`. */
export function movesFor(me: Me, a: Pick<Article, "stage" | "authorId"> & Partial<Pick<Article, "checkedBy">>): Move[] {
  return MOVES.filter((m) => {
    const r = RULES[m];
    if (!r.from.includes(a.stage) || !r.roles.includes(me.role)) return false;
    if (m === "submit" || m === "withdraw") return a.authorId === me.id;
    // Nobody checks, approves or rejects their own article, except an Admin, who may check and approve it (recorded).
    if (m === "check" || m === "approve" || m === "reject") {
      if (a.authorId === me.id && (m === "reject" || !mayCheckOwn(me))) return false;
      // Four eyes: whoever checked it leaves the approval to someone else. An Admin may still approve (recorded).
      if (m === "approve" && checkedByMe(me, a) && me.role !== "owner") return false;
    }
    return true;
  });
}

/** An Admin may check and approve what they wrote themselves (decided 2026-12-23); the history names it. */
export const mayCheckOwn = (me: Pick<Person, "role">) => me.role === "owner";

/** True when this person marked the article as checked. */
export const checkedByMe = (me: Me, a: Partial<Pick<Article, "checkedBy">>) => !!a.checkedBy && a.checkedBy.id === me.id;

/** Length targets for print, in words. A full 11 × 15 in page holds about 1,000 to 1,500 words of text. Set per paper
    here when a paper wants different ones; the shortest maximum of the article's papers applies. */
export const PRINT_WORDS = { min: 150, max: 1200 };
/** Above this, an article cannot be approved for print until it is shortened (or printed elsewhere: web only). */
export const PRINT_HARD_MAX = 3000;
export const PRINT_WORDS_BY_PAPER: Partial<Record<PaperId, { min: number; max: number }>> = {};
export const wordTarget = (papers: PaperId[]) => {
  const t = papers.map((p) => PRINT_WORDS_BY_PAPER[p] ?? PRINT_WORDS);
  return t.length ? { min: Math.max(...t.map((x) => x.min)), max: Math.min(...t.map((x) => x.max)) } : PRINT_WORDS;
};
/** How many paragraphs (40 characters or more) or sentences (30 or more) appear more than once: pasted twice by
    mistake. Sentences count only from their third time, since a quote may be repeated on purpose. */
export function repeats(body: string): number {
  const norm = (x: string) => x.toLocaleLowerCase().replace(/\s+/g, " ").trim();
  const seen = new Map<string, number>();
  let n = 0;
  for (const p of body.split(/\n\s*\n|\n/).map(norm).filter((x) => x.length >= 40)) {
    const k = (seen.get("p" + p) ?? 0) + 1;
    seen.set("p" + p, k);
    if (k === 2) n++;
  }
  for (const s of body.split(/(?<=[.!?…])\s+/).map(norm).filter((x) => x.length >= 30)) {
    const k = (seen.get("s" + s) ?? 0) + 1;
    seen.set("s" + s, k);
    if (k === 3) n++;
  }
  return n;
}

/** Warnings, never blocking: too long or too short for print, no photo, the same text more than once. */
export function lengthNotes(a: Pick<Article, "words" | "papers" | "media"> & { body?: string }): ("long" | "short" | "noPhoto" | "repeated")[] {
  const t = wordTarget(a.papers), out: ("long" | "short" | "noPhoto" | "repeated")[] = [];
  if (a.words > t.max) out.push("long");
  else if (a.words > 0 && a.words < t.min) out.push("short");
  if (!a.media.length) out.push("noPhoto");
  if (a.body && repeats(a.body)) out.push("repeated");
  return out;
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
  if (m === "approve" && a.channels.includes("print") && a.words > PRINT_HARD_MAX) return "tooLong";
  return null;
}

export function canEdit(me: Me, a: Pick<Article, "stage" | "authorId">): boolean {
  if (a.stage === "approved" || a.stage === "rejected") return false;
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
export const canRelease = (me: Me) => PUBLISHERS.includes(me.role);
/** Taking an article off the websites is an emergency stop: the desk may too. */
export const canTakeOffline = (me: Me) => [...LEAD, "distributor"].includes(me.role);

export const canManageStaff = (me: Me) => me.role === "owner";

/** Roles this person may give: only the admin manages the team. */
export const rolesToGive = (me: Me): Role[] => (me.role === "owner" ? [...ROLES] : []);

/** Whether this person may change someone's role, access or password. Never their own here (see /account). */
export const canManagePerson = (me: Me, p: Pick<Person, "id" | "role">) => p.id !== me.id && rolesToGive(me).includes(p.role);

/** Forward moves: what the desk does to move an article on (not sending it back). */
export const FORWARD: Move[] = ["select", "check", "approve"];

// The Hub's parts, and who may open each. Checked for every request (src/proxy.ts) and
// again by the newsroom's own functions.
export const AREAS = {
  newsroom: ["writer", "editor", "owner"],
  /** Advertisers, campaigns, placing ads, reports, outbox. */
  ads: ["sales", "owner"],
  /** The dashboard at "/": readers, downloads, ad revenue. */
  dashboard: ["sales", "owner"],
  /** The static scripts shared by the figures page and the page editor (/print/<id>/pages). */
  board: ["sales", "owner", "editor", "designer", "distributor"],
  /** Print issues and print ads: editors plan and lay out, designers lay out, ad sales book, the distributor releases
      issues to the printer, the admin does all. */
  print: ["editor", "sales", "owner", "designer", "distributor"],
  /** Publishing: approved articles to the websites and the app; print issues to the printer. */
  publish: ["distributor", "owner"],
} as const satisfies Record<string, readonly Role[]>;
export type Area = keyof typeof AREAS;

export const canUse = (me: Pick<Person, "role">, area: Area) => (AREAS[area] as readonly Role[]).includes(me.role);

/** Where someone lands after signing in, or when they open a part that is not theirs. */
// Everyone starts on Home: what is waiting for them, whatever their role.
export const homeFor = (me: Pick<Person, "role">) => (me ? "/home" : "/signin");
export const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
