import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";

// Transport fictif : aucune lecture de production.
const appel: { table?: string; select?: string; filtres: [string, unknown][]; reponse: any } = { filtres: [], reponse: { data: [], error: null } };
vi.mock("@/integrations/supabase/client", () => {
  const chaine: any = {
    select(c: string) { appel.select = c; return chaine; },
    eq(k: string, v: unknown) { appel.filtres.push([k, v]); return chaine; },
    in(k: string, v: unknown) { appel.filtres.push([k, v]); return chaine; },
    order() { return Promise.resolve(typeof appel.reponse === "function" ? appel.reponse() : appel.reponse); },
  };
  return { supabase: { from: (t: string) => { appel.table = t; return chaine; } } };
});

import { lirePerimetresServeur, generationFigeeALaRemise } from "@/lib/perimetreInstantaneServeur";
import { resoudrePerimetreCopieInitiale, faussesSelonCorrigeActuel } from "@/lib/revisionCorrigeActuel";
import { isAnswerCorrect } from "@/components/cours-en-ligne/__tests__/answerHelpers";

const q = (id: number, bonne: string) => ({ id, choix: ["A", "B"].map(l => ({ lettre: l, texte: l, correct: l === bonne })) });
const ok = (r: unknown, x: any) => isAnswerCorrect(r as any, x);
const COMPTE_A = "00000000-0000-0000-0000-00000000000a";
const COMPTE_B = "00000000-0000-0000-0000-00000000000b";
const lignesA = [
  { exercice_id: "module_2_exo_1", generation: 1, created_at: "2026-12-01T10:00:00Z", question_ids: [1, 2, 3], question_versions: ["v1", "v1", "v1"], apprenant: COMPTE_A },
  { exercice_id: "module_2_exo_1", generation: 2, created_at: "2026-12-01T11:00:00Z", question_ids: [1, 2, 3, 4], question_versions: ["v1", "v1", "v2", "v1"], apprenant: COMPTE_A },
  // Génération ouverte APRÈS la remise (ne doit jamais redéfinir la copie initiale).
  { exercice_id: "module_2_exo_1", generation: 3, created_at: "2026-12-02T09:00:00Z", question_ids: [1, 2, 3, 4, 5], question_versions: [], apprenant: COMPTE_A },
];
const lignesB = [{ exercice_id: "module_2_exo_1", generation: 1, created_at: "2026-12-01T10:00:00Z", question_ids: [9], question_versions: ["v1"], apprenant: COMPTE_B }];

beforeEach(() => {
  appel.filtres = [];
  appel.reponse = () => {
    const compte = appel.filtres.find(([k]) => k === "apprenant_id")?.[1];
    return { data: [...lignesA, ...lignesB].filter(l => l.apprenant === compte), error: null };
  };
});

describe("périmètre serveur de la copie initiale remise", () => {
  it("lit IDs/versions seulement, filtré sur le compte, génération figée à la remise", async () => {
    const r = await lirePerimetresServeur(COMPTE_A, 2, [{ exoId: 1, submittedAt: "2026-12-01T12:00:00Z" }]);
    expect(appel.table).toBe("quiz_instantanes_ouverture");
    expect(appel.select).not.toMatch(/corriges/);
    expect(appel.filtres).toContainEqual(["apprenant_id", COMPTE_A]);
    expect(r[1]).toEqual({ etat: "ok", generation: 2, questionIds: ["1", "2", "3", "4"], versions: ["v1", "v1", "v2", "v1"] });
  });

  it("deux comptes : chacun sa propre génération", async () => {
    const r = await lirePerimetresServeur(COMPTE_B, 2, [{ exoId: 1, submittedAt: "2026-12-01T12:00:00Z" }]);
    expect(r[1]).toMatchObject({ etat: "ok", questionIds: ["9"] });
  });

  it("erreur de lecture ⇒ non vérifiable, jamais complet silencieux", async () => {
    appel.reponse = { data: null, error: { message: "boom" } };
    const r = await lirePerimetresServeur(COMPTE_A, 2, [{ exoId: 1, submittedAt: "2026-12-01T12:00:00Z" }]);
    expect(r[1]).toEqual({ etat: "erreur" });
    const res = resoudrePerimetreCopieInitiale(1, { serveur: r[1], reponsesInitiales: { "1-1": "A" } });
    expect(res.verifiable).toBe(false);
    expect([...res.cles]).toEqual(["1-1"]);
  });

  it("quiz hors instantané : aucune lecture, règle précédente", async () => {
    const r = await lirePerimetresServeur(COMPTE_A, 3, [{ exoId: 1, submittedAt: "2026-12-01T12:00:00Z" }]);
    expect(r).toEqual({});
  });

  it("copie antérieure à toute génération ⇒ règle précédente ; date de remise inconnue avec instantané ⇒ erreur", () => {
    expect(generationFigeeALaRemise(lignesA as any, "module_2_exo_1", "2026-11-30T00:00:00Z")).toEqual({ etat: "regle_precedente" });
    expect(generationFigeeALaRemise(lignesA as any, "module_2_exo_1", null)).toEqual({ etat: "erreur" });
  });

  it("blanc initial prouvé par l'instantané = faux ; question ajoutée après remise exclue", async () => {
    const r = await lirePerimetresServeur(COMPTE_A, 2, [{ exoId: 1, submittedAt: "2026-12-01T12:00:00Z" }]);
    const per = resoudrePerimetreCopieInitiale(1, { serveur: r[1], reponsesInitiales: { "1-1": "A", "1-2": "A", "1-3": "B" } });
    expect(per).toMatchObject({ source: "instantane_serveur", verifiable: true });
    const actuelles = [q(1, "A"), q(2, "B"), q(3, "B"), q(4, "A"), q(5, "A")];
    const f = faussesSelonCorrigeActuel(actuelles, 1, { "1-1": "A", "1-2": "A", "1-3": "B" }, ok, per.cles);
    // 2 fausse selon corrigé actuel, 4 blanche mais présentée (génération 2), 5 ajoutée après remise exclue.
    expect(f.map(x => x.cle)).toEqual(["1-2", "1-4"]);
  });
});

describe("branchement écran (tous les consommateurs)", () => {
  const src = readFileSync("src/components/cours-en-ligne/ModuleDetailView.tsx", "utf8");
  it("rechargement, compteur, relecture et fin de révision utilisent le même périmètre serveur", () => {
    expect(src).toMatch(/lirePerimetresServeur\(apprenantId, module\.id, remisesDatees\)/);
    expect(src).toMatch(/resoudrePerimetreCopieInitiale\(exoId, \{ serveur: perimetres\[exoId\]/);
    expect(src).toMatch(/resoudrePerimetreCopieInitiale\(exo\.id, \{ serveur: perimetresServeur\[Number\(exo\.id\)\]/);
    expect(src).not.toMatch(/perimetreCopieInitiale\(/);
    expect((src.match(/data-testid="perimetre-non-verifiable"/g) ?? []).length).toBe(2);
    expect(src).toMatch(/perimetreInitial\.has\(`\$\{exo\.id\}-\$\{q\.id\}`\) && !isAnswerCorrect/);
  });
});
