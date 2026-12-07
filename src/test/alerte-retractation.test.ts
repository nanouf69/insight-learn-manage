import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: async () => ({ data: [], error: null }) } }));
vi.mock("@/assets/tampon-ftransport.png?inline", () => ({ default: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==" }));
import { alerteRetractation, alerteRetractationCrm, donneesAlerteCentre, financementPersonnel, jourParis, objetAlerteCentre, premiereDateFormation, texteAucunPaiement, texteBadgeCrm, texteBlocageRetractation, texteEncadreRetractation } from "@/lib/devis/alerteRetractation";
import { buildCanonicalDevisPDF } from "@/lib/pdf/devis-canonical";

const base = { dateSignature: "2026-12-07", mode: "en_ligne" as const, personnel: true };
describe("formation avant la fin du délai de rétractation", () => {
  it("14 jours si signé en ligne, 10 jours si signé au centre", () => {
    expect(alerteRetractation({ ...base, dateDebut: "2026-12-15" })).toMatchObject({ finDelai: "2026-12-21", finDelaiFr: "21/12/2026", delaiJours: 14 });
    expect(alerteRetractation({ ...base, mode: "au_centre", dateDebut: "2026-12-15" })).toMatchObject({ finDelai: "2026-12-17", delaiJours: 10 });
  });
  it("alerte jusqu'au dernier jour du délai inclus, plus aucune le lendemain", () => {
    expect(alerteRetractation({ ...base, dateDebut: "2026-12-21" })).not.toBeNull();
    expect(alerteRetractation({ ...base, dateDebut: "2026-12-22" })).toBeNull();
    expect(alerteRetractation({ ...base, mode: "au_centre", dateDebut: "2026-12-18" })).toBeNull();
  });
  it("ne s'applique pas aux financements CPF, OPCO, France Travail ou entreprise", () => {
    for (const mode_financement of ["cpf", "CPF", "OPCO", "France Travail", "Pôle emploi", "entreprise", "organisme"]) expect(financementPersonnel({ mode_financement })).toBe(false);
    expect(financementPersonnel({ organisation_id: "org-1", mode_financement: "personnel" })).toBe(false);
    expect(financementPersonnel({ mode_financement: "personnel" })).toBe(true);
    expect(alerteRetractation({ ...base, personnel: false, dateDebut: "2026-12-08" })).toBeNull();
  });
  it("sans date de session lisible, aucune alerte ni date inventée", () => {
    expect(alerteRetractation({ ...base, dateDebut: null })).toBeNull();
    expect(premiereDateFormation("Date souhaitée non confirmée : 18/12/2026")).toBeNull();
    expect(premiereDateFormation("À compléter")).toBeNull();
    expect(premiereDateFormation("31 février 2027")).toBeNull();
  });
  it("lit le premier jour des sessions telles qu'écrites sur les devis", () => {
    expect(premiereDateFormation("Du lundi 11 au vendredi 22 janvier 2027")).toBe("2027-01-11");
    expect(premiereDateFormation("Du 11 au 24 janvier 2027")).toBe("2027-01-11");
    expect(premiereDateFormation("Du 28 décembre au 8 janvier 2027")).toBe("2026-12-28");
    expect(premiereDateFormation("17 octobre 2026")).toBe("2026-10-17");
    expect(premiereDateFormation("18/12/2026")).toBe("2026-12-18");
    expect(premiereDateFormation("2026-12-18")).toBe("2026-12-18");
  });
  it("la date de signature est le jour de Paris", () => expect(jourParis("2026-12-07T23:30:00Z")).toBe("2026-12-08"));
  it("textes exacts de l'encadré, du blocage, du devis, du badge et de l'e-mail", () => {
    const a = alerteRetractation({ ...base, dateDebut: "2026-12-15" })!;
    expect(texteEncadreRetractation(a)).toBe("Votre formation commence avant la fin de votre délai de rétractation (jusqu'au 21/12/2026). Pour la commencer à cette date, cochez la case \"commencer avant la fin du délai\". Sinon, choisissez une session plus tardive.");
    expect(texteBlocageRetractation(a)).toBe("Cochez la case ou choisissez une session après le 21/12/2026");
    expect(texteAucunPaiement(a)).toBe("Aucun paiement avant le 21/12/2026 (fin du délai de rétractation)");
    expect(texteBadgeCrm(a)).toBe("Début avant fin de rétractation – ne pas encaisser avant le 21/12/2026");
    expect(objetAlerteCentre("Test", "Alice")).toBe("⚠️ Formation avant fin de rétractation – TEST Alice");
    expect(donneesAlerteCentre(a, { formation: "Formation VTC", caseCochee: false })).toEqual({ formation: "Formation VTC", date_de_debut: "15/12/2026", fin_du_delai_de_retractation: "21/12/2026", case_commencement_anticipe_cochee: "non", consigne: "Ne rien encaisser avant le 21/12/2026" });
  });
  it("badge CRM : devis signé d'un particulier seulement, tant que le délai court", () => {
    const d = { signed_at: "2026-12-07T10:00:00Z", dates_formation: "Du 14 au 18 décembre 2026", modele: "devis_personnel" };
    expect(alerteRetractationCrm([d], "personnel", "2026-12-10")?.finDelai).toBe("2026-12-21");
    expect(alerteRetractationCrm([d], "personnel", "2026-12-22")).toBeNull();
    expect(alerteRetractationCrm([d], "cpf", "2026-12-10")).toBeNull();
    expect(alerteRetractationCrm([{ ...d, signed_at: null }], "personnel", "2026-12-10")).toBeNull();
    expect(alerteRetractationCrm([{ ...d, organisation_id: "org" }], "personnel", "2026-12-10")).toBeNull();
    expect(alerteRetractationCrm([{ ...d, contrat_conditions: { x: 1 } }], "personnel", "2026-12-10")).toBeNull();
    // Devis papier signé déposé par le centre : 10 jours.
    expect(alerteRetractationCrm([{ ...d, modele: "vtc_complet" }], "personnel", "2026-12-10")?.finDelai).toBe("2026-12-17");
  });
  it("PDF : la mention « Aucun paiement avant » n'apparaît que si elle est fournie", () => {
    const entree = { numDevis: "DEV-TEST", dateDevis: new Date("2026-12-07"), dateValidite: new Date("2027-02-05"), client: { prenom: "Alice", nom: "TEST" }, typeFinancement: "personnel" as const,
      formation: { designation: "Formation VTC", duree: "66 heures", agrement: "n° VTC16-15", type: "vtc" as const }, lignes: [{ designation: "Formation VTC", quantite: 1, prixUnitaire: 1099 }], sessionDate: "Du 14 au 18 décembre 2026" };
    const texte = (extra: object) => buildCanonicalDevisPDF({ ...entree, ...extra } as never).output();
    expect(texte({ aucunPaiementAvant: "Aucun paiement avant le 21/12/2026 (fin du délai de rétractation)" })).toContain("Aucun paiement avant le 21/12/2026 \\(fin du delai de retractation\\)");
    expect(texte({})).not.toContain("Aucun paiement avant");
  });
});
