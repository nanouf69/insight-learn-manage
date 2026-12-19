import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { reprendreMailInscription, type FicheMail, type NatureMail } from "@/lib/inscriptionApprenant";

const NOM: Record<string, string> = { bienvenue: "Mail de bienvenue", preinfo: "Mail de pré-information" };
const ETAT: Record<string, string> = { echec: "non envoyé (échec confirmé)", inconnu: "résultat inconnu", en_cours: "envoi en cours" };

/** Mails d'inscription restés sans envoi confirmé pour cette fiche, avec reprise ciblée (jamais d'envoi automatique). */
export function MailsInscriptionAReprendre({ apprenant }: { apprenant: FicheMail }) {
  const client = useQueryClient();
  const [enCours, setEnCours] = useState<string | null>(null);
  const cle = ["notifications-inscription", apprenant.id];
  const { data } = useQuery({
    queryKey: cle,
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications_inscription").select("cle, nature, statut, erreur, destinataire, maj_le")
        .eq("apprenant_id", apprenant.id).neq("statut", "envoye").order("cree_le");
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!data?.length) return null;
  const reprendre = async (nature: NatureMail) => {
    if (enCours) return;
    setEnCours(nature);
    try {
      const r = await reprendreMailInscription(nature, apprenant, q => window.confirm(q));
      if (r.statut === "envoye") toast.success(`${NOM[nature]} envoyé.`);
      else if (r.statut === "deja_envoye") toast.success(`${NOM[nature]} : déjà parti, rien n'a été renvoyé.`);
      else toast.error(`${NOM[nature]} toujours non confirmé${r.erreur ? ` : ${r.erreur}` : ""}.`, { duration: 20000 });
    } finally {
      setEnCours(null);
      void client.invalidateQueries({ queryKey: cle });
      void client.invalidateQueries({ queryKey: ["emails"] });
    }
  };
  return (
    <div data-testid="mails-inscription-a-reprendre" className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm space-y-2">
      {data.map(l => (
        <div key={l.cle} className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 text-destructive shrink-0" />
            <span><strong>{NOM[l.nature] ?? l.nature}</strong> : {ETAT[l.statut] ?? l.statut} — {l.destinataire}{l.erreur ? ` (${l.erreur})` : ""}</span>
          </span>
          {(l.nature === "bienvenue" || l.nature === "preinfo") && (
            <Button size="sm" variant="outline" disabled={!!enCours || !apprenant.email} onClick={() => reprendre(l.nature as NatureMail)}>
              {enCours === l.nature && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
              {l.statut === "echec" ? "Renvoyer ce mail" : "Vérifier / renvoyer"}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
