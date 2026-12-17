import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { ComptabilitePage } from "@/components/comptabilite/ComptabilitePage";

const donnees = vi.hoisted(() => ({
  factures: [
    {
      id: "dceed3cd-9af9-4e09-9fa6-e2ab18e40317",
      numero: "20260527003",
      client_nom: "Client ciblé fictif",
      type_financement: "particulier",
      montant_ht: 1000,
      montant_tva: 0,
      montant_ttc: 1000,
      tva_taux: 0,
      statut: "en_attente",
      date_emission: "2026-05-27",
      date_echeance: null,
      date_paiement: null,
      client_opco: null,
      apprenant_id: null,
    },
    {
      id: "11111111-1111-4111-8111-111111111111",
      numero: "20260101001",
      client_nom: "Autre client fictif",
      type_financement: "particulier",
      montant_ht: 500,
      montant_tva: 0,
      montant_ttc: 500,
      tva_taux: 0,
      statut: "payee",
      date_emission: "2026-01-01",
      date_echeance: null,
      date_paiement: "2026-01-15",
      client_opco: null,
      apprenant_id: null,
    },
  ] as Record<string, unknown>[],
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const resultat = () => Promise.resolve({ data: table === "factures" ? donnees.factures : [], error: null });
      const requete: any = {
        select: () => requete,
        order: () => requete,
        eq: () => requete,
        range: resultat,
        in: resultat,
        then: (resolve: any, reject: any) => resultat().then(resolve, reject),
      };
      return requete;
    },
    rpc: vi.fn(async () => ({ data: null, error: null })),
    storage: { from: () => ({ createSignedUrl: vi.fn(async () => ({ data: null, error: null })) }) },
  },
}));

function CheminVisible() {
  const location = useLocation();
  return <output data-testid="chemin">{location.search}</output>;
}

describe("Ouverture d'une facture depuis la Vue d'ensemble", () => {
  beforeAll(() => {
    Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
    Object.defineProperty(window, "requestAnimationFrame", { configurable: true, value: (cb: FrameRequestCallback) => window.setTimeout(cb, 0) });
    Object.defineProperty(window, "cancelAnimationFrame", { configurable: true, value: (id: number) => window.clearTimeout(id) });
  });

  it("filtre la seule facture demandée, ouvre son aperçu sans modification et permet de revenir à toute la liste", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/?section=comptabilite&onglet=factures&facture=dceed3cd-9af9-4e09-9fa6-e2ab18e40317"]}>
          <ComptabilitePage />
          <CheminVisible />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const dialogue = await screen.findByRole("dialog", { name: "Aperçu de la facture 20260527003" });
    expect(within(dialogue).getByText("Lecture seule — aucune modification ni aucun envoi.")).toBeInTheDocument();
    const apercu = within(dialogue).getByTitle("Aperçu de la facture 20260527003");
    expect(apercu).toHaveAttribute("srcdoc", expect.stringContaining("FACTURE N°20260527003"));
    expect(apercu.getAttribute("srcdoc")).not.toContain("BROUILLON — Facture non validée");
    expect(screen.queryByText(/Modifier la facture/)).not.toBeInTheDocument();

    await waitFor(() => expect(container.querySelectorAll("tr[data-facture-id]")).toHaveLength(1));
    expect(container.querySelector("tr[data-facture-id]")).toHaveAttribute("data-facture-id", "dceed3cd-9af9-4e09-9fa6-e2ab18e40317");
    expect(screen.queryByText("20260101001")).not.toBeInTheDocument();

    fireEvent.click(within(dialogue).getByRole("button", { name: "Fermer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Voir toutes les factures" }));

    await waitFor(() => expect(container.querySelectorAll("tr[data-facture-id]")).toHaveLength(2));
    expect(screen.getByText("20260101001")).toBeInTheDocument();
    expect(screen.getByTestId("chemin")).toHaveTextContent("section=comptabilite&onglet=factures");
    expect(screen.getByTestId("chemin").textContent).not.toContain("facture=");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
