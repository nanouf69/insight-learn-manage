export interface PreuveCollectee {
  id: string; titre: string; collecte_regle: string; collecte_empreinte: string | null;
  date_evenement: string | null; collectee_le: string | null; source_table: string | null; source_id: string | null;
  lien_url: string | null; fichiers: unknown[] | null; remplace_preuve_id: string | null;
}

/** Filtre période d'audit sur la date de l'événement (jamais la date de collecte). Date inconnue = hors période filtrée. */
export function dansPeriode(p: Pick<PreuveCollectee, "date_evenement">, du: string, au: string): boolean {
  if (!du && !au) return true;
  if (!p.date_evenement) return false;
  const j = new Date(p.date_evenement).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  return (!du || j >= du) && (!au || j <= au);
}

const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
export function csvCollecte(rows: PreuveCollectee[], indicateurs: (regle: string) => number[]): string {
  const head = ["Date événement", "Collectée le", "Indicateurs", "Titre", "Source", "Identifiant source", "Empreinte SHA-256", "Nouvelle version de", "Lien"];
  const lignes = rows.map((p) => [p.date_evenement, p.collectee_le, indicateurs(p.collecte_regle).join(" "), p.titre, p.source_table, p.source_id, p.collecte_empreinte, p.remplace_preuve_id, p.lien_url].map(cell).join(";"));
  return "\ufeff" + [head.map(cell).join(";"), ...lignes].join("\n");
}

export const LACUNES_COLLECTE = [
  "I1–I3 : captures d'écran visuelles avant/après du site (le serveur archive la version de code servie, pas une image) ; taux et indicateurs publics à reporter manuellement.",
  "I5–I7 : versions des supports de cours et pages exactes — matrice I7 maintenue dans son onglet, pas de collecte automatique des supports.",
  "I16 : résultats aux examens — non collectés automatiquement (applicabilité et taux à établir par le responsable).",
  "I17–I19 : moyens, coordination, ressources — preuves documentaires manuelles (Agrément, Documents).",
  "I23–I25 : veille et son exploitation — aucune source structurée dans le CRM.",
  "I26 : handicap — volontairement non collecté (donnée sensible) ; adaptations confirmées seulement via I10, en accès administrateur.",
  "I30 : sollicitations d'autres parties prenantes que les apprenants (financeurs, formateurs, entreprises) — non tracées automatiquement.",
];
