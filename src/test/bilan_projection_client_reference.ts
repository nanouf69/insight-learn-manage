// Référence de parité : exécute les VRAIES fonctions client sur des copies lecture seule des contenus.
import { readFileSync } from "fs";
import { resoudreExercicesSourcesBilan } from "@/components/cours-en-ligne/bilanCoursSources";
import { projeterBilanDepuisCours, BILAN_SOMME_COURS_SOURCES } from "@/lib/bilanCoursSommeProjection";
import { VTC_COURS_DATA } from "@/components/cours-en-ligne/vtc-cours-data";
import { TAXI_COURS_DATA } from "@/components/cours-en-ligne/taxi-cours-data";
import { selectBilanNationalDisplayRows } from "@/lib/bilanTaxiNationaleSelection";
import { existsSync } from "fs";
const dir = process.argv[2];
const L = (m: number) => JSON.parse(readFileSync(`${dir}/m${m}.json`, "utf8"));
const out: Record<string, string> = {};
for (const [bilan, exos] of [[4, [100, 101, 102, 103, 104, 105, 106]], [9, [100, 101, 102, 103, 105]]] as const) {
  const cfg = BILAN_SOMME_COURS_SOURCES[bilan]; const src = L(cfg.moduleCours);
  const data = cfg.moduleCours === 2 ? VTC_COURS_DATA : TAXI_COURS_DATA;
  const cours = resoudreExercicesSourcesBilan({ moduleBilanId: bilan, exercicesEmbarques: data.exercices as any, moduleDataServeur: src.module_data, deletedExercicesServeur: src.deleted_exercices });
  const proj = projeterBilanDepuisCours(bilan, L(bilan).module_data.exercices, cours as any, { exercicesCoursDeReference: data.exercices as any });
  for (const ex of exos) {
    const e: any = proj.find((x: any) => x.id === ex);
    out[`${bilan}/${ex}`] = e.questions.map((q: any) => q.id + ":" + (q.choix ?? []).filter((c: any) => c.correct).map((c: any) => c.lettre).sort().join("")).join("|");
  }
}
// Bilans TAXI/TA projetés sur la sélection canonique (même ordre d'application que l'écran :
// selectBilanNationalDisplayRows → bindings → applyCanonical (actives, position) → projeterBilanDepuisCours).
if (existsSync(`${dir}/canon.json`) && existsSync(`${dir}/m27.json`)) {
  const canon = JSON.parse(readFileSync(`${dir}/canon.json`, "utf8"));
  const binds: Record<number, [number, number][]> = { 9: [[203, 203], [204, 204]], 27: [[250, 203], [251, 204]] };
  const src = L(10);
  for (const bilan of [9, 27]) {
    const sel = selectBilanNationalDisplayRows(bilan, canon);
    const exos = L(bilan).module_data.exercices.map((e: any) => {
      const b = binds[bilan].find(([ex]) => ex === Number(e.id));
      if (!b) return e;
      const qs = sel.filter((r: any) => r.quiz_id === "bilan-exercices-taxi" && Number(r.section_id) === b[1] && r.active)
        .sort((a: any, c: any) => a.position - c.position || a.legacy_question_id - c.legacy_question_id)
        .map((r: any) => ({ id: Number(r.legacy_question_id), question_id: r.question_id, enonce: r.enonce, choix: r.choix }));
      return { ...e, questions: qs };
    });
    const cours = resoudreExercicesSourcesBilan({ moduleBilanId: bilan, exercicesEmbarques: TAXI_COURS_DATA.exercices as any, moduleDataServeur: src.module_data, deletedExercicesServeur: src.deleted_exercices });
    const proj = projeterBilanDepuisCours(bilan, exos, cours as any, { exercicesCoursDeReference: TAXI_COURS_DATA.exercices as any });
    for (const [ex] of binds[bilan]) {
      const e: any = proj.find((x: any) => x.id === ex);
      out[`${bilan}/${ex}`] = e.questions.map((q: any) => q.id + ":" + (q.choix ?? []).filter((c: any) => c.correct).map((c: any) => c.lettre).sort().join("")).join("|");
    }
  }
}
console.log(JSON.stringify(out));
