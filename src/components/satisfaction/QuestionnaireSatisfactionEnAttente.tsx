import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { buildSatisfactionData, getFormationLabel } from "@/lib/satisfaction/questions";
import { SatisfactionReponsesDetails } from "./SatisfactionReponsesDetails";

export function QuestionnaireSatisfactionEnAttente({ formationType }: { formationType?: string | null }) {
  const [ouvert, setOuvert] = useState(false);
  const donnees = useMemo(() => ({
    parties: buildSatisfactionData(getFormationLabel(formationType)),
    noteGlobale: null,
  }), [formationType]);

  return (
    <Card data-testid="questionnaire-satisfaction-en-attente">
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-primary" />
            <div>
              <p className="text-sm font-medium">Questionnaire de satisfaction</p>
              <p className="text-xs text-muted-foreground">Aucune réponse enregistrée pour cet apprenant.</p>
            </div>
            <Badge variant="secondary">Non complété</Badge>
          </div>
          <Button type="button" variant="outline" size="sm" aria-expanded={ouvert} onClick={() => setOuvert(value => !value)}>
            {ouvert ? <ChevronUp className="mr-1 h-4 w-4" /> : <ChevronDown className="mr-1 h-4 w-4" />}
            {ouvert ? "Masquer les questions" : "Voir les 17 questions"}
          </Button>
        </div>
        {ouvert && (
          <div className="border-t pt-4">
            <SatisfactionReponsesDetails donnees={donnees} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
