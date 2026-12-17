import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  compositionAttente, compositionEncaisse, compositionFacture, compositionVersements, numerosComposition, type ColonneMontant,
} from "@/lib/comptabilite/compositionMontants";
import { cpfEnAttentePaiement, prochainsVersementsCpf } from "@/lib/comptabilite/cpfEnAttentePaiement";
import { CATEGORIES_HORS_CPF } from "@/lib/comptabilite/financeursHorsCpf";
import { caEncaisseParAnnee, caFactureParAnnee } from "@/lib/comptabilite/tableauBordComptable";

const lire = vi.fn();
vi.mock("@/lib/comptabilite/tableauBordComptableLecture", () => ({ lireTableauBordComptable: () => lire() }));
import VueEnsembleComptable from "@/components/comptabilite/VueEnsembleComptable";

const corbeille = (action: string) => ({ _corbeille: { version: 1, action } });
const f = (id: string, numero: string, date: string, client: string, ttc: number, extra: Record<string, unknown> = {}) => ({
  id, numero, date_emission: date, client_nom: client, client_siret: null, apprenant_id: null, type_financement: "particulier",
  statut: "en_attente", montant_ht: ttc, montant_ttc: ttc, ...extra,
});
// Données entièrement fictives.
const donnees = () => ({
  factures: [
    f("c1", "202602001", "2026-02-01", "Caisse des Dépôts", 1499, { apprenant_id: "ap1" }),
    f("c2", "202602002", "2026-02-10", "CAISSE DES DEPOTS", 1099.5, { apprenant_id: "ap2" }),
    f("c3", "202611009", "2026-11-20", "Caisse des Dépôts", 824.25, { apprenant_id: "ap1" }),
    f("c4", "202612001", "2026-12-05", "Caisse des Dépôts", 500),
    f("c5", "202501001", "2025-05-01", "Client fictif", 900, { type_financement: "cpf" }),
    f("ft", "F-FT", "2026-03-01", "France Travail Lyon", 1200, { montant_ht: 1000 }),
    f("pu", "F-PU", "2026-03-02", "Mairie de Fictiville", 300),
    f("op", "F-OP", "2026-03-03", "OPCO Mobilités", 450),
    f("en", "F-EN", "2025-11-15", "SARL Taxi Fictif", 600),
    f("pa", "F-PA", "2026-04-01", "Élève FICTIF", 240, { apprenant_id: "ap1", statut: "payee" }),
    f("av", "AV-1", "2026-04-02", "Élève FICTIF", -40, { apprenant_id: "ap1" }),
    f("br", "BR-1", "2026-04-03", "Client fictif", 999, { statut: "brouillon" }),
    f("an", "F-AN", "2026-04-04", "Client fictif", 888, { statut: "annulee" }),
    f("co", "F-CO", "2026-04-05", "Client fictif", 777),
  ],
  paiements: [
    { facture_id: "pa", date_paiement: "2026-04-10", montant: 100 },
    { facture_id: "pa", date_paiement: "2026-05-10", montant: 140 },
    { facture_id: "en", date_paiement: "2026-01-12", montant: 600 },
    { facture_id: "ft", date_paiement: "2026-06-01", montant: 1200 },
    { facture_id: "co", date_paiement: "2026-06-02", montant: 777 },
    { facture_id: "c1", date_paiement: "2026-06-03", montant: 1499 },
  ],
  transactions: [
    { id: "1", date_operation: "2026-01-15", libelle: "CPF 391000000009 202501001", montant: 900, banque: "BNP", reference: "r1" },
    { id: "2", date_operation: "2026-01-15", libelle: "CPF 391000000009 202501001", montant: 900, banque: "BNP", reference: "r1bis" },
    { id: "3", date_operation: "2026-01-20", libelle: "TRANSFERT DE BNPP VERS REVOLUT", montant: 74000, banque: "BNP", reference: "r2" },
    { id: "4", date_operation: "2026-01-25", libelle: "REFUND FROM DRS FONDS CPF", montant: 1499, banque: "BNP", reference: "r3" },
    { id: "5", date_operation: "2026-01-26", libelle: "PAIEMENT FONDS CPF", montant: -200, banque: "BNP", reference: "r4" },
    { id: "6", date_operation: "2026-02-20", libelle: "CPF 391000000001 202602001", montant: 1499, banque: "BNP", reference: "r5" },
  ],
  traces: [{ id: "s1", facture_id: "co", numero: "F-CO", client_nom: "Client fictif", type_financement: "particulier", montant_ttc: 777,
    date_emission: "2026-04-05", deleted_at: "2026-12-16T10:00:00Z", deleted_by_email: null, motif: "Doublon fictif", snapshot: corbeille("supprimer") }],
  revisions: [],
  apprenants: [{ id: "ap1", nom: "FICTIF", prenom: "Élève" }, { id: "ap2", nom: "TEST", prenom: "Autre" }],
  justificatifs: [],
  rattachements: [], dossiersCpf: [{ numero_dossier: "391000000077", nom: "AVANCE", prenom: "Titulaire" }],
  relevesCdc: [{ created_at: "2026-12-01T10:00:00Z", lignes: [
    { dossier: "391000000001", numero: "202602001", type: "FACTURE", date: "2026-02-01", montantReglement: 1499, statut: "Versé", dateReglement: "2026-02-18" },
    { dossier: "391000000002", numero: "202602002", type: "FACTURE", date: "2026-02-10", montantReglement: 1099.5, statut: "Versé", dateReglement: "2026-03-12" },
    { dossier: "391000000077", numero: "AV-77", type: "AVANCE", date: "2026-03-01", montantReglement: 250, statut: "Versé", dateReglement: "2026-03-15" },
    { dossier: "391000000003", numero: "202611009", type: "FACTURE", date: "2026-11-20", montantReglement: 824.25, statut: "En attente", dateReglement: "2099-01-10" },
    { dossier: "391000000077", numero: "AV-78", type: "AVANCE", date: "2026-11-25", montantReglement: 300, statut: "En attente", dateReglement: "2099-01-10" },
  ] }],
});
const calculer = () => {
  const d = donnees();
  const importsCdc = d.relevesCdc.map(r => r.lignes);
  const sources = { factures: d.factures, traces: d.traces, contexte: { apprenants: d.apprenants, rattachements: d.rattachements }, anneeCourante: 2026 };
  return {
    d, sources,
    facture: caFactureParAnnee(d.factures, d.traces, 2026, sources.contexte),
    encaisse: caEncaisseParAnnee(d.transactions, d.paiements, d.factures, d.traces, 2026, importsCdc, sources.contexte),
    attente: cpfEnAttentePaiement({ factures: d.factures, traces: d.traces, releves: d.relevesCdc, apprenants: d.apprenants, rattachements: d.rattachements, dossiers: d.dossiersCpf }),
  };
};
const COLONNES: ColonneMontant[] = ["cpf", ...CATEGORIES_HORS_CPF, "horsCpf", "total"];

