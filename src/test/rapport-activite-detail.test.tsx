import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { compterAnnee, dateExamenIso, detailAnnee, examenPratique, type Row } from "@/lib/reports/rapportActiviteDonnees";

// Données fictives uniquement.
const r = (id: string, type: string, date: string | null, resultat: string | null): Row => ({
  id, nom: `Nom${id}`, prenom: `Prenom${id}`, type_apprenant: type, resultat_examen: resultat, date_examen_theorique: date,
  date_debut_formation: null, date_fin_formation: null, created_at: "2026-01-01",
});
const rows = [
  r("1", "vtc", "27 janvier 2026", "oui"), r("2", "vtc-e", "27 janvier 2026", "non"), r("3", "vtc", "31 mars 2026", null),
  r("4", "taxi", "2026-11-17", ""), r("5", "taxi", "17 novembre 2026", "absent"), r("6", "vtc", "26 janvier 2027", null),
  r("7", "continue-vtc", "27 janvier 2026", null), r("8", "ta", "29 décembre 2026", null), r("9", "va", "27 janvier 2025", null),
];
vi.mock("@/lib/reports/rapportActiviteDonnees", async orig => ({ ...(await orig<any>()), chargerTous: async () => rows, chargerFc: async () => [] }));
vi.mock("@/lib/comptabilite/factureDepuisVirement", () => ({ aujourdhuiParis: () => "2026-12-18" }));
import { RapportActivitePage } from "@/components/rapport-activite/RapportActivitePage";

describe("Rapport d'activité — détail et élèves sans résultat", () => {
  it("lit les dates d'examen saisies en toutes lettres ou en format court", () => {
    expect([dateExamenIso("27 janvier 2026"), dateExamenIso("1er décembre 2026"), dateExamenIso("2026-11-17"), dateExamenIso("pas_encore_choisi"), dateExamenIso(null)])
      .toEqual(["2026-01-27", "2026-12-01", "2026-11-17", null, null]);
  });
  it("le détail contient exactement les élèves comptés, et « sans résultat » seulement les examens passés sans résultat", () => {
    const d = detailAnnee(rows, "2026", "2026-12-18");
    const { stats } = compterAnnee(rows, [], "2026");
    expect(d.parCategorie.VTC.oui.map(x => x.id)).toEqual(["1"]);
    expect(d.parCategorie.VTC.non.map(x => x.id)).toEqual(["2"]);
    for (const c of Object.keys(stats)) expect([d.parCategorie[c].oui.length, d.parCategorie[c].non.length]).toEqual([stats[c].oui, stats[c].non]);
    expect(d.sansResultat.map(x => x.id)).toEqual(["3", "4"]);
    expect(detailAnnee(rows.map(x => (x.id === "3" ? { ...x, resultat_examen: "oui" } : x)), "2026", "2026-12-18").sansResultat.map(x => x.id)).toEqual(["4"]);
  });
  it("affiche l'examen pratique tel qu'enregistré, sans changer les comptes", () => {
    expect(examenPratique({ resultat_examen_pratique: "oui", date_examen_pratique: "2026-03-02" })).toEqual({ libelle: "Admis", date: "02/03/2026", ton: "admis" });
    expect(examenPratique({ resultat_examen_pratique: "non", date_examen_pratique: null })).toMatchObject({ libelle: "Non admis", ton: "non_admis" });
    expect(examenPratique({ resultat_examen_pratique: "", date_examen_pratique: "17 et 18 novembre 2026" })).toEqual({ libelle: "Résultat non saisi", date: "17 et 18 novembre 2026", ton: "attente" });
    expect(examenPratique({ resultat_examen_pratique: null, date_examen_pratique: null })).toMatchObject({ libelle: "Pas d'examen pratique enregistré", ton: "aucun" });
    const avec = rows.map(x => (x.id === "1" ? { ...x, resultat_examen_pratique: "non" } : x));
    expect(compterAnnee(avec, [], "2026").stats).toEqual(compterAnnee(rows, [], "2026").stats);
  });
  it("un clic sur un chiffre ouvre la liste des élèves, et l'onglet liste les élèves sans résultat avec le lien vers la fiche", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><RapportActivitePage /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Voir les élèves : Total des candidats VTC" }));
    const dialogue = await screen.findByRole("dialog");
    expect(within(dialogue).getAllByTestId("rapport-eleve")).toHaveLength(2);
    expect(within(dialogue).getByText("NOM1")).toBeInTheDocument();
    expect(within(dialogue).getByText("Non admis")).toBeInTheDocument();
    expect(within(dialogue).getAllByTestId("rapport-pratique")[0]).toHaveTextContent("Pas d'examen pratique enregistré");
    fireEvent.keyDown(dialogue, { key: "Escape" });
    const onglet = screen.getByRole("tab", { name: "Sans résultat (2)" });
    fireEvent.mouseDown(onglet); fireEvent.click(onglet);
    const lignes = await screen.findAllByTestId("rapport-eleve");
    expect(lignes).toHaveLength(2);
    expect(within(lignes[0]).getByRole("link", { name: "Ouvrir la fiche" })).toHaveAttribute("href", "/?section=crm&apprenant=3");
  });
});
