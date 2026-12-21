import "server-only";
import crypto from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { usesEmulator } from "./db";
import { addDays, todayIso } from "@/lib/data";
import { countWords, type Stage } from "@/lib/newsroom";

// INVENTED people and articles, for the local emulator only. A real project starts empty.
export const TEST_PASSWORD = "journal-test";

const PEOPLE = [
  ["writer", "Claire Martel (test)", "writer"],
  ["writer2", "Hugo Lavoie (test)", "writer"],
  ["subeditor", "Nadia Roy (test)", "editor"],
  ["editor", "Paul Gagnon (test)", "editor"],
  ["chief", "Irène Dubois (test)", "owner"],
  ["owner", "Propriétaire (test)", "owner"],
  ["sales", "Marc Ventes (test)", "sales"],
  ["layout", "Léa Mise-en-page (test)", "editor"],
  ["designer", "Sami Graphiste (test)", "designer"],
  ["distributor", "Inès Diffusion (test)", "distributor"],
] as const;

const testPerson = ([id, name, role]: (typeof PEOPLE)[number]) => {
  const salt = crypto.randomBytes(16).toString("hex");
  return { name, email: `${id}@test.example`, role, active: true, salt, hash: crypto.scryptSync(TEST_PASSWORD, salt, 64).toString("hex") };
};

const TEXT =
  "Ceci est un article inventé pour tester la salle de rédaction.\n\nLe texte ne décrit aucun événement réel. Il sert à vérifier la relecture, les faits et l'approbation.\n\n« Une citation inventée », dit une personne inventée.";

const ARTICLES: [string, string, string, string[], Stage][] = [
  ["Un marché d'hiver s'installe au centre-ville", "writer", "Société", ["metropolitain"], "submitted"],
  ["La bibliothèque prolonge ses heures", "writer2", "Culture", ["regional", "bonjour"], "submitted"],
  ["Le club de hockey vise les séries", "writer", "Sports & Loisirs", ["laction"], "selected"],
  ["Une nouvelle clinique ouvre ses portes", "writer2", "Santé", ["rempart"], "checked"],
  ["Les élèves présentent leurs inventions", "writer", "Éducation", ["metropolitain", "bonjour"], "approved"],
  ["Portrait d'une boulangère matinale", "writer", "Affaires", ["regional"], "draft"],
];

const g = globalThis as unknown as { __newsroomSeed?: Promise<void> };

export function seedNewsroom(fs: Firestore): Promise<void> {
  if (!usesEmulator()) return Promise.resolve();
  g.__newsroomSeed ??= run(fs).catch((e) => {
    g.__newsroomSeed = undefined;
    throw e;
  });
  return g.__newsroomSeed;
}

async function run(fs: Firestore) {
  const flag = fs.collection("meta").doc("newsroom_setup");
  if ((await flag.get()).exists) {
    // Test people added after the first setup (ad sales 2026-12-18; designer and distributor 2026-12-22).
    for (const p of PEOPLE) {
      const ref = fs.collection("staff").doc(p[0]);
      if (!(await ref.get()).exists) await ref.set(testPerson(p));
    }
    return;
  }
  const w = fs.batch();
  for (const p of PEOPLE) w.set(fs.collection("staff").doc(p[0]), testPerson(p));
  const at = new Date().toISOString();
  ARTICLES.forEach(([title, authorId, category, papers, stage], i) => {
    const planned = ["selected", "checked", "approved"].includes(stage) ? addDays(todayIso(), i + 1) : "";
    const done = stage === "checked" || stage === "approved";
    w.set(fs.collection("articles").doc(`test-${i + 1}`), {
      rev: 1, stage, authorId, authorName: PEOPLE.find((p) => p[0] === authorId)![1], title, summary: "Article inventé pour l'essai.", body: TEXT, words: countWords(TEXT),
      category, papers, media: [], channels: stage === "approved" ? ["print", "web", "app"] : [], planned, proofread: done, factChecked: done, notes: [],
      history: [{ by: "Test", at, move: "create" }, ...(stage === "approved" ? [{ by: "Test", at, move: "submit" }, { by: "Paul Gagnon (test)", at, move: "approve" }] : [])], updatedAt: at,
    });
  });
  w.set(flag, { value: { at, sample: true } });
  await w.commit();
}
