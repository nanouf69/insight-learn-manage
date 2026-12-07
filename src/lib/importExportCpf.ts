// Import automatique de l'export CPF (EDOF) « dossiers acceptés ».
// Règles : création seule, jamais de modification d'une fiche existante,
// aucune date d'accès ni e-mail, dossier ambigu = signalé sans création.

export const STATUTS_CPF_IMPORTABLES = ["accepte", "en formation"];

export interface LigneCpf {
  numeroDossier: string;
  civilite: string;
  nom: string;
  prenom: string;
  dateNaissance: string | null; // YYYY-MM-DD
  adresse: string;
  codePostal: string;
  ville: string;
  email: string;
  telephone: string;
  intitule: string;
  dateDebut: string | null;
  dateFin: string | null;
  dateInscription: string;
  dateDerniereAction: string;
  statut: string;
  montant: number | null;
}

export interface ParcoursCpf {
  type_apprenant: string;
  formation_choisie: string;
  creneau_horaire: "journee" | "soiree" | "en-ligne";
  famille: "VTC" | "TAXI" | "TA" | "VA";
}

export interface FicheExistante {
  id: string;
  nom: string | null;
  prenom: string | null;
  email: string | null;
  telephone: string | null;
  notes: string | null;
  deleted_at: string | null;
}

export interface SessionCandidate {
  id: string;
  nom: string | null;
  date_debut: string | null;
  types_apprenant: string[] | null;
  creneaux: string[] | null;
  type_session: string | null;
}

