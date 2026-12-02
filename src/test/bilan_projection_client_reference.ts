// Référence de parité : exécute les VRAIES fonctions client sur des copies lecture seule des contenus.
import { readFileSync } from "fs";
import { resoudreExercicesSourcesBilan } from "@/components/cours-en-ligne/bilanCoursSources";
import { projeterBilanDepuisCours, BILAN_SOMME_COURS_SOURCES } from "@/lib/bilanCoursSommeProjection";
import { VTC_COURS_DATA } from "@/components/cours-en-ligne/vtc-cours-data";
import { TAXI_COURS_DATA } from "@/components/cours-en-ligne/taxi-cours-data";
import { selectBilanNationalDisplayRows } from "@/lib/bilanTaxiNationaleSelection";
import { existsSync } from "fs";
import { mergeSourceExercices } from "@/components/cours-en-ligne/examens-blancs-utils";
import { BILAN_EXERCICES_VA } from "@/components/cours-en-ligne/bilan-exercices-va-data";
import { BILAN_EXERCICES_FC_VTC } from "@/components/cours-en-ligne/bilan-exercices-fc-vtc-data";
import { BILAN_EXERCICES_FC_TAXI } from "@/components/cours-en-ligne/bilan-exercices-fc-taxi-data";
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
// Bilans VA (29), FC VTC (81), FC TAXI (82) : contenu Bilan = données embarquées fusionnées avec l'état
// serveur exactement comme l'écran (mergeSourceExercices + exercices supprimés), puis même projection.
const EMBARQUES: Record<number, any[]> = { 29: BILAN_EXERCICES_VA as any, 81: BILAN_EXERCICES_FC_VTC as any, 82: BILAN_EXERCICES_FC_TAXI as any };
for (const bilan of [29, 81, 82]) {
  const cfg = BILAN_SOMME_COURS_SOURCES[bilan]; const src = L(cfg.moduleCours);
  const data = cfg.moduleCours === 2 ? VTC_COURS_DATA : TAXI_COURS_DATA;
  // FC 81/82 : l'écran reconstruit toujours le Bilan depuis le parent 4/9 (buildFcBilanModuleFromParent :
  // exercices du parent présents dans l'embarqué FC, hors 101/103/105, fusionnés sur l'embarqué FC).
  const PARENT: Record<number, number> = { 81: 4, 82: 9 };
  let exos: any[];
  if (PARENT[bilan]) {
    const parent = L(PARENT[bilan]).module_data.exercices as any[];
    const ids = new Set(EMBARQUES[bilan].map((e: any) => Number(e.id)));
    exos = mergeSourceExercices(parent.filter((e: any) => ids.has(Number(e.id)) && ![101, 103, 105].includes(Number(e.id))), EMBARQUES[bilan]);
  } else {
    const db = existsSync(`${dir}/m${bilan}.json`) && readFileSync(`${dir}/m${bilan}.json`, "utf8").trim() ? L(bilan) : null;
    const deleted = (Array.isArray(db?.deleted_exercices) ? db.deleted_exercices : []).map((e: any) => Number(e?.id ?? e));
    exos = db?.module_data?.exercices ? mergeSourceExercices(db.module_data.exercices, EMBARQUES[bilan], deleted) : EMBARQUES[bilan];
  }
  const cours = resoudreExercicesSourcesBilan({ moduleBilanId: bilan, exercicesEmbarques: data.exercices as any, moduleDataServeur: src.module_data, deletedExercicesServeur: src.deleted_exercices });
  const proj = projeterBilanDepuisCours(bilan, exos as any, cours as any, { exercicesCoursDeReference: data.exercices as any });
  // Matières affichées sans projection (82/104 Développement commercial, défini dans le code) : liste brute affichée.
  for (const e of proj as any[]) {
    if (bilan === 82 && Number(e.id) === 104) out["82/104"] = e.questions.map((q: any) => q.id + ":" + (q.choix ?? []).filter((c: any) => c.correct).map((c: any) => c.lettre).sort().join("") + ":" + require("crypto").createHash("md5").update(String(q.enonce ?? "") + "\u001e" + (q.choix ?? []).map((c: any) => c.lettre + "=" + c.texte).join("\u001f")).digest("hex")).join("|");
  }
  for (const ex of Object.keys(cfg.correspondances).map(Number)) {
    const e: any = proj.find((x: any) => Number(x.id) === ex);
    if (!e) { out[`${bilan}/${ex}`] = "ABSENT"; continue; }
    out[`${bilan}/${ex}`] = e.questions.map((q: any) => q.id + ":" + (q.choix ?? []).filter((c: any) => c.correct).map((c: any) => c.lettre).sort().join("")).join("|");
  }
}
if (process.argv[3] === "embarques") {
  const rows: any[] = [];
  for (const [m, exos] of Object.entries(EMBARQUES)) for (const e of exos) (e.questions ?? []).forEach((q: any, i: number) =>
    rows.push({ m: Number(m), ex: Number(e.id), o: i + 1, q: { id: q.id, enonce: q.enonce ?? null, source_exercice_id: q.source_exercice_id ?? null, source_question_id: q.source_question_id ?? null } }));
  console.log(JSON.stringify(rows)); process.exit(0);
}
console.log(JSON.stringify(out));