describe("Détail au clic : le total du panneau = le montant de la cellule", () => {
  it("CA facturé : chaque année, chaque colonne, HT et TTC, et la ligne Total", () => {
    const { sources, facture } = calculer();
    const cellule = (l: typeof facture[number], c: ColonneMontant) =>
      c === "cpf" ? l.cpf : c === "horsCpf" ? l.horsCpf : c === "total" ? l.total : l.horsCpfCategories[c];
    for (const colonne of COLONNES) for (const base of ["ht", "ttc"] as const) {
      let cumul = 0;
      for (const l of facture) {
        const compo = compositionFacture(sources, l.annee, colonne, base, "t");
        expect([l.annee, colonne, base, compo.total]).toEqual([l.annee, colonne, base, cellule(l, colonne)[base]]);
        expect(compo.nbFactures).toBe(cellule(l, colonne).nb);
        cumul += cellule(l, colonne)[base];
      }
      expect(compositionFacture(sources, null, colonne, base, "t").total).toBe(cumul);
    }
    const total2026 = compositionFacture(sources, 2026, "total", "ttc", "t");
    expect(total2026.lignes.map(l => l.numero)).not.toContain("BR-1"); // brouillon
    expect(total2026.lignes.map(l => l.numero)).not.toContain("F-AN"); // annulée
    expect(total2026.lignes.map(l => l.numero)).not.toContain("F-CO"); // corbeille
    expect(total2026.lignes.find(l => l.numero === "AV-1")?.montant).toBe(-4000); // avoir déduit
    expect(compositionFacture(sources, 2026, "france_travail", "ht", "t").total).toBe(100000);
  });

  it("CA encaissé : chaque année et chaque colonne, avec la ligne de règlement", () => {
    const { sources, encaisse } = calculer();
    for (const l of encaisse.lignes) {
      for (const c of CATEGORIES_HORS_CPF) expect(compositionEncaisse(sources, encaisse, l.annee, c, "t").total).toBe(l.horsCpfCategories[c]);
      expect(compositionEncaisse(sources, encaisse, l.annee, "horsCpf", "t").total).toBe(l.horsCpf);
      if (l.cpf !== null) {
        expect(compositionEncaisse(sources, encaisse, l.annee, "cpf", "t").total).toBe(l.cpf);
        expect(compositionEncaisse(sources, encaisse, l.annee, "total", "t").total).toBe(l.total);
      }
    }
    const l2026 = encaisse.lignes.find(l => l.annee === 2026)!;
    expect(l2026.cpf).toBe(149900 + 109950 + 25000 + 90000 + 149900 - 20000);
    const cpf = compositionEncaisse(sources, encaisse, 2026, "cpf", "t");
    const releve = cpf.lignes.find(l => l.numero === "202602001")!;
    expect(releve.factureId).toBe("c1");
    expect(releve.reglement).toContain("Relevé Caisse des Dépôts — facture réglée le 18/02/2026, dossier 391000000001");
    expect(releve.apprenant).toBe("FICTIF Élève");
    const avance = cpf.lignes.find(l => l.numero === "AV-77")!;
    expect([avance.factureId, avance.montant]).toEqual([null, 25000]);
    expect(avance.reglement).toContain("avance réglée le 15/03/2026");
    // Virement de janvier (mois sans relevé) : compté une seule fois malgré l'import en double, rattaché à la facture par son n° exact.
    const virements = cpf.lignes.filter(l => l.statut === "Virement reçu (banque)");
    expect(virements.map(l => [l.factureId, l.montant])).toEqual([["c5", 90000]]);
    expect(cpf.lignes.some(l => l.reglement?.includes("TRANSFERT"))).toBe(false); // virement interne
    expect(cpf.lignes.find(l => l.statut === "Payé au fonds CPF (déduit)")?.montant).toBe(-20000);
    expect(cpf.nbSansFacture).toBe(3); // avance + remboursement reçu + paiement au fonds
    // Hors CPF : un paiement par ligne, corbeille et factures CPF exclues.
    const particulier = compositionEncaisse(sources, encaisse, 2026, "particulier", "t");
    expect(particulier.lignes.map(l => [l.numero, l.montant, l.reglement])).toEqual([
      ["F-PA", 10000, "Paiement enregistré le 10/04/2026"], ["F-PA", 14000, "Paiement enregistré le 10/05/2026"],
    ]);
    expect([particulier.nbFactures, particulier.total]).toEqual([1, 24000]);
    const hors = compositionEncaisse(sources, encaisse, 2026, "horsCpf", "t");
    expect(hors.lignes.map(l => l.numero).sort()).toEqual(["F-EN", "F-FT", "F-PA", "F-PA"]);
  });

  it("CPF en attente et prochains versements : totaux égaux aux montants affichés", () => {
    const { attente } = calculer();
    const t = attente.totaux;
    expect(compositionAttente("t", attente.enAttenteReleve).total).toBe(t.enAttenteReleve.montant);
    expect(compositionAttente("t", attente.pasEncoreReleve).total).toBe(t.pasEncoreReleve.montant);
    expect(compositionAttente("t", [], attente.avancesEnAttente).total).toBe(t.avancesEnAttente.montant);
    expect(compositionAttente("t", [...attente.enAttenteReleve, ...attente.pasEncoreReleve], attente.avancesEnAttente).total).toBe(t.general.montant);
    expect(t.general.montant).toBe(82425 + 50000 + 30000);
    const prochains = prochainsVersementsCpf(attente, "2026-12-17");
    for (const g of prochains.groupes) expect(compositionVersements("t", g.versements, attente).total).toBe(g.montant);
    const futurs = prochains.groupes.flatMap(g => g.versements);
    const compo = compositionVersements("t", futurs, attente);
    expect(compo.total).toBe(prochains.totalGeneral.montant);
    expect(compositionVersements("t", futurs.filter(v => v.date <= prochains.fin30Jours), attente).total).toBe(prochains.total30Jours.montant);
    expect(compo.lignes.find(l => l.numero === "202612001")?.reglement).toContain("estimé (émission + 30 jours) le 04/01/2027");
    expect(compo.lignes.find(l => l.numero === "202611009")).toMatchObject({ factureId: "c3", client: "Caisse des Dépôts", apprenant: "FICTIF Élève" });
    expect(numerosComposition(compo)).toBe(compo.lignes.filter(l => l.factureId).map(l => l.numero).join("\n"));
    expect(numerosComposition(compo)).not.toContain("AV-78");
  });
});

