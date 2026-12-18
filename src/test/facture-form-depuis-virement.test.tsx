import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// Données fictives uniquement ; aucun accès au serveur réel.
const insertions: any[] = [];
const tables: Record<string, any[]> = {
  apprenants: [{ id: "ap1", nom: "Dupontel", prenom: "Marius", email: "marius@exemple.test", formation_choisie: "vtc", montant_ttc: 549, date_debut_formation: "2026-05-01", date_fin_formation: "2026-05-30" }],
};
vi.mock("@/integrations/supabase/client", () => {
  const requete = (table: string) => {
    const q: any = {
      insert: (p: any) => { insertions.push({ table, p }); return Promise.resolve({ error: null }); },
      then: (ok: any, ko: any) => Promise.resolve({ data: tables[table] ?? [], error: null }).then(ok, ko),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
    };
    for (const m of ["select", "order", "range", "eq", "in", "is", "limit", "not"]) q[m] = () => q;
    return q;
  };
  return { supabase: { from: (t: string) => requete(t), rpc: vi.fn() } };
});
vi.mock("@/lib/comptabilite/numeroFacture", () => ({ reserveNumeroFacture: async () => "20261218001" }));
const dejaRapproche = vi.fn();
const rapprocher = vi.fn();
const idParNumero = vi.fn();
vi.mock("@/lib/comptabilite/rapprochementVirements", () => ({
  virementDejaRapproche: (...a: unknown[]) => dejaRapproche(...a), rapprocherVirement: (...a: unknown[]) => rapprocher(...a), idFactureParNumero: (...a: unknown[]) => idParNumero(...a),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { FactureForm } from "@/components/factures/FactureForm";
import { aujourdhuiParis, deposerVirementAFacturer } from "@/lib/comptabilite/factureDepuisVirement";

const virement = { transactionId: "t1", transactionIds: ["t1", "t1bis"], datePaiement: "2026-03-18", montant: 54900, banque: "Banque test", emetteur: "Marius Dupontel", libelle: "VIR DE MARIUS DUPONTEL", reference: "REF ABC", apprenantId: "ap1", apprenantNom: "Marius Dupontel" };
const afficher = () => render(<MemoryRouter><FactureForm /></MemoryRouter>);
const valider = async () => {
  fireEvent.click(screen.getByRole("button", { name: /Enregistrer en comptabilité/ }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Confirmer" }));
};

describe("Formulaire de facturation ouvert depuis une « facture à faire »", () => {
  beforeEach(() => {
    insertions.length = 0; sessionStorage.clear(); Object.values(toast).forEach(f => f.mockReset());
    dejaRapproche.mockReset().mockResolvedValue(false); rapprocher.mockReset().mockResolvedValue("lien"); idParNumero.mockReset().mockResolvedValue("f-nouvelle");
  });

  it("sans virement transmis, le formulaire reste inchangé", async () => {
    afficher();
    expect(screen.queryByTestId("facture-depuis-virement")).toBeNull();
  });

  it("préremplit montant encaissé, date de paiement, référence et apprenant ; date de facturation = aujourd'hui", async () => {
    deposerVirementAFacturer(virement);
    afficher();
    const bandeau = await screen.findByTestId("facture-depuis-virement");
    expect(bandeau.textContent).toContain("549,00 €");
    expect(bandeau.textContent).toContain("18/03/2026");
    expect(bandeau.textContent).toContain("REF ABC");
    expect(bandeau.textContent).toContain("Marius Dupontel");
    expect(sessionStorage.getItem("facture_depuis_virement_v1")).toBeNull();
    expect((screen.getByLabelText("Date de paiement") as HTMLInputElement).value).toBe("2026-03-18");
    expect(screen.getByDisplayValue(aujourdhuiParis())).toBeInTheDocument();
    expect(insertions).toHaveLength(0);
  });

  it("après confirmation : crée la facture à la date du jour, payée à la date du virement, puis l'associe une seule fois au virement", async () => {
    deposerVirementAFacturer(virement);
    afficher();
    await screen.findByTestId("facture-depuis-virement");
    await waitFor(() => expect(screen.getByTestId("facture-depuis-virement").textContent).toContain("total actuel : 549.00 €"));
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer en comptabilité/ }));
    const dialogue = await screen.findByRole("alertdialog");
    expect(within(dialogue).getByTestId("confirmation-virement").textContent).toContain("549,00 €");
    expect(insertions).toHaveLength(0);
    fireEvent.click(within(dialogue).getByRole("button", { name: "Confirmer" }));
    await waitFor(() => expect(rapprocher).toHaveBeenCalledTimes(1));
    expect(dejaRapproche).toHaveBeenCalledWith(["t1", "t1bis"]);
    expect(insertions).toHaveLength(1);
    expect(insertions[0].p).toMatchObject({ numero: "20261218001", date_emission: aujourdhuiParis(), statut: "payee", date_paiement: "2026-03-18", apprenant_id: "ap1", montant_ttc: 549, montant_tva: 0 });
    expect(rapprocher.mock.calls[0].slice(0, 2)).toEqual(["t1", "f-nouvelle"]);
    await waitFor(() => expect(screen.queryByTestId("facture-depuis-virement")).toBeNull());
  });

  it("ne crée rien si le virement a été rapproché entre-temps", async () => {
    deposerVirementAFacturer(virement);
    dejaRapproche.mockResolvedValue(true);
    afficher();
    await screen.findByTestId("facture-depuis-virement");
    await waitFor(() => expect(screen.getByTestId("facture-depuis-virement").textContent).toContain("total actuel : 549.00 €"));
    await valider();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("aucune nouvelle facture n'a été créée")));
    expect(insertions).toHaveLength(0);
    expect(rapprocher).not.toHaveBeenCalled();
  });

  it("refuse une date de facturation antérieure à aujourd'hui (pas d'antidatage)", async () => {
    deposerVirementAFacturer(virement);
    afficher();
    await screen.findByTestId("facture-depuis-virement");
    await waitFor(() => expect(screen.getByTestId("facture-depuis-virement").textContent).toContain("total actuel : 549.00 €"));
    fireEvent.change(screen.getByDisplayValue(aujourdhuiParis()), { target: { value: "2026-03-18" } });
    await valider();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("ne peut pas être antérieure")));
    expect(insertions).toHaveLength(0);
    expect(rapprocher).not.toHaveBeenCalled();
  });

  it("si l'association échoue après création, le dit clairement sans recréer ni supprimer la facture", async () => {
    deposerVirementAFacturer(virement);
    rapprocher.mockRejectedValue(new Error("refus"));
    afficher();
    await screen.findByTestId("facture-depuis-virement");
    await waitFor(() => expect(screen.getByTestId("facture-depuis-virement").textContent).toContain("total actuel : 549.00 €"));
    await valider();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("ne recréez pas la facture"), expect.anything()));
    expect(insertions).toHaveLength(1);
  });
});
