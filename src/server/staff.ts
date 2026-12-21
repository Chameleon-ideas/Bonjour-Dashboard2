import "server-only";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { db, validId } from "./db";
import { InputError } from "./repo";
import { seedNewsroom } from "./newsroomSeed";
import { canManagePerson, canManageStaff, canUse, roleOf, rolesToGive, ROLES, type Area, type Person, type Role } from "@/lib/newsroom";

// Staff accounts: one sign-in for the whole Hub, the role decides what each person may open.
//   staff/{id}              name, email, role, active, salt + hash (never sent to a browser)
//   staffSessions/{sha256}  one sign-in; the browser holds the only copy of the token
// Accounts are switched off, not deleted.

export const COOKIE = "hub_staff";
const HOURS = 12;
const MAX_TRIES = 8;
const LOCK_MS = 15 * 60 * 1000;

const scrypt = promisify(crypto.scrypt) as (p: string, s: string, n: number) => Promise<Buffer>;
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, hash: (await scrypt(password, salt, 64)).toString("hex") };
}

const people = async () => {
  const fs = await db();
  await seedNewsroom(fs);
  return fs.collection("staff");
};

const toPerson = (id: string, d: FirebaseFirestore.DocumentData): Person => ({ id, name: d.name, email: d.email, role: roleOf(d.role), active: d.active });

export async function login(email: unknown, password: unknown) {
  const key = String(email ?? "").trim().toLowerCase();
  const given = String(password ?? "").slice(0, 200);
  const found = (await (await people()).where("email", "==", key).limit(1).get()).docs[0];
  const d = found?.data();
  // The same work for an unknown address, so timing does not reveal who has an account.
  const hash = await scrypt(given, d?.salt ?? "none", 64);
  if (d?.lockedUntil > Date.now()) throw new InputError("locked");
  if (!d || !d.active || !crypto.timingSafeEqual(hash, Buffer.from(d.hash, "hex"))) {
    if (d) {
      const tries = (d.tries ?? 0) + 1;
      await found.ref.update(tries >= MAX_TRIES ? { tries: 0, lockedUntil: Date.now() + LOCK_MS } : { tries });
    }
    throw new InputError("login");
  }
  await found.ref.update({ tries: 0, lockedUntil: 0 });

  const token = crypto.randomBytes(32).toString("base64url");
  await (await db()).collection("staffSessions").doc(sha(token)).create({ staffId: found.id, created: Date.now(), expires: Date.now() + HOURS * 3600_000 });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: HOURS * 3600,
  });
  return toPerson(found.id, d);
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await db()).collection("staffSessions").doc(sha(token)).set({ expires: 0 }, { merge: true });
  jar.delete(COOKIE);
}

/** Who holds this sign-in token, or null. Read every time, so switching someone off works at once. */
export async function staffForToken(token: string | undefined): Promise<Person | null> {
  if (!token) return null;
  const s = await (await db()).collection("staffSessions").doc(sha(token)).get();
  if (!s.exists || s.get("expires") < Date.now()) return null;
  const p = await (await people()).doc(s.get("staffId")).get();
  if (!p.exists || !p.get("active")) return null;
  // A sign-in from before the password last changed no longer counts.
  if ((s.get("created") ?? 0) < (p.get("since") ?? 0)) return null;
  return toPerson(p.id, p.data()!);
}

/** The signed-in person, or null. */
export async function currentStaff(): Promise<Person | null> {
  return staffForToken((await cookies()).get(COOKIE)?.value);
}

export async function requireStaff(): Promise<Person> {
  const me = await currentStaff();
  if (!me) throw new InputError("signIn");
  return me;
}

/** The signed-in person, if their role may use this part of the Hub. */
export async function requireArea(area: Area): Promise<Person> {
  const me = await requireStaff();
  if (!canUse(me, area)) throw new InputError("forbidden");
  return me;
}

/** Anyone may change their own password; the current one is asked again. */
export async function changeOwnPassword(i: Record<string, unknown>) {
  const me = await requireStaff();
  const ref = (await people()).doc(me.id);
  const d = (await ref.get()).data()!;
  const given = await scrypt(String(i.current ?? "").slice(0, 200), d.salt, 64);
  if (!crypto.timingSafeEqual(given, Buffer.from(d.hash, "hex"))) throw new InputError("currentPassword");
  const since = Date.now();
  await ref.update({ ...(await hashPassword(checkPassword(i.password))), since });
  // Signs out everywhere else; this browser stays signed in.
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) await (await db()).collection("staffSessions").doc(sha(token)).update({ created: since });
}

async function requireManager() {
  const me = await requireStaff();
  if (!canManageStaff(me)) throw new InputError("forbidden");
  return me;
}

export async function listStaff(): Promise<Person[]> {
  await requireManager();
  return (await (await people()).get()).docs.map((d) => toPerson(d.id, d.data())).sort((a, b) => ROLES.indexOf(b.role) - ROLES.indexOf(a.role) || a.name.localeCompare(b.name, "fr"));
}

const checkRole = (v: unknown): Role => {
  if (!ROLES.includes(v as Role)) throw new InputError("role");
  return v as Role;
};
const checkPassword = (v: unknown) => {
  const p = String(v ?? "");
  if (p.length < 10 || p.length > 200) throw new InputError("password");
  return p;
};

export async function createStaff(i: Record<string, unknown>) {
  const me = await requireManager();
  const name = String(i.name ?? "").trim().slice(0, 80);
  const email = String(i.email ?? "").trim().toLowerCase().slice(0, 160);
  if (!name) throw new InputError("name");
  if (!EMAIL.test(email)) throw new InputError("email");
  const role = checkRole(i.role);
  if (!rolesToGive(me).includes(role)) throw new InputError("forbidden");
  const secret = await hashPassword(checkPassword(i.password));
  // The address is the document's id, so two people can never share one.
  const ref = (await people()).doc(`p-${sha(email).slice(0, 20)}`);
  try {
    await ref.create({ name, email, role, active: true, ...secret });
  } catch (e) {
    if ((e as { code?: number }).code === 6) throw new InputError("emailTaken");
    throw e;
  }
  return ref.id;
}

export async function updateStaff(id: string, i: Record<string, unknown>) {
  const me = await requireManager();
  // Nobody can lock themselves out, or lower their own role by mistake.
  if (id === me.id && (i.role !== undefined || i.active !== undefined)) throw new InputError("self");
  const ref = (await people()).doc(validId(id) ? id : "-");
  const found = await ref.get();
  if (!found.exists) throw new InputError("notFound");
  // The chief editor manages the newsroom's people, not the owner or ad sales.
  if (!canManagePerson(me, { id, role: roleOf(found.get("role")) })) throw new InputError("forbidden");
  const role = i.role !== undefined ? checkRole(i.role) : undefined;
  if (role && !rolesToGive(me).includes(role)) throw new InputError("forbidden");
  await ref.update({
    ...(role ? { role } : {}),
    ...(i.active !== undefined ? { active: i.active === true } : {}),
    // A new password from a manager also signs the person out everywhere.
    ...(i.password !== undefined ? { ...(await hashPassword(checkPassword(i.password))), tries: 0, lockedUntil: 0, since: Date.now() } : {}),
  });
}
