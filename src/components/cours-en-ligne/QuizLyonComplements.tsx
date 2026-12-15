import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ExerciseQuestionPrompt, QcmChoiceButtons, QuizScoreSummary } from "./learnerQuizUi";
import { QUESTIONS_COMPLEMENTS_LYON, noteComplementsLyon } from "@/lib/pratiqueVtcLyonComplements";

/**
 * Questions 100–138 du quiz « Ville de Lyon » en entraînement, pour un apprenant resté
 * sur les 99 questions d'origine. État local uniquement : aucune lecture ni écriture serveur.
 */
export function QuizLyonComplements() {
  const [ouvert, setOuvert] = useState(false);
  const [reponses, setReponses] = useState<Record<number, string | undefined>>({});
  const [corrige, setCorrige] = useState(false);
  const total = QUESTIONS_COMPLEMENTS_LYON.length;
  const repondues = QUESTIONS_COMPLEMENTS_LYON.filter(q => reponses[q.id]).length;

  return (
    <Card data-testid="quiz-lyon-complements" className="m-4 border-primary/40">
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-bold">Quiz Ville de Lyon — {total} nouvelles questions (n° 100 à 138)</h2>
            <p className="text-sm text-muted-foreground">
              Entraînement pour l'examen pratique. Vos {99} premières questions, votre note et votre progression ne changent pas ; ces réponses ne sont pas enregistrées.
            </p>
          </div>
          <Button onClick={() => setOuvert(v => !v)} variant={ouvert ? "outline" : "default"}>
            {ouvert ? "Fermer" : `Ouvrir les ${total} nouvelles questions`}
          </Button>
        </div>

        {ouvert && (
          <div className="space-y-6">
            {corrige && <QuizScoreSummary points={noteComplementsLyon(reponses)} total={total} />}
            {QUESTIONS_COMPLEMENTS_LYON.map(q => (
              <div key={q.id} data-learner-question data-question-lyon={q.id} className="space-y-2">
                <ExerciseQuestionPrompt questionNumber={q.id} prompt={{ question: q.enonce }} />
                <QcmChoiceButtons
                  choices={q.choix}
                  selected={reponses[q.id] ? [reponses[q.id] as string] : []}
                  multi={false}
                  showResults={corrige}
                  disabled={corrige}
                  onSelect={(lettre) => setReponses(prev => ({ ...prev, [q.id]: lettre }))}
                />
                {corrige && q.explication && (
                  <p className="ml-2 rounded-md bg-muted/50 p-3 text-sm">{q.explication}</p>
                )}
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-center gap-3">
              {!corrige ? (
                <>
                  <p className="w-full text-center text-sm text-muted-foreground">{repondues} / {total} réponses</p>
                  <Button onClick={() => { setCorrige(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Voir la correction</Button>
                </>
              ) : (
                <Button variant="outline" onClick={() => { setReponses({}); setCorrige(false); }}>Recommencer</Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
