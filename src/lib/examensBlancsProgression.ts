/**
 * Avancement du jalon Examens blancs (35 VTC, 36 TAXI, 37 TA, 38 VA) à partir des
 * MATIÈRES EFFECTIVEMENT REMISES avec preuve serveur, pondérées par la durée
 * prévisionnelle de chaque matière. Indépendant de la note, de la réussite et de
 * la publication. Une matière remise plusieurs fois (tentatives) compte une fois ;
 * une matière non remise compte 0. 100 % seulement par la validation serveur 6/6.
 */
export interface RemiseEB { quiz_type?: string | null; quiz_id?: string | null; matiere_id?: string | null; completed_at?: string | null }
export interface TentativeEB { exam_id?: string | null; etat?: string | null; is_test?: boolean | null; origine?: string | null; finished_at?: string | null }
export interface ProgressionEB { progress: number; minutesRemises: number; minutesTotal: number; matieresRemises: string[]; limites: string[] }

const base = (m: unknown) => String(m ?? "").split("__")[0].trim().toLowerCase();

export function examensRetenus(examens: any[], type: string, n = 6): any[] {
  const parNumero = new Map<number, any>();
  for (const e of examens ?? []) {
    if (e?.type !== type || String(e?.id ?? "").startsWith("bilan-") || e.actif === false || e.retired === true || e.suppressed === true) continue;
    if (!parNumero.has(Number(e.numero))) parNumero.set(Number(e.numero), e);
  }
  return [...parNumero.values()].sort((a, b) => Number(a.numero) - Number(b.numero)).slice(0, n);
}

export function progressionExamensBlancs(
  examens: any[], type: string, remises: RemiseEB[], tentatives: TentativeEB[] = [], jusquA?: string | null,
): ProgressionEB {
  const limites: string[] = [];
  const avant = (d?: string | null) => !jusquA || (!!d && d <= jusquA);
  const liste = examensRetenus(examens, type);
  const faits = new Set<string>();
  for (const r of remises ?? []) {
    if (r?.quiz_type && r.quiz_type !== "examen_blanc") continue;
    if (!r?.completed_at || !avant(r.completed_at)) continue;
    faits.add(`${String(r.quiz_id).toLowerCase()}::${base(r.matiere_id)}`);
  }
  const examTermines = new Set(
    (tentatives ?? []).filter((t) => t?.etat === "terminee" && t.is_test !== true && t.origine !== "import-historique" && avant(t.finished_at ?? null))
      .map((t) => String(t.exam_id).toLowerCase()),
  );
  let total = 0, remis = 0;
  const matieresRemises: string[] = [];
  for (const e of liste) {
    const eid = String(e.id).toLowerCase();
    for (const m of e.matieres ?? []) {
      const d = Number(m?.duree);
      if (!Number.isFinite(d) || d <= 0) { limites.push(`Examen ${e.id}, matière ${m?.id} : durée prévisionnelle absente (non comptée).`); continue; }
      total += d;
      if (examTermines.has(eid) || faits.has(`${eid}::${base(m.id)}`)) { remis += d; matieresRemises.push(`${e.id}/${m.id}`); }
    }
  }
  if (total <= 0) return { progress: 0, minutesRemises: 0, minutesTotal: 0, matieresRemises, limites: [...limites, "Durées des examens blancs indisponibles : avancement non calculable."] };
  return { progress: Math.min(99.9, (remis / total) * 100), minutesRemises: remis, minutesTotal: total, matieresRemises, limites };
}
