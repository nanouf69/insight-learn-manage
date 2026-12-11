import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { AlertTriangle, CheckCheck, History, Loader2, PhoneCall } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NB_ECHECS_ALERTE, SEUIL_ECHEC_QUIZ_POURCENT, TYPES_CONTACT, libelleContact, texteReprise, texteScore, type ExerciceRemediation, type ModuleRemediation, type TypeContact } from "@/lib/remediationModules";
import { LIBELLE_MESSAGE_AUTO, texteScoreSuivi } from "@/lib/suiviPedagogique";
import { marquerVuTraite } from "@/lib/suiviPedagogiqueLecture";
import { chargerRemediation, enregistrerContactRemediation } from "@/lib/remediationModulesLecture";

export const cleRemediation = (apprenantId: string) => ["remediation-modules", apprenantId];
const jour = (d?: string | null) => { try { return d ? format(new Date(d), "dd/MM/yyyy 'à' HH:mm", { locale: fr }) : "date non enregistrée"; } catch { return "date non enregistrée"; } };

function ContactFait({ apprenantId, module }: { apprenantId: string; module: ModuleRemediation }) {
  const [type, setType] = useState<TypeContact | "">("");
  const [envoi, setEnvoi] = useState(false);
  const client = useQueryClient();
  const enregistrer = async () => {
    if (!type) { toast.error("Choisissez le type de contact (appel, message ou rendez-vous)."); return; }
    setEnvoi(true);
    try {
      const c = await enregistrerContactRemediation({ apprenantId, moduleId: module.moduleId, type, nbEchecs: module.echecs.length });
      await client.invalidateQueries({ queryKey: cleRemediation(apprenantId) });
      toast.success(`Contact enregistré : ${libelleContact(c.type_contact)} le ${jour(c.contact_le)}.`);
    } catch (e: any) {
      toast.error(`Contact non enregistré : ${e?.message || "erreur"}`);
    } finally { setEnvoi(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={type} onValueChange={(v) => setType(v as TypeContact)}>
        <SelectTrigger className="h-8 w-40 bg-background text-xs" aria-label={`Type de contact — ${module.nom}`}><SelectValue placeholder="Type de contact" /></SelectTrigger>
        <SelectContent>{TYPES_CONTACT.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
      </Select>
      <Button size="sm" variant="outline" className="h-8 gap-1" onClick={enregistrer} disabled={envoi}>
        {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <PhoneCall className="h-4 w-4" />}Contact fait
      </Button>
    </div>
  );
}

function VuTraite({ apprenantId, exercice }: { apprenantId: string; exercice: ExerciceRemediation }) {
  const [envoi, setEnvoi] = useState(false);
  const client = useQueryClient();
  const marquer = async () => {
    setEnvoi(true);
    try {
      await marquerVuTraite([{ apprenant_id: apprenantId, exercice_id: exercice.exerciceId, ref: exercice.dernierEchecRef }]);
      await client.invalidateQueries({ queryKey: cleRemediation(apprenantId) });
      await client.invalidateQueries({ queryKey: ["suivi-pedagogique-semaine"] });
      toast.success("Enregistré : vu, traité.");
    } catch (e: any) {
      toast.error(`Non enregistré : ${e?.message || "erreur"}`);
    } finally { setEnvoi(false); }
  };
  return (
    <Button size="sm" className="h-8 gap-1" onClick={marquer} disabled={envoi} aria-label={`Vu, traité — ${exercice.titre}`}>
      {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}Vu, traité
    </Button>
  );
}

export function RemediationModulesCard({ apprenantId }: { apprenantId: string }) {
  const { data, isLoading, isError } = useQuery({ queryKey: cleRemediation(apprenantId), queryFn: () => chargerRemediation(apprenantId), enabled: !!apprenantId });
  return (
    <Card data-testid="remediation-modules">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" />Historique de remédiation — suivi par exercice</CardTitle>
        <p className="text-xs text-muted-foreground">
          Échec = résultat à moins de {SEUIL_ECHEC_QUIZ_POURCENT} % (quiz validé, ou reprise « Refaire les fausses » restant sous ce seuil). Alerte après {NB_ECHECS_ALERTE} échecs sur le même exercice. Aucune note ni réponse n'est modifiée, aucun e-mail n'est envoyé.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {isError && <p className="text-sm font-medium text-destructive">Historique non lu : impossible de dire s'il y a des échecs. Rechargez la fiche.</p>}
        {data && data.length === 0 && <p className="text-sm text-muted-foreground">Aucun échec enregistré sur les quiz de module.</p>}
        {data?.map((m) => (
          <div key={m.moduleId} className={`rounded-lg border p-3 space-y-2 ${m.alerte ? "border-destructive/50 bg-destructive/5" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">{m.nom}</p>
              <Badge variant={m.alerte ? "destructive" : "secondary"} className="text-xs">{m.echecs.length} échec{m.echecs.length > 1 ? "s" : ""}</Badge>
            </div>
            {m.exercices.filter((x) => x.alerte).map((x) => (
              <div key={x.exerciceId} className="rounded-md border border-destructive/40 bg-background p-2 space-y-2" role="alert">
                <p className="flex items-center gap-2 text-sm font-semibold text-destructive"><AlertTriangle className="h-4 w-4 shrink-0" />Alerte : {x.nbEchecs} échecs sur l'exercice « {x.titre} ».</p>
                <VuTraite apprenantId={apprenantId} exercice={x} />
              </div>
            ))}
            <ol className="space-y-2">
              {m.echecs.map((e, i) => (
                <li key={`${e.exerciceId}-${e.echec.tentative}-${i}`} className="rounded border bg-muted/30 p-2 text-xs space-y-1">
                  <p className="font-medium">{e.titre}</p>
                  <p><span className="font-semibold text-destructive">1. Échec</span> : {texteScore(e.echec)} le {jour(e.echec.date)}</p>
                  <p><span className="font-semibold">2. Module à revoir</span></p>
                  <p><span className="font-semibold">3. Questions refaites</span> : {e.repriseNotee ? `${e.repriseNotee.corrigees}/${e.repriseNotee.fausses} corrigées (${jour(e.repriseNotee.date)})` : e.refaites ? `${e.refaites.nbReponses} réponse${e.refaites.nbReponses > 1 ? "s" : ""} enregistrée${e.refaites.nbReponses > 1 ? "s" : ""} (${jour(e.refaites.date)})` : "aucune reprise enregistrée"}</p>
                  <p><span className="font-semibold">4. Nouveau résultat</span> : {e.nouveau
                    ? <span className={e.nouveau.reussi ? "font-semibold text-emerald-700" : "font-semibold text-destructive"}>{texteScore(e.nouveau)} le {jour(e.nouveau.date)}</span>
                    : e.repriseNotee
                      ? <span className={e.repriseNotee.reussi ? "font-semibold text-emerald-700" : "font-semibold text-destructive"}>{texteReprise(e.repriseNotee)} le {jour(e.repriseNotee.date)}</span>
                      : e.refaites ? "reprise non notée (entraînement libre), pas de nouvelle note enregistrée" : "en attente"}</p>
                </li>
              ))}
            </ol>
            {m.exercices.some((x) => x.messages.length + x.traitements.length > 0 || x.resolutionAuto) && (
              <div className="text-xs space-y-0.5" data-testid={`suivi-${m.moduleId}`}>
                <p className="font-semibold">Suivi pédagogique</p>
                {m.exercices.flatMap((x) => [
                  ...x.messages.map((e) => <p key={e.id}>✉ {LIBELLE_MESSAGE_AUTO} (automatique) — {x.titre} — {texteScoreSuivi(e.bonnes, e.total)} — {jour(e.created_at)}</p>),
                  ...x.traitements.map((e) => <p key={e.id}>✓ Vu, traité par {e.auteur_nom || "nom non enregistré"} — {x.titre} — {jour(e.created_at)}</p>),
                  ...(x.resolutionAuto ? [<p key={`resolution-${x.exerciceId}-${x.resolutionAuto.date}`}>✓ Résolu automatiquement — {x.titre} — {texteReprise(x.resolutionAuto)} — {jour(x.resolutionAuto.date)}</p>] : []),
                ])}
              </div>
            )}
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-foreground">Enregistrer un contact (facultatif)</summary>
              <div className="pt-2"><ContactFait apprenantId={apprenantId} module={m} /></div>
            </details>
            {m.contacts.length > 0 && (
              <div className="text-xs space-y-0.5">
                <p className="font-semibold">Contacts enregistrés</p>
                {m.contacts.map((c) => <p key={c.id}>✓ {libelleContact(c.type_contact)} — {jour(c.contact_le)}</p>)}
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
