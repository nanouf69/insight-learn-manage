// Règles pures de la collecte Qualiopi (testables sans base).
// Minimisation : seuls des identifiants, dates, titres et empreintes sont retenus,
// jamais le contenu des réponses personnelles.

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const h = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Empreinte de version stable : mêmes champs => même empreinte, quel que soit l'ordre des clés. */
export function canonique(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonique).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonique(o[k])}`).join(",")}}`;
}

export const TYPES_DOC: Record<string, string> = {
  analyse_besoin: "analyse-besoin",
  positionnement: "test-competences",
  evaluations: "evaluation-acquis",
  satisfaction_reponses: "satisfaction",
};

export function estConvocation(subject: string | null | undefined) {
  return /convocation/i.test(subject ?? "");
}
export function estRelance(subject: string | null | undefined) {
  return /relance|rappel/i.test(subject ?? "") && !estConvocation(subject);
}

/** Journées terminées seulement : une journée en cours n'est jamais figée. */
export function journeesEmargement(rows: { date_emargement: string }[], aujourdhuiParis: string) {
  const m = new Map<string, number>();
  for (const r of rows) if (r.date_emargement < aujourdhuiParis) m.set(r.date_emargement, (m.get(r.date_emargement) ?? 0) + 1);
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([jour, n]) => ({ jour, n }));
}

/** Échec → nouvelle tentative au prochain passage, abandon visible après 5. */
export function prochainStatutEchec(tentatives: number): "a_traiter" | "echec" {
  return tentatives + 1 >= 5 ? "echec" : "a_traiter";
}

export function scriptsPrincipaux(html: string): string[] {
  return [...html.matchAll(/<script[^>]+src="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
}
