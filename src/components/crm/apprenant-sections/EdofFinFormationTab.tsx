import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { libelleConfirmationPortailEdof } from "./edofAnnulation";

type Ligne = {
  id: string;
  mis_fin_formation: boolean;
  commentaire: string | null;
  created_by: string | null;
  created_at: string;
  ancien_etat: boolean | null;
  nature_action: string | null;
  confirmation_portail: string | null;
  auteurNom: string | null;
};

/** Historique append-only : chaque changement ajoute une ligne, rien n'est écrasé. */
export function EdofFinFormationTab({ apprenantId }: { apprenantId: string }) {
  const qc = useQueryClient();
  const [commentaire, setCommentaire] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const historique = useQuery({
    queryKey: ["edof-fin-formation-tous", apprenantId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("edof_fin_formation")
        .select("id,mis_fin_formation,commentaire,created_by,created_at,ancien_etat,nature_action,confirmation_portail")
        .eq("apprenant_id", apprenantId)
        .order("created_at", { ascending: false }).order("id", { ascending: false });
      if (error) throw error;
      const lignes = (data ?? []) as Omit<Ligne, "auteurNom">[];
      const auteurIds = [...new Set(lignes.map((ligne) => ligne.created_by).filter(Boolean))] as string[];
      let auteurs = new Map<string, string>();
      if (auteurIds.length) {
        const profils = await supabase.from("profiles").select("user_id,full_name").in("user_id", auteurIds);
        if (!profils.error) auteurs = new Map((profils.data ?? []).map((profil) => [profil.user_id, profil.full_name]).filter((item) => !!item[1]) as Array<[string, string]>);
      }
      return lignes.map((ligne) => ({ ...ligne, auteurNom: ligne.created_by ? auteurs.get(ligne.created_by) ?? null : null }));
    },
  });
  const lignes = historique.data ?? null;
  const erreur = historique.isError;

  const synchroniser = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["edof-fin-formation-tous"] }),
      qc.invalidateQueries({ queryKey: ["edof-fin-formation-dernier", apprenantId] }),
    ]);
  };

  const enregistrer = async (valeur: boolean) => {
    setEnvoi(true);
    const { error } = await (supabase as any)
      .from("edof_fin_formation")
      .insert({ apprenant_id: apprenantId, mis_fin_formation: valeur, commentaire: commentaire.trim() || null });
    setEnvoi(false);
    if (error) { toast.error("Enregistrement refusé : " + error.message); return; }
    setCommentaire("");
    await synchroniser();
    toast.success("Statut EDOF enregistré");
  };

  const actuel = lignes?.[0];
  const fmt = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris" });

  return (
    <Card>
      <CardHeader><CardTitle>EDOF — Déjà validé ?</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {erreur ? (
          <p className="text-destructive">Statut indisponible (erreur de lecture).</p>
        ) : lignes === null ? (
          <p className="text-muted-foreground">Chargement…</p>
        ) : (
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">Statut actuel :</span>
            {!actuel ? <Badge variant="outline">Non renseigné</Badge>
              : actuel.mis_fin_formation ? <Badge>OUI — déjà validé sur EDOF</Badge>
              : <Badge variant="destructive">NON — pas encore validé sur EDOF</Badge>}
            {actuel && <span className="text-xs text-muted-foreground">le {fmt(actuel.created_at)}</span>}
          </div>
        )}
        <Input placeholder="Commentaire (facultatif)" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
        <div className="flex gap-2">
          <Button disabled={envoi || erreur} onClick={() => void enregistrer(true)}>Oui, déjà validé sur EDOF</Button>
          {!actuel?.mis_fin_formation && <Button disabled={envoi || erreur} variant="outline" onClick={() => void enregistrer(false)}>Non</Button>}
        </div>
        {actuel?.mis_fin_formation && <p className="text-sm text-muted-foreground">Pour annuler cette validation, utilisez le bouton « Annuler la validation EDOF » dans Infos. La confirmation du portail et le motif y sont obligatoires.</p>}
        {!!lignes?.length && (
          <div className="space-y-3">
            <p className="text-sm font-medium">Historique</p>
            {lignes.map((l) => (
              <div key={l.id} className="border-t border-border pt-2 text-sm text-muted-foreground">
                <p>{fmt(l.created_at)} — {l.mis_fin_formation ? "Oui" : "Non"}</p>
                {l.nature_action === "annulation_validation" ? (
                  <>
                    <p>Annulation de la validation EDOF dans le CRM · Ancien état : {l.ancien_etat === true ? "déjà validé sur EDOF" : "non confirmé"}</p>
                    <p>Confirmation : {libelleConfirmationPortailEdof(l.confirmation_portail) ?? "non renseignée"}</p>
                    <p>Motif : {l.commentaire ?? "non renseigné"}</p>
                  </>
                ) : l.commentaire ? <p>{l.commentaire}</p> : null}
                <p>Auteur : {l.auteurNom ?? l.created_by ?? "non identifié"}</p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
