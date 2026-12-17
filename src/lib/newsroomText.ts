import type { Lang } from "./i18n";
import type { Channel, Move, Role, Stage } from "./newsroom";

const fr = {
  title: "Salle de rédaction", articles: "Articles", team: "Équipe", ads: "Publicité", signOut: "Se déconnecter", loading: "Chargement…", retry: "Réessayer",
  email: "Courriel", password: "Mot de passe", signIn: "Se connecter", signInTitle: "Connexion à la salle de rédaction",
  newArticle: "Nouvel article", all: "Tous", allPapers: "Tous les journaux", week: "Cette semaine", none: "Aucun article ici.", untitled: "Sans titre",
  words: "mots", photos: "photos", planned: "Date de parution", by: "par", back: "Tous les articles",
  fTitle: "Titre", fSummary: "Résumé", fBody: "Texte", bodyHint: "Écrivez ici ou collez depuis Word. Laissez une ligne vide entre les paragraphes.",
  fCategory: "Catégorie", choose: "Choisir…", fPapers: "Journaux", fPhotos: "Photos", addPhoto: "Ajouter une photo", caption: "Légende", credit: "Crédit photo", remove: "Retirer",
  desk: "Révision et diffusion", channels: "Où publier", proofread: "Relu et corrigé", factChecked: "Faits vérifiés", ownArticle: "Une autre personne doit vérifier votre article.",
  save: "Enregistrer", saved: "Enregistré", unsaved: "Modifications non enregistrées", locked: "Lecture seule à cette étape.",
  notes: "Commentaires", notePlaceholder: "Écrire un commentaire…", send: "Envoyer", returnWhy: "Expliquez à l'auteur ce qu'il faut changer", history: "Historique",
  notLive: "Approuvé. La publication sur le site, dans l'app et pour l'impression n'est pas encore reliée : rien n'a été publié.",
  name: "Nom", role: "Rôle", addPerson: "Ajouter une personne", tempPassword: "Mot de passe (10 caractères ou plus)", active: "Actif", off: "Désactivé", turnOff: "Désactiver", turnOn: "Réactiver", you: "vous",
  roles: { writer: "Rédacteur", subeditor: "Réviseur", editor: "Éditeur", chief: "Rédacteur en chef", owner: "Propriétaire" } as Record<Role, string>,
  stages: { draft: "Brouillon", returned: "À corriger", submitted: "Soumis", selected: "Choisi", checked: "Vérifié", approved: "Approuvé" } as Record<Stage, string>,
  moves: { submit: "Soumettre à la rédaction", select: "Choisir pour parution", return: "Renvoyer à l'auteur", check: "Marquer comme vérifié", approve: "Approuver", reopen: "Rouvrir" } as Record<Move, string>,
  channel: { print: "Journal imprimé", web: "Site web", app: "App mobile" } as Record<Channel, string>,
  log: { create: "Créé", submit: "Soumis", select: "Choisi", return: "Renvoyé", check: "Vérifié", approve: "Approuvé", reopen: "Rouvert", changedAfterCheck: "Modifié après vérification, à revérifier" } as Record<string, string>,
  errors: {
    login: "Courriel ou mot de passe incorrect.", locked: "Trop d'essais. Réessayez dans 15 minutes.", signIn: "Votre session est terminée. Connectez-vous de nouveau.", forbidden: "Vous n'avez pas accès à cette action.",
    conflict: "Quelqu'un d'autre a modifié cet article. Copiez vos changements, puis rechargez la page.", notFound: "Article introuvable.", title: "Ajoutez un titre.", body: "Ajoutez le texte.", papers: "Choisissez au moins un journal.",
    category: "Choisissez une catégorie.", planned: "Choisissez une date de parution.", checks: "Cochez la relecture et la vérification des faits.", channels: "Choisissez où publier.", appNeedsWeb: "L'app lit les articles du site web : choisissez aussi le site.",
    note: "Écrivez un commentaire.", fileType: "Photo JPG, PNG ou WebP seulement.", photoSize: "Photo trop lourde (10 Mo maximum).", file: "Choisissez une photo.", tooMany: "20 photos maximum.", name: "Le nom est obligatoire.", email: "Courriel invalide.",
    emailTaken: "Ce courriel a déjà un compte.", password: "Le mot de passe doit avoir au moins 10 caractères.", role: "Choisissez un rôle.", self: "Vous ne pouvez pas changer votre propre accès.", network: "Connexion impossible.", server: "Une erreur est survenue.",
  } as Record<string, string>,
};

