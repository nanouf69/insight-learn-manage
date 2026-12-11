import { useState, useRef, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { type CompetencesData } from "./competences-checklist-data";
import { saveFormDocument } from "@/lib/saveFormDocument";
import { toast } from "sonner";
import { useAutoSave, useLoadDraft } from "@/hooks/useAutoSave";
import { sendAdminNotification } from "@/lib/sendAdminNotification";
import { SignaturePad } from '@/components/onboarding/SignaturePad';
import { analyserPositionnement, permisPlus3AnsDepuisProjet } from '@/lib/positionnementAnalyse';
import { supabase } from '@/integrations/supabase/client';

/** Lecture facultative de la fiche projet professionnel : inconnue ou illisible = null, sans bloquer la validation. */
async function lirePermisPlus3Ans(apprenantId: string): Promise<boolean | null> {
  try {
    const lecture = supabase.from('apprenant_documents_completes' as any).select('donnees').eq('apprenant_id', apprenantId).eq('type_document', 'projet-professionnel').order('completed_at', { ascending: false }).limit(1);
    const res: any = await Promise.race([lecture, new Promise(r => setTimeout(() => r({ data: null }), 4000))]);
    return permisPlus3AnsDepuisProjet(res?.data?.[0]?.donnees);
  } catch { return null; }
}


interface Props {
  data: CompetencesData;
  apprenantNom?: string;
  apprenantId?: string;
  suppressAdminNotification?: boolean;
  onComplete: () => void;
  completed?: boolean;
}

export default function CompetencesChecklist({ data, apprenantNom, apprenantId, suppressAdminNotification = false, onComplete, completed }: Props) {
  const [answers, setAnswers] = useState<Record<string, "oui" | "non">>({});
  const [signature, setSignature] = useState('');
  const [invalidKeys, setInvalidKeys] = useState<Set<string>>(new Set());
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const totalItems = data.sections.reduce((acc, s) => acc + s.items.length, 0);
  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount === totalItems;
  const progress = totalItems > 0 ? Math.round((answeredCount / totalItems) * 100) : 0;

  const { queueSave, triggerSave: autoTrigger, StatusIndicator } = useAutoSave({
    apprenantId: apprenantId || "",
    typeDocument: "test-competences",
    titre: `Test de compétences - ${data.formationLabel || "Formation"}`,
    enabled: !!apprenantId && !completed,
  });

  // Restore saved draft from Supabase on mount
  useLoadDraft(apprenantId || "", "test-competences", (draft) => {
    if (typeof draft.signature === 'string') setSignature(draft.signature);
    if (draft.answers && typeof draft.answers === "object") {
      setAnswers(draft.answers);
    }
  }, !!apprenantId && !completed);

  const collectData = () => ({
    signature,
    answers,
    sections: data.sections.map(s => s.titre),
    sectionItems: data.sections.map(s => s.items),
    formationLabel: data.formationLabel,
  });

  useEffect(() => {
    if (Object.keys(answers).length > 0) {
      queueSave(collectData());
    }
  }, [answers, signature]);

  // Scroll to the first unanswered question when validation fails
  useEffect(() => {
    if (invalidKeys.size > 0) {
      const firstInvalid = Array.from(invalidKeys)[0];
      const firstRef = itemRefs.current[firstInvalid];
      if (firstRef) {
        setTimeout(() => {
          firstRef.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 50);
      }
    }
  }, [invalidKeys]);


  const toggle = (key: string, value: "oui" | "non") => {
    setAnswers(prev => {
      const next = { ...prev };
      if (next[key] === value) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
    setInvalidKeys(prev => { const n = new Set(prev); n.delete(key); return n; });
  };

  /** « Tout Non » d'une seule rubrique : les autres rubriques ne sont pas touchées. */
  const toutNonRubrique = (sIdx: number) => {
    const cles = data.sections[sIdx].items.map((_, iIdx) => `${sIdx}-${iIdx}`);
    setAnswers(prev => { const next = { ...prev }; cles.forEach(k => { next[k] = "non"; }); return next; });
    setInvalidKeys(prev => { const n = new Set(prev); cles.forEach(k => n.delete(k)); return n; });
  };

  const handleSubmit = async () => {
    if (!signature) { toast.error('Veuillez dessiner votre signature avant de valider le test.'); return; }
    const missing: string[] = [];
    data.sections.forEach((section, sIdx) => {
      section.items.forEach((_, iIdx) => {
        const key = `${sIdx}-${iIdx}`;
        if (!answers[key]) missing.push(key);
      });
    });

    if (missing.length > 0) {
      setInvalidKeys(new Set(missing));
      toast.error(`Veuillez répondre à toutes les questions (${missing.length} manquante(s))`);
      const firstRef = itemRefs.current[missing[0]];
      if (firstRef) firstRef.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setInvalidKeys(new Set());
    if (apprenantId) {
      // Nouveaux tests uniquement : analyse rangée à côté des réponses, qui restent inchangées.
      const donneesTest = collectData();
      const analyse = analyserPositionnement({ sections: donneesTest.sections, sectionItems: donneesTest.sectionItems, answers: donneesTest.answers, permisPlus3Ans: await lirePermisPlus3Ans(apprenantId), date: new Date() });
      const saved = await autoTrigger({ ...donneesTest, ...(analyse ?? {}), _status: "completed" });
      if (saved) {
        toast.success("Test de compétences enregistré !");
        if (!suppressAdminNotification) sendAdminNotification({
          type_document: "test-competences",
          nom: apprenantNom || "",
          prenom: "",
          donnees: collectData(),
        });
      }
      else { toast.error("Erreur lors de la sauvegarde"); return; }
    }
    onComplete();
  };

  if (completed) {
    return (
      <Card className="border-green-300 bg-green-50">
        <CardContent className="p-5 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto" />
          <p className="font-semibold text-green-800">Test de compétences complété ✓</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end sticky top-0 z-10"><StatusIndicator /></div>
      <Card>
        <CardContent className="p-5 space-y-3">
          <div className="text-center space-y-1">
            <h3 className="font-bold text-lg">TEST DE COMPÉTENCES AVANT FORMATION</h3>
            <p className="text-sm text-muted-foreground">{data.formationLabel} — {data.formationCode}</p>
            {apprenantNom && <p className="text-sm"><strong>Stagiaire :</strong> {apprenantNom}</p>}
            <p className="text-sm"><strong>Date :</strong> {new Date().toLocaleDateString("fr-FR")}</p>
          </div>
          <p className="text-sm text-muted-foreground text-center">
            Avant le début de la formation, merci de bien vouloir répondre à ces questions en cochant <strong>Oui</strong> ou <strong>Non</strong> pour chaque compétence.
          </p>
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-center">
            <p className="text-sm font-semibold text-amber-800 flex items-center justify-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Vous devez impérativement valider ce test avant de pouvoir cliquer sur « Suivant ».
            </p>
          </div>
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-center">
            <p className="text-sm font-semibold text-destructive flex items-center justify-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Toutes les questions sont obligatoires. Les questions non répondues seront indiquées en rouge.
            </p>
          </div>


          <div className="flex items-center justify-center gap-2">
            <Badge variant={allAnswered ? "default" : "secondary"}>{answeredCount}/{totalItems} répondu(s)</Badge>
            <span className="text-xs text-muted-foreground">{progress}%</span>
          </div>
        </CardContent>
      </Card>

      {data.sections.map((section, sIdx) => {
        const sectionMissing = section.items.map((_, iIdx) => `${sIdx}-${iIdx}`).filter(k => invalidKeys.has(k));
        const sectionHasMissing = sectionMissing.length > 0;
        return (
        <Card key={sIdx} className={sectionHasMissing ? "border-destructive/60" : ""}>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h4 className="font-bold text-sm text-primary">{section.titre}</h4>
              <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 text-xs" onClick={() => toutNonRubrique(sIdx)}>Tout Non</Button>
              {sectionHasMissing && (
                <Badge variant="destructive" className="text-xs">
                  {sectionMissing.length} non répondu{sectionMissing.length > 1 ? "e" : ""}{sectionMissing.length > 1 ? "s" : ""}
                </Badge>
              )}
            </div>
            <div className="space-y-2">
              {section.items.map((item, iIdx) => {
                const key = `${sIdx}-${iIdx}`;
                const val = answers[key];
                const isInvalid = invalidKeys.has(key);
                return (
                  <div
                    key={key}
                    ref={el => { itemRefs.current[key] = el; }}
                    className={`flex items-start gap-3 py-2 border-b border-border/50 last:border-b-0 rounded-lg px-2 ${isInvalid ? "ring-2 ring-destructive border-destructive bg-destructive/10" : ""}`}
                  >
                    <p className={`flex-1 text-sm leading-relaxed ${isInvalid ? "text-destructive font-semibold" : ""}`}>❖ {item}</p>
                    <div className="flex items-center gap-3 shrink-0 pt-0.5">
                      {isInvalid && (
                        <span className="text-xs font-semibold text-destructive hidden sm:inline">Obligatoire</span>
                      )}
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <Checkbox
                          checked={val === "oui"}
                          onCheckedChange={() => toggle(key, "oui")}
                        />
                        <span className="text-xs font-medium">Oui</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <Checkbox
                          checked={val === "non"}
                          onCheckedChange={() => toggle(key, "non")}
                        />
                        <span className="text-xs font-medium">Non</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        );
      })}


      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="p-4 space-y-3">
          <p className="font-medium">Signature du stagiaire *</p>
          <SignaturePad value={signature} onChange={setSignature} />
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-center">
            <p className="text-sm font-semibold text-amber-800 flex items-center justify-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Cliquez sur « Valider le test de compétences » ci-dessous pour pouvoir passer à la suite.
            </p>
          </div>
          {!signature && <p className="text-sm font-medium text-destructive">Signez dans le cadre ci-dessus pour pouvoir valider.</p>}
          <Button
            className="w-full"
            disabled={!signature}
            onClick={handleSubmit}
          >
            {allAnswered ? "✅ Valider le test de compétences pour continuer" : `Répondez à toutes les questions (${answeredCount}/${totalItems})`}
          </Button>
        </CardContent>
      </Card>

    </div>
  );
}
