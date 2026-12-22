export type Lang = "fr" | "en";

const fr = {
  hub: "Auditoire et publicité",
  prototype: "Prototype · publie seulement vers les sites WordPress configurés (HUB_WP_SITES)",
  nav: { campaigns: "Campagnes", place: "Placer une annonce", reports: "Rapports", placements: "Emplacements", inventory: "Inventaire et annonces", advertisers: "Annonceurs", outbox: "Courriels", calendar: "Calendrier des réservations", slots: "Emplacements et formats", sent: "Courriels envoyés", menu: "Pages", dashboard: "Tableau de bord", groupSell: "Vendre et placer", groupShare: "Partager avec les annonceurs" },
  teamOnly: "Réservé à l'équipe. Les annonceurs reçoivent des rapports, jamais un accès.",
  scope: { all: "Tous les journaux + app", allPapers: "Tous les journaux", label: "Afficher" },
  status: { booked: "Réservée", live: "En cours", renewSoon: "À renouveler", ended: "Terminée" },
  common: {
    loading: "Chargement…", loadError: "Impossible de charger les données. Le serveur local est-il démarré ?", retry: "Réessayer",
    save: "Enregistrer", saving: "Enregistrement…", saved: "Enregistré", cancel: "Annuler", edit: "Modifier", delete: "Supprimer",
    confirmDelete: "Confirmer la suppression", add: "Ajouter", back: "Retour",
  },
  errors: {
    price: "Prix invalide.", name: "Le nom est obligatoire.", email: "Adresse courriel invalide.", dates: "Les dates ne sont pas valides.",
    surfaces: "Choisissez au moins un journal.", slots: "Choisissez un emplacement pour chaque type (site web, app).",
    appTag: "L'app accepte seulement des images (SOW §9).", category: "Catégorie inconnue.", articles: "50 articles au maximum.", sponsorNeedsTarget: "« Présenté par » demande au moins une catégorie ou un article.", targetWebOnly: "Les catégories et articles visent les sites web : choisissez au moins un journal.", noEmail: "Cet annonceur n'a pas de courriel de contact.", networkCode: "Le code réseau ne contient que des chiffres.", file: "Téléversez une image.", fileType: "Format d'image non pris en charge (PNG, JPG, GIF, WebP).",
    fileSize: "Image trop lourde (2 Mo maximum).", tag: "Collez une balise publicitaire.", size: "Format invalide (10 à 2000 px).",
    url: "Lien invalide (http ou https).", advertiser: "Annonceur introuvable.", hasCampaigns: "Impossible : cet annonceur a des campagnes.",
    slotInUse: "Impossible : des campagnes utilisent cet emplacement.", notFound: "Introuvable.", network: "Le serveur ne répond pas.",
    server: "Erreur du serveur.", creative: "Visuel invalide.", kind: "Type invalide.", month: "Mois invalide.", form: "Formulaire invalide.",
    unpublish: "Impossible de retirer l'annonce de WordPress. Réessayez ; la campagne n'a pas été supprimée.",
  } as Record<string, string>,
  overview: {
    title: "Toutes les campagnes, tous les journaux, un seul écran",
    figuresNote: "Les vues, clics et ventes de toutes les campagnes sont dans la page Chiffres, onglet Publicité.", figuresLink: "Ouvrir les chiffres",
    impressions: "Impressions", clicks: "Clics", ctr: "Taux de clics", live: "Campagnes en cours",
    vsPrev: "vs", networkAvg: "Moyenne du réseau", endThisMonth: "se terminent ce mois-ci",
    byWeek: "Impressions par semaine", websites: "Sites web", app: "App",
    table: { advertiser: "Annonceur", where: "Où", ends: "Fin", status: "Statut", campaign: "Campagne" },
    none: "Aucune campagne pour ce filtre.", showEnded: "Afficher les campagnes terminées",
    simulate: "Simuler du trafic (démo)", simulated: (n: string) => `${n} impressions ajoutées aujourd'hui.`,
    countsSample: "Aucun site relié : les chiffres sont des données d'exemple.",
    countsUpdated: (w: string) => `Chiffres des sites mis à jour : ${w}`,
    countsNever: "Chiffres des sites : jamais lus.",
    countsNow: "Mettre à jour maintenant", countsBusy: "Lecture des sites…",
  },
  place: {
    chooseImage: "Choisir une image", dropHint: "ou glissez-la ici · PNG, JPG, GIF, WebP · 2 Mo max",
    title: "Mettez une annonce en ligne vous-même, avec une vérification du format",
    advertiser: "Annonceur", name: "Nom de la campagne", creative: "Visuel", link: "Lien de destination",
    upload: "Téléverser une image", tag: "Coller une balise publicitaire",
    tagPlaceholder: "Collez la balise Google Campaign Manager ici",
    detected: "Format détecté :", width: "Largeur", height: "Hauteur",
    papers: "Journaux", slotLabel: "Emplacement", runs: "Diffusion", from: "Du", to: "au",
    fitOk: "Le visuel convient à cet emplacement.",
    fitBad: (slot: string) => `Cette annonce n'entre pas dans l'emplacement « ${slot} »`,
    fitBadBody: (cw: number, ch: number, sw: number, sh: number, pct: number) =>
      `Le visuel fait ${cw} × ${ch}, donc environ ${pct} % serait coupé dans un emplacement de ${sw} × ${sh}.`,
    suggested: "Suggestion :", moveTo: (slot: string) => `Déplacer vers « ${slot} »`, noSuggestion: "Aucun emplacement de ce format. Demandez un autre visuel à l'annonceur.",
    availability: "Disponibilités", booked: "Réservé", open: "Libre",
    appTagBlocked: "L'app n'accepte que des images. Une balise publicitaire dans l'app ferait entrer un réseau publicitaire, exclu par le contrat (SOW §9). L'app a été retirée de cette campagne.",
    appNeedsImage: "L'app accepte seulement des images téléversées.",
    conflict: "Partagé pendant ces dates (les annonces s'affichent à tour de rôle) :",
    save: "Réserver la campagne", saved: "Campagne réservée.", view: "Voir la campagne",
  },
  campaign: {
    title: "Campagne", creative: "Visuel", where: "Où", slots: "Emplacements", period: "Diffusion", link: "Lien de destination",
    price: "Prix total (CAD, avant taxes)", priceNote: "Facultatif. Visible par l'équipe seulement, jamais dans les rapports.",
    report: "Voir le rapport", deleteNote: "Retire la campagne et ses statistiques du Centre. Les données sont conservées.", totals: "Depuis le début",
    tagPreview: "Balise publicitaire (non affichée dans le prototype)",
    wp: "Publication WordPress", wpNone: "Aucun site WordPress connecté (HUB_WP_SITES). Rien n'est publié.",
    wpNever: "Pas encore publiée.", wpRepublish: "Publier de nouveau", wpPublishing: "Publication…",
    wpStates: { published: "Publiée", removed: "Retirée", skipped: "Non publiée", error: "Erreur" } as Record<string, string>,
    target: "Sur quelles pages", everywhere: "Partout (tous les articles et pages)", targetNote: "Sites web seulement pour l'instant. Sur ces pages, cette annonce prend la place des autres.",
    categories: "Catégories", articlesLabel: "Articles précis", noArticles: "Aucun article approuvé dans la salle de rédaction.", notLiveYet: "pas encore en ligne",
    sponsor: "Afficher « Présenté par » avec le nom de l'annonceur en haut de ces articles", sponsorShort: "« Présenté par » en haut des articles",
    targetApp: "Ciblée : pas dans l'app pour l'instant (l'app ne dit pas encore quel article est lu).",
  },
  outbox: {
    title: "Courriels", kicker: "Rapports mensuels et rappels",
    local: "Mode local : aucun courriel ne quitte cet ordinateur. Chacun est enregistré ici en fichier .eml (s'ouvre dans Mail ou Outlook).",
    live: "Envoi réel activé (HUB_EMAIL_LIVE). Les courriels partent vers les vraies adresses.",
    staff: (e: string) => (e ? `L'équipe (${e}) est en copie des rapports et reçoit les rappels.` : "HUB_STAFF_EMAIL n'est pas réglé : pas de copie à l'équipe, pas de rappels de fin de campagne."),
    run: "Vérifier maintenant", running: "Vérification…", lastRun: (w: string) => `Dernière vérification : ${w}`,
    none: "Aucun courriel pour l'instant.", to: "À", subject: "Objet", when: "Quand", state: "État", open: ".eml",
    kinds: { report: "Rapport", reminder: "Rappel" } as Record<string, string>,
    modes: { outbox: "Dans la boîte d'envoi", sent: "Envoyé", error: "Échec" } as Record<string, string>,
    queued: (n: number) => (n ? `${n} courriel(s) préparé(s).` : "Rien à envoyer aujourd'hui."),
  },
  reports: {
    title: "Rapports de campagne", pick: "Choisir une campagne", report: "Rapport de campagne",
    period: "Période", clicksOver: "Clics sur trois mois",
    howSend: "Comment l'envoyer", pdf: "Télécharger le PDF", excel: "Exporter vers Excel",
    secure: "Lien sécurisé", copy: "Copier", copied: "Copié", createLink: "Créer un lien sécurisé", open: "Ouvrir",
    secureNote: "Affiche seulement la campagne de ce client. Expire dans 30 jours.",
    expires: (d: string) => `Expire le ${d}.`,
    monthly: "L'envoyer chaque mois", monthlyNote: (email: string) => `À ${email}, avec vous en copie.`,
    monthlyWhen: "Le rapport du mois précédent part le 1er de chaque mois, avec le PDF et le fichier Excel joints.",
    sendNow: "Envoyer ce rapport maintenant", sending: "Envoi…", sentTo: (e: string) => `Envoyé à ${e}. Voir les courriels.`,
    noEmail: "Aucun courriel de contact. Ajoutez-en un dans Annonceurs.",
    lang: "Langue du rapport", website: "site web", websites: "sites web", and: "et", theApp: "l'app Bonjour Ontario",
    noData: "Aucune donnée pour cette période. La campagne n'a pas encore commencé.",
    month: "Mois", expired: "Ce lien a expiré. Demandez un nouveau rapport à votre représentant Altomédia.",
    notFound: "Ce rapport n'existe pas.", sharedBy: "Rapport partagé par Altomédia",
    bySurface: "Par journal et app", where: "Où", total: "Total", byMonth: "Par mois",
  },
  admanager: {
    title: "Google Ad Manager : espaces invendus",
    intro: "Sur les sites web seulement, Ad Manager remplit un emplacement qui serait sinon vide (aucune annonce du Hub, aucune annonce AdRotate ou widget). Jamais dans l'app (SOW §9).",
    network: "Code réseau Ad Manager", save: "Enregistrer et envoyer aux sites", saving: "Envoi…", sent: "réglage reçu",
    notConnected: "site non relié", units: "Blocs d'annonces à créer dans Ad Manager",
    note: "Annonces non personnalisées tant qu'il n'y a pas de bannière de consentement (LPRPDE / Loi 25).",
  },
  placements: {
    title: "Emplacements par journal", intro: "Les formats sont des valeurs provisoires, à confirmer avec Altomédia pour chaque site.",
    size: "Format", where: "Journaux", kind: "Type", web: "Site web", app: "App", accepts: "Accepte",
    imageAndTag: "Image ou balise", imageOnly: "Image seulement", nameFr: "Nom (français)", nameEn: "Nom (anglais)",
    activeNow: "Campagnes en cours", add: "Ajouter un emplacement",
    footnote: "Les chiffres indiquent les campagnes en cours. L'app accepte seulement des images (contrat, SOW §9).",
  },
  inventory: {
    kicker: "Ce que vous pouvez vendre", title: "Espaces publicitaires, vendus et libres", calendar: "Réservations par semaine", week: "Semaine du", legendBooked: "Réservé", legendOpen: "Libre",
    sold: "Espace vendu ce mois-ci", free: "Encore libre ce mois-ci", active: "Campagnes en cours", ending: "Se terminent d'ici 14 jours", revenue: "Revenus de ce mois",
    vsLast: (p: number) => `${p > 0 ? "+" : ""}${p} pt${Math.abs(p) > 1 ? "s" : ""} par rapport au mois dernier`,
    ofMonth: "Part des jours du mois", noPrice: (n: number) => (n ? `${n} campagne${n > 1 ? "s" : ""} sans prix, non comptée${n > 1 ? "s" : ""}` : "Prix répartis sur la durée des campagnes"),
    bySlot: "Vendu par emplacement", bySlotSub: "Ce mois-ci", byPaper: "Vendu par journal", byPaperSub: "30 prochains jours",
    booked: "Campagnes réservées", bookedSub: "En cours et à venir, la prochaine à se terminer en premier", none: "Aucune campagne réservée.",
    advertiser: "Annonceur", where: "Où", slot: "Emplacement", ends: "Fin", status: "État", price: "Prix", placement: "Emplacement", type: "Type", banner: "Bannière", soldCol: "Vendu", unsoldCol: "Libre",
  },
  advertisers: {
    title: "Annonceurs", name: "Nom", contact: "Contact marketing", email: "Courriel", lang: "Langue du rapport",
    monthly: "Rapport mensuel", campaigns: "Campagnes", yes: "Oui", no: "Non", add: "Ajouter un annonceur",
  },
  months: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."],
  monthsLong: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
};

