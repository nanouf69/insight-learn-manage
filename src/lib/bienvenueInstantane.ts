/**
 * Instantané immuable du dossier de bienvenue au moment de la validation (étape 12).
 * Textes intégraux tels qu'affichés à l'apprenant, état réel de chaque case, date/heure
 * réelles, versions applicables, signature et adresse e-mail confirmée.
 * Une case absente n'est jamais présentée comme cochée ; les anciens dossiers (sans
 * instantané) restent rendus par l'ancien circuit, sans reconstitution.
 */
import type { EngagementsResultats } from '@/lib/bienvenueEngagementsResultats';
import type { ReglesConfirmees } from '@/lib/bienvenueRegles';
import { OBLIGATION_ELEARNING_CLE, type ObligationElearningAcceptee } from '@/lib/bienvenueObligationElearning';

/** Must equal OBLIGATION_ELEARNING_VERSION: the server picks its checks from this version. */
export const INSTANTANE_BIENVENUE_VERSION = '2026-12-04-2';

export const TEXTES_BIENVENUE = {
  responsable_contact_centre: "Je reconnais être responsable de contacter le centre par email à contact@ftransport.fr ou par téléphone au 04 28 29 60 91 le premier jour de la publication des résultats de mon examen théorique pour la suite des démarches.",
  contact_si_deplace: "Je m'engage à contacter immédiatement le centre par email à contact@ftransport.fr ou par téléphone au 04 28 29 60 91 si je déplace ou annule mon examen. Sans cette information, le centre ne peut pas garantir une formation de qualité adaptée à ma nouvelle date.",
  mobilite_taxi: "ATTENTION (TAXI) : Je reconnais que je pourrai exercer uniquement dans le département dans lequel j'ai réussi mon examen. Pour exercer dans un autre département, une formation de mobilité de 14h sera obligatoire dans le département où je souhaite poursuivre mon activité de taxi.",
  parcours_chauffeur: "J'ai bien pris en compte le parcours pour devenir chauffeur Taxi ou VTC.",
  b2_vierge: "Je confirme que mon casier judiciaire (B2) est vierge et ne comporte aucune condamnation incompatible avec l'exercice de la profession de conducteur VTC/Taxi.",
  email_confirme: "Veuillez vérifier votre adresse e-mail. Celle-ci sera utilisée pour recevoir vos convocations, vos dates d'entraînement pratique et les communications du centre de formation.",
} as const;

export const LIBELLES_ETAPES_BIENVENUE: Record<string, string> = {
  etape_3_departement: "Étape 3 — Département d'examen confirmé",
  etape_4_type_epreuve: "Étape 4 — Type d'épreuve confirmé",
  etape_5_date_examen: "Étape 5 — Date d'examen confirmée",
  etape_6_formulaire: 'Étape 6 — Formulaire CMA rempli',
  etape_7_mot_de_passe: 'Étape 7 — Mot de passe créé',
  etape_8_email_validation: "Étape 8 — E-mail de validation reçu",
  etape_9_activation_compte: 'Étape 9 — Compte activé',
  etape_10_documents: 'Étape 10 — Documents déposés',
};

export type CaseInstantane = { etape: string; cle: string; texte: string; coche: boolean; version?: string };

export interface InstantaneBienvenue {
  version: string;
  valide_le: string; // instant réel de validation (ISO)
  cases: CaseInstantane[];
  signature: { presente: boolean; signee_le: string | null };
  email: { adresse: string; ancienne_adresse: string | null; confirmee: boolean; confirmee_le: string | null; texte: string };
}

export interface EntreeInstantane {
  valideLe: string;
  isTaxi: boolean;
  /** valeurs brutes enregistrées ; `undefined` = information absente, jamais cochée */
  responsableContactCentre?: boolean;
  contactSiDeplaceAck?: boolean;
  mobiliteTaxiAck?: boolean;
  etapes: Record<string, boolean | undefined>;
  parcoursAck: boolean;
  b2Vierge: boolean;
  engagementsResultats?: EngagementsResultats;
  reglesSupplementaires?: ReglesConfirmees | null;
  engagementsElearningLignes?: string[];
  obligationElearning?: ObligationElearningAcceptee;
  signaturePresente: boolean;
  email: { adresse: string; ancienne_adresse: string | null; confirmee_le: string | null };
}

