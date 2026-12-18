/** Polices du parc déclarées par le dirigeant : registre commun client/serveur. Aucune assurance transférée entre véhicules. */
export interface PoliceVehicule {
  cle: string; immatriculation: string; vehicule: string; assureur: string; agent: string;
  numeroPolice: string; contrat: string; versionCp: string; attestationDu: string;
  validiteDebut: string; validiteFin: string; usageDeclare: string;
  garanties: { libelle: string; souscrite: boolean | "legale"; franchise: string; plafond?: string }[];
  documentsReferencesAbsents: string[]; piecesOriginalesTeleversees: boolean;
  /** Statut de l'usage location : jamais « autorisé » sans confirmation écrite de l'assureur. */
  usageLocation: "a_confirmer_par_ecrit";
}

export const POLICES: PoliceVehicule[] = [{
  cle: "axa-10832847704-cp-2026-07-30", immatriculation: "HK-870-BF", vehicule: "KIA Sportage V 1.6 T-GDI 245 PHEV A (1re circulation 03/2026)",
  assureur: "AXA (agent Olivier HEIM)", agent: "Olivier HEIM", numeroPolice: "10832847704", contrat: "0000010832847704",
  versionCp: "Conditions particulières Automobile Entreprise, effet 30/07/2026 (14 pages)", attestationDu: "2026-08-21",
  validiteDebut: "2026-05-01", validiteFin: "2027-04-30",
  usageDeclare: "Auto-école ; aucun transport onéreux de personnes ou de marchandises ; conduite élève sous la garde du moniteur",
  garanties: [
    { libelle: "Responsabilité civile automobile", souscrite: true, franchise: "Sans franchise", plafond: "Corporels illimités ; matériels et immatériels consécutifs 100 000 000 €" },
    { libelle: "RC fonctionnement", souscrite: true, franchise: "500 €" },
    { libelle: "RC atteintes à l'environnement", souscrite: true, franchise: "1 500 €" },
    { libelle: "Dommages accidentels", souscrite: true, franchise: "700 €" },
    { libelle: "Incendie, explosion, attentats, grêle, tempête", souscrite: true, franchise: "700 €" },
    { libelle: "Vol", souscrite: true, franchise: "700 €" },
    { libelle: "Bris de glace", souscrite: true, franchise: "100 €" },
    { libelle: "Catastrophes naturelles", souscrite: "legale", franchise: "Franchise légale" },
    { libelle: "Assistance technique", souscrite: true, franchise: "Selon annexe 460.003E (non fournie)" },
    { libelle: "Remorquage", souscrite: false, franchise: "—" },
    { libelle: "Véhicule de remplacement", souscrite: false, franchise: "—" },
    { libelle: "Protection juridique option 1", souscrite: true, franchise: "Selon CG 460.004C (non fournies)", plafond: "10 000 €" },
    { libelle: "Pertes financières", souscrite: false, franchise: "—" },
  ],
  documentsReferencesAbsents: ["Conditions générales Atouts Parc n°460.002I", "Annexe Assistance 460.003E", "Protection juridique 460.004C", "Clause bonus-malus 460.005A"],
  piecesOriginalesTeleversees: false,
  usageLocation: "a_confirmer_par_ecrit",
}];
