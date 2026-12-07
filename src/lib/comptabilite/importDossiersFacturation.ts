// Import des « Dossiers à facturer » (Mon Compte Formation) : lecture des fichiers, association des
// colonnes et classement des lignes. Fonctions pures : aucune écriture, aucune donnée conservée.
import * as XLSX from "xlsx";
import { PRESTATIONS_FACTURE } from "@/lib/comptabilite/prestationsFacture";

export type ChampDossier =
  | "numeroDossier" | "civilite" | "nom" | "prenom" | "adresse" | "codePostal" | "ville" | "pays"
  | "email" | "telephone" | "intitule" | "dateDebut" | "dateFin" | "statut"
  | "montantFormation" | "montantFraisAnnexes" | "montantFacturable" | "montantFacture";

export const CHAMPS_DOSSIER: { champ: ChampDossier; libelle: string; entete: string; obligatoire: boolean }[] = [
  { champ: "numeroDossier", libelle: "N° de dossier", entete: "NUMERO_DOSSIER", obligatoire: true },
  { champ: "civilite", libelle: "Civilité", entete: "CIVILITE", obligatoire: false },
  { champ: "nom", libelle: "Nom", entete: "NOM", obligatoire: true },
  { champ: "prenom", libelle: "Prénom", entete: "PRENOM", obligatoire: true },
  { champ: "adresse", libelle: "Adresse", entete: "ADRESSE_POSTALE", obligatoire: false },
  { champ: "codePostal", libelle: "Code postal", entete: "ADRESSE_CODE_POSTAL", obligatoire: false },
  { champ: "ville", libelle: "Ville", entete: "ADRESSE_VILLE", obligatoire: false },
  { champ: "pays", libelle: "Pays", entete: "ADRESSE_PAYS", obligatoire: false },
  { champ: "email", libelle: "E-mail", entete: "COURRIEL", obligatoire: false },
  { champ: "telephone", libelle: "Téléphone portable", entete: "NUMERO_TELEPHONE_PORTABLE", obligatoire: false },
  { champ: "intitule", libelle: "Intitulé de la formation", entete: "INTITULE_FORMATION", obligatoire: false },
  { champ: "dateDebut", libelle: "Début de session", entete: "DATE_DEBUT_SESSION", obligatoire: false },
  { champ: "dateFin", libelle: "Fin de session", entete: "DATE_FIN_SESSION", obligatoire: false },
  { champ: "statut", libelle: "Statut du dossier", entete: "STATUT_DOSSIER", obligatoire: true },
  { champ: "montantFormation", libelle: "Montant formation", entete: "MONTANT_FORMATION", obligatoire: false },
  { champ: "montantFraisAnnexes", libelle: "Frais annexes", entete: "MONTANT_FRAIS_ANNEXES", obligatoire: false },
  { champ: "montantFacturable", libelle: "Montant facturable", entete: "MONTANT_FACTURABLE", obligatoire: true },
  { champ: "montantFacture", libelle: "Montant déjà facturé", entete: "MONTANT_FACTURE", obligatoire: true },
];

export type Cellule = string | number | Date | null | undefined;
export type Association = Record<ChampDossier, number | null>;

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const normaliser = (s: string | null | undefined) => sansAccents(String(s ?? "")).toLowerCase().replace(/\s+/g, " ").trim();
const cleEntete = (s: string) => sansAccents(String(s ?? "")).toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const lettres = (s: string | null | undefined) => normaliser(s).replace(/[^a-z]/g, "");
const tel9 = (s: string | null | undefined) => String(s ?? "").replace(/\D/g, "").slice(-9);

