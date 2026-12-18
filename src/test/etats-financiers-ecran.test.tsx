import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SourcesEtats } from "@/lib/comptabilite/etats/journal";

// Données fictives uniquement ; aucun accès au serveur.
const t = (id: string, date: string, montant: number, libelle: string, extra = {}) => ({ id, date_operation: date, libelle, montant, banque: "BNP Paribas", reference: null, categorie: null, created_at: "2026-02-01T10:00:00Z", source: "import_csv", ...extra });
const f = (id: string, date: string, ttc: number, extra = {}) => ({ id, numero: `F${id}`, date_emission: date, client_nom: "Client fictif", type_financement: "particulier", statut: "en_attente", montant_ht: ttc, montant_tva: 0, montant_ttc: ttc, type_prestation: "Formation VTC", ...extra });
const sources: SourcesEtats = {
  factures: [f("1", "2026-03-01", 1200, { montant_ht: 1000, montant_tva: 200 }), f("2", "2026-03-05", -300), f("3", "2026-04-01", 2000, { type_financement: "cpf", type_prestation: "Formation TAXI" }), f("4", "2025-06-01", 700)],
  traces: [], apprenants: [], paiementsClients: [{ id: "p", facture_id: "1", date_paiement: "2026-03-10", montant: 200, moyen_paiement: "especes" }],
  transactions: [t("a", "2026-04-20", 2000, "CPF 1 F3"), t("b", "2026-03-01", -1200, "LOYER BAILLEUR FICTIF", { categorie: "loyer" }), t("c", "2026-03-02", -300.5, "FOURNISSEUR INCONNU 123"), t("d", "2026-05-01", 549, "VIR INCONNU")],
  analysesCredits: [{ ids: ["a"], resultat: "retrouvee", motif: "N° de facture dans le libellé.", factureId: "3", emetteur: "CDC" }, { ids: ["d"], resultat: "non_retrouvee", motif: "Aucune facture désignée.", factureId: null, emetteur: "Inconnu" }],
  facturesFournisseurs: [{ id: "ff", fournisseur: "Prestataire fictif", montant: 800, statut: "en_attente", date_facture: "2026-11-13", mois_annee: null, date_paiement: null, numero_facture: "P2" }],
  paiementsFournisseurs: [], notesFrais: [], releves: [], classements: [], regles: [], ecrituresManuelles: [],
};
const lire = vi.fn(), classer = vi.fn(), ecrire = vi.fn();
vi.mock("@/lib/comptabilite/etats/lecture", () => ({
  lireSourcesEtats: () => lire(), classerOperation: (...a: unknown[]) => classer(...a), enregistrerEcriture: (...a: unknown[]) => ecrire(...a),
  annulerClassement: vi.fn(), annulerRegle: vi.fn(), annulerEcriture: vi.fn(), ajouterExercice: vi.fn(),
}));
vi.mock("xlsx", () => ({ utils: { json_to_sheet: (l: unknown[]) => l, book_new: () => ({}), book_append_sheet: vi.fn() }, writeFile: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import EtatsFinanciers from "@/components/comptabilite/etats/EtatsFinanciers";

const nombre = (s: string | null | undefined) => Math.round(Number((s ?? "").replace(/[^\d,-]/g, "").replace(",", ".")) * 100);
const afficher = async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><EtatsFinanciers /></QueryClientProvider>);
  await screen.findByTestId("compte-resultat");
  for (const [id, v] of [["exercice-debut", "2026-01-01"], ["exercice-fin", "2026-12-31"], ["exercice-arrete", "2026-12-31"]]) fireEvent.change(document.getElementById(id)!, { target: { value: v } });
};
const onglet = (nom: RegExp) => { const o = screen.getByRole("tab", { name: nom }); fireEvent.mouseDown(o); fireEvent.click(o); };
/** Clique chaque montant de la zone et vérifie que le détail totalise exactement le chiffre cliqué. */
const verifierTousLesMontants = async (zone: HTMLElement) => {
  const boutons = within(zone).getAllByTestId("montant-cliquable");
  expect(boutons.length).toBeGreaterThan(10);
  for (const b of boutons) {
    const affiche = b.textContent;
    fireEvent.click(b);
    const panneau = await screen.findByTestId("panneau-ecritures");
    if (affiche !== "non disponible") expect(nombre(within(panneau).getByTestId("panneau-montant").textContent)).toBe(nombre(affiche));
    const total = within(panneau).queryByTestId("panneau-total");
    if (total) expect(nombre(total.textContent!.split("total")[1])).toBe(nombre(within(panneau).getByTestId("panneau-montant").textContent));
    else expect(within(panneau).getByTestId("panneau-vide").textContent!.length).toBeGreaterThan(20);
    fireEvent.keyDown(panneau, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("panneau-ecritures")).toBeNull());
  }
  return boutons.length;
};

