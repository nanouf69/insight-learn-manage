import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { CheckCheck, GraduationCap, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { resolveExerciceTitle, resolveModuleName } from "@/lib/reports/connexion-detail-rows";
import { NB_ECHECS_ALERTE, SEUIL_ECHEC_QUIZ_POURCENT } from "@/lib/remediationModules";
import { cleLigneSuivi, lignesNonTraitees, texteScoreSuivi, type LigneSuiviSemaine } from "@/lib/suiviPedagogique";
import { lireSuiviSemaine, marquerVuTraite } from "@/lib/suiviPedagogiqueLecture";

const JOURS = 7;
const jour = (d?: string | null) => { try { return d ? format(new Date(d), "dd/MM/yyyy 'à' HH:mm", { locale: fr }) : "—"; } catch { return "—"; } };

/** Tableau de bord : apprenants en difficulté sur les 7 derniers jours (2 échecs sur le même exercice). Aucun e-mail. */
export function SuiviPedagogiqueSemaine({ onNavigateToApprenant }: { onNavigateToApprenant?: (id: string) => void }) {
  const client = useQueryClient();
  const depuis = useMemo(() => new Date(Date.now() - JOURS * 24 * 3600 * 1000), []);
  const { data, isLoading, isError } = useQuery({ queryKey: ["suivi-pedagogique-semaine"], queryFn: () => lireSuiviSemaine(depuis) });
  const [enCours, setEnCours] = useState<string | null>(null);
  const aTraiter = lignesNonTraitees(data ?? []);

  const marquer = async (lignes: LigneSuiviSemaine[], cle: string) => {
    setEnCours(cle);
    try {
      await marquerVuTraite(lignes);
      await client.invalidateQueries({ queryKey: ["suivi-pedagogique-semaine"] });
      toast.success(lignes.length > 1 ? `${lignes.length} lignes marquées « Vu, traité ».` : "Enregistré : vu, traité.");
    } catch (e: any) {
      toast.error(`Non enregistré : ${e?.message || "erreur"}`);
    } finally { setEnCours(null); }
  };

  return (
    <Card data-testid="suivi-pedagogique-semaine">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base"><GraduationCap className="h-4 w-4" />Suivi pédagogique de la semaine
            {aTraiter.length > 0 && <Badge variant="destructive" className="text-xs">{aTraiter.length} à traiter</Badge>}
          </CardTitle>
          <Button size="sm" variant="outline" className="gap-1" disabled={aTraiter.length === 0 || enCours !== null} onClick={() => marquer(aTraiter, "tout")}>
            {enCours === "tout" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}Tout marquer vu
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Apprenants ayant eu, sur les {JOURS} derniers jours, un {NB_ECHECS_ALERTE}e échec (moins de {SEUIL_ECHEC_QUIZ_POURCENT} %) ou plus sur le même exercice. Une reprise à {SEUIL_ECHEC_QUIZ_POURCENT} % ou plus est résolue automatiquement. Aucun e-mail n'est envoyé.
        </p>
      </CardHeader>
      <CardContent>
        {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {isError && <p className="text-sm font-medium text-destructive" role="alert">Suivi non lu : impossible de dire si des apprenants sont en difficulté. Rechargez la page.</p>}
        {data && data.length === 0 && <p className="text-sm text-muted-foreground">Aucun apprenant en difficulté cette semaine.</p>}
        {data && data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Apprenant</th>
                  <th className="py-2 pr-3 font-medium">Exercice</th>
                  <th className="py-2 pr-3 font-medium">Score</th>
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Message automatique</th>
                  <th className="py-2 pr-3 font-medium">Questions posées</th>
                  <th className="py-2 font-medium">Suivi</th>
                </tr>
              </thead>
              <tbody>
                {data.map((l) => {
                  const cle = cleLigneSuivi(l);
                  const nom = `${l.nom || ""} ${l.prenom || ""}`.trim() || "Nom non enregistré";
                  return (
                    <tr key={cle} className={`border-b align-top ${l.traite_le || l.resolu_automatiquement ? "text-muted-foreground" : ""}`}>
                      <td className="py-2 pr-3 font-medium">
                        {onNavigateToApprenant
                          ? <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onNavigateToApprenant(l.apprenant_id)}>{nom}</button>
                          : nom}
                      </td>
                      <td className="py-2 pr-3">{resolveModuleName(l.module_id)}<br />{resolveExerciceTitle(l.exercice_id)}<br /><span className="text-muted-foreground">{l.nb_echecs}e échec</span></td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {texteScoreSuivi(l.bonnes, l.total)}
                        {typeof l.corrigees === "number" && typeof l.fausses === "number" && <><br /><span className="text-muted-foreground">reprise : {l.corrigees}/{l.fausses} corrigées</span></>}
                        {l.resolu_automatiquement && <><br /><span>Après reprise : {texteScoreSuivi(l.resolution_bonnes, l.resolution_total)}</span><br /><span className="text-muted-foreground">{l.resolution_corrigees ?? "?"}/{l.resolution_fausses ?? "?"} corrigées</span></>}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">{jour(l.echec_le)}</td>
                      <td className="py-2 pr-3">{l.message_auto_le ? `Envoyé le ${jour(l.message_auto_le)}` : "Non envoyé"}</td>
                      <td className="py-2 pr-3 max-w-[16rem]">{l.nb_questions > 0 ? <>{l.nb_questions} depuis l'échec{l.derniere_question && <><br /><span className="italic line-clamp-2">« {l.derniere_question} »</span></>}</> : "Aucune"}</td>
                      <td className="py-2">
                        {l.resolu_automatiquement
                          ? <span><Badge variant="secondary">Résolu automatiquement</Badge><br />le {jour(l.resolu_le)}{l.traite_le && <><br /><span className="text-muted-foreground">Vu, traité par {l.traite_par || "nom non enregistré"} le {jour(l.traite_le)}</span></>}</span>
                          : l.traite_le
                            ? <span>Vu, traité par {l.traite_par || "nom non enregistré"}<br />le {jour(l.traite_le)}</span>
                            : <Button size="sm" className="h-7 gap-1 text-xs" disabled={enCours !== null} onClick={() => marquer([l], cle)} aria-label={`Vu, traité — ${nom}`}>
                                {enCours === cle ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCheck className="h-3 w-3" />}Vu, traité
                              </Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
