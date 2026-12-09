/**
 * Formation initiale VTC en présentiel : règle unique Journée / Soir.
 * Journée = 60 h de cours + 6 h de pratique = 66 h ; Soir = 40 h + 6 h = 46 h.
 * L'option Soir effective (créneau) décide toujours : un parcours choisi en Journée
 * avec l'option Soir est un parcours Soir. Module pur, partagé navigateur / serveur.
 */
export const CRENEAU_JOURNEE = "Journée (9h-12h / 13h-16h)";
export const CRENEAU_SOIREE = "Soirée (17h-21h)";
/** Horaire du soir enregistré dans les sessions du soir du centre. */
export const HORAIRE_SOIR = { debut: "17:00", fin: "21:00" } as const;

export interface HeuresFormule { theorie: number; pratique: number; total: number }
export const HEURES_VTC_PRESENTIEL: { journee: HeuresFormule; soir: HeuresFormule } = {
  journee: { theorie: 60, pratique: 6, total: 66 },
  soir: { theorie: 40, pratique: 6, total: 46 },
};

/** Parcours Journée -> parcours Soir équivalent (même prix, même option frais d'examen). */
const JOUR_VERS_SOIR: Record<string, string> = { vtc_complet: "vtc_soir", vtc_complet_examen: "vtc_soir_examen" };
const SOIR_VERS_JOUR: Record<string, string> = Object.fromEntries(Object.entries(JOUR_VERS_SOIR).map(([j, s]) => [s, j]));

export const estVtcPresentielInitial = (formationId: unknown): boolean =>
  typeof formationId === "string" && (formationId in JOUR_VERS_SOIR || formationId in SOIR_VERS_JOUR);

export const creneauEstSoir = (creneau: unknown): boolean => /^\s*soir/i.test(String(creneau ?? ""));
export const creneauEstJournee = (creneau: unknown): boolean => /^\s*journ/i.test(String(creneau ?? ""));

export interface FormuleVtc {
  /** Parcours effectif après application de l'option Soir. */
  formationId: string;
  soir: boolean;
  creneau: string;
  heures: HeuresFormule;
  /** Le parcours reçu ne correspondait pas à l'option choisie. */
  corrige: boolean;
}

/**
 * Résout le parcours effectif. `null` hors formation initiale VTC présentielle (rien n'y change).
 * Créneau renseigné = il décide ; créneau vide = le parcours choisi décide.
 */
export function resoudreFormuleVtc(formationId: unknown, creneau: unknown): FormuleVtc | null {
  if (!estVtcPresentielInitial(formationId)) return null;
  const id = formationId as string;
  const parcoursSoir = id in SOIR_VERS_JOUR;
  const soir = creneauEstSoir(creneau) ? true : creneauEstJournee(creneau) ? false : parcoursSoir;
  const effectif = soir ? (parcoursSoir ? id : JOUR_VERS_SOIR[id]) : (parcoursSoir ? SOIR_VERS_JOUR[id] : id);
  return {
    formationId: effectif, soir, creneau: soir ? CRENEAU_SOIREE : CRENEAU_JOURNEE,
    heures: soir ? HEURES_VTC_PRESENTIEL.soir : HEURES_VTC_PRESENTIEL.journee,
    corrige: effectif !== id,
  };
}

export const dureeFormuleVtc = (formationId: unknown): string | null => {
  const f = resoudreFormuleVtc(formationId, "");
  return f ? `${f.heures.total} heures` : null;
};

export interface SessionFormule { nom?: string | null; heure_debut?: string | null; heure_fin?: string | null }
export const sessionEstSoir = (s: SessionFormule): boolean =>
  /soir/i.test(s.nom || "") || /^(1[7-9]|2[0-3])[:h]/.test(String(s.heure_debut ?? "").trim());

const hhmm = (v: unknown) => String(v ?? "").trim().slice(0, 5);

/**
 * Écart entre une session réelle et la formule (null = compatible).
 * `heuresTheorie` = heures de cours annoncées par la session pour un VTC, si connues.
 * Aucun écart n'est corrigé : il est signalé et la session est refusée.
 */
export function ecartSessionFormule(session: SessionFormule, soir: boolean, heuresTheorie?: number | null): string | null {
  const sessionSoir = sessionEstSoir(session);
  if (sessionSoir !== soir) return soir ? "la session choisie est une session en journée alors que la formule est Soir (46 h)" : "la session choisie est une session du soir alors que la formule est Journée (66 h)";
  const attendu = (soir ? HEURES_VTC_PRESENTIEL.soir : HEURES_VTC_PRESENTIEL.journee).theorie;
  if (typeof heuresTheorie === "number" && Math.abs(heuresTheorie - attendu) > 1e-6) return `la session annonce ${heuresTheorie} h de cours au lieu des ${attendu} h de la formule`;
  if (soir) {
    const d = hhmm(session.heure_debut), f = hhmm(session.heure_fin);
    if ((d && d !== HORAIRE_SOIR.debut) || (f && f !== HORAIRE_SOIR.fin)) return `la session est enregistrée de ${d || "?"} à ${f || "?"} au lieu de ${HORAIRE_SOIR.debut} à ${HORAIRE_SOIR.fin}`;
  }
  return null;
}

/** Libellé de dates d'une session réelle, relisible par le devis (« Du 11 au 24 janvier 2027 »). */
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export function libelleDatesSession(debut: string, fin: string): string | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(debut || ""), b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fin || "");
  if (!a || !b || a[1] !== b[1] || fin < debut) return null; // à cheval sur deux années : non proposé
  const m1 = MOIS[Number(a[2]) - 1], m2 = MOIS[Number(b[2]) - 1];
  if (!m1 || !m2) return null;
  return a[2] === b[2] ? `Du ${Number(a[3])} au ${Number(b[3])} ${m2} ${b[1]}` : `Du ${Number(a[3])} ${m1} au ${Number(b[3])} ${m2} ${b[1]}`;
}

/**
 * Contrôle avant toute génération : un devis VTC présentiel n'est produit que si
 * le parcours, le créneau et la session disent la même chose.
 */
export function controleDevisVtc(formationId: unknown, creneau: unknown, sessionLabel: string | null | undefined, sessionsCompatibles: string[]): string | null {
  const f = resoudreFormuleVtc(formationId, creneau);
  if (!f) return null;
  if (f.corrige) return f.soir ? "L'option Soir est sélectionnée : la formation est la formule Soir (46 h), pas la formule Journée (66 h)." : "Le créneau Journée est sélectionné : la formation est la formule Journée (66 h), pas la formule Soir (46 h).";
  if (sessionLabel && !sessionsCompatibles.includes(sessionLabel)) return f.soir ? "La session choisie n'est pas une session du soir : choisissez une session du soir ou retirez la session." : "La session choisie n'est pas une session en journée : choisissez une session en journée ou retirez la session.";
  return null;
}