/** Décode un CSV français : UTF-8 (avec ou sans BOM), UTF-16, sinon Windows-1252. */
export function decoderTexte(octets: Uint8Array): string {
  if (octets[0] === 0xff && octets[1] === 0xfe) return new TextDecoder("utf-16le").decode(octets.subarray(2));
  if (octets[0] === 0xfe && octets[1] === 0xff) return new TextDecoder("utf-16be").decode(octets.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}

/** Séparateur le plus fréquent hors guillemets sur la première ligne ( ; , ou tabulation). */
export function detecterSeparateur(texte: string): string {
  const compte: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let q = false;
  for (const c of texte) {
    if (c === '"') q = !q;
    else if (!q && (c === "\n" || c === "\r")) break;
    else if (!q && c in compte) compte[c]++;
  }
  const [sep, n] = Object.entries(compte).sort((x, y) => y[1] - x[1])[0];
  return n > 0 ? sep : ";";
}

export function lireCsv(texte: string): string[][] {
  const sep = detecterSeparateur(texte);
  const lignes: string[][] = [];
  let ligne: string[] = [], champ = "", q = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (q) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') q = false;
      else champ += c;
    } else if (c === '"') q = true;
    else if (c === sep) { ligne.push(champ); champ = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(champ); champ = "";
      if (ligne.some((x) => x.trim() !== "")) lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some((x) => x.trim() !== "")) lignes.push(ligne);
  return lignes;
}

/** Lit un fichier .csv, .xlsx ou .xls et renvoie son tableau brut (première ligne = en-têtes). */
export function tableauDepuisFichier(nom: string, octets: Uint8Array): Cellule[][] {
  if (/\.(xlsx|xls)$/i.test(nom)) {
    const classeur = XLSX.read(octets, { type: "array", cellDates: true });
    const feuille = classeur.Sheets[classeur.SheetNames[0]];
    if (!feuille) return [];
    const lignes = XLSX.utils.sheet_to_json<Cellule[]>(feuille, { header: 1, raw: true, defval: "" });
    return lignes.filter((l) => l.some((c) => String(c ?? "").trim() !== ""));
  }
  if (!/\.(csv|txt)$/i.test(nom)) throw new Error("Format non pris en charge : utilisez un fichier .csv, .xlsx ou .xls.");
  return lireCsv(decoderTexte(octets));
}

export function associerColonnes(entetes: Cellule[]): Association {
  const cles = entetes.map((e) => cleEntete(String(e ?? "")));
  const a = {} as Association;
  for (const { champ, entete } of CHAMPS_DOSSIER) {
    const i = cles.indexOf(entete);
    a[champ] = i >= 0 ? i : null;
  }
  return a;
}

export const champsObligatoiresManquants = (a: Association) =>
  CHAMPS_DOSSIER.filter((c) => c.obligatoire && a[c.champ] === null).map((c) => c.libelle);

/** Montant français ou anglais ; null = vide ; "invalide" = illisible ou ambigu (plus de 2 décimales). */
export function lireMontant(v: Cellule): number | null | "invalide" {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? Math.round(v * 100) / 100 : "invalide";
  if (v instanceof Date) return "invalide";
  let s = String(v).replace(/[\s\u00a0\u202f€]/g, "").replace(/EUR$/i, "");
  if (!s) return null;
  const virgule = s.lastIndexOf(","), point = s.lastIndexOf(".");
  if (virgule >= 0 && point >= 0) {
    const milliers = virgule > point ? "." : ",";
    s = s.split(milliers).join("");
    s = s.replace(",", ".");
  } else if (virgule >= 0) {
    if (s.indexOf(",") !== virgule) return "invalide";
    s = s.replace(",", ".");
  } else if (point >= 0 && s.indexOf(".") !== point) return "invalide";
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return "invalide";
  return Number(s);
}

