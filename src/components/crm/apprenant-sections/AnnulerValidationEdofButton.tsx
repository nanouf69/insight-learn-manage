import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CONFIRMATIONS_PORTAIL_EDOF, erreurDemandeAnnulationEdof, type ConfirmationPortailEdof } from "./edofAnnulation";

type ResultatAnnulation = { id: string; mis_fin_formation: boolean; ancien_etat: boolean };

/** Admin uniquement : annule le statut CRM, jamais la déclaration EDOF ni les jalons. */
export function AnnulerValidationEdofButton({ apprenantId }: { apprenantId: string }) {
  const { user, loading } = useAuth();
  const userId = !loading ? user?.id ?? null : null;
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [confirmation, setConfirmation] = useState<ConfirmationPortailEdof | "">("");
  const [motif, setMotif] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const admin = useQuery({
    queryKey: ["edof-annulation-admin-role", userId],
    enabled: !!userId,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId!).eq("role", "admin").maybeSingle();
      if (error) throw error;
      return { userId, admin: !!data };
    },
  });
  const isAdmin = !!userId && admin.data?.userId === userId && admin.data.admin;
  if (!isAdmin) return null;

  const annuler = async () => {
    const erreur = erreurDemandeAnnulationEdof(motif, confirmation);
    if (erreur) { toast.error(erreur); return; }
    setEnvoi(true);
    try {
      const { data, error } = await (supabase as any).rpc("annuler_validation_edof", {
        _apprenant_id: apprenantId,
        _motif: motif.trim(),
        _confirmation_portail: confirmation,
      });
      if (error) throw error;
      const resultat = data as ResultatAnnulation | null;
      if (!resultat?.id || resultat.mis_fin_formation !== false || resultat.ancien_etat !== true) {
        throw new Error("Réponse serveur non conforme ; annulation non confirmée.");
      }

      const { data: relu, error: erreurLecture } = await (supabase as any).from("edof_fin_formation")
        .select("id,mis_fin_formation,ancien_etat,nature_action,confirmation_portail,commentaire,created_by,created_at")
        .eq("apprenant_id", apprenantId)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1);
      if (erreurLecture) throw erreurLecture;
      const actif = relu?.[0];
      if (!actif || actif.id !== resultat.id || actif.mis_fin_formation !== false || actif.ancien_etat !== true) {
        throw new Error("Le dernier statut relu ne confirme pas l'annulation.");
      }

      await Promise.all([
        qc.invalidateQueries({ queryKey: ["edof-fin-formation-dernier", apprenantId] }),
        qc.invalidateQueries({ queryKey: ["edof-fin-formation-tous"] }),
      ]);
      toast.success("Validation EDOF annulée dans le CRM uniquement. Aucun jalon ni accès n'a été modifié.");
      setOuvert(false);
      setConfirmation("");
      setMotif("");
    } catch (e) {
      toast.error("Annulation refusée : " + (e instanceof Error ? e.message : "erreur inconnue"));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <AlertDialog open={ouvert} onOpenChange={(value) => { if (!envoi) setOuvert(value); }}>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="destructive">Annuler la validation EDOF</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Annuler la validation EDOF dans le CRM</AlertDialogTitle>
          <AlertDialogDescription>
            Cette action concerne uniquement le statut CRM. Elle ne modifie pas le portail EDOF et ne débloque ni ne corrige automatiquement le dossier, les jalons ou les accès.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Situation réelle sur le portail EDOF — confirmation obligatoire</legend>
          {CONFIRMATIONS_PORTAIL_EDOF.map((item) => (
            <label key={item.valeur} className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="radio"
                className="mt-1"
                name={`confirmation-edof-${apprenantId}`}
                value={item.valeur}
                checked={confirmation === item.valeur}
                onChange={() => setConfirmation(item.valeur)}
                disabled={envoi}
              />
              <span>{item.libelle}</span>
            </label>
          ))}
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor={`motif-annulation-edof-${apprenantId}`}>Motif de l'annulation (obligatoire)</Label>
          <Textarea
            id={`motif-annulation-edof-${apprenantId}`}
            value={motif}
            onChange={(event) => setMotif(event.target.value)}
            placeholder="Expliquez précisément pourquoi le statut CRM doit être annulé."
            disabled={envoi}
            rows={4}
          />
        </div>
        <p className="text-sm text-muted-foreground">L'auteur, la date, l'ancien état, la confirmation et le motif seront conservés dans l'historique.</p>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={envoi}>Conserver la validation</AlertDialogCancel>
          <Button variant="destructive" disabled={envoi || !confirmation || !motif.trim()} onClick={() => void annuler()}>
            {envoi ? "Annulation en cours…" : "Confirmer l'annulation CRM"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
