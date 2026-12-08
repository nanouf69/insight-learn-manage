import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle, CheckCircle2, Clock, Loader2, PenTool, RefreshCw } from "lucide-react";
import { EmargementFCModal, isFormationContinue } from "./EmargementFCModal";
import { creneauLabel } from "@/lib/agendaSlots";
import { creneauxASigner, lireCreneauxCompte, messageErreurLecture, type CreneauEleve, type DossierCreneaux } from "@/lib/emargementManquants";

/**
 * Accès persistant « Signer les créneaux manquants » : la liste vient du serveur, l'élève
 * signe chaque créneau séparément, et la liste est relue après chaque dépôt. Aucune
 * signature n'est créée ici sans le geste de l'élève ; un créneau enregistré n'est plus proposé.
 */
export function useCreneauxEmargement(opts: {
  userId?: string | null; apprenantId?: string | null; actif: boolean; cleAuth?: string | null; rafraichir?: number;
  lire?: (userId: string, apprenantId: string) => Promise<DossierCreneaux[]>;
}) {
  const { userId, apprenantId, actif, cleAuth, rafraichir, lire = lireCreneauxCompte } = opts;
  const query = useQuery({
    queryKey: ["creneaux-emargement-eleve", userId, apprenantId, cleAuth],
    queryFn: () => lire(userId!, apprenantId!),
    enabled: actif && !!userId && !!apprenantId,
    staleTime: 0, gcTime: 0, retry: 1, refetchOnWindowFocus: true, refetchOnReconnect: true,
  });
  const { refetch } = query;
  useEffect(() => { if (rafraichir && actif && userId && apprenantId) void refetch(); }, [rafraichir, actif, userId, apprenantId, refetch]);
  const dossiers = query.data ?? [];
  return {
    dossiers,
    aSigner: creneauxASigner(dossiers),
    // Une erreur de lecture prime : on n'affiche jamais « tout est signé » sur des données non relues.
    erreur: query.isError ? messageErreurLecture(query.error) : null,
    chargement: query.isFetching,
    lu: query.isSuccess,
    recharger: () => refetch(),
  };
}

const dateLongue = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};
const heureReelle = (iso: string | null) => iso
  ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : null;

interface Props {
  open: boolean;
  onClose: () => void;
  dossiers: DossierCreneaux[];
  erreur: string | null;
  chargement: boolean;
  lu: boolean;
  onRecharger: () => unknown;
  /** Appelé après chaque dépôt confirmé par le serveur. */
  onSigne: () => unknown;
  userId: string;
  apprenant: { nom: string; prenom: string; type_apprenant?: string | null; formation_choisie?: string | null };
}