export type Dict = typeof fr;

const en: Dict = {
  hub: "Audience & Advertising",
  prototype: "Prototype · publishes only to the WordPress sites configured in HUB_WP_SITES",
  nav: { campaigns: "Campaigns", place: "Place an ad", reports: "Reports", placements: "Placements", inventory: "Inventory & ads", advertisers: "Advertisers", outbox: "Emails", calendar: "Booking calendar", slots: "Slots and sizes", sent: "Emails sent", menu: "Pages", dashboard: "Dashboard", groupSell: "Sell and place", groupShare: "Share with advertisers" },
  teamOnly: "Team view only. Advertisers receive reports, never a login.",
  scope: { all: "All papers + app", allPapers: "All papers", label: "Show" },
  status: { booked: "Booked", live: "Live", renewSoon: "Renew soon", ended: "Ended" },
  common: {
    loading: "Loading…", loadError: "Couldn't load the data. Is the local server running?", retry: "Retry",
    save: "Save", saving: "Saving…", saved: "Saved", cancel: "Cancel", edit: "Edit", delete: "Delete",
    confirmDelete: "Confirm delete", add: "Add", back: "Back",
  },
  errors: {
    price: "Invalid price.", name: "Name is required.", email: "Invalid email address.", dates: "The dates aren't valid.",
    surfaces: "Choose at least one paper.", slots: "Choose a slot for each type (website, app).",
    appTag: "The app accepts images only (SOW §9).", category: "Unknown category.", articles: "50 articles at most.", sponsorNeedsTarget: "\"Presented by\" needs at least one category or article.", targetWebOnly: "Categories and articles are for the websites: choose at least one paper.", noEmail: "This advertiser has no contact email.", networkCode: "The network code is digits only.", file: "Upload an image.", fileType: "Unsupported image type (PNG, JPG, GIF, WebP).",
    fileSize: "Image too large (2 MB maximum).", tag: "Paste an ad tag.", size: "Invalid size (10 to 2000 px).",
    url: "Invalid link (http or https).", advertiser: "Advertiser not found.", hasCampaigns: "Can't delete: this advertiser has campaigns.",
    slotInUse: "Can't delete: campaigns use this slot.", notFound: "Not found.", network: "The server isn't responding.",
    server: "Server error.", creative: "Invalid creative.", kind: "Invalid type.", month: "Invalid month.", form: "Invalid form.",
    unpublish: "Couldn't remove the ad from WordPress. Try again; the campaign was not deleted.",
  },
  overview: {
    title: "Every campaign, every paper, one screen",
    figuresNote: "Views, clicks and sales across all campaigns are on the Figures page, Ads tab.", figuresLink: "Open the figures",
    impressions: "Impressions", clicks: "Clicks", ctr: "Click-through rate", live: "Live campaigns",
    vsPrev: "vs", networkAvg: "Network average", endThisMonth: "end this month",
    byWeek: "Impressions by week", websites: "Websites", app: "App",
    table: { advertiser: "Advertiser", where: "Where", ends: "Ends", status: "Status", campaign: "Campaign" },
    none: "No campaigns for this filter.", showEnded: "Show ended campaigns",
    simulate: "Simulate traffic (demo)", simulated: (n: string) => `${n} impressions added today.`,
    countsSample: "No site connected: numbers are sample data.",
    countsUpdated: (w: string) => `Counts from the sites updated ${w}`,
    countsNever: "Counts from the sites: never read.",
    countsNow: "Update now", countsBusy: "Reading the sites…",
  },
  place: {
    chooseImage: "Choose an image", dropHint: "or drop it here · PNG, JPG, GIF, WebP · 2 MB max",
    title: "Put an ad live yourself, with a fit check first",
    advertiser: "Advertiser", name: "Campaign name", creative: "Creative", link: "Destination link",
    upload: "Upload image", tag: "Paste ad tag",
    tagPlaceholder: "Paste the Google Campaign Manager tag here",
    detected: "Detected size:", width: "Width", height: "Height",
    papers: "Papers", slotLabel: "Slot", runs: "Runs", from: "From", to: "to",
    fitOk: "The creative fits this slot.",
    fitBad: (slot: string) => `This ad won't fit the “${slot}” slot`,
    fitBadBody: (cw: number, ch: number, sw: number, sh: number, pct: number) =>
      `The creative is ${cw} × ${ch}, so about ${pct}% would be cut off in a ${sw} × ${sh} slot.`,
    suggested: "Suggested:", moveTo: (slot: string) => `Move to “${slot}”`, noSuggestion: "No slot has this size. Ask the advertiser for another creative.",
    availability: "Availability", booked: "Booked", open: "Open",
    appTagBlocked: "The app accepts images only. An ad tag in the app would bring in an ad network, which the contract excludes (SOW §9). The app was removed from this campaign.",
    appNeedsImage: "The app accepts uploaded images only.",
    conflict: "Shared during these dates (the ads take turns):",
    save: "Book the campaign", saved: "Campaign booked.", view: "View the campaign",
  },
  campaign: {
    title: "Campaign", creative: "Creative", where: "Where", slots: "Slots", period: "Runs", link: "Destination link",
    price: "Total price (CAD, before tax)", priceNote: "Optional. Seen by the team only, never in reports.",
    report: "View report", deleteNote: "Removes the campaign and its statistics from the Hub. The data is kept.", totals: "To date",
    tagPreview: "Ad tag (not rendered in the prototype)",
    wp: "WordPress publishing", wpNone: "No WordPress site connected (HUB_WP_SITES). Nothing is published.",
    wpNever: "Not published yet.", wpRepublish: "Publish again", wpPublishing: "Publishing…",
    wpStates: { published: "Published", removed: "Removed", skipped: "Not published", error: "Error" },
    target: "Which pages", everywhere: "Everywhere (all articles and pages)", targetNote: "Websites only for now. On these pages this ad takes the space from the others.",
    categories: "Categories", articlesLabel: "Specific articles", noArticles: "No approved articles in the newsroom.", notLiveYet: "not online yet",
    sponsor: "Show \"Presented by\" with the advertiser's name at the top of these articles", sponsorShort: "\"Presented by\" at the top of articles",
    targetApp: "Targeted: not in the app for now (the app doesn't say yet which article is being read).",
  },
  outbox: {
    title: "Emails", kicker: "Monthly reports and reminders",
    local: "Local mode: no email leaves this computer. Each one is saved here as an .eml file (opens in Mail or Outlook).",
    live: "Real sending is on (HUB_EMAIL_LIVE). Emails go to the real addresses.",
    staff: (e: string) => (e ? `The team (${e}) is copied on reports and receives reminders.` : "HUB_STAFF_EMAIL is not set: no team copy and no end-of-campaign reminders."),
    run: "Check now", running: "Checking…", lastRun: (w: string) => `Last checked ${w}`,
    none: "No emails yet.", to: "To", subject: "Subject", when: "When", state: "State", open: ".eml",
    kinds: { report: "Report", reminder: "Reminder" } as Record<string, string>,
    modes: { outbox: "In the outbox", sent: "Sent", error: "Failed" } as Record<string, string>,
    queued: (n: number) => (n ? `${n} email(s) prepared.` : "Nothing to send today."),
  },
  reports: {
    title: "Campaign reports", pick: "Choose a campaign", report: "Campaign report",
    period: "Period", clicksOver: "Clicks over three months",
    howSend: "How you send it", pdf: "Download PDF", excel: "Export to Excel",
    secure: "Secure link", copy: "Copy", copied: "Copied", createLink: "Create a secure link", open: "Open",
    secureNote: "Shows only this client's campaign. Expires in 30 days.",
    expires: (d: string) => `Expires ${d}.`,
    monthly: "Email it every month", monthlyNote: (email: string) => `To ${email}, with you copied.`,
    monthlyWhen: "Last month's report goes out on the 1st of each month, with the PDF and Excel file attached.",
    sendNow: "Send this report now", sending: "Sending…", sentTo: (e: string) => `Sent to ${e}. See emails.`,
    noEmail: "No contact email. Add one under Advertisers.",
    lang: "Report language", website: "website", websites: "websites", and: "and", theApp: "the Bonjour Ontario app",
    noData: "No data for this period. The campaign hasn't started yet.",
    month: "Month", expired: "This link has expired. Ask your Altomédia representative for a new report.",
    notFound: "This report doesn't exist.", sharedBy: "Report shared by Altomédia",
    bySurface: "By paper and app", where: "Where", total: "Total", byMonth: "By month",
  },
  admanager: {
    title: "Google Ad Manager: unsold space",
    intro: "On the websites only, Ad Manager fills an ad spot that would otherwise be empty (no Hub ad, no AdRotate ad or widget). Never in the app (SOW §9).",
    network: "Ad Manager network code", save: "Save and send to the sites", saving: "Sending…", sent: "setting received",
    notConnected: "site not connected", units: "Ad units to create in Ad Manager",
    note: "Ads are non-personalised until there is a consent banner (PIPEDA / Law 25).",
  },
  placements: {
    title: "Placements by paper", intro: "Sizes are placeholders until Altomédia confirms each site's real slot sizes.",
    size: "Size", where: "Papers", kind: "Type", web: "Website", app: "App", accepts: "Accepts",
    imageAndTag: "Image or tag", imageOnly: "Image only", nameFr: "Name (French)", nameEn: "Name (English)",
    activeNow: "Live campaigns", add: "Add a slot",
    footnote: "Numbers show live campaigns. The app accepts images only (contract, SOW §9).",
  },
  inventory: {
    kicker: "What you can sell", title: "Ad slots, sold and available", calendar: "Bookings by week", week: "Week of", legendBooked: "Booked", legendOpen: "Open",
    sold: "Slots sold this month", free: "Unsold this month", active: "Active campaigns", ending: "Ending in 14 days", revenue: "Revenue this month",
    vsLast: (p: number) => `${p > 0 ? "+" : ""}${p} pt${Math.abs(p) > 1 ? "s" : ""} vs last month`,
    ofMonth: "Share of the month's days", noPrice: (n: number) => (n ? `${n} campaign${n > 1 ? "s" : ""} without a price, not counted` : "Prices spread over each campaign's dates"),
    bySlot: "Slots by type", bySlotSub: "Sold share this month", byPaper: "Sold share by paper", byPaperSub: "Next 30 days",
    booked: "Booked campaigns", bookedSub: "Running and upcoming, next to end first", none: "No campaigns booked.",
    advertiser: "Advertiser", where: "Paper", slot: "Product", ends: "Ends", status: "Status", price: "Price", placement: "Placement", type: "Type", banner: "Banner", soldCol: "Sold", unsoldCol: "Unsold",
  },
  advertisers: {
    title: "Advertisers", name: "Name", contact: "Marketing contact", email: "Email", lang: "Report language",
    monthly: "Monthly report", campaigns: "Campaigns", yes: "Yes", no: "No", add: "Add an advertiser",
  },
  months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  monthsLong: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

export const DICTS: Record<Lang, Dict> = { fr, en };

export function fmtNum(n: number, lang: Lang) {
  return new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA").format(n);
}

export function fmtMoney(n: number, lang: Lang) {
  const digits = Number.isInteger(n) ? 0 : 2;
  return new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function fmtPct(x: number, lang: Lang, digits = 2) {
  return new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
}

export function fmtDate(iso: string, d: Dict, withYear = false) {
  const [y, m, day] = iso.split("-").map(Number);
  return `${day} ${d.months[m - 1]}${withYear ? " " + y : ""}`;
}

export const errText = (d: Dict, code?: string) => (code ? (d.errors[code] ?? d.errors.server) : "");
