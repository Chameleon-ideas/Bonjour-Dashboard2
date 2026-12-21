// The print package of an issue, built in the browser: what the layout team places in InDesign.
//   LISEZ-MOI.txt              how to use it (French, then English)
//   edition.txt                the issue: paper, date, pages, deadlines, what is missing
//   plan-des-pages.csv         page plan (from the Hub's page plan when saved), opens in Excel
//   articles/01 - p3 - titre/  article.txt (everything), texte.txt (body to place), legendes.txt, photo-1.jpg…
//   publicites/                each booked ad's file, named page - advertiser - size; liste.csv
import { zip, type ZipEntry } from "./zip";

export type PackageData = {
  issue: { id: string; paper: string; paperName: string; date: string; pages: number; adDeadline: string; printerDeadline: string; notes: string };
  articles: { id: string; title: string; summary: string; body: string; author: string; category: string; words: number; pages: number[]; photos: { file: string; caption: string; credit: string }[] }[];
  atDesk: { title: string; author: string }[];
  ads: { id: string; advertiser: string; size: string; colour: boolean; file: { name: string; type: string } | null; pages: number[] }[];
  planned: boolean;
};

const BOM = "\uFEFF";
const enc = new TextEncoder();
const txt = (s: string) => enc.encode(BOM + s.replace(/\r?\n/g, "\r\n"));
/** A file or folder name that opens everywhere: plain letters (é → e), no characters Mac or Windows refuse. */
const safe = (s: string, max = 60) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[œŒæÆ]/g, (c) => ({ œ: "oe", Œ: "OE", æ: "ae", Æ: "AE" })[c] ?? c)
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim() || "sans titre";
const two = (n: number) => String(n).padStart(2, "0");
const pagesOf = (p: number[]) => (p.length ? "p" + [...p].sort((a, b) => a - b).join("-") : "a placer");
const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
const csv = (rows: (string | number)[][]) => rows.map((r) => r.map(csvCell).join(";")).join("\n");
/** Paragraphs one per line, as InDesign places them: blank lines between paragraphs are dropped. */
const paragraphs = (s: string) =>
  s
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n");
const frDay = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("fr-CA", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

export async function buildPackage(d: PackageData, onProgress: (done: number, total: number) => void) {
  const root = `${d.issue.paper}-${d.issue.date}`;
  const files: ZipEntry[] = [];
  const missing: string[] = [];
  const add = (name: string, data: Uint8Array) => files.push({ name: `${root}/${name}`, data });

  // Files to fetch, one by one (each one is small enough for the host)
  const jobs: { name: string; url: string; label: string }[] = [];
  const byPage = (a: { pages: number[] }, b: { pages: number[] }) => (a.pages[0] ?? 999) - (b.pages[0] ?? 999);
  const arts = [...d.articles].sort(byPage);
  arts.forEach((a, i) => {
    const dir = `articles/${two(i + 1)} - ${pagesOf(a.pages)} - ${safe(a.title, 50)}`;
    const caps = a.photos.map((p, k) => `photo-${k + 1} : ${p.caption || "(sans légende)"}${p.credit ? ` (Photo : ${p.credit})` : ""}`);
    add(
      `${dir}/article.txt`,
      txt(
        [
          "TITRE", a.title, "",
          "CHAPEAU", a.summary || "(aucun)", "",
          "PAR", a.author, "",
          "RUBRIQUE", a.category || "(aucune)", "",
          "PAGE PRÉVUE", a.pages.length ? a.pages.join(", ") : "pas encore placé", "",
          "LÉGENDES", caps.length ? caps.join("\n") : "(aucune photo)", "",
          `TEXTE (${a.words} mots)`, paragraphs(a.body),
        ].join("\n"),
      ),
    );
    add(`${dir}/texte.txt`, txt(paragraphs(a.body)));
    if (caps.length) add(`${dir}/legendes.txt`, txt(caps.join("\n")));
    a.photos.forEach((p, k) => {
      const ext = p.file.split(".").pop() || "jpg";
      jobs.push({ name: `${dir}/photo-${k + 1}.${ext}`, url: `/api/newsroom/media/${encodeURIComponent(p.file)}`, label: `Photo ${k + 1} de « ${a.title} »` });
    });
  });
  const ads = [...d.ads].sort(byPage);
  ads.forEach((a) => {
    if (!a.file) return void missing.push(`Publicité sans fichier : ${a.advertiser} (${a.size})`);
    jobs.push({ name: `publicites/${pagesOf(a.pages)} - ${safe(a.advertiser, 40)} - ${safe(a.size, 20)}.${a.file.type}`, url: `/api/print/ads/${encodeURIComponent(a.id)}/file`, label: `Fichier de ${a.advertiser}` });
  });

  let done = 0;
  onProgress(0, jobs.length);
  for (const j of jobs) {
    try {
      const r = await fetch(j.url, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      add(j.name, new Uint8Array(await r.arrayBuffer()));
    } catch {
      missing.push(`${j.label} : n'a pas pu être téléchargé`);
    }
    onProgress(++done, jobs.length);
  }

  // The page plan
  const rows: (string | number)[][] = [["Page", "Type", "Contenu", "Détail"]];
  for (const a of arts) rows.push([a.pages.join(", ") || "à placer", "Article", a.title, `${a.author} · ${a.words} mots · ${a.photos.length} photo(s)`]);
  for (const a of ads) rows.push([a.pages.join(", ") || "à placer", "Publicité", a.advertiser, `${a.size} · ${a.colour ? "couleur" : "noir et blanc"}${a.file ? "" : " · FICHIER MANQUANT"}`]);
  add("plan-des-pages.csv", txt(csv(rows)));
  add("publicites/liste.csv", txt(csv([["Page", "Annonceur", "Format", "Couleur", "Fichier"], ...ads.map((a) => [a.pages.join(", ") || "à placer", a.advertiser, a.size, a.colour ? "oui" : "non", a.file ? a.file.name : "MANQUANT"])])));

  const ed = d.issue;
  add(
    "edition.txt",
    txt(
      [
        `${ed.paperName} · ${frDay(ed.date)}`,
        `${ed.pages} pages · Annonces avant le ${frDay(ed.adDeadline)} · Chez l'imprimeur le ${frDay(ed.printerDeadline)}`,
        "",
        `Articles approuvés : ${arts.length}`,
        `Publicités réservées : ${ads.length}`,
        d.planned ? "Plan des pages : celui enregistré dans le Hub." : "Plan des pages : aucun enregistré dans le Hub ; tout est « à placer ».",
        ...(d.atDesk.length ? ["", "Encore à la rédaction (pas dans ce paquet) :", ...d.atDesk.map((a) => `- ${a.title} (${a.author})`)] : []),
        ...(missing.length ? ["", "MANQUANT :", ...missing.map((m) => `- ${m}`)] : ["", "Rien ne manque."]),
        ...(ed.notes ? ["", "Notes :", ed.notes] : []),
      ].join("\n"),
    ),
  );
  add(
    "LISEZ-MOI.txt",
    txt(
      [
        `Paquet d'impression · ${ed.paperName} · ${frDay(ed.date)}`,
        "",
        "Pour InDesign :",
        "1. Ouvrez la maquette du journal dans InDesign.",
        "2. Pour chaque article (dossier articles/) : Fichier > Importer texte.txt dans le bloc de texte ;",
        "   le titre, le chapeau et la signature sont dans article.txt, à copier.",
        "3. Importez les photos (photo-1.jpg…) ; leurs légendes et crédits sont dans legendes.txt.",
        "4. Importez les publicités du dossier publicites/ (le nom du fichier donne la page prévue).",
        "5. plan-des-pages.csv (s'ouvre dans Excel) dit ce qui va sur quelle page ; edition.txt dit ce qui manque.",
        "Les textes sont en UTF-8 : dans InDesign, cochez « Afficher les options d'importation » et choisissez Unicode UTF-8 si les accents s'affichent mal.",
        "",
        "For InDesign (English):",
        "1. Open the paper's layout in InDesign.",
        "2. For each article (articles/ folder): File > Place texte.txt into the text frame;",
        "   headline, standfirst and byline are in article.txt.",
        "3. Place the photos (photo-1.jpg…); captions and credits are in legendes.txt.",
        "4. Place the ads from publicites/ (the file name starts with the planned page).",
        "5. plan-des-pages.csv (opens in Excel) lists what goes on which page; edition.txt lists what is missing.",
        "Texts are UTF-8: in InDesign tick “Show Import Options” and choose Unicode UTF-8 if accents look wrong.",
      ].join("\n"),
    ),
  );

  return { blob: zip(files), name: `${root}-paquet-impression.zip`, missing, count: files.length };
}
