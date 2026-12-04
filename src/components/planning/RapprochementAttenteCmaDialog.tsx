import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

import { type AttenteCma } from './cmaReconciliation';
export type { AttenteCma } from './cmaReconciliation';
interface Fiche { id: string; prenom: string | null; nom: string | null; email: string | null; type_apprenant: string | null; created_at: string | null }

/** Rattachement manuel d'une ligne du PDF en attente à une fiche EXISTANTE. Aucun compte créé, fiche inchangée. */
export function RapprochementAttenteCmaDialog({ attente, date, heure, onClose, onDone, onNavigateToApprenant }: {
  attente: AttenteCma | null; date?: string; heure?: string; onClose: () => void; onDone: () => void;
  onNavigateToApprenant?: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const [recherche, setRecherche] = useState("");
  const [fiches, setFiches] = useState<Fiche[]>([]);
  const [choix, setChoix] = useState<string>("");
  const [envoi, setEnvoi] = useState(false);
  const [chargement, setChargement] = useState(false);
  const [erreurLecture, setErreurLecture] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [historique, setHistorique] = useState<Array<{ id: string; ancien_apprenant_id: string; apprenant_id: string; created_at: string; revision: number }>>([]);
  const verrou = useRef(false);
  const operation = useRef<string | null>(null);
  const cols = "id, prenom, nom, email, type_apprenant, created_at";

  useEffect(() => {
    if (!attente) return;
    setRecherche(""); setChoix(""); setFiches([]); setConfirmation(false); setHistorique([]); operation.current = null;
  }, [attente]);

  useEffect(() => {
    if (!attente) return;
    let annule = false;
    setChoix(""); setConfirmation(false); setChargement(true); setErreurLecture(false);
    (async () => {
      try {
        const terme = recherche.trim();
        const chercher = (colonne: "nom" | "prenom", valeur: string) => valeur.trim().length >= 2
          ? supabase.from("apprenants").select(cols).is("deleted_at", null).ilike(colonne, `%${valeur.trim().replace(/[%_\\]/g, "\\$&")}%`).limit(30)
          : Promise.resolve({ data: [] as Fiche[], error: null });
        const resultats = await Promise.all([
          attente.candidatsIds.length ? supabase.from("apprenants").select(cols).is("deleted_at", null).in("id", attente.candidatsIds) : Promise.resolve({ data: [] as Fiche[], error: null }),
          chercher("nom", terme || attente.nom),
          chercher("prenom", terme || attente.prenom),
        ]);
        if (annule) return;
        if (resultats.some((r) => r.error)) throw new Error("Lecture impossible");
        const m = new Map<string, Fiche>();
        resultats.forEach((r) => ((r.data as Fiche[]) || []).forEach((f) => m.set(f.id, f)));
        setFiches([...m.values()]);
        if (attente.ligneId) {
          const h = await supabase.from('cma_rattachement_corrections').select('id,ancien_apprenant_id,apprenant_id,created_at,revision')
            .eq('ligne_id', attente.ligneId).order('revision', { ascending: false });
          if (h.error) throw h.error;
          if (!annule) setHistorique(h.data ?? []);
        }
      } catch {
        if (!annule) { setFiches([]); setErreurLecture(true); }
      } finally {
        if (!annule) setChargement(false);
      }
    })();
    return () => { annule = true; };
  }, [attente, recherche]);

  const valider = async () => {
    if (!attente || !choix || verrou.current || envoi || chargement || erreurLecture) return;
    if (attente.ligneId && !confirmation) { setConfirmation(true); return; }
    verrou.current = true;
    setEnvoi(true);
    try {
      operation.current ??= crypto.randomUUID();
      const result = attente.ligneId && attente.actuelId && attente.revision !== undefined
        ? await supabase.rpc('cma_corriger_rattachement', { p_ligne: attente.ligneId, p_ancien: attente.actuelId,
          p_revision: attente.revision, p_apprenant: choix, p_operation: operation.current })
        : await supabase.rpc("rattacher_attente_cma", { p_attente: attente.id, p_apprenant: choix });
      if (result.error) throw result.error;
      const ligneId = attente.ligneId ?? result.data;
      if (!ligneId) throw new Error('Identité de la ligne non confirmée');
      const lu = await supabase.from('cma_planning_effectif').select('id,apprenant_id,revision').eq('id', ligneId).single();
      if (lu.error || lu.data?.apprenant_id !== choix || (attente.ligneId && lu.data?.revision !== (attente.revision ?? 0) + 1)) {
        throw new Error('Enregistrement non confirmé : réouvrez la ligne pour vérifier avant de recommencer');
      }
      toast.success("Rapprochement confirmé (dossiers, dates et horaires inchangés)");
      await queryClient.invalidateQueries({ queryKey: ["entrainement-sans-examen"] });
      await queryClient.invalidateQueries({ queryKey: ['cma-lettre-preuves'] });
      window.dispatchEvent(new Event('cma-rattachement-change'));
      onDone(); onClose();
    } catch (e) {
      toast.error('Rapprochement non confirmé : ' + (e instanceof Error ? e.message : (e as { message?: string })?.message ?? 'Erreur de lecture'));
    } finally { verrou.current = false; setEnvoi(false); }
  };

  return (
    <Dialog open={!!attente} onOpenChange={(o) => !o && !envoi && onClose()}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-7">{attente?.ligneId ? 'Rapprocher / vérifier la fiche' : 'À rapprocher'} : {attente?.prenom} {attente?.nom}</DialogTitle>
          <DialogDescription>
            {date ?? attente?.date} {heure ?? attente?.heure} — {attente?.raison || "Aucune fiche identifiée."} Choisissez une fiche existante ; aucune n'est sélectionnée par défaut.
          </DialogDescription>
        </DialogHeader>
        {attente?.actuelId && <p className="text-sm">Fiche actuellement liée : <b>{fiches.find(f => f.id === attente.actuelId)?.prenom} {fiches.find(f => f.id === attente.actuelId)?.nom}</b> · {attente.actuelId}
          {onNavigateToApprenant && <Button variant="link" onClick={() => onNavigateToApprenant(attente.actuelId ?? '')}>Ouvrir la fiche liée</Button>}
        </p>}
        <Input disabled={envoi} value={recherche} onChange={(e) => { setChoix(""); setConfirmation(false); operation.current = null; setRecherche(e.target.value); }} aria-label="Rechercher par nom ou prénom" placeholder="Rechercher par nom ou prénom" />
        <p className="text-sm text-muted-foreground">Un nom ou prénom commun ne suffit pas à confirmer l’identité : vérifiez la fiche avant de rattacher.</p>
        <div className="flex flex-col gap-1 max-h-72 overflow-y-auto">
          {chargement && <p role="status" className="text-sm text-muted-foreground">Recherche en cours…</p>}
          {erreurLecture && <p role="alert" className="text-sm text-destructive">Impossible de lire les fiches. Fermez puis réouvrez pour réessayer ; aucun rapprochement effectué.</p>}
          {!chargement && !erreurLecture && fiches.length === 0 && <p className="text-sm text-muted-foreground">Aucune fiche trouvée : la ligne reste en attente.</p>}
          {!chargement && !erreurLecture && fiches.map((f) => (
            <label key={f.id} className="flex items-start gap-2 text-sm border rounded p-2 cursor-pointer">
              <input type="radio" name="fiche" disabled={envoi || f.id === attente?.actuelId} checked={choix === f.id} onChange={() => { setChoix(f.id); setConfirmation(false); operation.current = null; }} />
              <span className="min-w-0 break-words">
                <b>{f.prenom} {f.nom}</b> · {f.type_apprenant || "?"} · {f.email || "sans mail"}
                <span className="block text-xs text-muted-foreground">Fiche créée le {f.created_at?.slice(0, 10)} · {f.id.slice(0, 8)}</span>
                {onNavigateToApprenant && <Button variant="link" size="sm" onClick={(e) => { e.preventDefault(); onNavigateToApprenant(f.id); }}>Consulter la fiche</Button>}
              </span>
            </label>
          ))}
        </div>
        {historique.length > 0 && <details className="text-xs break-words"><summary>Historique des rapprochements ({historique.length})</summary>
          {historique.map(h => <p key={h.id}>{h.created_at} · {h.ancien_apprenant_id} → {h.apprenant_id} · version {h.revision}</p>)}
        </details>}
        {confirmation && <p role="alert" className="text-sm text-destructive break-words">Confirmer le changement : {fiches.find(f => f.id === attente?.actuelId)?.prenom} {fiches.find(f => f.id === attente?.actuelId)?.nom} ({attente?.actuelId}) → {fiches.find(f => f.id === choix)?.prenom} {fiches.find(f => f.id === choix)?.nom} ({choix}). L’ancien lien sera conservé dans l’historique ; aucun dossier ne sera fusionné.</p>}
        <DialogFooter>
          <Button disabled={envoi} variant="outline" onClick={onClose}>{attente?.ligneId ? 'Annuler' : 'Laisser en attente'}</Button>
          <Button className="whitespace-normal h-auto min-h-10" disabled={!choix || choix === attente?.actuelId || envoi || chargement || erreurLecture} onClick={valider}>{confirmation ? 'Confirmer le changement de fiche' : attente?.ligneId ? 'Vérifier ce rapprochement' : 'Rattacher à cette fiche'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
