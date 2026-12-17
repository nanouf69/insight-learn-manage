import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CpfEnAttentePaiement from "@/components/comptabilite/CpfEnAttentePaiement";
import {
  cpfEnAttentePaiement,
  prochainsVersementsCpf,
  type FactureAttente,
  type LigneReleveAttente,
} from "@/lib/comptabilite/cpfEnAttentePaiement";

const AUJOURDHUI = "2026-12-17";
const facture = (id: string, numero: string, date: string, montant = 1000): FactureAttente => ({
  id, numero, date_emission: date, client_nom: "Caisse des Dépôts", type_financement: "cpf",
  statut: "en_attente", montant_ht: montant, montant_ttc: montant,
});
const ligne = (numero: string, statut: string, options: Partial<LigneReleveAttente> = {}): LigneReleveAttente => ({
  dossier: "391000000001", numero, type: "FACTURE", date: "2026-11-01", montantReglement: 1000,
  statut, dateReglement: null, ...options,
});

function synthese() {
  return cpfEnAttentePaiement({
    factures: [
      facture("a", "F-CDC", "2026-11-01", 1000),
      facture("b", "F-30-JOURS", "2026-12-16", 2000),
      facture("c", "F-APRES-30-JOURS", "2026-12-17", 4000),
      facture("d", "F-ESTIMATION-PASSEE", "2026-11-02", 8000),
    ],
    traces: [],
    releves: [{ created_at: "2026-12-01T10:00:00Z", lignes: [
      ligne("F-CDC", "En attente", { dateReglement: "2027-01-15" }),
      ligne("F-DEJA-ANNONCE", "En attente", { dateReglement: "2026-12-16" }),
      ligne("A-1", "En attente", { type: "AVANCE", dossier: "D-1", numero: "A-1", montantReglement: 250, dateReglement: "2027-01-15" }),
      ligne("A-SANS-DATE", "En attente", { type: "AVANCE", dossier: "D-2", montantReglement: 125 }),
      ligne("A-REJETEE", "Rejeté", { type: "AVANCE", dossier: "D-3", montantReglement: 500, dateReglement: "2027-01-15" }),
    ] }],
    apprenants: [{ id: "ap-a", nom: "FICTIF", prenom: "Alice" }],
    rattachements: [],
    dossiers: [{ numero_dossier: "D-1", nom: "TEST", prenom: "Bob" }],
  });
}

describe("Prochains versements CPF", () => {
  it("regroupe par date, distingue factures et avances et trie du jour vers le futur", () => {
    const s = synthese();
    const p = prochainsVersementsCpf(s, AUJOURDHUI);

    expect(p.groupes.map(g => [g.date, g.nbFactures, g.nbAvances, g.montant])).toEqual([
      ["2027-01-15", 2, 1, 325000],
      ["2027-01-16", 1, 0, 400000],
    ]);
    expect(p.groupes[0].versements.map(v => [v.numero, v.source])).toEqual([
      ["A-1", "annoncee_cdc"], ["F-30-JOURS", "estimation"], ["F-CDC", "annoncee_cdc"],
    ]);
  });

  it("compte les 30 jours calendaires de aujourd'hui à J+29 inclus, puis le total général", () => {
    const p = prochainsVersementsCpf(synthese(), AUJOURDHUI);
    expect(p.fin30Jours).toBe("2027-01-15");
    expect(p.total30Jours).toEqual({ nb: 3, montant: 325000 });
    expect(p.totalGeneral).toEqual({ nb: 4, montant: 725000 });
  });

  it("n'invente pas de date et ne déplace pas une estimation passée à aujourd'hui", () => {
    const p = prochainsVersementsCpf(synthese(), AUJOURDHUI);
    expect(p.sansDate).toEqual({ nb: 1, montant: 12500 });
    expect(p.datesPassees).toEqual({ nb: 1, montant: 800000 });
    expect(p.groupes.flatMap(g => g.versements.map(v => v.numero))).not.toContain("A-REJETEE");
  });

  it("ajoute exactement 30 jours calendaires, y compris au changement d'année", () => {
    const s = cpfEnAttentePaiement({
      factures: [facture("x", "F-ANNEE", "2026-12-18")], traces: [],
      releves: [{ created_at: "2026-12-01T00:00:00Z", lignes: [ligne("F-ANCIENNE", "Versé", { date: "2026-11-01" })] }],
    });
    const p = prochainsVersementsCpf(s, AUJOURDHUI);
    expect(p.groupes[0]).toMatchObject({ date: "2027-01-17", nbFactures: 1, nbAvances: 0 });
    expect(p.groupes[0].versements[0].source).toBe("estimation");
  });

  it("affiche les badges et le détail n° + apprenant dans le bloc en haut de la section", () => {
    const s = cpfEnAttentePaiement({
      factures: [{ ...facture("a", "F-CDC", "2026-11-01"), apprenant_id: "ap-a" }], traces: [],
      releves: [{ created_at: "2026-12-01T10:00:00Z", lignes: [ligne("F-CDC", "En attente", { dateReglement: "2026-12-20" })] }],
      apprenants: [{ id: "ap-a", nom: "FICTIF", prenom: "Alice" }],
    });
    render(<CpfEnAttentePaiement s={s} />);

    const section = screen.getByTestId("cpf-en-attente");
    const bloc = screen.getByTestId("prochains-versements-cpf");
    expect(section.compareDocumentPosition(bloc) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Total des 30 prochains jours")).toBeInTheDocument();
    expect(screen.getByText("annoncée par la CDC")).toBeInTheDocument();
    expect(bloc.querySelector("li")?.textContent).toContain("F-CDC");
    expect(bloc.querySelector("li")?.textContent).toContain("FICTIF Alice");
    expect(bloc.querySelector("details")).not.toBeNull();
  });
});
