import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolveExerciceTitle, resolveModuleName } from "@/lib/reports/connexion-detail-rows";
import { EVENEMENT_OUVRIR_CHAT, EVENEMENT_SUIVI_RAFRAICHIR, LIBELLE_MESSAGE_AUTO, texteMessageSuivi } from "@/lib/suiviPedagogique";
import { lireMesMessagesSuivi } from "@/lib/suiviPedagogiqueLecture";

const jour = (d?: string | null) => { try { return d ? format(new Date(d), "dd/MM/yyyy 'à' HH:mm", { locale: fr }) : ""; } catch { return ""; } };

/**
 * Messages de suivi automatiques affichés à l'apprenant (plateforme seulement, aucun e-mail).
 * Purement informatif : une erreur de lecture n'affiche rien et ne bloque jamais l'accès aux cours.
 */
export default function MessagesSuiviPedagogique({ apprenantId }: { apprenantId: string }) {
  const { data, refetch } = useQuery({ queryKey: ["suivi-pedagogique-messages", apprenantId], queryFn: () => lireMesMessagesSuivi(apprenantId), enabled: !!apprenantId, retry: false });
  const [masques, setMasques] = useState<Set<string>>(new Set());
  useEffect(() => {
    const r = () => { void refetch(); };
    window.addEventListener(EVENEMENT_SUIVI_RAFRAICHIR, r);
    return () => window.removeEventListener(EVENEMENT_SUIVI_RAFRAICHIR, r);
  }, [refetch]);
  const visibles = (data ?? []).filter((m) => !masques.has(m.id));
  if (visibles.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="messages-suivi-pedagogique">
      {visibles.map((m) => (
        <div key={m.id} role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide">{LIBELLE_MESSAGE_AUTO}{jour(m.envoye_le) && ` — ${jour(m.envoye_le)}`}</p>
            <button type="button" aria-label="Masquer ce message" className="shrink-0 rounded p-0.5 hover:bg-amber-200" onClick={() => setMasques((p) => new Set(p).add(m.id))}><X className="h-4 w-4" /></button>
          </div>
          <p className="mt-1">{texteMessageSuivi(m, resolveModuleName(m.module_id), resolveExerciceTitle(m.exercice_id))}</p>
          <Button size="sm" className="mt-2 gap-1" onClick={() => window.dispatchEvent(new Event(EVENEMENT_OUVRIR_CHAT))}>
            <MessageCircle className="h-4 w-4" />Poser une question au formateur
          </Button>
        </div>
      ))}
    </div>
  );
}
