import { describe, it, expect } from "vitest";
import { questionSelonProvenance, faussesSelonCorrigeActuel, provenanceCorrige, perimetreCopieInitiale } from "@/lib/revisionCorrigeActuel";
import { scoreAffichePassageFige, type PassageFige } from "@/components/cours-en-ligne/passagesFiges";
import { isAnswerCorrect } from "@/components/cours-en-ligne/__tests__/answerHelpers";

// Données fictives (aucune question de production modifiée).
const q71Actuelle = { id: 71, enonce: "Q71", choix: [{ lettre: "A", texte: "Oui", correct: false }, { lettre: "B", texte: "Non", correct: true }] };
const q226Actuelle = { id: 226, enonce: "Q226", choix: ["A", "B", "C", "D"].map(l => ({ lettre: l, texte: l, correct: l === "D" })) };
const q18Actuelle = { id: 18, enonce: "Q18", choix: ["A", "B", "C", "D"].map(l => ({ lettre: l, texte: l, correct: l === "A" || l === "C" })) };
const archive: PassageFige = {
  exercice_id: "module_5_exo_9", nb_questions: 3, nb_repondues: 3, score_bonnes: 3,
  reponses: { "9-71": "A", "9-226": "B", "9-18": ["A", "C"], "9-999": "A" },
  cle_figee: {
    "9-71": { choix: [{ lettre: "A", texte: "Oui", correct: true }, { lettre: "B", texte: "Non" }] },
    "9-226": { choix: ["A", "B", "C", "D"].map(l => ({ lettre: l, correct: l === "B" })) },
    "9-18": { choix: ["A", "B", "C", "D"].map(l => ({ lettre: l, correct: l === "A" || l === "C" })) },
  },
};
const actuelles = [q71Actuelle, q226Actuelle, q18Actuelle];
const ok = (r: unknown, q: any) => isAnswerCorrect(r as any, q);

describe("refaire les fausses : provenance du corrigé", () => {
  it("copie initiale = archive figée, révision = corrigé actuel", () => {
    expect(provenanceCorrige(archive, false)).toBe("archive_figee");
    expect(provenanceCorrige(archive, true)).toBe("actuelle");
    const initiale = questionSelonProvenance(q71Actuelle, 9, archive, false);
    expect(initiale.choix.find(c => c.correct)?.lettre).toBe("A");
    const revision = questionSelonProvenance(q71Actuelle, 9, archive, true);
    expect(revision.choix.find(c => c.correct)?.lettre).toBe("B");
  });

  it("Q71 Oui→Non et Q226 bonne réponse D : fausses évaluées selon le corrigé actuel", () => {
    const f = faussesSelonCorrigeActuel(actuelles, 9, archive.reponses, ok).map(x => x.cle);
    expect(f).toEqual(["9-71", "9-226"]);
  });

  it("Q18 multichoix AC : A+C juste, A seul ou A+B+C faux", () => {
    expect(faussesSelonCorrigeActuel([q18Actuelle], 9, { "9-18": ["C", "A"] }, ok)).toHaveLength(0);
    expect(faussesSelonCorrigeActuel([q18Actuelle], 9, { "9-18": ["A"] }, ok)).toHaveLength(1);
    expect(faussesSelonCorrigeActuel([q18Actuelle], 9, { "9-18": ["A", "B", "C"] }, ok)).toHaveLength(1);
  });

  it("clé historique inconnue conservée, jamais ajoutée ni dupliquée", () => {
    const f = faussesSelonCorrigeActuel([...actuelles, q71Actuelle], 9, archive.reponses, ok);
    expect(f.map(x => x.cle)).not.toContain("9-999");
    expect(f.filter(x => x.cle === "9-71")).toHaveLength(1);
    expect(archive.reponses["9-999"]).toBe("A");
  });

  it("réponses initiales et note historique identiques après évaluation", () => {
    const avant = JSON.stringify(archive);
    faussesSelonCorrigeActuel(actuelles, 9, archive.reponses, ok);
    questionSelonProvenance(q226Actuelle, 9, archive, true);
    expect(JSON.stringify(archive)).toBe(avant);
    expect(scoreAffichePassageFige(archive).bonnes).toBe(3);
  });

  it("modification après remise : relecture (reload/autre onglet) = nouvelle liste actuelle", () => {
    const q71Remodifiee = { ...q71Actuelle, choix: [{ lettre: "A", texte: "Oui", correct: true }, { lettre: "B", texte: "Non", correct: false }] };
    const f = faussesSelonCorrigeActuel([q71Remodifiee, q226Actuelle, q18Actuelle], 9, archive.reponses, ok).map(x => x.cle);
    expect(f).toEqual(["9-226"]);
  });

  it("périmètre initial : question ajoutée après remise jamais fausse, blanc prouvé par l'archive inclus", () => {
    const qNouvelle = { id: 300, enonce: "ajoutée", choix: [{ lettre: "A", correct: true }, { lettre: "B" }] };
    const qBlanche = { id: 40, enonce: "blanche", choix: [{ lettre: "A", correct: true }, { lettre: "B" }] };
    const arch: PassageFige = { ...archive, cle_figee: { ...archive.cle_figee, "9-40": { choix: [{ lettre: "A", correct: true }] } } };
    const avant = JSON.stringify(arch);
    const per = perimetreCopieInitiale(9, { passage: arch, reponsesInitiales: arch.reponses });
    const f = faussesSelonCorrigeActuel([...actuelles, qNouvelle, qBlanche], 9, arch.reponses, ok, per).map(x => x.cle);
    expect(f).toEqual(["9-71", "9-226", "9-40"]);
    // sans archive : seules les clés propres des réponses initiales, jamais la liste actuelle
    expect(faussesSelonCorrigeActuel([...actuelles, qNouvelle], 9, arch.reponses, ok).map(x => x.cle)).toEqual(["9-71", "9-226"]);
    // instantané serveur prioritaire
    expect([...perimetreCopieInitiale(9, { questionIdsInstantane: [71, 40], passage: arch })]).toEqual(["9-71", "9-40"]);
    // suppression actuelle : conservée dans l'archive, absente de la liste => exclue
    expect(faussesSelonCorrigeActuel([q18Actuelle], 9, arch.reponses, ok, per)).toHaveLength(0);
    expect(JSON.stringify(arch)).toBe(avant);
  });
});