const iso = (a: number, m: number, j: number) => {
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j || a < 1990 || a > 2100) return null;
  return `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
};

/** Date JJ/MM/AAAA, AAAA-MM-JJ (avec ou sans heure), date Excel ; null = vide ; "invalide" sinon. */
export function lireDate(v: Cellule): string | null | "invalide" {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return "invalide";
    const d = new Date(v.getTime() + 12 * 3600 * 1000); // les dates Excel arrivent à minuit local ± fuseau
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) ?? "invalide";
  }
  if (typeof v === "number") {
    if (v < 20000 || v > 80000) return "invalide";
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) ?? "invalide";
  }
  const s = String(v).trim();
  if (!s) return null;
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T].*)?$/);
  if (m) return iso(+m[3], +m[2], +m[1]) ?? "invalide";
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/);
  if (m) return iso(+m[1], +m[2], +m[3]) ?? "invalide";
  return "invalide";
}

export interface LigneDossier {
  cle: string; // fichier + n° de ligne : identité d'affichage
  fichier: string;
  rang: number; // n° de ligne dans le fichier (en-tête = 1)
  numeroDossier: string;
  civilite: string; nom: string; prenom: string;
  email: string; telephone: string;
  intitule: string;
  dateDebut: string | null; dateFin: string | null;
  statut: string;
  montantFormation: number | null;
  montantFraisAnnexes: number | null;
  montantFacturable: number | null;
  montantFacture: number | null;
  erreurs: string[]; // ligne invalide : jamais facturée
}

const texte = (l: Cellule[], i: number | null) => (i === null ? "" : String(l[i] ?? "").replace(/\s+/g, " ").trim());

export function lignesDepuisTableau(fichier: string, tableau: Cellule[][], a: Association): LigneDossier[] {
  return tableau.slice(1).map((l, k) => {
    const erreurs: string[] = [];
    const montant = (champ: ChampDossier, libelle: string) => {
      const v = a[champ] === null ? null : lireMontant(l[a[champ]!]);
      if (v === "invalide") { erreurs.push(`${libelle} illisible`); return null; }
      return v;
    };
    const date = (champ: ChampDossier, libelle: string) => {
      const v = a[champ] === null ? null : lireDate(l[a[champ]!]);
      if (v === "invalide") { erreurs.push(`${libelle} illisible`); return null; }
      return v;
    };
    const ligne: LigneDossier = {
      cle: `${fichier}#${k + 2}`, fichier, rang: k + 2,
      numeroDossier: texte(l, a.numeroDossier),
      civilite: texte(l, a.civilite), nom: texte(l, a.nom), prenom: texte(l, a.prenom),
      email: texte(l, a.email).toLowerCase(), telephone: texte(l, a.telephone),
      intitule: texte(l, a.intitule),
      dateDebut: date("dateDebut", "Date de début"), dateFin: date("dateFin", "Date de fin"),
      statut: texte(l, a.statut),
      montantFormation: montant("montantFormation", "Montant formation"),
      montantFraisAnnexes: montant("montantFraisAnnexes", "Frais annexes"),
      montantFacturable: montant("montantFacturable", "Montant facturable"),
      montantFacture: montant("montantFacture", "Montant facturé"),
      erreurs,
    };
    if (!ligne.numeroDossier) erreurs.push("N° de dossier manquant");
    if (!ligne.nom || !ligne.prenom) erreurs.push("Nom ou prénom manquant");
    if (ligne.dateDebut && ligne.dateFin && ligne.dateFin < ligne.dateDebut) erreurs.push("Date de fin avant la date de début");
    return ligne;
  });
}

// ---------- Rattachements ----------

export interface FicheApprenant {
  id: string; nom: string | null; prenom: string | null; email: string | null; telephone: string | null;
  notes?: string | null; deleted_at?: string | null;
}
export type Rapprochement =
  | { type: "unique"; fiche: FicheApprenant; raison: string }
  | { type: "ambigu"; candidats: FicheApprenant[]; raison: string }
  | { type: "aucun" };

const memeNom = (f: FicheApprenant, l: LigneDossier) =>
  (lettres(f.nom) === lettres(l.nom) && lettres(f.prenom) === lettres(l.prenom)) ||
  (lettres(f.nom) === lettres(l.prenom) && lettres(f.prenom) === lettres(l.nom));