export function construireInstantaneBienvenue(e: EntreeInstantane): InstantaneBienvenue {
  const cases: CaseInstantane[] = [];
  for (const [cle, coche] of Object.entries(e.etapes)) {
    cases.push({ etape: cle.match(/etape_(\d+)/)?.[1] ?? '?', cle, texte: LIBELLES_ETAPES_BIENVENUE[cle] ?? cle, coche: coche === true });
  }
  cases.push({ etape: '11', cle: 'responsable_contact_centre', texte: TEXTES_BIENVENUE.responsable_contact_centre, coche: e.responsableContactCentre === true });
  cases.push({ etape: '11', cle: 'contact_si_deplace', texte: TEXTES_BIENVENUE.contact_si_deplace, coche: e.contactSiDeplaceAck === true });
  if (e.isTaxi) cases.push({ etape: '11', cle: 'mobilite_taxi', texte: TEXTES_BIENVENUE.mobilite_taxi, coche: e.mobiliteTaxiAck === true });
  (e.engagementsElearningLignes ?? []).forEach((t, i) => cases.push({ etape: '12', cle: `engagement_elearning_${i + 1}`, texte: t, coche: true }));
  if (e.obligationElearning) cases.push({ etape: '12', cle: e.obligationElearning.cle ?? OBLIGATION_ELEARNING_CLE, texte: e.obligationElearning.texte, coche: e.obligationElearning.coche === true, version: e.obligationElearning.version });
  for (const r of e.reglesSupplementaires?.regles ?? []) {
    cases.push({ etape: '12', cle: `regle_${(r as { id?: string }).id ?? cases.length}`, texte: r.texte, coche: r.coche === true, version: String(e.reglesSupplementaires!.version) });
  }
  (e.engagementsResultats?.cases ?? []).forEach((c, i) => cases.push({ etape: '12', cle: `resultats_${i + 1}`, texte: c.texte, coche: c.coche === true, version: e.engagementsResultats!.version }));
  cases.push({ etape: '12', cle: 'parcours_chauffeur', texte: TEXTES_BIENVENUE.parcours_chauffeur, coche: e.parcoursAck === true });
  cases.push({ etape: '12', cle: 'b2_vierge', texte: TEXTES_BIENVENUE.b2_vierge, coche: e.b2Vierge === true });
  const confirmee = !!e.email.confirmee_le && !!e.email.adresse;
  cases.push({ etape: '12', cle: 'email_confirme', texte: `${TEXTES_BIENVENUE.email_confirme} Adresse confirmée : ${e.email.adresse || '—'}`, coche: confirmee });
  return Object.freeze({
    version: INSTANTANE_BIENVENUE_VERSION,
    valide_le: e.valideLe,
    cases,
    signature: { presente: e.signaturePresente, signee_le: e.signaturePresente ? e.valideLe : null },
    email: { ...e.email, confirmee, texte: TEXTES_BIENVENUE.email_confirme },
  }) as InstantaneBienvenue;
}

export function estInstantaneBienvenue(v: unknown): v is InstantaneBienvenue {
  const x = v as InstantaneBienvenue;
  return !!x && typeof x === 'object' && typeof x.version === 'string' && typeof x.valide_le === 'string' && Array.isArray(x.cases);
}

const fmt = (iso: string | null) => {
  if (!iso) return 'non enregistrée';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'non enregistrée' : d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'medium' });
};

/** Lignes imprimables fidèles à l'instantané (aucune donnée ajoutée). */
export function lignesInstantaneBienvenue(i: InstantaneBienvenue): string[] {
  const l: string[] = [
    `Dossier validé le ${fmt(i.valide_le)} (heure de Paris) — instantané version ${i.version}`,
  ];
  for (const c of i.cases) l.push(c.cle.startsWith('etape_') ? `[${c.coche ? 'X' : ' '}] ${c.texte}` : `[${c.coche ? 'X' : ' '}] Étape ${c.etape}${c.version ? ` (version ${c.version})` : ''} : ${c.texte}`);
  l.push(`Signature de l'apprenant : ${i.signature.presente ? `effectuée le ${fmt(i.signature.signee_le)}` : 'absente'}`);
  l.push(`Adresse e-mail définitive : ${i.email.adresse || '—'}${i.email.confirmee ? ` — confirmée le ${fmt(i.email.confirmee_le)}` : ' — non confirmée'}${i.email.ancienne_adresse && i.email.ancienne_adresse !== i.email.adresse ? ` (ancienne adresse : ${i.email.ancienne_adresse})` : ''}`);
  return l;
}
