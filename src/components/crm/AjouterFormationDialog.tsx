import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { actualiserListesApprenants } from "@/components/apprenants/actualiserListesApprenants";
import {
  CATALOGUE_FORMATIONS, ajouterInscription, blocVide, blocsEnDouble, erreurBloc, formationDuCatalogue,
  libelleFormation, type BlocInscription, type ResultatAjout,
} from "@/lib/inscriptionsMultiples";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apprenant: { id: string; prenom: string | null; nom: string | null; dossier_principal_id?: string | null };
  onAjoute?: (ids: string[]) => void;
}

type Etat = { erreur?: string; resultat?: ResultatAjout };
const SANS_SESSION = "__aucune__";

/** Ajoute une ou plusieurs formations à la même personne : même identité, même compte, un dossier par formation. */
export function AjouterFormationDialog({ open, onOpenChange, apprenant, onAjoute }: Props) {
  const queryClient = useQueryClient();
  const [blocs, setBlocs] = useState<BlocInscription[]>(() => [blocVide()]);
  const [etats, setEtats] = useState<Record<string, Etat>>({});
  const [envoi, setEnvoi] = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const verrou = useRef(false);

  const sessions = useQuery({
    queryKey: ["sessions-ajout-formation"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("sessions").select("id, nom, date_debut, date_fin")
        .order("date_debut", { ascending: false }).order("id").limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });

  const maj = (id: string, patch: Partial<BlocInscription>) =>
    setBlocs((prev) => prev.map((b) => (b.operationId === id ? { ...b, ...patch } : b)));
  const fait = (b: BlocInscription) => !!etats[b.operationId]?.resultat;
  const restants = blocs.filter((b) => !fait(b));

  const fermer = (ouvert: boolean) => {
    if (envoi) return;
    if (!ouvert) { setBlocs([blocVide()]); setEtats({}); setErreurGlobale(null); }
    onOpenChange(ouvert);
  };

  const valider = async () => {
    if (verrou.current) return;
    const invalide = restants.map(erreurBloc).find(Boolean);
    if (invalide) { setErreurGlobale(invalide); return; }
    if (blocsEnDouble(blocs)) { setErreurGlobale("Deux lignes demandent la même formation pour la même session ou les mêmes dates."); return; }
    verrou.current = true; setEnvoi(true); setErreurGlobale(null);
    const crees: string[] = [];
    try {
      for (const bloc of restants) {
        try {
          const resultat = await ajouterInscription(apprenant.id, bloc);
          crees.push(resultat.apprenant_id);
          setEtats((p) => ({ ...p, [bloc.operationId]: { resultat } }));
        } catch (e) {
          setEtats((p) => ({ ...p, [bloc.operationId]: { erreur: e instanceof Error ? e.message : "Enregistrement non confirmé." } }));
        }
      }
    } finally {
      verrou.current = false; setEnvoi(false);
      if (crees.length) {
        actualiserListesApprenants(queryClient);
        void queryClient.invalidateQueries({ queryKey: ["dossiers-personne"] });
        void queryClient.invalidateQueries({ queryKey: ["session-apprenants"] });
        onAjoute?.(crees);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={fermer}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ajouter une formation à {apprenant.prenom} {apprenant.nom}</DialogTitle>
          <DialogDescription>
            Même personne, même adresse e-mail, même compte et même mot de passe. Chaque formation a son propre dossier
            (progression, notes, documents, signatures, factures). Aucun compte n'est créé et aucun e-mail n'est envoyé.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {blocs.map((b, i) => {
            const etat = etats[b.operationId];
            const termine = !!etat?.resultat;
            return (
              <fieldset key={b.operationId} disabled={termine || envoi} data-testid={`bloc-formation-${i}`}
                className="rounded-lg border p-4 space-y-3 disabled:opacity-80">
                <div className="flex items-center justify-between">
                  <legend className="text-sm font-semibold">Formation {i + 1}</legend>
                  {!termine && blocs.length > 1 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setBlocs((p) => p.filter((x) => x.operationId !== b.operationId))}>
                      <Trash2 className="w-4 h-4 mr-1" /> Retirer
                    </Button>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>Formation *</Label>
                  <Select value={b.formation} onValueChange={(v) => maj(b.operationId, { formation: v, montant: formationDuCatalogue(v)?.prix ?? "" })}>
                    <SelectTrigger aria-label={`Formation ${i + 1}`}><SelectValue placeholder="Sélectionner une formation" /></SelectTrigger>
                    <SelectContent>
                      {CATALOGUE_FORMATIONS.map((g) => (
                        <SelectGroup key={g.groupe}>
                          <SelectLabel>{g.groupe}</SelectLabel>
                          {g.formations.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Session</Label>
                  <Select value={b.sessionId || SANS_SESSION} onValueChange={(v) => {
                    const s = (sessions.data ?? []).find((x) => x.id === v);
                    maj(b.operationId, v === SANS_SESSION ? { sessionId: "" }
                      : { sessionId: v, dateDebut: s?.date_debut ?? b.dateDebut, dateFin: s?.date_fin ?? s?.date_debut ?? b.dateFin });
                  }}>
                    <SelectTrigger aria-label={`Session ${i + 1}`}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SANS_SESSION}>Aucune session pour l'instant</SelectItem>
                      {(sessions.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.nom || "Session sans nom"}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {sessions.isError && <p className="text-sm text-destructive">Les sessions n'ont pas pu être chargées : la formation peut être ajoutée sans session.</p>}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2"><Label htmlFor={`dd-${b.operationId}`}>Début de formation</Label>
                    <Input id={`dd-${b.operationId}`} type="date" value={b.dateDebut} onChange={(e) => maj(b.operationId, { dateDebut: e.target.value })} /></div>
                  <div className="space-y-2"><Label htmlFor={`df-${b.operationId}`}>Fin de formation</Label>
                    <Input id={`df-${b.operationId}`} type="date" value={b.dateFin} onChange={(e) => maj(b.operationId, { dateFin: e.target.value })} /></div>
                  <div className="space-y-2"><Label htmlFor={`ad-${b.operationId}`}>Début d'accès aux cours</Label>
                    <Input id={`ad-${b.operationId}`} type="date" value={b.accesDebut} onChange={(e) => maj(b.operationId, { accesDebut: e.target.value })} /></div>
                  <div className="space-y-2"><Label htmlFor={`af-${b.operationId}`}>Fin d'accès aux cours</Label>
                    <Input id={`af-${b.operationId}`} type="date" value={b.accesFin} onChange={(e) => maj(b.operationId, { accesFin: e.target.value })} /></div>
                  <div className="space-y-2"><Label htmlFor={`h-${b.operationId}`}>Durée (heures)</Label>
                    <Input id={`h-${b.operationId}`} type="number" min="0" step="0.5" value={b.heures} onChange={(e) => maj(b.operationId, { heures: e.target.value })} /></div>
                  <div className="space-y-2"><Label htmlFor={`m-${b.operationId}`}>Montant TTC (€)</Label>
                    <Input id={`m-${b.operationId}`} type="number" min="0" step="0.01" value={b.montant} onChange={(e) => maj(b.operationId, { montant: e.target.value })} /></div>
                  <div className="space-y-2"><Label>Financement</Label>
                    <Select value={b.financement} onValueChange={(v) => maj(b.operationId, { financement: v as BlocInscription["financement"] })}>
                      <SelectTrigger aria-label={`Financement ${i + 1}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="personnel">Personnel</SelectItem>
                        <SelectItem value="cpf">CPF</SelectItem>
                        <SelectItem value="organisme">Organisme</SelectItem>
                      </SelectContent>
                    </Select></div>
                  <div className="space-y-2"><Label>Statut</Label>
                    <Select value={b.statut} onValueChange={(v) => maj(b.operationId, { statut: v as BlocInscription["statut"] })}>
                      <SelectTrigger aria-label={`Statut ${i + 1}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="inscrit">Inscrit</SelectItem>
                        <SelectItem value="prospect">Prospect (aucune place prise en session)</SelectItem>
                      </SelectContent>
                    </Select></div>
                </div>
                {b.financement === "organisme" && (
                  <div className="space-y-2"><Label htmlFor={`o-${b.operationId}`}>Organisme financeur</Label>
                    <Input id={`o-${b.operationId}`} value={b.organisme} onChange={(e) => maj(b.operationId, { organisme: e.target.value })} /></div>
                )}
                {etat?.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
                {etat?.resultat && (
                  <p role="status" className="flex items-start gap-2 text-sm text-foreground">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 text-primary shrink-0" />
                    <span>
                      {libelleFormation(b.formation)} : dossier {etat.resultat.etat === "deja_cree" ? "déjà enregistré" : "enregistré"}.
                      {b.sessionId && etat.resultat.session_inscrite && !etat.resultat.liste_attente && " Inscrit dans la session."}
                      {etat.resultat.liste_attente && " Session complète : placé en liste d'attente."}
                      {b.sessionId && !etat.resultat.session_inscrite && " Prospect : aucune place prise dans la session."}
                    </span>
                  </p>
                )}
              </fieldset>
            );
          })}
          <Button type="button" variant="outline" size="sm" disabled={envoi} onClick={() => setBlocs((p) => [...p, blocVide()])}>
            <Plus className="w-4 h-4 mr-1" /> Ajouter une autre formation
          </Button>
          {erreurGlobale && <p role="alert" className="text-sm text-destructive">{erreurGlobale}</p>}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={envoi} onClick={() => fermer(false)}>
            {restants.length ? "Annuler" : "Fermer"}
          </Button>
          {restants.length > 0 && (
            <Button type="button" disabled={envoi} onClick={valider}>
              {envoi && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {envoi ? "Enregistrement…" : `Enregistrer ${restants.length > 1 ? `les ${restants.length} formations` : "la formation"}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
