import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PanneauComposition from "@/components/comptabilite/PanneauComposition";
import { composer } from "@/lib/comptabilite/compositionMontants";

const ligne = (cle: string, extra = {}) => ({
  cle, factureId: cle, numero: `2026000000${cle}`, date: "2026-05-29", client: "Client fictif", apprenant: "—", montant: 20000, statut: "—", reglement: null,
  datesBanque: [], datesBanqueDossier: [], datesBanqueAutres: [], ...extra,
});

describe("Panneau des factures : dates bancaires hors CPF", () => {
  it("affiche la date et la preuve, et garde la mention rouge quand rien n'est retrouvé", () => {
    const composition = composer("Hors CPF fictif", [
      ligne("1", { datesBanqueAutres: [{ date: "2026-06-25", preuve: "paiement" }] }),
      ligne("2", { datesBanqueAutres: [{ date: "2026-10-21", preuve: "nom" }, { date: "2026-12-17", preuve: "numero" }] }),
      ligne("3"),
    ]);
    render(<MemoryRouter><PanneauComposition ouverture={{ composition, montantClique: composition.total }} onFermer={() => {}} /></MemoryRouter>);
    const l1 = screen.getByRole("row", { name: /20260000001/ });
    expect(within(l1).getByText("25/06/2026")).toBeInTheDocument();
    expect(within(l1).getByText("Compte bancaire — même date et même montant que le paiement enregistré")).toBeInTheDocument();
    expect(within(l1).queryByText("Date bancaire non retrouvée")).toBeNull();
    const l2 = screen.getByRole("row", { name: /20260000002/ });
    expect(within(l2).getByText("Compte bancaire — nom dans le libellé du virement")).toBeInTheDocument();
    expect(within(l2).getByText("Compte bancaire — n° de facture dans le libellé du virement")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /20260000003/ })).getByText("Date bancaire non retrouvée")).toHaveClass("text-destructive");
  });
});
