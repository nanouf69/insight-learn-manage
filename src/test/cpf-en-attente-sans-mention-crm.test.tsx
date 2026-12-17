import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CpfEnAttentePaiement from "@/components/comptabilite/CpfEnAttentePaiement";
import {
  cpfEnAttentePaiement,
  type FactureAttente,
  type LigneReleveAttente,
} from "@/lib/comptabilite/cpfEnAttentePaiement";

const facture = (id: string, numero: string, date: string): FactureAttente => ({
  id, numero, date_emission: date, client_nom: "Caisse des Dépôts", type_financement: "cpf",
  statut: "en_attente", montant_ht: 1000, montant_ttc: 1000,
});
const ligne = (numero: string, statut: string, options: Partial<LigneReleveAttente> = {}): LigneReleveAttente => ({
  dossier: "391000000001", numero, type: "FACTURE", date: "2026-11-01", montantReglement: 1000,
  statut, dateReglement: null, ...options,
});

describe("CPF en attente de paiement : statut affiché", () => {
  it("n'affiche plus la mention « CRM : » sous le statut du relevé", () => {
    const s = cpfEnAttentePaiement({
      factures: [facture("a", "F-CDC", "2026-11-01")],
      traces: [],
      releves: [{ created_at: "2026-12-01T10:00:00Z", lignes: [ligne("F-CDC", "En attente", { dateReglement: "2026-12-20" })] }],
    });

    // La facture est pourtant bien « en_attente » côté CRM : la mention ne doit plus être affichée.
    expect(s.enAttenteReleve[0]).toMatchObject({ numero: "F-CDC", statutCrm: "en_attente" });

    const { container } = render(<CpfEnAttentePaiement s={s} />);

    expect(container.textContent).not.toContain("CRM :");
    expect(screen.getByText("En attente (relevé Caisse des Dépôts)")).toBeInTheDocument();
  });
});