/** Fiche existante certaine uniquement si un seul dossier actif correspond ; sinon correction manuelle. */
export function rapprocherApprenant(l: LigneDossier, fiches: FicheApprenant[]): Rapprochement {
  const actives = fiches.filter((f) => !f.deleted_at);
  const essais: [string, (f: FicheApprenant) => boolean][] = [
    ["n° de dossier noté sur la fiche", (f) => l.numeroDossier.length >= 6 && (f.notes ?? "").includes(l.numeroDossier)],
    ["e-mail", (f) => !!l.email && normaliser(f.email) === l.email],
    ["téléphone", (f) => tel9(l.telephone).length === 9 && tel9(f.telephone) === tel9(l.telephone)],
    ["nom et prénom", (f) => !!lettres(l.nom) && !!lettres(l.prenom) && memeNom(f, l)],
  ];
  for (const [raison, test] of essais) {
    const trouves = actives.filter(test);
    if (!trouves.length) continue;
    if (trouves.length > 1) return { type: "ambigu", candidats: trouves, raison: `plusieurs fiches pour le même ${raison}` };
    // Un e-mail ou un téléphone partagé ne suffit pas si le nom diffère.
    if (!memeNom(trouves[0], l)) return { type: "ambigu", candidats: trouves, raison: `${raison} identique mais nom différent` };
    return { type: "unique", fiche: trouves[0], raison };
  }
  return { type: "aucun" };
}

/** Prestation de la liste existante, seulement si l'intitulé la désigne sans ambiguïté. */
export function prestationDepuisIntitule(intitule: string): (typeof PRESTATIONS_FACTURE)[number] | null {
  const t = normaliser(intitule);
  if (!t) return null;
  const taxi = /\btaxi\b/.test(t), vtc = /\bvtc\b/.test(t), elearning = /e-?learning|a distance|en ligne|distanciel/.test(t);
  if (t.includes("passerelle")) {
    if (/taxi pour (les )?(chauffeurs?|conducteurs?) (de )?vtc/.test(t)) return "Formation TAXI passerelle";
    if (/vtc pour (les )?(chauffeurs?|conducteurs?) (de )?taxi/.test(t)) return "Formation VTC passerelle";
    return null;
  }
  if (taxi === vtc) return null;
  if (t.includes("mobilite")) return taxi ? "Formation mobilité TAXI" : null;
  if (t.includes("continue")) return taxi ? "Formation continue TAXI" : "Formation continue VTC";
  if (taxi) return elearning ? "Formation TAXI e-learning" : "Formation TAXI";
  return elearning ? "Formation VTC e-learning" : "Formation VTC";
}

// ---------- Classement ----------

export interface FactureExistante {
  id: string; numero: string; statut: string | null; type_financement: string; client_nom: string | null;
  montant_ttc: number; apprenant_id: string | null; numero_dossier_cpf?: string | null;
  numero_convention?: string | null; numero_engagement?: string | null;
  apprenantsRattaches?: string[];
}

export type Categorie = "pret" | "a_corriger" | "non_facturable" | "deja_facture" | "doublon" | "doublon_probable";
export const LIBELLES_CATEGORIE: Record<Categorie, string> = {
  pret: "Prêt à facturer",
  a_corriger: "À corriger",
  non_facturable: "Non facturable",
  deja_facture: "Déjà facturé",
  doublon: "Doublon",
  doublon_probable: "Doublon probable",
};

export interface Corrections { apprenantId?: string; prestation?: string }
export interface LigneClassee {
  ligne: LigneDossier;
  categorie: Categorie;
  motifs: string[];
  avertissements: string[];
  rapprochement: Rapprochement;
  apprenantId: string | null;
  prestation: string | null;
}

const estFinanceurCpf = (f: FactureExistante) =>
  normaliser(f.type_financement) === "cpf" || /caisse des depots|\bcdc\b/.test(normaliser(f.client_nom));
const active = (f: FactureExistante) => f.statut !== "annulee" && f.type_financement !== "fournisseur";

