/**
 * Formation qui commence avant la fin du délai de rétractation d'un particulier finançant lui-même.
 * Délai : 14 jours si le devis est signé en ligne (C. consom. L221-18), 10 jours s'il est signé au centre
 * (C. trav. L6353-5). Source unique pour les pages de devis, le PDF, le CRM et les fonctions serveur.
 * Ne bloque jamais un compte ni un accès : seule la signature du devis attend la case ou une autre session.
 */
export const DELAI_RETRACTATION_EN_LIGNE = 14;
export const DELAI_RETRACTATION_AU_CENTRE = 10;
export const TYPE_NOTIFICATION_RETRACTATION = "⚠️ Formation avant fin de rétractation";
export type ModeSignatureDevis = "en_ligne" | "au_centre";

const MOIS: Record<string, number> = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
const iso = (a: number, m: number, j: number): string | null => {
  const d = new Date(Date.UTC(a, m - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j ? d.toISOString().slice(0, 10) : null;
};

/** Jour civil à Paris d'un instant (la date de signature est toujours celle de Paris, jamais celle de l'appareil). */
export function jourParis(instant: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
}
export function ajouterJours(jourIso: string, n: number): string {
  const d = new Date(`${jourIso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export const dateFr = (jourIso: string) => jourIso.split("-").reverse().join("/");

/** Premier jour de la session écrit sur le devis. Texte illisible ou date « non confirmée » = null, jamais de date supposée. */
export function premiereDateFormation(texte: string | null | undefined): string | null {
  if (!texte || /non\s+confirm/i.test(texte)) return null;
  const s = texte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+/g, "");
  let m = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = /du\s+(\d{1,2})(?:er)?(?:\s+([a-z]+))?(?:\s+(\d{4}))?\s+au\s+(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})/.exec(s);
  if (m) {
    const moisFin = MOIS[m[5]], moisDebut = m[2] ? MOIS[m[2]] : moisFin;
    if (!moisFin || !moisDebut) return null;
    const annee = m[3] ? +m[3] : moisDebut > moisFin ? +m[6] - 1 : +m[6];
    return iso(annee, moisDebut, +m[1]);
  }
  m = /(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})/.exec(s);
  return m && MOIS[m[2]] ? iso(+m[3], MOIS[m[2]], +m[1]) : null;
}

/** Particulier qui finance lui-même : ni organisation payeuse, ni CPF, OPCO, France Travail ou entreprise. */
export function financementPersonnel(d: { organisation_id?: string | null; mode_financement?: string | null }): boolean {
  if (d.organisation_id) return false;
  const mode = (d.mode_financement ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return !/cpf|opco|france\s*travail|pole\s*emploi|entreprise|organisme|employeur/.test(mode);
}

export interface AlerteRetractation { debut: string; finDelai: string; finDelaiFr: string; delaiJours: number }

/** Alerte seulement si le premier jour de session tombe au plus tard le dernier jour du délai. */
export function alerteRetractation(p: { dateSignature: string | null; dateDebut: string | null; mode: ModeSignatureDevis; personnel: boolean }): AlerteRetractation | null {
  if (!p.personnel || !p.dateSignature || !p.dateDebut) return null;
  const delaiJours = p.mode === "en_ligne" ? DELAI_RETRACTATION_EN_LIGNE : DELAI_RETRACTATION_AU_CENTRE;
  const finDelai = ajouterJours(p.dateSignature, delaiJours);
  return p.dateDebut <= finDelai ? { debut: p.dateDebut, finDelai, finDelaiFr: dateFr(finDelai), delaiJours } : null;
}

export const texteEncadreRetractation = (a: AlerteRetractation) =>
  `Votre formation commence avant la fin de votre délai de rétractation (jusqu'au ${a.finDelaiFr}). Pour la commencer à cette date, cochez la case "commencer avant la fin du délai". Sinon, choisissez une session plus tardive.`;
export const texteBlocageRetractation = (a: AlerteRetractation) => `Cochez la case ou choisissez une session après le ${a.finDelaiFr}`;
export const texteAucunPaiement = (a: AlerteRetractation) => `Aucun paiement avant le ${a.finDelaiFr} (fin du délai de rétractation)`;
export const texteBadgeCrm = (a: AlerteRetractation) => `Début avant fin de rétractation – ne pas encaisser avant le ${a.finDelaiFr}`;
export const objetAlerteCentre = (nom: string, prenom: string) => `${TYPE_NOTIFICATION_RETRACTATION} – ${(nom || "").toUpperCase()} ${prenom || ""}`.trim();

/** Contenu de l'avertissement envoyé au centre (notification + e-mail à contact@ftransport.fr). */
export function donneesAlerteCentre(a: AlerteRetractation, p: { formation: string; caseCochee: boolean }) {
  return {
    formation: p.formation,
    date_de_debut: dateFr(a.debut),
    fin_du_delai_de_retractation: a.finDelaiFr,
    case_commencement_anticipe_cochee: p.caseCochee ? "oui" : "non",
    consigne: `Ne rien encaisser avant le ${a.finDelaiFr}`,
  };
}

/** Fiche CRM : devis signés d'un particulier dont la session commence avant la fin du délai, tant que ce délai court. */
export function alerteRetractationCrm(devis: { signed_at?: string | null; dates_formation?: string | null; organisation_id?: string | null; contrat_conditions?: unknown; consentements?: unknown; modele?: string | null }[],
  modeFinancement: string | null | undefined, aujourdhui: string): AlerteRetractation | null {
  const alertes = devis.flatMap((d) => {
    if (!d.signed_at || d.contrat_conditions) return [];
    // Preuve serveur de signature sur la plateforme = en ligne ; devis signé déposé par le centre = au centre.
    const mode: ModeSignatureDevis = d.consentements || d.modele === "devis_personnel" ? "en_ligne" : "au_centre";
    const a = alerteRetractation({ dateSignature: jourParis(d.signed_at), dateDebut: premiereDateFormation(d.dates_formation), mode,
      personnel: financementPersonnel({ organisation_id: d.organisation_id, mode_financement: modeFinancement }) });
    return a && a.finDelai >= aujourdhui ? [a] : [];
  });
  return alertes.sort((x, y) => y.finDelai.localeCompare(x.finDelai))[0] ?? null;
}
