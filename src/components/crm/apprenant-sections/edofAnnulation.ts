export type ConfirmationPortailEdof = "jamais_declaree" | "annulee_sur_edof";

export const CONFIRMATIONS_PORTAIL_EDOF: Array<{ valeur: ConfirmationPortailEdof; libelle: string }> = [
  { valeur: "jamais_declaree", libelle: "La fin de formation n'a pas été déclarée sur le portail EDOF." },
  { valeur: "annulee_sur_edof", libelle: "La déclaration de fin de formation a été annulée sur le portail EDOF." },
];

export function erreurDemandeAnnulationEdof(motif: string, confirmation: string): string | null {
  if (!confirmation) return "Confirmez la situation réelle sur le portail EDOF.";
  if (confirmation !== "jamais_declaree" && confirmation !== "annulee_sur_edof") {
    return "Confirmation du portail EDOF non reconnue.";
  }
  if (!motif.trim()) return "Le motif de l'annulation est obligatoire.";
  return null;
}

export function libelleConfirmationPortailEdof(valeur: string | null): string | null {
  return CONFIRMATIONS_PORTAIL_EDOF.find((item) => item.valeur === valeur)?.libelle ?? null;
}
