import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const lire = vi.fn();
vi.mock("@/lib/comptabilite/tableauBordComptableLecture", () => ({ lireTableauBordComptable: () => lire() }));
import VueEnsembleComptable from "@/components/comptabilite/VueEnsembleComptable";

const afficher = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><VueEnsembleComptable /></MemoryRouter>
  </QueryClientProvider>,
);
const corbeille = (action: string, extra = {}) => ({ _corbeille: { version: 1, action, ...extra } });

describe("Vue d'ensemble comptable (données fictives)", () => {
  it("affiche facturé, encaissé, écart et journal, sans cartes « En attente » / « En retard »", async () => {
    lire.mockResolvedValue({
      factures: [
        { id: "a", numero: "F1", date_emission: "2026-02-01", client_nom: "Caisse des Dépôts", type_financement: "professionnel", statut: "en_attente", montant_ht: 1499, montant_ttc: 1499, apprenant_id: "ap1" },
        { id: "b", numero: "F2", date_emission: "2026-02-02", client_nom: "Client fictif", type_financement: "particulier", statut: "payee", montant_ht: 200, montant_ttc: 240 },
        { id: "c", numero: "BR-1", date_emission: "2026-02-03", client_nom: "Client fictif", type_financement: "particulier", statut: "brouillon", montant_ht: 900, montant_ttc: 900 },
        { id: "d", numero: "F4", date_emission: "2026-02-04", client_nom: "Client fictif", type_financement: "particulier", statut: "en_attente", montant_ht: 700, montant_ttc: 700 },
      ],
      paiements: [{ facture_id: "b", date_paiement: "2026-03-01", montant: 240 }],
      transactions: [
        { id: "1", date_operation: "2026-03-05", libelle: "CPF 391690277221 202602001", montant: 1000, banque: "Revolut Pro", reference: "r1" },
        { id: "2", date_operation: "2026-03-06", libelle: "TRANSFERT DE BNPP VERS REVOLUT", montant: 74000, banque: "Revolut Pro", reference: "r2" },
      ],
      traces: [{ id: "s1", facture_id: "d", numero: "F4", client_nom: "Client fictif", type_financement: "particulier", montant_ttc: 700,
        date_emission: "2026-02-04", deleted_at: "2026-12-16T10:00:00Z", deleted_by_email: null, motif: "Doublon fictif", snapshot: corbeille("supprimer") }],
      relevesCdc: [{ created_at: "2026-03-01T10:00:00Z", lignes: [
        { dossier: "391000000001", numero: "F1", type: "FACTURE", date: "2026-02-01", montantReglement: 1499, statut: "En attente", dateReglement: "2026-03-20" },
      ] }],
      apprenants: [{ id: "ap1", nom: "FICTIF", prenom: "Élève" }], rattachements: [], dossiersCpf: [],
      importsCdc: [[
        { dossier: "391000000001", numero: "202601001", type: "FACTURE", montantReglement: 300, statut: "Versé", dateReglement: "2026-02-05" },
        { dossier: "391000000002", numero: "202601002", type: "FACTURE", montantReglement: 274.75, statut: "Versé", dateReglement: null },
      ]],
      revisions: [{ id: "v1", created_at: "2026-12-16T18:00:00Z", av_numero: "C2026032959", ap_numero: "F1", av_ht: 1499, ap_ht: 1499, av_ttc: 1499, ap_ttc: 1499, av_tva: 20, ap_tva: 0, ap_client: "Caisse des Dépôts" }],
    });
    afficher();
    expect(await screen.findByText("Chiffre d'affaires facturé par année")).toBeInTheDocument();
    const texte = (document.body.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");
    expect(texte).toContain("1 739,00 €"); // total TTC 2026 : brouillon et corbeille exclus
    expect(texte).toContain("03/2026 → 03/2026");
    expect(texte).toContain("1 540,00 €"); // encaissé : 300 relevé CDC + 1 000 banque (mars non couvert) + 240 hors CPF, transfert interne écarté
    expect(texte).toContain("199,00 €"); // écart facturé − encaissé
    const sources = (screen.getByTestId("sources-cpf-2026").textContent ?? "").replace(/[\u00a0\u202f]/g, " ");
    expect(sources).toContain("02/2026 : relevé Caisse des Dépôts — 300,00 €");
    expect(sources).toContain("03/2026 : banque — 1 000,00 €");
    expect(texte).toContain("importer l'export Factures/règlements EDOF de l'année");
    expect(screen.getByTestId("cdc-sans-date").textContent).toContain("1 ligne « Versé »");
    expect(texte).toContain("non disponible");
    expect(texte).toContain("Rapprochement du 16/12/2026");
    expect(texte).toContain("Taux TVA : 20 % → 0 %");
    expect(texte).toContain("Doublon fictif");
    expect(texte).toContain("233 factures CPF sur 236");
    expect(screen.getByText("Détail Hors CPF")).toBeInTheDocument();
    expect(screen.getByTestId("total-categorie-particulier").textContent).toContain("Facturé : 240,00");
    expect(screen.getByTestId("detail-hors-cpf-2026").textContent).toContain("F2");
    expect(screen.getByTestId("detail-hors-cpf-2026").textContent).toContain("Client fictif");
    expect(screen.getByLabelText("Filtrer par catégorie")).toBeInTheDocument();
    expect(screen.getAllByText("PDF non généré (ancien CRM)")).toHaveLength(1);
    const attente = within(screen.getByTestId("cpf-en-attente"));
    expect(attente.getByText("FICTIF Élève")).toBeInTheDocument();
    expect(attente.getByText("20/03/2026")).toBeInTheDocument();
    expect((screen.getByTestId("total-general-attente").textContent ?? "").replace(/[\u00a0\u202f]/g, " ")).toContain("1 499,00 €");
    expect(screen.queryByText("En attente")).toBeNull();
    expect(screen.queryByText("En retard")).toBeNull();
    expect(within(screen.getByTestId("vue-ensemble-comptable")).getAllByText("2022").length).toBeGreaterThan(0);
  });

  it("n'affiche aucun chiffre si une lecture échoue", async () => {
    lire.mockRejectedValue(new Error("lecture"));
    afficher();
    expect(await screen.findByText(/Tableau de bord indisponible/)).toBeInTheDocument();
  });
});
