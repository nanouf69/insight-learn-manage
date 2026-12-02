import type { PartieSatisfaction } from "@/lib/satisfaction/questions";

const NOTES: Record<number, string> = {
  1: "Très insatisfait",
  2: "Insatisfait",
  3: "Neutre",
  4: "Satisfait",
  5: "Très satisfait",
};

const CHAMPS_LIBRES: Array<[string, string]> = [
  ["pointsForts", "Points forts"],
  ["pointsAmeliorer", "Points à améliorer"],
  ["suggestions", "Suggestions"],
  ["commentaires", "Commentaires"],
];

interface SatisfactionDonnees {
  parties?: PartieSatisfaction[];
  noteGlobale?: number | null;
  [key: string]: unknown;
}

export function SatisfactionReponsesDetails({ donnees }: { donnees: SatisfactionDonnees }) {
  if (!Array.isArray(donnees?.parties)) return null;

  return (
    <div className="space-y-3">
      {donnees.parties.map((partie, partieIndex) => (
        <div key={`${partie.titre}-${partieIndex}`} className="space-y-1">
          <h4 className="rounded bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary">{partie.titre}</h4>
          {(partie.criteres || []).map((critere, critereIndex) => (
            <div key={`${critere.label}-${critereIndex}`} className="flex items-start gap-2 border-b border-border/30 py-1 pl-3 text-sm">
              <span className="flex-1 text-muted-foreground">{critere.label}</span>
              <span className="shrink-0 text-right font-medium">
                {critere.value != null ? `${critere.value}/5 — ${NOTES[critere.value] || ""}` : "Non répondu"}
              </span>
            </div>
          ))}
        </div>
      ))}
      <div className="flex items-start gap-2 border-b border-border/30 py-1 pl-3 text-sm">
        <span className="flex-1 text-muted-foreground">Note globale de satisfaction</span>
        <span className="shrink-0 text-right font-medium">
          {typeof donnees.noteGlobale === "number"
            ? `${donnees.noteGlobale}/5 — ${NOTES[donnees.noteGlobale] || ""}`
            : "Non répondu"}
        </span>
      </div>
      {CHAMPS_LIBRES.map(([key, label]) =>
        donnees[key] ? (
          <div key={key} className="py-1 pl-3 text-sm">
            <span className="font-medium">{label} :</span> {String(donnees[key])}
          </div>
        ) : null,
      )}
    </div>
  );
}