export function classerLignes(
  lignes: LigneDossier[],
  fiches: FicheApprenant[],
  factures: FactureExistante[],
  corrections: Record<string, Corrections> = {},
): LigneClassee[] {
  const vus = new Map<string, string>();
  const parDossier = new Map<string, FactureExistante>();
  for (const f of factures) {
    if (!active(f)) continue;
    for (const n of [f.numero_dossier_cpf, f.numero_convention, f.numero_engagement]) {
      const cle = String(n ?? "").trim();
      if (cle && !parDossier.has(cle)) parDossier.set(cle, f);
    }
  }
  return lignes.map((ligne) => {
    const c = corrections[ligne.cle] ?? {};
    const rapprochement = rapprocherApprenant(ligne, fiches);
    const choisie = c.apprenantId ? fiches.find((f) => f.id === c.apprenantId && !f.deleted_at) : undefined;
    const apprenantId = choisie?.id ?? (rapprochement.type === "unique" ? rapprochement.fiche.id : null);
    const prestation = c.prestation || prestationDepuisIntitule(ligne.intitule);
    const base = { ligne, rapprochement, apprenantId, prestation, avertissements: [] as string[] };
    const fin = (categorie: Categorie, motifs: string[]): LigneClassee => ({ ...base, categorie, motifs });

    if (ligne.erreurs.length) return fin("a_corriger", ligne.erreurs.map((e) => `${e} (à corriger dans le fichier)`));
    const premier = vus.get(ligne.numeroDossier);
    if (premier) return fin("doublon", [`Dossier déjà présent dans l'import (${premier})`]);
    vus.set(ligne.numeroDossier, `${ligne.fichier}, ligne ${ligne.rang}`);

    const existante = parDossier.get(ligne.numeroDossier);
    if (existante) {
      return fin("doublon", [`Une facture porte déjà ce numéro de dossier : ${existante.numero}${existante.statut === "brouillon" ? " (brouillon)" : ""}`]);
    }
    if ((ligne.montantFacture ?? 0) > 0 || /^factur[ée]/.test(normaliser(ligne.statut))) {
      return fin("deja_facture", [(ligne.montantFacture ?? 0) > 0 ? "Un montant facturé figure déjà dans l'export" : `Statut « ${ligne.statut} »`]);
    }
    if (ligne.montantFacturable === null) return fin("non_facturable", ["Montant facturable absent"]);
    if (ligne.montantFacturable <= 0) return fin("non_facturable", ["Montant facturable nul"]);

    const motifs: string[] = [];
    if (!apprenantId) {
      motifs.push(rapprochement.type === "ambigu" ? `Apprenant à confirmer : ${rapprochement.raison}` : "Aucune fiche apprenant correspondante");
    }
    if (!prestation) motifs.push("Formation à préciser");
    if (motifs.length) return fin("a_corriger", motifs);

    const memeEleve = factures.filter((f) => active(f) && f.statut !== "brouillon" && Number(f.montant_ttc) > 0 && estFinanceurCpf(f) &&
      (f.apprenant_id === apprenantId || (f.apprenantsRattaches ?? []).includes(apprenantId!)));
    const memeMontant = memeEleve.find((f) => Math.abs(Number(f.montant_ttc) - ligne.montantFacturable!) < 0.005);
    if (memeMontant) return fin("doublon_probable", [`Facture ${memeMontant.numero} déjà émise pour cet apprenant, même montant`]);
    if (memeEleve.length) base.avertissements.push(`Autre facture du même financeur pour cet apprenant : ${memeEleve.map((f) => f.numero).join(", ")} (montant différent)`);
    return fin("pret", []);
  });
}

export interface LigneACreer { numero_dossier: string; montant: number; apprenant_id: string; type_prestation: string; intitule: string; date_debut: string | null; date_fin: string | null }

/** Charge utile de création : uniquement les lignes cochées et réellement facturables. */
export function lignesACreer(classees: LigneClassee[], cochees: Set<string>): LigneACreer[] {
  return classees
    .filter((c) => cochees.has(c.ligne.cle) && (c.categorie === "pret" || c.categorie === "doublon_probable"))
    .filter((c) => c.apprenantId && c.prestation && (c.ligne.montantFacturable ?? 0) > 0)
    .map((c) => ({
      numero_dossier: c.ligne.numeroDossier, montant: c.ligne.montantFacturable!, apprenant_id: c.apprenantId!,
      type_prestation: c.prestation!, intitule: c.ligne.intitule, date_debut: c.ligne.dateDebut, date_fin: c.ligne.dateFin,
    }));
}

/** Organisme financeur de Mon Compte Formation : la fiche existante, seulement si elle est unique. */
export function financeurCompteFormation<T extends { id: string; nom: string | null }>(organismes: T[]): T | null {
  const trouves = organismes.filter((o) => /caisse des depots/.test(normaliser(o.nom)));
  return trouves.length === 1 ? trouves[0] : null;
}