describe("Vue d'ensemble : clic sur un montant", () => {
  const propre = (s: string | null | undefined) => (s ?? "").replace(/[\u00a0\u202f]/g, " ");
  it("ouvre le panneau avec les factures, le total égal au montant cliqué, les liens et la copie des n°", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-17T12:00:00Z"), toFake: ["Date"] });
    const copier = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: copier }, configurable: true });
    const d = donnees();
    lire.mockResolvedValue({ ...d, importsCdc: d.relevesCdc.map(r => r.lignes) });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><VueEnsembleComptable /></MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByText("Chiffre d'affaires facturé par année");
    expect(screen.getAllByText("Cliquez sur un montant pour voir les factures.").length).toBeGreaterThanOrEqual(4);

    const ouvrir = async (nom: string) => {
      const bouton = screen.getByRole("button", { name: nom });
      const clique = propre(bouton.textContent);
      fireEvent.click(bouton);
      const panneau = await screen.findByTestId("panneau-composition");
      expect(propre(within(panneau).getByTestId("panneau-total").textContent)).toBe(clique);
      expect(within(panneau).getByTestId("panneau-controle").textContent).toBe("Égal au montant cliqué.");
      return panneau;
    };

    let panneau = await ouvrir("Voir les factures — CA facturé 2026 — CPF TTC");
    expect(propre(within(panneau).getByTestId("panneau-resume").textContent)).toContain("4 factures — total 3 922,75 €");
    const lien = within(panneau).getByRole("link", { name: /202602001/ });
    expect(within(panneau).getByRole("columnheader", { name: "Versement sur mon compte bancaire" })).toBeInTheDocument();
    expect(panneau.textContent).not.toContain("CRM :");
    expect(within(panneau).getByText("20/02/2026")).toBeInTheDocument();
    expect(within(panneau).queryByText("18/02/2026")).not.toBeInTheDocument();
    expect(within(panneau).queryByText("Relevé CDC — versé")).not.toBeInTheDocument();
    const sansBanque = within(panneau).getByRole("row", { name: /202602002/ });
    expect(within(sansBanque).getByText("Date bancaire non retrouvée")).toBeInTheDocument();
    expect(lien.getAttribute("href")).toBe("/?section=comptabilite&onglet=factures&facture=c1");
    fireEvent.click(within(panneau).getByRole("button", { name: /Copier la liste des n°/ }));
    expect(copier).toHaveBeenCalledWith("202602001\n202602002\n202611009\n202612001");
    fireEvent.click(within(panneau).getByRole("button", { name: "Close" }));

    panneau = await ouvrir("Voir les factures — CA encaissé 2026 — CPF encaissé");
    expect(within(panneau).getByText("Règlement")).toBeInTheDocument();
    expect(panneau.textContent).toContain("Relevé Caisse des Dépôts — facture réglée le 18/02/2026");
    fireEvent.click(within(panneau).getByRole("button", { name: "Close" }));

    panneau = await ouvrir("Voir les factures — CPF en attente — total général");
    expect(panneau.textContent).toContain("AV-78");
    fireEvent.click(within(panneau).getByRole("button", { name: "Close" }));

    panneau = await ouvrir("Voir les factures — Prochains versements CPF — total général");
    expect(panneau.textContent).toContain("annoncé par la Caisse des Dépôts le 10/01/2099");
    vi.useRealTimers();
  });

  it("ouvre toutes les factures depuis leur nombre, sans s'arrêter aux 200 premières", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-17T12:00:00Z"), toFake: ["Date"] });
    const d = donnees();
    for (let i = 1; i <= 205; i += 1) d.factures.push(f(`fictif-${i}`, `FICTIVE-${i}`, "2026-07-01", "Client fictif", 100));
    lire.mockResolvedValue({ ...d, importsCdc: d.relevesCdc.map(r => r.lignes) });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><VueEnsembleComptable /></MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByText("Chiffre d'affaires facturé par année");
    fireEvent.click(screen.getByRole("button", { name: "Voir toutes les factures — CA facturé 2026 — Total général" }));
    const panneau = await screen.findByTestId("panneau-composition");
    expect(panneau.textContent).toContain("Toutes les factures sont affichées.");
    expect(await within(panneau).findByRole("link", { name: /FICTIVE-205/ })).toBeInTheDocument();
    expect(within(panneau).queryByRole("button", { name: "Tout afficher" })).toBeNull();
    vi.useRealTimers();
  });
});
