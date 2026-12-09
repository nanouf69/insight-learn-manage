import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { AlertTriangle, History, Loader2, PhoneCall } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NB_ECHECS_ALERTE, SEUIL_ECHEC_QUIZ_POURCENT, TYPES_CONTACT, libelleContact, texteScore, type ModuleRemediation, type TypeContact } from "@/lib/remediationModules";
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
      <Button size="sm" className="h-8 gap-1" onClick={enregistrer} disabled={envoi}>
        {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <PhoneCall className="h-4 w-4" />}Contact fait
      </Button>
    </div>
  );
}

export function RemediationModulesCard({ apprenantId }: { apprenantId: string }) {
  const { data, isLoading, isError } = useQuery({ queryKey: cleRemediation(apprenantId), queryFn: () => chargerRemediation(apprenantId), enabled: !!apprenantId });
  return (
    <Card data-testid="remediation-modules">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" />Historique de remédiation par module</CardTitle>
        <p className="text-xs text-muted-foreground">
          Échec = quiz de module validé à moins de {SEUIL_ECHEC_QUIZ_POURCENT} %. Lecture des résultats enregistrés uniquement ; aucune note ni réponse n'est modifiée, aucun e-mail n'est envoyé.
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
              <Badge variant={m.echecs.length >= NB_ECHECS_ALERTE ? "destructive" : "secondary"} className="text-xs">{m.echecs.length} échec{m.echecs.length > 1 ? "s" : ""}</Badge>
            </div>
            {m.alerte && (
              <div className="rounded-md border border-destructive/40 bg-background p-2 space-y-2" role="alert">
                <p className="flex items-center gap-2 text-sm font-semibold text-destructive"><AlertTriangle className="h-4 w-4 shrink-0" />Alerte formateur : {m.echecs.length} échecs sur ce module — contacter l'apprenant.</p>
                <ContactFait apprenantId={apprenantId} module={m} />
              </div>
            )}
            <ol className="space-y-2">
              {m.echecs.map((e, i) => (
                <li key={`${e.exerciceId}-${e.echec.tentative}-${i}`} className="rounded border bg-muted/30 p-2 text-xs space-y-1">
                  <p className="font-medium">{e.titre}</p>
                  <p><span className="font-semibold text-destructive">1. Échec</span> : {texteScore(e.echec)} le {jour(e.echec.date)}</p>
                  <p><span className="font-semibold">2. Module à revoir</span></p>
                  <p><span className="font-semibold">3. Questions refaites</span> : {e.refaites ? `${e.refaites.nbReponses} réponse${e.refaites.nbReponses > 1 ? "s" : ""} enregistrée${e.refaites.nbReponses > 1 ? "s" : ""} (${jour(e.refaites.date)})` : "aucune reprise enregistrée"}</p>
                  <p><span className="font-semibold">4. Nouveau résultat</span> : {e.nouveau
                    ? <span className={e.nouveau.reussi ? "font-semibold text-emerald-700" : "font-semibold text-destructive"}>{texteScore(e.nouveau)} le {jour(e.nouveau.date)}</span>
                    : e.refaites ? "reprise non notée (entraînement libre), pas de nouvelle note enregistrée" : "en attente"}</p>
                </li>
              ))}
            </ol>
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
