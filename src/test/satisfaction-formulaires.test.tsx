import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { QuestionnaireSatisfactionEnAttente } from "@/components/satisfaction/QuestionnaireSatisfactionEnAttente";
import { SatisfactionReponsesDetails } from "@/components/satisfaction/SatisfactionReponsesDetails";
import { buildSatisfactionData } from "@/lib/satisfaction/questions";

afterEach(cleanup);

describe("Questionnaire de satisfaction dans Formulaires", () => {
  it("fait remonter les 17 questions sans inventer de réponse quand le questionnaire est absent", () => {
    render(<QuestionnaireSatisfactionEnAttente formationType="continue-taxi" />);

    expect(screen.getByText("Non complété")).toBeInTheDocument();
    expect(screen.queryByText("Le formateur maîtrise les sujets abordés")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Voir les 17 questions" }));

    expect(screen.getByText("Le formateur maîtrise les sujets abordés")).toBeInTheDocument();
    expect(screen.getByText("Je me sens prêt(e) à passer l'examen TAXI")).toBeInTheDocument();
    expect(screen.getByText("Note globale de satisfaction")).toBeInTheDocument();
    expect(screen.getAllByText("Non répondu")).toHaveLength(17);
  });

  it("affiche la question et la vraie réponse enregistrée", () => {
    const parties = buildSatisfactionData("VTC");
    parties[0].criteres[0].value = 5;
    render(<SatisfactionReponsesDetails donnees={{ parties, noteGlobale: 4 }} />);

    expect(screen.getByText("Les informations reçues avant la formation étaient claires et complètes")).toBeInTheDocument();
    expect(screen.getByText("5/5 — Très satisfait")).toBeInTheDocument();
    expect(screen.getByText("4/5 — Satisfait")).toBeInTheDocument();
  });
});