export function SignaturesManquantesDialog({ open, onClose, dossiers, erreur, chargement, lu, onRecharger, onSigne, userId, apprenant }: Props) {
  const [cible, setCible] = useState<{ c: CreneauEleve; n: number } | null>(null);
  const mode = isFormationContinue(apprenant.type_apprenant, apprenant.formation_choisie) ? "fc" : "presentiel";
  const total = creneauxASigner(dossiers).length;
  const plusieurs = dossiers.filter(d => d.creneaux.length > 0).length > 1;

  const ligne = (c: CreneauEleve) => (
    <li key={`${c.apprenantId}|${c.date}|${c.creneau}`} data-testid={`creneau-${c.date}-${c.creneau}`} data-etat={c.etat}
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
      <div className="min-w-0">
        <p className="font-medium capitalize">{dateLongue(c.date)}</p>
        <p className="text-sm text-muted-foreground">{creneauLabel(c.creneau)} · {c.horaire}{c.pratique ? " · formation pratique" : ""}</p>
        {c.feuilleViergeLe && c.etat === "a_signer" && <p className="text-xs text-amber-800" data-testid="feuille-vierge">Feuille enregistrée sans aucun trait de signature{heureReelle(c.feuilleViergeLe) ? ` le ${heureReelle(c.feuilleViergeLe)}` : ""} : ce créneau reste à signer.</p>}
      </div>
      {c.etat === "a_signer" ? (
        <Button size="sm" onClick={() => setCible({ c, n: Date.now() })} disabled={chargement}>
          <PenTool className="mr-1 h-4 w-4" /> Signer ce créneau
        </Button>
      ) : c.etat === "pas_encore_ouvert" ? (
        <span className="flex items-center gap-1 text-sm text-muted-foreground"><Clock className="h-4 w-4" /> Pas encore ouvert (ouverture à {new Date(c.ouvreLe).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })}{c.pratique && c.creneau === "apres_midi" ? ", ou dès la signature du matin" : ""})</span>
      ) : (
        <span className="flex items-center gap-1 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" />
          {c.etat === "absence" ? "Absence déclarée" : "Signé"}{heureReelle(c.signeLe) ? ` — enregistré le ${heureReelle(c.signeLe)}` : ""}
        </span>
      )}
    </li>
  );

  return (
    <>
      <Dialog open={open && !cible} onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="liste-creneaux-manquants">
          <DialogHeader>
            <DialogTitle>Signer les créneaux manquants</DialogTitle>
            <DialogDescription>
              Chaque créneau se signe séparément. La date affichée est celle du cours ; l'heure enregistrée est l'heure réelle de votre dépôt.
              Ne signez que les créneaux où vous étiez réellement présent.
            </DialogDescription>
          </DialogHeader>

          {erreur ? (
            <Alert variant="destructive" role="alert" data-testid="creneaux-erreur">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="space-y-2">
                <p>Impossible de lire vos feuilles d'émargement : <strong>{erreur}</strong></p>
                <p>Rien n'indique que tout est signé. Aucune donnée n'a été modifiée.</p>
                <Button size="sm" variant="outline" onClick={() => onRecharger()} disabled={chargement}>
                  {chargement ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />} Réessayer
                </Button>
              </AlertDescription>
            </Alert>
          ) : !lu ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Lecture de vos feuilles sur le serveur…</p>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium" role="status">
                  {total > 0 ? `${total} créneau${total > 1 ? "x" : ""} à signer` : "Aucun créneau ouvert ne reste à signer."}
                </p>
                <Button size="sm" variant="ghost" onClick={() => onRecharger()} disabled={chargement}>
                  {chargement ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />} Actualiser
                </Button>
              </div>
              {dossiers.map((d) => {
                const manquants = d.creneaux.filter(c => c.etat === "a_signer" || c.etat === "pas_encore_ouvert");
                const faits = d.creneaux.filter(c => c.etat === "signe" || c.etat === "absence");
                if (d.creneaux.length === 0) return null;
                return (
                  <section key={d.apprenantId} className="space-y-2">
                    {plusieurs && <h3 className="text-sm font-semibold">{d.lie ? "Dossier lié par le centre" : "Mon dossier"}</h3>}
                    {manquants.length > 0 && <ul className="space-y-2">{manquants.map(ligne)}</ul>}
                    {faits.length > 0 && (
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer text-sm font-medium">Créneaux déjà enregistrés ({faits.length})</summary>
                        <ul className="mt-2 space-y-2">{faits.map(ligne)}</ul>
                      </details>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {cible && (
        <EmargementFCModal
          key={`${cible.c.apprenantId}|${cible.c.date}|${cible.c.creneau}|${cible.n}`}
          apprenantId={cible.c.apprenantId}
          userId={userId}
          apprenantNom={apprenant.nom}
          apprenantPrenom={apprenant.prenom}
          creneau={cible.c.creneau}
          pratique={cible.c.pratique}
          horairesReels={{ [cible.c.creneau]: cible.c.horaire }}
          mode={mode}
          dateEmargement={cible.c.date}
          required={false}
          onSigned={() => { setCible(null); void onSigne(); }}
          onSkipped={() => setCible(null)}
        />
      )}
    </>
  );
}
