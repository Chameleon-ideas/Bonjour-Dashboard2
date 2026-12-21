import type { Lang } from "./i18n";

const fr = {
  issues: "Éditions imprimées", newIssue: "Nouvelle édition", paper: "Journal", date: "Date de parution", pages: "Pages", create: "Créer",
  noIssues: "Aucune édition planifiée. Créez la prochaine édition d'un journal pour commencer.", upcoming: "À venir", past: "Passées",
  adDeadline: "Date limite des annonces", printerDeadline: "Envoi à l'imprimeur", notes: "Notes pour l'équipe", save: "Enregistrer", saved: "Enregistré",
  allIssues: "Toutes les éditions", articles: "Articles", ads: "Annonces", ready: "Prêt", atDesk: "À la rédaction",
  articlesHint: "Articles approuvés pour l'imprimé, et ceux encore à la rédaction, prévus pendant la semaine qui finit à cette date.",
  noArticles: "Aucun article prévu pour cette semaine.", words: "mots", photos: "photos", untitled: "Sans titre",
  adsHint: "Annonces réservées pour cette date.", noAds: "Aucune annonce réservée pour cette date.", colour: "Couleur", bw: "Noir et blanc",
  fileOk: "Fichier reçu", fileMissing: "Fichier manquant", download: "Télécharger",
  space: "Espace", spaceHint: "Estimation : texte, titres et photos sur une colonne, annonces au format de la grille tarifaire. La mise en page réelle vient à l'étape suivante.",
  full: (p: number) => `${p} % rempli`, usedAds: "Annonces", usedReady: "Articles prêts", usedDesk: "Articles à la rédaction", free: "Libre",
  over: "Trop de contenu pour ce nombre de pages : ajoutez des pages ou reportez un article.", short: "Il reste de la place : un article de plus, ou une annonce maison.",
  colourAds: (n: number) => `${n} annonce(s) en couleur`, missingFiles: (n: number) => `${n} fichier(s) d'annonce manquant(s)`,
  deadlines: "Dates", prototype: "Prototype de mise en page (données fictives)", openPages: "Mettre en page →", openPagesHint: "Les pages de cette édition, plein écran : mise en page automatique à partir des gabarits, puis l'éditeur de pages.",
  printAds: "Annonces imprimées", book: "Réserver une annonce", advertiser: "Annonceur", dates: "Dates de parution", datesHint: "Choisissez les éditions planifiées, ou ajoutez une date.",
  addDate: "Ajouter", size: "Format", price: "Prix (CAD, avant taxes)", cancelAd: "Annuler la réservation", cancelSure: "Annuler cette réservation ? Elle ne sera plus dans les éditions.",
  uploadFile: "Envoyer le fichier", replaceFile: "Remplacer le fichier", fileHint: "PDF, JPEG, PNG ou TIFF, 4 Mo au plus pour l'instant.", noPrintAds: "Aucune annonce imprimée réservée.",
  issuesFor: (n: number) => `${n} parution(s)`, edit: "Modifier", close: "Fermer", all: "Tous",
  errors: {
    paper: "Choisissez un journal.", date: "Choisissez une date valide.", pages: "Choisissez un nombre de pages.", issueExists: "Cette édition existe déjà.",
    deadline: "La date limite doit être avant la parution.", advertiser: "Indiquez l'annonceur.", dates: "Choisissez au moins une date de parution.",
    size: "Choisissez un format.", price: "Le prix n'est pas valide.", fileType: "Envoyez un PDF, JPEG, PNG ou TIFF.", adFileSize: "Fichier trop lourd : 4 Mo au plus pour l'instant.",
    file: "Choisissez un fichier.", conflict: "Quelqu'un d'autre a modifié ceci. Rechargez la page.", forbidden: "Vous n'avez pas accès à cette action.",
    notFound: "Introuvable.", network: "Le Hub ne répond pas. Vérifiez la connexion.", server: "Une erreur est survenue. Réessayez.",
  } as Record<string, string>,
};

const en: typeof fr = {
  issues: "Print issues", newIssue: "New issue", paper: "Paper", date: "Publication date", pages: "Pages", create: "Create",
  noIssues: "No issue planned. Create a paper's next issue to start.", upcoming: "Upcoming", past: "Past",
  adDeadline: "Ad deadline", printerDeadline: "To the printer", notes: "Notes for the team", save: "Save", saved: "Saved",
  allIssues: "All issues", articles: "Articles", ads: "Ads", ready: "Ready", atDesk: "At the desk",
  articlesHint: "Articles approved for print, and those still at the desk, planned during the week ending on this date.",
  noArticles: "No article planned for this week.", words: "words", photos: "photos", untitled: "Untitled",
  adsHint: "Ads booked for this date.", noAds: "No ad booked for this date.", colour: "Colour", bw: "Black and white",
  fileOk: "File received", fileMissing: "File missing", download: "Download",
  space: "Space", spaceHint: "Estimate: text, headlines and photos on one column, ads at their rate-card size. The real layout comes in the next step.",
  full: (p: number) => `${p}% full`, usedAds: "Ads", usedReady: "Ready articles", usedDesk: "Articles at the desk", free: "Free",
  over: "Too much for this many pages: add pages or move an article to a later issue.", short: "Room left: one more article, or a house ad.",
  colourAds: (n: number) => `${n} colour ad(s)`, missingFiles: (n: number) => `${n} ad file(s) missing`,
  deadlines: "Dates", prototype: "Layout prototype (sample data)", openPages: "Lay out pages →", openPagesHint: "This issue's pages, full screen: drafted from the templates, then the page editor.",
  printAds: "Print ads", book: "Book a print ad", advertiser: "Advertiser", dates: "Issue dates", datesHint: "Pick planned issues, or add a date.",
  addDate: "Add", size: "Size", price: "Price (CAD, before tax)", cancelAd: "Cancel booking", cancelSure: "Cancel this booking? It leaves the issues.",
  uploadFile: "Upload file", replaceFile: "Replace file", fileHint: "PDF, JPEG, PNG or TIFF, up to 4 MB for now.", noPrintAds: "No print ad booked.",
  issuesFor: (n: number) => `${n} issue(s)`, edit: "Edit", close: "Close", all: "All",
  errors: {
    paper: "Choose a paper.", date: "Choose a valid date.", pages: "Choose a number of pages.", issueExists: "This issue already exists.",
    deadline: "The deadline must be before publication.", advertiser: "Enter the advertiser.", dates: "Choose at least one issue date.",
    size: "Choose a size.", price: "The price is not valid.", fileType: "Upload a PDF, JPEG, PNG or TIFF.", adFileSize: "File too large: up to 4 MB for now.",
    file: "Choose a file.", conflict: "Someone else changed this. Reload the page.", forbidden: "You can't do this.",
    notFound: "Not found.", network: "The Hub is not answering. Check the connection.", server: "Something went wrong. Try again.",
  },
};

export const PRINT_TEXT: Record<Lang, typeof fr> = { fr, en };