export const normTexte = (s: string | null | undefined) =>
  (s ?? "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const lettres = (s: string | null | undefined) => normTexte(s).replace(/[^a-z]/g, "");
const tel9 = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").slice(-9);

export function dateFrVersIso(v: string | null | undefined): string | null {
  const m = (v ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test((v ?? "").trim()) ? (v as string).trim() : null;
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** Découpe un CSV (séparateur ; ou ,) en respectant les guillemets ; tout reste texte (zéros conservés). */
export function parseCsv(texte: string): string[][] {
  const t = texte.replace(/^\uFEFF/, "");
  const premiere = t.split(/\r?\n/)[0] ?? "";
  const sep = (premiere.match(/;/g)?.length ?? 0) >= (premiere.match(/,/g)?.length ?? 0) ? ";" : ",";
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = "";
  let guill = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guill) {
      if (c === '"' && t[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') guill = false;
      else champ += c;
    } else if (c === '"') guill = true;
    else if (c === sep) { ligne.push(champ); champ = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      ligne.push(champ); champ = "";
      if (ligne.some((x) => x.trim() !== "")) lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some((x) => x.trim() !== "")) lignes.push(ligne);
  return lignes;
}

/** Vrai si les en-têtes sont ceux de l'export CPF EDOF. */
export function estExportCpf(entetes: string[]): boolean {
  const e = new Set(entetes.map((h) => h.trim().toUpperCase()));
  return e.has("NUMERO_DOSSIER") && e.has("STATUT_DOSSIER") && e.has("NOM") && e.has("PRENOM");
}

export function lignesCpfDepuisTableau(tableau: string[][]): LigneCpf[] {
  const [entetes, ...corps] = tableau;
  if (!entetes) return [];
  const idx = (n: string) => entetes.findIndex((h) => h.trim().toUpperCase() === n);
  const get = (r: string[], n: string) => {
    const i = idx(n);
    return i >= 0 ? (r[i] ?? "").trim() : "";
  };
  return corps
    .map((r) => {
      const montant = get(r, "MONTANT_FORMATION").replace(",", ".");
      return {
        numeroDossier: get(r, "NUMERO_DOSSIER"),
        civilite: get(r, "CIVILITE"),
        nom: get(r, "NOM"),
        prenom: get(r, "PRENOM"),
        dateNaissance: dateFrVersIso(get(r, "DATE_DE_NAISSANCE")),
        adresse: get(r, "ADRESSE_POSTALE"),
        codePostal: get(r, "ADRESSE_CODE_POSTAL"),
        ville: get(r, "ADRESSE_VILLE"),
        email: get(r, "COURRIEL").toLowerCase(),
        telephone: get(r, "NUMERO_TELEPHONE_PORTABLE") || get(r, "NUMERO_TELEPHONE_FIXE"),
        intitule: get(r, "INTITULE_FORMATION").replace(/\s+/g, " "),
        dateDebut: dateFrVersIso(get(r, "DATE_DEBUT_SESSION")),
        dateFin: dateFrVersIso(get(r, "DATE_FIN_SESSION")),
        dateInscription: get(r, "DATE_INSCRIPTION"),
        dateDerniereAction: get(r, "DATE_DERNIERE_ACTION"),
        statut: get(r, "STATUT_DOSSIER"),
        montant: montant && Number.isFinite(Number(montant)) ? Number(montant) : null,
      };
    })
    .filter((l) => l.numeroDossier && l.nom && l.prenom);
}

/** Déduit le parcours CRM depuis l'intitulé CPF ; null = non reconnu (aucune création). */
export function parcoursDepuisIntitule(intitule: string): ParcoursCpf | null {
  const t = normTexte(intitule);
  const elearning = /e-?learning/.test(t);
  if (t.includes("passerelle")) {
    if (/taxi pour chauffeurs? vtc/.test(t)) {
      return elearning
        ? { type_apprenant: "ta-e", formation_choisie: "passerelle-taxi-elearning", creneau_horaire: "en-ligne", famille: "TA" }
        : { type_apprenant: "ta", formation_choisie: "passerelle-taxi", creneau_horaire: "journee", famille: "TA" };
    }
    if (/vtc pour chauffeurs? taxi/.test(t) && elearning) {
      return { type_apprenant: "va-e", formation_choisie: "passerelle-vtc-elearning", creneau_horaire: "en-ligne", famille: "VA" };
    }
    return null;
  }
  const taxi = /\btaxi\b/.test(t);
  const vtc = /\bvtc\b/.test(t);
  if (taxi && !vtc) {
    return elearning
      ? { type_apprenant: "taxi-e", formation_choisie: "taxi-elearning", creneau_horaire: "en-ligne", famille: "TAXI" }
      : { type_apprenant: "taxi", formation_choisie: "taxi-exam", creneau_horaire: "journee", famille: "TAXI" };
  }
  if (vtc && !taxi) {
    if (t.includes("soir")) return { type_apprenant: "vtc", formation_choisie: "vtc-exam", creneau_horaire: "soiree", famille: "VTC" };
    if (elearning) return { type_apprenant: "vtc-e", formation_choisie: "vtc-elearning-1099", creneau_horaire: "en-ligne", famille: "VTC" };
    return { type_apprenant: "vtc", formation_choisie: "vtc-exam", creneau_horaire: "journee", famille: "VTC" };
  }
  return null;
}

export type Correspondance =
  | { type: "aucune" }
  | { type: "existante"; fiche: FicheExistante; raison: string; corbeille: boolean };

/** Cherche une fiche existante : n° de dossier, e-mail, téléphone ou nom + prénom (dans les deux sens). */
export function chercherFicheExistante(l: LigneCpf, fiches: FicheExistante[]): Correspondance {
  const essais: Array<[string, (f: FicheExistante) => boolean]> = [
    ["n° de dossier CPF", (f) => !!l.numeroDossier && (f.notes ?? "").includes(l.numeroDossier)],
    ["e-mail", (f) => !!l.email && normTexte(f.email) === l.email],
    ["téléphone", (f) => tel9(l.telephone).length === 9 && tel9(f.telephone) === tel9(l.telephone)],
    [
      "nom et prénom",
      (f) =>
        (lettres(f.nom) === lettres(l.nom) && lettres(f.prenom) === lettres(l.prenom)) ||
        (lettres(f.nom) === lettres(l.prenom) && lettres(f.prenom) === lettres(l.nom)),
    ],
  ];
  for (const [raison, test] of essais) {
    const trouves = fiches.filter(test);
    if (trouves.length) {
      const active = trouves.find((f) => !f.deleted_at);
      const fiche = active ?? trouves[0];
      return { type: "existante", fiche, raison, corbeille: !active };
    }
  }
  return { type: "aucune" };
}

/** Session théorique unique commençant à la date CPF et correspondant au parcours ; sinon null. */
export function sessionPourParcours(
  parcours: ParcoursCpf,
  dateDebut: string | null,
  sessions: SessionCandidate[],
): SessionCandidate | null {
  if (!dateDebut || parcours.creneau_horaire === "en-ligne") return null;
  const candidates = sessions.filter((s) => {
    if (s.date_debut !== dateDebut || (s.type_session ?? "theorique") !== "theorique") return false;
    const types = (s.types_apprenant ?? []).map((x) => x.toUpperCase().trim());
    if (!types.includes(parcours.famille)) return false;
    const soir = normTexte(s.nom).includes("soir") || (s.creneaux ?? []).some((c) => /^1[78]/.test(c.trim()));
    return parcours.creneau_horaire === "soiree" ? soir : !soir;
  });
  return candidates.length === 1 ? candidates[0] : null;
}

const capitaliser = (s: string) =>
  s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

export function civiliteCrm(c: string): string | null {
  const t = normTexte(c);
  if (t.startsWith("monsieur") || t === "m" || t === "m.") return "M.";
  if (t.startsWith("madame") || t.startsWith("mme")) return "Mme";
  return null;
}

/** Contenu de la nouvelle fiche : aucune date d'accès, relance bienvenue exclue, aucun e-mail. */
export function nouvelleFicheCpf(l: LigneCpf, p: ParcoursCpf, modules: number[], aujourdhuiFr: string) {
  return {
    nom: l.nom.toUpperCase(),
    prenom: capitaliser(l.prenom),
    civilite: civiliteCrm(l.civilite),
    email: l.email || null,
    telephone: l.telephone || null,
    adresse: l.adresse || null,
    code_postal: l.codePostal || null,
    ville: l.ville || null,
    date_naissance: l.dateNaissance,
    statut: "inscrit",
    mode_financement: "cpf",
    organisme_financeur: "cpf-cdc",
    type_apprenant: p.type_apprenant,
    formation_choisie: p.formation_choisie,
    creneau_horaire: p.creneau_horaire,
    montant_ttc: l.montant,
    montant_paye: 0,
    modules_autorises: modules.length ? modules : null,
    relance_dossier_bienvenue_exclu: true,
    source_inscription: "import_cpf",
    notes:
      `Fiche créée le ${aujourdhuiFr} depuis l'export CPF. Dossier CPF n° ${l.numeroDossier} — statut ${l.statut}` +
      ` (inscription ${l.dateInscription || "?"}, dernière action ${l.dateDerniereAction || "?"}).` +
      ` Formation CPF : ${l.intitule}, du ${l.dateDebut ?? "?"} au ${l.dateFin ?? "?"}.` +
      ` Dates de formation et accès non saisis automatiquement.`,
  };
}
