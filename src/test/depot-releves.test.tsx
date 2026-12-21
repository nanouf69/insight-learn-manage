import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const appels = vi.hoisted(() => ({ depots: [] as string[], releves: [] as any[], lignes: [] as any[], tables: [] as string[], analyses: 0, transactions: [{ date_operation: "2026-03-05", libelle: "CB FICTIVE", montant: -12.5, solde: null }, { date_operation: "2026-03-06", libelle: "VIR FICTIF", montant: 300, solde: null }] as any[] }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  storage: { from: () => ({
    upload: async (chemin: string) => { appels.depots.push(chemin); return { error: null }; },
    createSignedUrl: async (chemin: string) => ({ data: { signedUrl: `https://fictif.invalid/${chemin}` }, error: null }),
  }) },
  functions: { invoke: async () => { appels.analyses++; return { data: { transactions: appels.transactions }, error: null }; } },
  from: (table: string) => {
    appels.tables.push(table);
    if (table === "releves_bancaires") return { insert: (ligne: any) => ({ select: () => ({ single: async () => { appels.releves.push(ligne); return { data: { id: `r${appels.releves.length}`, banque: ligne.banque, type_compte: ligne.type_compte, nom_fichier: ligne.nom_fichier }, error: null }; } }) }) };
    if (table === "operations_personnelles") return {
      select: () => ({ eq: async () => ({ count: 0, error: null }) }),
      insert: async (lignes: any[]) => { appels.lignes.push(...lignes); return { error: null }; },
    };
    throw new Error(`table inattendue : ${table}`);
  },
} }));
import DepotReleves from "@/components/comptabilite/DepotReleves";

const pdf = (nom: string) => { const f = new File(["%PDF fictif"], nom, { type: "application/pdf" }); (f as any).arrayBuffer = async () => new TextEncoder().encode("%PDF fictif").buffer; return f; };
const lignes = () => screen.getAllByTestId("depot-releves-ligne");

describe("dépôt de plusieurs relevés", () => {
  beforeEach(() => { appels.depots = []; appels.releves = []; appels.lignes = []; appels.tables = []; appels.analyses = 0; });

  it("plusieurs fichiers, banque et mois détectés, rien enregistré avant le clic ; les lignes personnelles ne vont jamais dans les opérations de la société", async () => {
    const onChange = vi.fn();
    render(<DepotReleves onChange={onChange} />);
    fireEvent.change(screen.getByTestId("depot-releves-fichiers"), { target: { files: [pdf("Releve-compte-30-04-2026.pdf"), pdf("account-statement_01-Dec-2026_31-Dec-2026.pdf"), pdf("document.pdf")] } });
    expect(lignes()).toHaveLength(3);
    expect(lignes()[0].textContent).toContain("Banque (détectée)");
    expect(lignes()[0].textContent).toContain("Mois (détecté)");
    expect((within(lignes()[0]).getByLabelText("Mois") as HTMLInputElement).value).toBe("2026-04");
    expect((within(lignes()[1]).getByLabelText("Mois") as HTMLInputElement).value).toBe("2026-12");
    expect((within(lignes()[2]).getByLabelText("Mois") as HTMLInputElement).value).toBe(""); // rien deviné
    expect(appels.depots).toEqual([]);
    // Type de compte jamais présumé : rien n'est prêt tant qu'il n'est pas choisi.
    expect(screen.getByTestId("depot-releves-enregistrer").textContent).toContain("Enregistrer 0 relevé");
    expect(lignes()[0].textContent).toContain("type de compte");

    fireEvent.click(screen.getByRole("button", { name: "Personnel" }));
    expect(screen.getByTestId("depot-releves-enregistrer").textContent).toContain("Enregistrer 2 relevé"); // « document.pdf » reste à compléter
    fireEvent.click(screen.getByTestId("depot-releves-enregistrer"));
    await waitFor(() => expect(appels.releves).toHaveLength(2));
    await waitFor(() => expect(appels.lignes).toHaveLength(4));
    expect(appels.releves.map(r => `${r.banque}|${r.mois_annee}|${r.type_compte}`)).toEqual(["Boursorama|2026-04|personnel", "Revolut Bank UAB|2026-12|personnel"]);
    expect(appels.lignes.map(l => `${l.releve_id}:${l.rang}:${l.montant}`)).toEqual(["r1:1:-12.5", "r1:2:300", "r2:1:-12.5", "r2:2:300"]);
    expect(appels.tables).not.toContain("transactions_bancaires");
    expect(appels.depots.every(c => c.startsWith("personnel/"))).toBe(true);
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(screen.getAllByTestId("depot-releves-message")[0].textContent).toContain("2 ligne(s) personnelle(s) importée(s)");
    expect(lignes()[2].textContent).toContain("À compléter"); // jamais déposé d'office
  });

  it("relevé de la société : déposé sans lecture de lignes ; ligne illisible sur un relevé personnel : relevé gardé, aucune ligne écrite", async () => {
    render(<DepotReleves onChange={() => {}} />);
    fireEvent.change(screen.getByTestId("depot-releves-fichiers"), { target: { files: [pdf("bnp juin 2026.pdf"), pdf("qonto_2026-02.pdf")] } });
    fireEvent.click(screen.getByRole("button", { name: "Société" }));
    fireEvent.click(screen.getByTestId("depot-releves-enregistrer"));
    await waitFor(() => expect(appels.releves).toHaveLength(2));
    expect(appels.analyses).toBe(0);
    expect(appels.lignes).toEqual([]);
    expect(appels.releves.every(r => r.type_compte === "societe")).toBe(true);

    appels.transactions = [{ date_operation: "2026-03-05", libelle: "OK", montant: -1 }, { date_operation: "illisible", libelle: "KO", montant: -2 }];
    fireEvent.change(screen.getByTestId("depot-releves-fichiers"), { target: { files: [pdf("Releve-compte-31-05-2026.pdf")] } });
    fireEvent.click(screen.getByRole("button", { name: /Retirer de la liste ceux/ }));
    // Un seul fichier en attente : choix du type par le bouton groupé absent, on enregistre après l'avoir mis en Personnel via la liste complète.
    fireEvent.change(screen.getByTestId("depot-releves-fichiers"), { target: { files: [pdf("Releve-compte-30-06-2026.pdf")] } });
    fireEvent.click(screen.getByRole("button", { name: "Personnel" }));
    fireEvent.click(screen.getByTestId("depot-releves-enregistrer"));
    await waitFor(() => expect(appels.releves).toHaveLength(4));
    await waitFor(() => expect(screen.getAllByTestId("depot-releves-message").some(m => m.textContent!.includes("lignes NON importées"))).toBe(true));
    expect(appels.lignes).toEqual([]);
  });
});
