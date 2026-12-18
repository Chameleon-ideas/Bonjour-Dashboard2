// Creates the first account on a new Hub database. Run once, when the Hub goes live.
// Make the first account the OWNER: only the owner can add ad sales people and other owners.
// After that, people are added from the newsroom's Team page.
//
//   node scripts/create-first-chief.mjs --key <service-account.json> --role owner --name "Full name" --email person@example.com
//   node scripts/create-first-chief.mjs --emulator --role owner --name "..." --email ...      (local test)
// --role is owner or chief (default chief, as before).
//
// It prints a temporary password once; the person changes it at /account after signing in.
// It refuses if the database already has an active chief editor or owner, and it never
// touches the reader app's project.

import crypto from "node:crypto";
import fs from "node:fs";
import { promisify } from "node:util";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const APP_PROJECT = "alto-media-9ba4f";
const args = Object.fromEntries(
  process.argv.slice(2).reduce((out, a, i, all) => (a.startsWith("--") ? [...out, [a.slice(2), all[i + 1]?.startsWith("--") || all[i + 1] === undefined ? true : all[i + 1]]] : out), []),
);
const fail = (m) => {
  console.error(m);
  process.exit(1);
};

const name = String(args.name ?? "").trim();
const email = String(args.email ?? "").trim().toLowerCase();
if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Give --name "Full name" and --email person@example.com');
const role = args.role === undefined ? "chief" : String(args.role);
if (!["owner", "chief"].includes(role)) fail("--role must be owner or chief.");

let app;
if (args.emulator === true) {
  process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
  app = initializeApp({ projectId: "demo-altomedia-hub" });
} else {
  if (typeof args.key !== "string") fail("Give --key <service-account.json> (or --emulator for a local test).");
  const json = JSON.parse(fs.readFileSync(args.key, "utf8"));
  if (json.project_id === APP_PROJECT) fail("That key is for the reader app's project. The Hub must never use it.");
  app = initializeApp({ projectId: json.project_id, credential: cert(json) });
}
const db = getFirestore(app);
const project = app.options.projectId;

const staff = db.collection("staff");
const leads = await staff.where("role", "in", ["chief", "owner"]).where("active", "==", true).limit(1).get();
if (!leads.empty) fail(`${project} already has an active chief editor or owner. Add people from the Team page instead.`);

const password = crypto.randomBytes(12).toString("base64url");
const salt = crypto.randomBytes(16).toString("hex");
const hash = (await promisify(crypto.scrypt)(password, salt, 64)).toString("hex");
// Same id as the Hub gives (src/server/staff.ts), so an address can only have one account.
const id = `p-${crypto.createHash("sha256").update(email).digest("hex").slice(0, 20)}`;
try {
  await staff.doc(id).create({ name, email, role, active: true, salt, hash });
} catch (e) {
  if (e.code === 6) fail(`${email} already has an account in ${project}.`);
  throw e;
}

console.log(`Created ${role === "owner" ? "owner" : "chief editor"} ${name} <${email}> in ${project}.`);
console.log(`Temporary password (shown once, give it to them privately): ${password}`);
console.log("They sign in at /signin, then change it at /account.");
process.exit(0);
