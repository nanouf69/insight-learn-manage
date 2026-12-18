import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import VirementsSansFacture from "@/components/comptabilite/VirementsSansFacture";
import { analyserVirements } from "@/lib/comptabilite/virementsSansFacture";

const rapprocher = vi.fn();
const annuler = vi.fn();
const dejaRapproche = vi.fn();
const facturesProches = vi.fn();
vi.mock("@/lib/comptabilite/rapprochementVirements", () => ({
  rapprocherVirement: (...a: unknown[]) => rapprocher(...a), annulerRapprochementVirement: (...a: unknown[]) => annuler(...a),
  virementDejaRapproche: (...a: unknown[]) => dejaRapproche(...a), lireFacturesProches: (...a: unknown[]) => facturesProches(...a),
}));
const ecrire = vi.fn();
vi.mock("xlsx", () => ({ utils: { json_to_sheet: (l: unknown[]) => ({ lignes: l }), book_new: () => ({}), book_append_sheet: vi.fn() }, writeFile: (...a: unknown[]) => ecrire(...a) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Données fictives uniquement.
const factures = [
  { id: "x", numero: "20260601001", date_emission: "2026-06-01", client_nom: "Client fictif A", type_financement: "particulier", statut: "en_attente", montant_ht: 200, montant_ttc: 200 },
  { id: "b", numero: "BR-1", date_emission: "2026-06-01", client_nom: "Brouillon fictif", type_financement: "particulier", statut: "brouillon", montant_ht: 200, montant_ttc: 200 },
];
const transactions = [
  { id: "t1", libelle: "Formation continue", date_operation: "2026-06-05", montant: 200, banque: "Banque test" },
  { id: "t2", libelle: "Virement inconnu", date_operation: "2025-02-01", montant: 75, banque: "Banque test" },
  { id: "t3", libelle: "Payment from Services Pro", date_operation: "2026-03-01", montant: 30000, banque: "Banque test" },
];
const lignes = (liens: any[] = []) => analyserVirements({ factures, transactions, paiements: [], justificatifs: [], traces: [], lignesCdc: [], liens });
const ouvrirFormulaire = vi.fn();
const afficher = (onChange = vi.fn(), liens: any[] = []) => {
  render(<VirementsSansFacture lignes={lignes(liens)} factures={factures} nbLignesImportees={3} onChange={onChange} ouvrirFormulaire={ouvrirFormulaire} />);
  return onChange;
};

describe("Écran « Virements reçus sans facture associée »", () => {
  beforeEach(() => {
    rapprocher.mockReset(); annuler.mockReset(); ecrire.mockReset(); ouvrirFormulaire.mockReset();
    dejaRapproche.mockReset().mockResolvedValue(false); facturesProches.mockReset().mockResolvedValue([]); sessionStorage.clear();
  });

  it("met en rouge « FACTURE À FAIRE » avec compteur et total, uniquement pour l'absence confirmée ; l'ambigu reste orange sans création", () => {
    afficher();
    expect(screen.getByTestId("factures-a-faire").textContent?.replace(/\s/g, " ")).toContain("FACTURE À FAIRE : 1 encaissement — total 75,00 €");
    expect(screen.getByTestId("factures-a-faire").className).toContain("text-destructive");
    const [ambigu, aFaire] = screen.getAllByTestId("virement-ligne");
    expect(aFaire).toHaveAttribute("data-facture-a-faire", "true");
    expect(aFaire.className).toContain("text-destructive");
    expect(within(aFaire).getByText("FACTURE À FAIRE")).toBeInTheDocument();
    expect(within(aFaire).getByRole("button", { name: /Créer la facture du virement du 01\/02\/2025/ })).toBeInTheDocument();
    expect(ambigu).not.toHaveAttribute("data-facture-a-faire");
    expect(within(ambigu).getByText("Rapprochement à vérifier").className).toContain("bg-amber-500");
    expect(within(ambigu).queryByRole("button", { name: /Créer la facture/ })).toBeNull();
    fireEvent.click(screen.getByTestId("virements-resume-non_commercial"));
    expect(screen.queryByRole("button", { name: /Créer la facture/ })).toBeNull();
  });

  it("« Créer la facture » relit les doublons puis transmet au formulaire seulement les données du virement", async () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: /Créer la facture du virement du 01\/02\/2025/ }));
    const dialogue = await screen.findByRole("dialog");
    await within(dialogue).findByText(/Dernier contrôle : aucune facture existante/);
    expect(dejaRapproche).toHaveBeenCalledWith(["t2"]);
    expect(facturesProches).toHaveBeenCalledWith(7500, null);
    expect(ouvrirFormulaire).not.toHaveBeenCalled();
    fireEvent.click(within(dialogue).getByRole("button", { name: "Ouvrir le formulaire de facturation" }));
    expect(ouvrirFormulaire).toHaveBeenCalledWith("/?section=factures");
    expect(JSON.parse(sessionStorage.getItem("facture_depuis_virement_v1")!)).toEqual({
      transactionId: "t2", transactionIds: ["t2"], datePaiement: "2025-02-01", montant: 7500, banque: "Banque test",
      emetteur: expect.any(String), libelle: "Virement inconnu", reference: "", apprenantId: null, apprenantNom: null,
    });
    expect(rapprocher).not.toHaveBeenCalled();
  });

  it("exige une vérification explicite quand une facture proche existe, et bloque si le virement est déjà rapproché ou le contrôle impossible", async () => {
    facturesProches.mockResolvedValue([{ id: "p", numero: "20250201009", client_nom: "Client fictif B", montant_ttc: 75, date_emission: "2025-01-20", statut: "en_attente" }]);
    const onChange = afficher();
    const bouton = () => screen.getByRole("button", { name: /Créer la facture du virement du 01\/02\/2025/ });
    fireEvent.click(bouton());
    let dialogue = await screen.findByRole("dialog");
    await within(dialogue).findByText(/1 facture existe déjà et pourrait correspondre/);
    const ouvrir = within(dialogue).getByRole("button", { name: "Ouvrir le formulaire de facturation" });
    expect(ouvrir).toBeDisabled();
    fireEvent.click(within(dialogue).getByRole("checkbox"));
    expect(ouvrir).toBeEnabled();
    fireEvent.click(within(dialogue).getByRole("button", { name: "Fermer" }));

    dejaRapproche.mockResolvedValue(true);
    fireEvent.click(bouton());
    dialogue = await screen.findByRole("dialog");
    await within(dialogue).findByText(/déjà rapproché à une facture/);
    expect(within(dialogue).getByRole("button", { name: "Ouvrir le formulaire de facturation" })).toBeDisabled();
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialogue).getByRole("button", { name: "Fermer" }));

    dejaRapproche.mockRejectedValue(new Error("lecture refusée"));
    fireEvent.click(bouton());
    dialogue = await screen.findByRole("dialog");
    await within(dialogue).findByText(/Contrôle des doublons impossible/);
    expect(within(dialogue).getByRole("button", { name: "Ouvrir le formulaire de facturation" })).toBeDisabled();
    expect(ouvrirFormulaire).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("facture_depuis_virement_v1")).toBeNull();
  });

  it("affiche par défaut les virements sans facture, avec nombre, total et résumé par résultat", () => {
    afficher();
    expect(screen.getAllByTestId("virement-ligne")).toHaveLength(2);
    expect(screen.getByTestId("virements-total").textContent?.replace(/\s/g, " ")).toContain("2 virements — total 275,00 €");
    expect(screen.getByTestId("virements-resume-non_commercial").textContent?.replace(/\s/g, " ")).toContain("30 000,00 €");
    expect(screen.getByTestId("virements-perimetre").textContent).toContain("3 virements analysés");
    fireEvent.click(screen.getByTestId("virements-resume-non_commercial"));
    expect(screen.getAllByTestId("virement-ligne")).toHaveLength(1);
    expect(screen.getByText("Transfert interne entre vos comptes.")).toBeInTheDocument();
  });

  it("exporte en Excel exactement les lignes affichées", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: /Exporter en Excel/ }));
    expect(ecrire).toHaveBeenCalledTimes(1);
    expect(ecrire.mock.calls[0][1]).toBe("virements-recus-toutes-annees-sans_facture.xlsx");
  });

  it("rapproche manuellement une seule fois, même après un double clic, sans proposer les brouillons", async () => {
    let finir: (v: string) => void = () => {};
    rapprocher.mockReturnValue(new Promise<string>(r => { finir = r; }));
    const onChange = afficher();
    fireEvent.click(screen.getByRole("button", { name: /Rapprocher le virement du 05\/06\/2026/ }));
    const dialogue = await screen.findByRole("dialog");
    expect(within(dialogue).getByRole("radio", { name: /20260601001/ })).toHaveAttribute("aria-checked", "true");
    fireEvent.change(within(dialogue).getByLabelText("Rechercher une facture (n° ou client)"), { target: { value: "fictif" } });
    expect(within(dialogue).queryByRole("radio", { name: /BR-1/ })).toBeNull();
    const bouton = within(dialogue).getByRole("button", { name: "Rapprocher à la facture 20260601001" });
    fireEvent.click(bouton); fireEvent.click(bouton);
    expect(rapprocher).toHaveBeenCalledTimes(1);
    expect(rapprocher.mock.calls[0].slice(0, 2)).toEqual(["t1", "x"]);
    expect(rapprocher.mock.calls[0][2]).toMatch(/^[0-9a-f-]{36}$/);
    finir("lien");
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
  });

  it("garde le virement à rapprocher quand le serveur refuse, et n'offre que l'annulation sur un rapprochement manuel", async () => {
    rapprocher.mockRejectedValue(new Error("Ce virement est déjà rapproché à une facture."));
    const onChange = afficher();
    fireEvent.click(screen.getByRole("button", { name: /Rapprocher le virement du 05\/06\/2026/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Rapprocher à la facture 20260601001" }));
    await waitFor(() => expect(rapprocher).toHaveBeenCalledTimes(1));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("montre un rapprochement manuel comme facture retrouvée, annulable sans autre action", () => {
    afficher(vi.fn(), [{ id: "l1", transaction_id: "t1", facture_id: "x", cree_le: "2026-12-18T10:00:00Z", annule_le: null }]);
    expect(screen.getAllByTestId("virement-ligne")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("virements-resume-retrouvee"));
    expect(screen.getByText(/Rapprochement manuel du 18\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Annuler le rapprochement manuel/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rapprocher le virement/ })).toBeNull();
  });
});
