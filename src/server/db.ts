import "server-only";
import { cert, getApps, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { seed } from "./seed";

// Storage: Firestore for records, Firebase Storage for ad images and outbox emails.
// Nothing else imports firebase-admin's setup directly.
//
// Which project:
//   - HUB_FIREBASE_SERVICE_ACCOUNT (service-account JSON) + HUB_FIREBASE_BUCKET → that project.
//   - otherwise, in development or with HUB_FIREBASE_EMULATOR=1 → the local emulator
//     (`npm run emulator`). Its "demo-" project id can never reach a real project.
//   - otherwise → an error. The Hub never guesses a project.
//
// Collections:
//   slots/{id}  advertisers/{id}  campaigns/{id}
//   stats/{campaign}_{surface}_{YYYY-MM}   one doc per month, with a `days` map
//   staff/{id}  staffSessions/{hash}  articles/{id}   the newsroom
//   wpPublish/{campaign}_{site}  emailLog/{key}  reportLinks/{token}  meta/{key}
//
// Deleting in the Hub marks a record `deletedAt` and hides it; nothing is erased.

/** The reader app's live project (push tokens, narration). The Hub must never use it. */
const APP_PROJECT = "alto-media-9ba4f";
const EMULATOR_PROJECT = "demo-altomedia-hub";

interface Config {
  projectId: string;
  bucket: string;
  account?: ServiceAccount;
}

/**
 * The key file's text, as pasted. Multi-line JSON can be damaged by a host's settings screen, so the
 * key may also be given as one line of base64 (`base64 -i key.json`). Stray quotes and spaces around it are ignored.
 */
export function serviceAccountText(raw: string): string {
  const v = raw.trim().replace(/^(['"])([\s\S]*)\1$/, "$2").trim();
  return v.startsWith("{") ? v : Buffer.from(v.replace(/\s+/g, ""), "base64").toString("utf8");
}

export const usesEmulator = () =>
  !process.env.HUB_FIREBASE_SERVICE_ACCOUNT && (process.env.NODE_ENV === "development" || process.env.HUB_FIREBASE_EMULATOR === "1");

function config(): Config {
  if (usesEmulator()) {
    process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
    process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= "127.0.0.1:9199";
    return { projectId: EMULATOR_PROJECT, bucket: `${EMULATOR_PROJECT}.appspot.com` };
  }
  const raw = process.env.HUB_FIREBASE_SERVICE_ACCOUNT;
  const bucket = process.env.HUB_FIREBASE_BUCKET;
  if (!raw || !bucket) throw new Error("Firebase is not configured: set HUB_FIREBASE_SERVICE_ACCOUNT and HUB_FIREBASE_BUCKET");
  let json: { project_id?: string; client_email?: string; private_key?: string };
  try {
    json = JSON.parse(serviceAccountText(raw));
  } catch {
    throw new Error("HUB_FIREBASE_SERVICE_ACCOUNT is not valid JSON (nor base64 of it)");
  }
  if (!json.project_id) throw new Error("HUB_FIREBASE_SERVICE_ACCOUNT has no project_id");
  if (json.project_id === APP_PROJECT || bucket.startsWith(APP_PROJECT)) {
    throw new Error("The Hub must not use the reader app's Firebase project. Create a separate one.");
  }
  return {
    projectId: json.project_id,
    bucket,
    account: { projectId: json.project_id, clientEmail: json.client_email, privateKey: json.private_key },
  };
}

const g = globalThis as unknown as { __hubFirestore?: Firestore; __hubReady?: Promise<void> };

function connect(): Firestore {
  if (g.__hubFirestore) return g.__hubFirestore;
  const c = config();
  const app =
    getApps()[0] ?? initializeApp({ projectId: c.projectId, storageBucket: c.bucket, ...(c.account ? { credential: cert(c.account) } : {}) });
  const fs = getFirestore(app);
  fs.settings({ ignoreUndefinedProperties: true });
  g.__hubFirestore = fs;
  return fs;
}

/** The database, with its starting records in place. */
export async function db(): Promise<Firestore> {
  const fs = connect();
  // A real project starts with the ad slots only; invented advertisers stay in the emulator.
  g.__hubReady ??= seed(fs, usesEmulator()).catch((e) => {
    g.__hubReady = undefined; // try again on the next request
    throw e;
  });
  await g.__hubReady;
  return fs;
}

/** Ids come from URLs: anything that is not a plain id cannot name a record. */
export const validId = (id: string) => /^[A-Za-z0-9_-]{1,120}$/.test(id);

export async function getMeta<T>(key: string): Promise<T | null> {
  const s = await (await db()).collection("meta").doc(key).get();
  return s.exists ? (s.get("value") as T) : null;
}

export async function setMeta(key: string, value: unknown) {
  await (await db()).collection("meta").doc(key).set({ value });
}

/** "YYYY-MM-DD HH:MM:SS" in UTC, the timestamp format the screens expect. */
export const stamp = () => new Date().toISOString().slice(0, 19).replace("T", " ");

// ---------- files ----------

export type Folder = "uploads" | "outbox" | "media" | "print";

const object = (folder: Folder, name: string) => {
  connect();
  return getStorage().bucket().file(`${folder}/${name}`);
};

export async function saveFile(folder: Folder, name: string, bytes: Buffer, contentType: string) {
  await object(folder, name).save(bytes, { contentType, resumable: false });
}

/** The file's bytes, or null if there is no such file. */
export async function readFile(folder: Folder, name: string): Promise<Buffer | null> {
  try {
    return (await object(folder, name).download())[0];
  } catch (e) {
    if ((e as { code?: number }).code === 404) return null;
    throw e;
  }
}
