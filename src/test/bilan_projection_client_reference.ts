// Référence de parité : exécute les VRAIES fonctions client sur des copies lecture seule des contenus.
import { readFileSync } from "fs";
import { resoudreExercicesSourcesBilan } from "@/components/cours-en-ligne/bilanCoursSources";
import { projeterBilanDepuisCours, BILAN_SOMME_COURS_SOURCES } from "@/lib/bilanCoursSommeProjection";
import { VTC_COURS_DATA } from "@/components/cours-en-ligne/vtc-cours-data";
import { TAXI_COURS_DATA } from "@/components/cours-en-ligne/taxi-cours-data";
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
console.log(JSON.stringify(out));