const en: typeof fr = {
  title: "Newsroom", articles: "Articles", team: "Team", ads: "Advertising", signOut: "Sign out", loading: "Loading…", retry: "Try again",
  email: "Email", password: "Password", signIn: "Sign in", signInTitle: "Sign in to the newsroom",
  newArticle: "New article", all: "All", allPapers: "All newspapers", week: "This week", none: "No articles here.", untitled: "Untitled",
  words: "words", photos: "photos", planned: "Publication date", by: "by", back: "All articles",
  fTitle: "Title", fSummary: "Summary", fBody: "Text", bodyHint: "Write here or paste from Word. Leave an empty line between paragraphs.",
  fCategory: "Category", choose: "Choose…", fPapers: "Newspapers", fPhotos: "Photos", addPhoto: "Add a photo", caption: "Caption", credit: "Photo credit", remove: "Remove",
  desk: "Checking and distribution", channels: "Where to publish", proofread: "Proofread", factChecked: "Facts checked", ownArticle: "Someone else must check your article.",
  save: "Save", saved: "Saved", unsaved: "Unsaved changes", locked: "Read only at this step.",
  notes: "Comments", notePlaceholder: "Write a comment…", send: "Send", returnWhy: "Tell the writer what to change", history: "History",
  notLive: "Approved. Publishing to the website, the app and print is not connected yet: nothing has been published.",
  name: "Name", role: "Role", addPerson: "Add a person", tempPassword: "Password (10 characters or more)", active: "Active", off: "Switched off", turnOff: "Switch off", turnOn: "Switch on", you: "you",
  roles: { writer: "Writer", subeditor: "Sub-editor", editor: "Editor", chief: "Chief editor", owner: "Owner" },
  stages: { draft: "Draft", returned: "Sent back", submitted: "Submitted", selected: "Selected", checked: "Checked", approved: "Approved" },
  moves: { submit: "Submit to the editors", select: "Select for publication", return: "Send back to the writer", check: "Mark as checked", approve: "Approve", reopen: "Reopen" },
  channel: { print: "Printed newspaper", web: "Website", app: "Mobile app" },
  log: { create: "Created", submit: "Submitted", select: "Selected", return: "Sent back", check: "Checked", approve: "Approved", reopen: "Reopened", changedAfterCheck: "Changed after checking, check again" },
  errors: {
    login: "Wrong email or password.", locked: "Too many tries. Try again in 15 minutes.", signIn: "Your session has ended. Sign in again.", forbidden: "You can't do this.",
    conflict: "Someone else changed this article. Copy your changes, then reload the page.", notFound: "Article not found.", title: "Add a title.", body: "Add the text.", papers: "Choose at least one newspaper.",
    category: "Choose a category.", planned: "Choose a publication date.", checks: "Tick proofread and facts checked.", channels: "Choose where to publish.", appNeedsWeb: "The app reads articles from the website: choose the website too.",
    note: "Write a comment.", fileType: "JPG, PNG or WebP photos only.", photoSize: "Photo too large (10 MB at most).", file: "Choose a photo.", tooMany: "20 photos at most.", name: "A name is required.", email: "Invalid email.",
    emailTaken: "This email already has an account.", password: "The password needs at least 10 characters.", role: "Choose a role.", self: "You can't change your own access.", network: "Can't connect.", server: "Something went wrong.",
  },
};

export const NEWS_TEXT: Record<Lang, typeof fr> = { fr, en };