describe("Écran « Compte de résultat et bilan »", () => {
  beforeEach(() => { lire.mockReset().mockResolvedValue({ sources, exercices: [], nbLignesBancaires: 4 }); classer.mockReset().mockResolvedValue("id"); ecrire.mockReset().mockResolvedValue("piece"); });

  it("compte de résultat : chaque montant (lignes, « dont », totaux, résultats, N et N-1) ouvre un détail dont le total est le chiffre cliqué", async () => {
    await afficher();
    const cr = screen.getByTestId("compte-resultat");
    expect(within(cr).getByText("Exercice N-1")).toBeInTheDocument();
    expect(cr.textContent).toContain("N-1 : seules les factures clients existent");
    expect(nombre(within(cr).getByRole("button", { name: /^BÉNÉFICE \(résultat net\), Exercice N :/ }).textContent)).toBe(100000 - 30000 + 200000 - 120000 - 80000);
    await verifierTousLesMontants(cr);
  }, 60000);

  it("bilan : chaque poste et chaque total est cliquable ; équilibre affiché avec l'écart exact, sans le dire complet ; mention provisoire", async () => {
    await afficher();
    expect(screen.getByTestId("etats-provisoire").textContent).toContain("ÉTATS PROVISOIRES");
    onglet(/^Bilan$/);
    const bilan = await screen.findByTestId("bilan");
    expect(screen.getByTestId("bilan-equilibre").textContent?.replace(/\s/g, " ")).toContain("écart exact : 0,00 €");
    expect(screen.getByTestId("bilan-equilibre").textContent).toContain("ne prouve pas que le bilan est complet");
    expect(within(bilan).getAllByText("non disponible").length).toBeGreaterThan(0);
    expect(bilan.textContent).toContain("solde d'ouverture non saisi");
    await verifierTousLesMontants(bilan);
    const constats = screen.getByTestId("etats-constats");
    expect(constats.querySelector('[data-niveau="rouge"]')!.textContent).toContain("Aucune balance d'ouverture");
    expect(constats.textContent).toContain("Sorties bancaires non classées");
  }, 60000);

  it("file « À vérifier » : nombre et montant par nature ; un classement exige une ventilation égale au montant et part une seule fois", async () => {
    await afficher();
    onglet(/À vérifier \(2\)/);
    const file = await screen.findByTestId("file-a-verifier");
    expect(within(file).getByTestId("attente-4711").textContent?.replace(/\s/g, " ")).toContain("300,50 €");
    expect(within(file).getByTestId("attente-4712").textContent?.replace(/\s/g, " ")).toContain("549,00 €");
    fireEvent.click(within(file).getByRole("button", { name: /Classer l'opération du 02\/03\/2026/ }));
    const dialogue = await screen.findByRole("dialog");
    const valider = within(dialogue).getByRole("button", { name: "Valider le classement" });
    expect(valider).toBeDisabled();
    fireEvent.change(within(dialogue).getByLabelText("Montant (€)"), { target: { value: "300" } });
    expect(within(dialogue).getByRole("status").textContent).toContain("la somme doit être égale");
    expect(classer).not.toHaveBeenCalled();
  });

  it("file « À vérifier » : la date de paiement est affichée et une proposition se valide en un clic, une seule fois", async () => {
    lire.mockResolvedValue({ sources: { ...sources, transactions: [...sources.transactions, t("u", "2026-06-05", -120, "PRLV URSSAF RHONE")] }, exercices: [], nbLignesBancaires: 5 });
    await afficher();
    onglet(/À vérifier/);
    const file = await screen.findByTestId("file-a-verifier");
    for (const d of within(file).getAllByTestId("attente-date")) expect(d.textContent).toMatch(/^(Payé|Reçu) le \d{2}\/\d{2}\/\d{4}/);
    const boutons = within(file).queryAllByTestId("valider-proposition");
    expect(boutons.length).toBeGreaterThan(0);
    classer.mockResolvedValue("id");
    fireEvent.click(boutons[0]); fireEvent.click(boutons[0]);
    await waitFor(() => expect(classer).toHaveBeenCalledTimes(1));
    expect(boutons[0].textContent).toContain("645");
    expect(classer.mock.calls[0][0]).toMatchObject({ transactionId: "u", lignes: [{ compte: "645", montant: "120.00" }], dateRattachement: null, regleCle: null });
  });

  it("une erreur de lecture n'affiche aucun chiffre partiel", async () => {
    lire.mockRejectedValue(new Error("Lecture transactions_bancaires : refusée"));
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><EtatsFinanciers /></QueryClientProvider>);
    expect((await screen.findByRole("alert")).textContent).toContain("Aucun chiffre partiel");
    expect(screen.queryByTestId("compte-resultat")).toBeNull();
  });

  it("balance d'ouverture : refusée tant qu'elle n'est pas équilibrée, puis enregistrée telle que saisie", async () => {
    await afficher();
    onglet(/Ouverture et inventaire/);
    const zone = await screen.findByTestId("ecritures-manuelles");
    const bouton = within(zone).getByRole("button", { name: "Enregistrer la balance d'ouverture" });
    const saisir = (label: string, v: string, n = 0) => fireEvent.change(within(zone).getAllByLabelText(label)[n], { target: { value: v } });
    saisir("Compte, ligne 1", "5121"); saisir("Libellé, ligne 1", "Banque"); saisir("Débit, ligne 1", "1000");
    saisir("Compte, ligne 2", "101"); saisir("Libellé, ligne 2", "Capital"); saisir("Crédit, ligne 2", "900");
    expect(bouton).toBeDisabled();
    saisir("Crédit, ligne 2", "1000");
    expect(bouton).toBeEnabled();
    fireEvent.click(bouton);
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(1));
    expect(ecrire.mock.calls[0][0]).toMatchObject({ type: "ouverture", date: "2026-01-01", lignes: [{ compte: "5121", libelle: "Banque", debit: "1000.00" }, { compte: "101", libelle: "Capital", credit: "1000.00" }] });
  });
});
