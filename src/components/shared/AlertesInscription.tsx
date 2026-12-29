import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { chargerAnomaliesInscription, type Anomalie, type DossierAnomalie } from "@/lib/anomaliesInscription";
import { envoyerIdentifiantsApprenant } from "@/lib/envoiIdentifiants";
import { RegrouperFichesDialog } from "@/components/crm/RegrouperFichesDialog";
import { mergeMissingModules } from "@/lib/modulesIntegrity";

interface Props {
  /** Fiches à contrôler : une seule sur la fiche apprenant, les inscrits sur une session. */
  apprenantIds: string[];
  /** Sur une session, le nom de l'apprenant précède chaque anomalie. */
  afficherNom?: boolean;
  className?: string;
}

const LIBELLE_ACTION: Record<string, string> = {
  creer_compte: "Créer le compte et envoyer les accès",
  envoyer_acces: "Envoyer les accès",
};

/**
 * Alerte rouge des anomalies réelles d'inscription (session, compte, cours, doublon).
 * Lecture à l'ouverture puis conservée 5 minutes ; rien n'est corrigé sans clic.
 */
export function AlertesInscription({ apprenantIds, afficherNom, className }: Props) {
  const queryClient = useQueryClient();
  const [enCours, setEnCours] = useState<string | null>(null);
  const [fusion, setFusion] = useState<{ dossier: DossierAnomalie; autre: NonNullable<Anomalie["fiches"]>[number] } | null>(null);
  const cle = [...apprenantIds].sort().join(",");
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["anomalies-inscription", cle],
    queryFn: () => chargerAnomaliesInscription(apprenantIds),
    enabled: apprenantIds.length > 0,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const apres = async () => {
    await refetch();
    for (const k of ["apprenant-detail", "session-apprenants", "apprenant-sessions", "sessions"]) void queryClient.invalidateQueries({ queryKey: [k] });
  };

  const agir = async (d: DossierAnomalie, a: Anomalie) => {
    const nom = `${d.prenom ?? ""} ${d.nom ?? ""}`.trim();
    const cleAction = `${d.id}:${a.code}`;
    if (enCours) return;
    try {
      if (a.action.type === "creer_compte" || a.action.type === "envoyer_acces") {
        if (!window.confirm(`${LIBELLE_ACTION[a.action.type]} pour ${nom} ?\n\nUn mail d'accès sera envoyé à ${d.email}. Si un compte existe déjà pour cette personne, il est conservé : aucun second compte n'est créé.`)) return;
        setEnCours(cleAction);
        // Relecture juste avant : un essai automatique a pu réussir entre-temps.
        const { data: frais, error: e } = await supabase.from("apprenants").select("id, email, auth_user_id").eq("id", d.id).maybeSingle();
        if (e || !frais) throw e ?? new Error("Fiche introuvable.");
        const r = await envoyerIdentifiantsApprenant(frais as any);
        toast.success(r.compteCree ? `Compte créé et accès envoyés à ${r.email}.` : `Accès envoyés à ${r.email}.`);
      } else if (a.action.type === "ajouter_modules") {
        if (!window.confirm(`Ajouter ${a.action.modules.length} module(s) manquant(s) à ${nom} ?\n\nAjout seul : aucun module, note, réponse ou progression n'est retiré ni modifié.`)) return;
        setEnCours(cleAction);
        const { data: frais, error: e } = await supabase.from("apprenants").select("modules_autorises").eq("id", d.id).maybeSingle();
        if (e || !frais) throw e ?? new Error("Fiche introuvable.");
        const fusion = mergeMissingModules((frais as any).modules_autorises, a.action.modules);
        const { data: ecrit, error: e2 } = await supabase.from("apprenants").update({ modules_autorises: fusion } as any).eq("id", d.id).select("id");
        if (e2) throw e2;
        if (!ecrit?.length) throw new Error("La modification n'a pas été confirmée par le serveur.");
        toast.success(`${a.action.modules.length} module(s) ajouté(s) à ${nom}.`);
      } else if (a.action.type === "rattacher") {
        const s = a.action.session;
        if (!window.confirm(`Ajouter ${nom} à la session « ${s.nom} » ?\n\nAjout seul : aucune autre inscription n'est retirée et aucun mail n'est envoyé.`)) return;
        setEnCours(cleAction);
        const { data: cree, error: e } = await supabase.from("session_apprenants")
          .insert({ session_id: s.id, apprenant_id: d.id, date_debut: s.date_debut, date_fin: s.date_fin, mode_financement: "personnel", montant_total: 0, montant_paye: 0 } as any)
          .select("id");
        if (e && e.code !== "23505") throw e;
        if (!e && !cree?.length) throw new Error("L'inscription n'a pas été confirmée par le serveur.");
        toast.success(`${nom} ajouté à « ${s.nom} ».`);
      }
      await apres();
    } catch (err: any) {
      toast.error(`Action non effectuée pour ${nom} : ${err?.message ?? err}`, { duration: 15000 });
      void refetch();
    } finally {
      setEnCours(null);
    }
  };

  if (isError) {
    return (
      <div role="alert" className={`rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive ${className ?? ""}`}>
        <span className="font-semibold">Contrôle des inscriptions impossible :</span> {(error as any)?.message ?? "lecture en erreur"}. Les anomalies éventuelles ne sont pas affichées.
        <Button variant="outline" size="sm" className="ml-2" onClick={() => void refetch()}>Réessayer</Button>
      </div>
    );
  }
  // La fenêtre reste ouverte après la fusion, même quand l'alerte disparaît.
  const fenetre = fusion && (
    <RegrouperFichesDialog key={`${fusion.dossier.id}:${fusion.autre.id}`} open onOpenChange={o => { if (!o) setFusion(null); }}
      apprenant={fusion.dossier} autreFiche={fusion.autre} onRegroupe={() => void apres()} />
  );
  const lignes = (data ?? []).filter(x => x.anomalies.length > 0);
  if (!lignes.length) return fenetre;
  const total = lignes.reduce((n, x) => n + x.anomalies.length, 0);

  return (
    <>
    {fenetre}
    <div role="alert" data-testid="alertes-inscription" className={`rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm ${className ?? ""}`}>
      <div className="flex items-center gap-2 font-bold text-destructive">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {total} anomalie{total > 1 ? "s" : ""} d'inscription à traiter{afficherNom ? ` (${lignes.length} apprenant${lignes.length > 1 ? "s" : ""})` : ""}
      </div>
      <ul className="mt-2 space-y-2">
        {lignes.flatMap(({ dossier, anomalies }) => anomalies.map((a, i) => {
          const cleAction = `${dossier.id}:${a.code}`;
          const libelle = a.action.type === "ajouter_modules" ? `Ajouter les ${a.action.modules.length} module(s) manquant(s)`
            : a.action.type === "rattacher" ? "Ajouter à cette session" : LIBELLE_ACTION[a.action.type];
          return (
            <li key={`${cleAction}:${i}`} className="flex flex-wrap items-start gap-x-3 gap-y-1 border-t border-destructive/20 pt-2 first:border-t-0 first:pt-0">
              <div className="min-w-0 flex-1 text-foreground">
                {afficherNom && <span className="font-semibold">{`${dossier.prenom ?? ""} ${dossier.nom ?? ""}`.trim()} — </span>}
                <span className="font-semibold text-destructive">{a.titre}.</span> {a.cause}
                {a.conseil && <span className="text-muted-foreground"> {a.conseil}</span>}
              </div>
              {a.fiches?.map(f => (
                <Button key={f.id} size="sm" variant="destructive" disabled={!!enCours} onClick={() => setFusion({ dossier, autre: f })}>
                  Fusionner avec {`${f.prenom ?? ""} ${f.nom ?? ""}`.trim() || "l'autre fiche"}
                </Button>
              ))}
              {libelle && (
                <Button size="sm" variant="destructive" disabled={!!enCours} onClick={() => void agir(dossier, a)}>
                  {enCours === cleAction && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                  {libelle}
                </Button>
              )}
            </li>
          );
        }))}
      </ul>
    </div>
    </>
  );
}
