/**
 * Formulaire court du contrat de location pour examen : règles partagées par l'application et le serveur
 * (aucune dépendance). Rien n'est inventé : tarifs, adresses et médiateur dictés par le dirigeant le 18/12/2026.
 */
export const EXAMENS_LOCATION = {
  taxi: { libelle: "TAXI", prixTtc: 149 },
  vtc: { libelle: "VTC", prixTtc: 100 },
} as const;
export type ExamenLocation = keyof typeof EXAMENS_LOCATION;

export const OPTIONS_REMISE = {
  A: {
    titre: "Option A — livraison et reprise par FTRANSPORT", adresse: "66 rue Smith, 69002 Lyon",
    clause: "Option A : le véhicule est livré au locataire puis repris par FTRANSPORT au 66 rue Smith, 69002 Lyon.",
  },
  B: {
    titre: "Option B — retrait et dépôt par le candidat", adresse: "86 route de Genas, 69003 Lyon",
    clause: "Option B : le locataire retire le véhicule puis le dépose lui-même au 86 route de Genas, 69003 Lyon.",
  },
} as const;
export type OptionRemise = keyof typeof OPTIONS_REMISE;

export const MEDIATEUR_CONSOMMATION = "CM2C, 49 rue de Ponthieu, 75008 Paris, www.cm2c.net";

/** Alerte administrateur (jamais bloquante) tant que l'accord écrit de l'assureur n'est pas renseigné. */
export const ALERTE_ACCORD_ECRIT_ASSUREUR =
  "Accord écrit d'AXA pour la location non renseigné : le contrat n'affirme pas que la location est couverte ou autorisée par AXA. Vérifiez auprès d'AXA avant la remise du véhicule.";

export interface ZoneSignature { page: number; x: number; y: number; w: number; h: number }
export interface ResumeEnvoiLocation {
  version: string;
  client: { nom: string; adresse: string; telephone: string; email: string };
  examen: ExamenLocation | "";
  prixTtc: string;
  dateExamen: string;
  heureExamen: string;
  option: OptionRemise | "";
  vehicule: { duParc: boolean; libelle: string; immatriculation: string };
  /** Police enregistrée pour CE véhicule ; null = aucune (envoi bloqué). */
  police: { assureur: string; numero: string; validiteDebut: string; validiteFin: string } | null;
  accordEcritAssureur: boolean;
  depotGarantie: number;
  zoneSignature?: ZoneSignature | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const plein = (s: unknown) => typeof s === "string" && s.trim().length > 0;

/** Seuls motifs qui bloquent l'envoi pour signature. Permis, état des lieux, caution, détail d'assurance : facultatifs. */
export function blocagesEnvoiLocation(r: ResumeEnvoiLocation): string[] {
  const b: string[] = [];
  if (!plein(r.client?.nom)) b.push("Nom du client");
  if (!plein(r.client?.adresse)) b.push("Adresse du client");
  if (!plein(r.client?.telephone)) b.push("Téléphone du client");
  if (!EMAIL.test((r.client?.email ?? "").trim())) b.push("E-mail du client");
  if (r.examen !== "taxi" && r.examen !== "vtc") b.push("Examen : TAXI ou VTC");
  const prix = Number(String(r.prixTtc ?? "").replace(",", "."));
  if (!plein(r.prixTtc) || !Number.isFinite(prix) || prix <= 0) b.push("Prix de location TTC");
  if (!DATE.test(r.dateExamen ?? "")) b.push("Date de l'examen");
  if (!HEURE.test(r.heureExamen ?? "")) b.push("Heure de l'examen");
  if (r.option !== "A" && r.option !== "B") b.push("Option A ou B (remise du véhicule)");
  if (!r.vehicule?.duParc || !plein(r.vehicule?.immatriculation)) b.push("Véhicule du parc");
  else if (!r.police || !plein(r.police.assureur) || !plein(r.police.numero)) b.push("Aucune police d'assurance enregistrée pour ce véhicule");
  else if (DATE.test(r.dateExamen ?? "") && (!DATE.test(r.police.validiteDebut) || !DATE.test(r.police.validiteFin) || r.dateExamen < r.police.validiteDebut || r.dateExamen > r.police.validiteFin))
    b.push("La police enregistrée ne couvre pas la date de l'examen");
  return b;
}
