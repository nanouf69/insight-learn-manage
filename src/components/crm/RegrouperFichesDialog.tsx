import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { actualiserListesApprenants } from "@/components/apprenants/actualiserListesApprenants";
import { libelleFormation, nouvelleCle, periodeLisible } from "@/lib/inscriptionsMultiples";
import {
  lireApercuRegroupement, rechercherFichesARegrouper, regrouperFiches, resumeDonnees,
  type CandidatRegroupement, type FicheApercu,
} from "@/lib/regroupementFiches";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apprenant: { id: string; prenom: string | null; nom: string | null };
  onRegroupe?: (racine: string) => void;
  /** Fiche déjà repérée (alerte de doublon) : la comparaison s'ouvre directement. */
  autreFiche?: FicheChoisie;
}
type FicheChoisie = Pick<CandidatRegroupement, "id" | "nom" | "prenom">;

const dateFr = (d: string | null | undefined) => {
  const m = String(d ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
};

function EtatCompte({ uid, fermeLe }: { uid: string; fermeLe: string | null }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["regroupement-etat-compte", uid],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("apprenant-auth-status", { body: { auth_user_id: uid } });
      if (error) throw error;
      return data as { found?: boolean; email?: string | null; last_sign_in_at?: string | null; banned?: boolean };
    },
    retry: false,
  });
  if (isLoading) return <span className="text-muted-foreground">vérification…</span>;
  if (isError || !data) return <span>compte existant (état non vérifié)</span>;
  if (data.found === false) return <span className="text-destructive">compte introuvable</span>;
  return (
    <span>
      {data.banned ? "compte désactivé" : fermeLe ? "compte fermé après attestation" : "compte actif"}
      {data.email ? ` — identifiant ${data.email}` : ""}
      {data.last_sign_in_at ? ` — dernière connexion le ${dateFr(data.last_sign_in_at)}` : " — jamais connecté"}
    </span>
  );
}

function ColonneFiche({ fiche, titre }: { fiche: FicheApercu; titre: string }) {
  const p = fiche.dossiers[0];
  const compte = fiche.dossiers.find((d) => d.auth_user_id);
  return (
    <section aria-label={titre} data-testid={`fiche-${fiche.cote}`} className="rounded-lg border p-3 space-y-3 text-sm min-w-0">
      <h4 className="font-semibold">{titre}</h4>
      <dl className="space-y-1">
        <div><dt className="inline text-muted-foreground">Nom : </dt><dd className="inline font-medium">{[p?.civilite, p?.prenom, p?.nom].filter(Boolean).join(" ") || "—"}</dd></div>
        <div><dt className="inline text-muted-foreground">E-mail : </dt><dd className="inline break-all">{p?.email || "—"}</dd></div>
        <div><dt className="inline text-muted-foreground">Téléphone : </dt><dd className="inline">{p?.telephone || "—"}</dd></div>
        <div><dt className="inline text-muted-foreground">Naissance : </dt><dd className="inline">{dateFr(p?.date_naissance)}</dd></div>
        <div><dt className="inline text-muted-foreground">Compte : </dt>
          <dd className="inline">{compte?.auth_user_id ? <EtatCompte uid={compte.auth_user_id} fermeLe={compte.compte_ferme_le} /> : "aucun compte de connexion"}</dd></div>
      </dl>
      <ul className="space-y-2">
        {fiche.dossiers.map((d) => (
          <li key={d.id} className="rounded-md bg-muted/50 p-2 space-y-1">
            <p className="font-medium">{libelleFormation(d.formation_choisie)}</p>
            <p className="text-xs text-muted-foreground">{periodeLisible(d.date_debut_formation, d.date_fin_formation)} · fiche créée le {dateFr(d.created_at)}</p>
            <p className="text-xs">{d.sessions.length ? `Session : ${d.sessions.join(" · ")}` : "Aucune session"}</p>
            <div className="flex flex-wrap gap-1">
              <Badge variant="outline">{d.statut || "statut non renseigné"}</Badge>
              {d.abandonnee && <Badge variant="outline">Inscription annulée</Badge>}
              {d.auth_user_id && <Badge variant="secondary">Compte actif ici</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">{resumeDonnees(d.donnees)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Regroupe, sur décision explicite de l'administrateur, deux fiches existantes de la même personne. */
export function RegrouperFichesDialog({ open, onOpenChange, apprenant, onRegroupe, autreFiche }: Props) {
  const queryClient = useQueryClient();
  const [saisie, setSaisie] = useState("");
  const [recherche, setRecherche] = useState("");
  const [choisi, setChoisi] = useState<FicheChoisie | null>(autreFiche ?? null);
  const [compteGarde, setCompteGarde] = useState<string | null>(null);
  const [orthographe, setOrthographe] = useState<"principal" | "rattache" | null>(null);
  const [principale, setPrincipale] = useState<"courante" | "autre">("courante");
  const [confirmations, setConfirmations] = useState<string[]>([]);
  const [verifie, setVerifie] = useState(false);
  const [operationId, setOperationId] = useState(nouvelleCle);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<string | null>(null);
  const verrou = useRef(false);

  useEffect(() => { const t = setTimeout(() => setRecherche(saisie.trim()), 300); return () => clearTimeout(t); }, [saisie]);
  const reinitialiserChoix = () => { setConfirmations([]); setVerifie(false); setErreur(null); setCompteGarde(null); setOrthographe(null); setOperationId(nouvelleCle()); };
  const fermer = (ouvert: boolean) => {
    if (envoi) return;
    if (!ouvert) { setSaisie(""); setRecherche(""); setChoisi(null); setPrincipale("courante"); setFait(null); reinitialiserChoix(); }
    onOpenChange(ouvert);
  };

  const rechercheUtile = recherche.length >= 2 ? recherche : "";
  const candidats = useQuery({
    queryKey: ["regroupement-candidats", apprenant.id, rechercheUtile],
    enabled: open && !choisi,
    queryFn: () => rechercherFichesARegrouper(apprenant.id, rechercheUtile),
    retry: false,
  });
  const principalId = choisi ? (principale === "courante" ? apprenant.id : choisi.id) : null;
  const rattacheId = choisi ? (principale === "courante" ? choisi.id : apprenant.id) : null;
  const apercu = useQuery({
    queryKey: ["regroupement-apercu", principalId, rattacheId],
    enabled: open && !!principalId && !!rattacheId && !fait,
    queryFn: () => lireApercuRegroupement(principalId!, rattacheId!),
    retry: false, staleTime: 0, gcTime: 0,
  });
  const a = apercu.data;
  const aConfirmer = useMemo(() => (a?.avertissements ?? []).filter((x) => x.a_confirmer), [a]);
  const deuxComptes = (a?.comptes?.length ?? 0) > 1;
  const compte = (deuxComptes ? a?.comptes.find((c) => c.uid === compteGarde) : a?.comptes?.[0]) ?? null;
  // Nom écrit autrement sur les deux fiches : l'administrateur choisit l'orthographe qui s'applique partout.
  const noms = (a?.fiches ?? []).map((f) => {
    const d = f.dossiers.find((x) => x.id === f.racine) ?? f.dossiers[0];
    return { cote: f.cote, complet: [d?.prenom, d?.nom].map((x) => x?.trim() ? x : null), libelle: [d?.prenom, d?.nom].filter(Boolean).join(" ") };
  });
  const choixNom = noms.length === 2 && noms.every((n) => n.complet.every(Boolean)) && noms[0].libelle !== noms[1].libelle;
  const nbDossiers = (a?.fiches ?? []).reduce((n, f) => n + f.dossiers.length, 0);
  const pret = !!a && !a.deja_regroupes && a.blocages.length === 0 && verifie && (!deuxComptes || !!compte) && (!choixNom || !!orthographe)
    && aConfirmer.every((x) => confirmations.includes(x.code));

  const valider = async () => {
    if (verrou.current || !pret || !a || !principalId || !rattacheId) return;
    verrou.current = true; setEnvoi(true); setErreur(null);
    try {
      const r = await regrouperFiches({ operationId, principalId, rattacheId, compteAttendu: compte?.uid ?? null,
        confirmations: orthographe === "rattache" ? [...confirmations, "orthographe_rattachee"] : confirmations });
      setFait(r.racine);
      toast.success(r.etat === "regroupe" ? "Fiches regroupées" : "Ces fiches étaient déjà regroupées");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dossiers-personne"] }),
        queryClient.invalidateQueries({ queryKey: ["regroupements-actifs"] }),
        queryClient.invalidateQueries({ queryKey: ["racines-avec-compte"] }),
        queryClient.invalidateQueries({ queryKey: ["apprenant-detail"] }),
        queryClient.invalidateQueries({ queryKey: ["apprenants-crm"] }),
        queryClient.invalidateQueries({ queryKey: ["fc-controles-papier"] }),
      ]);
      void actualiserListesApprenants(queryClient);
      onRegroupe?.(r.racine);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Opération non confirmée.");
      void apercu.refetch();
    } finally { verrou.current = false; setEnvoi(false); }
  };

  const nomCourant = [apprenant.prenom, apprenant.nom].filter(Boolean).join(" ");
  return (
    <Dialog open={open} onOpenChange={fermer}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Fusionner les fiches — {nomCourant}</DialogTitle>
          <DialogDescription>
            Relie deux fiches existantes de la même personne : un seul compte, chaque formation garde son propre dossier.
            Aucune fiche, signature ni donnée n'est supprimée, aucun e-mail n'est envoyé.
          </DialogDescription>
        </DialogHeader>

        {fait ? (
          <div role="status" className="rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm flex gap-2">
            <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
            <p>Les fiches sont regroupées. Toutes les formations apparaissent maintenant sur la fiche, et vous pouvez les séparer depuis « Formations de cette personne » en cas d'erreur.</p>
          </div>
        ) : !choisi ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input aria-label="Rechercher l'autre fiche" className="pl-9" placeholder="Nom, prénom, e-mail ou téléphone de l'autre fiche"
                value={saisie} onChange={(e) => setSaisie(e.target.value)} />
            </div>
            <p className="text-xs text-muted-foreground">
              {rechercheUtile ? "Résultats de la recherche." : "Fiches qui portent le même nom, la même adresse e-mail ou le même téléphone. Ce sont des suggestions : rien n'est regroupé sans votre validation."}
            </p>
            {candidats.isLoading && <p className="text-sm text-muted-foreground">Recherche…</p>}
            {candidats.isError && <p role="alert" className="text-sm text-destructive">{(candidats.error as Error)?.message || "Recherche impossible."}</p>}
            {candidats.data && candidats.data.length === 0 && <p className="text-sm text-muted-foreground">Aucune fiche trouvée.</p>}
            <ul className="space-y-2" data-testid="candidats">
              {(candidats.data ?? []).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.prenom} {c.nom}</p>
                    <p className="text-xs text-muted-foreground break-all">{c.email || "sans e-mail"} · {c.telephone || "sans téléphone"} · {libelleFormation(c.formation_choisie)}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {c.meme_nom && <Badge variant="outline">Même nom</Badge>}
                      {c.meme_email && <Badge variant="outline">Même e-mail</Badge>}
                      {c.meme_telephone && <Badge variant="outline">Même téléphone</Badge>}
                      {c.meme_naissance && <Badge variant="outline">Même date de naissance</Badge>}
                      {c.a_compte && <Badge variant="secondary">A un compte</Badge>}
                      {c.abandonnee && <Badge variant="outline">Inscription annulée</Badge>}
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => { setChoisi(c); reinitialiserChoix(); }}>Comparer</Button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-4">
            <Button variant="ghost" size="sm" disabled={envoi} onClick={() => { setChoisi(null); setPrincipale("courante"); reinitialiserChoix(); }}>
              <ArrowLeft className="h-4 w-4 mr-1" />Choisir une autre fiche
            </Button>
            {apercu.isLoading && <p className="text-sm text-muted-foreground">Comparaison en cours…</p>}
            {apercu.isError && <p role="alert" className="text-sm text-destructive">{(apercu.error as Error)?.message || "Comparaison impossible."}</p>}
            {a?.deja_regroupes && <p role="status" className="text-sm">Ces deux fiches sont déjà regroupées : il n'y a rien à faire.</p>}
            {a && !a.deja_regroupes && (
              <>
                <fieldset className="rounded-lg border p-3 text-sm space-y-2">
                  <legend className="px-1 font-semibold">Fiche principale</legend>
                  {(["courante", "autre"] as const).map((v) => (
                    <label key={v} className="flex items-center gap-2">
                      <input type="radio" name="fiche-principale" checked={principale === v} disabled={envoi}
                        onChange={() => { setPrincipale(v); reinitialiserChoix(); }} />
                      {v === "courante" ? `La fiche ouverte (${nomCourant})` : `L'autre fiche (${[choisi.prenom, choisi.nom].filter(Boolean).join(" ")})`}
                    </label>
                  ))}
                  <p className="text-xs text-muted-foreground">La fiche principale reste en tête ; les formations de l'autre fiche s'y ajoutent comme dossiers distincts.</p>
                </fieldset>
                <div className="grid gap-3 md:grid-cols-2">
                  {a.fiches.map((f) => <ColonneFiche key={f.racine} fiche={f} titre={f.cote === "principal" ? "Fiche principale" : "Fiche rattachée"} />)}
                </div>
                {a.blocages.length > 0 && (
                  <div role="alert" className="rounded-lg border border-destructive bg-destructive/10 p-3 text-sm space-y-1">
                    <p className="font-semibold flex items-center gap-2"><AlertTriangle className="h-4 w-4" />Regroupement impossible en l'état</p>
                    {a.blocages.map((b, i) => <p key={i}>{b.message}</p>)}
                  </div>
                )}
                {a.blocages.length === 0 && choixNom && (
                  <fieldset className="rounded-lg border p-3 text-sm space-y-2">
                    <legend className="px-1 font-semibold">Orthographe à garder</legend>
                    {noms.map((n) => (
                      <label key={n.cote} className="flex items-center gap-2">
                        <input type="radio" name="orthographe" checked={orthographe === n.cote} disabled={envoi} onChange={() => setOrthographe(n.cote)} />
                        {n.libelle}
                      </label>
                    ))}
                    <p className="text-xs text-muted-foreground">Ce nom sera affiché sur toutes ses fiches et ses prochains documents. Les documents déjà signés et les factures déjà émises ne changent pas.</p>
                  </fieldset>
                )}
                {a.blocages.length === 0 && deuxComptes && (
                  <fieldset className="rounded-lg border p-3 text-sm space-y-2">
                    <legend className="px-1 font-semibold">Compte à garder</legend>
                    {a.comptes.map((c) => (
                      <label key={c.uid} className="flex items-start gap-2">
                        <input type="radio" name="compte-garde" className="mt-1" checked={compteGarde === c.uid} disabled={envoi} onChange={() => setCompteGarde(c.uid)} />
                        <span>Compte de la fiche {c.cote === "principal" ? "principale" : "rattachée"} : <EtatCompte uid={c.uid} fermeLe={c.ferme_le} /></span>
                      </label>
                    ))}
                    <p className="text-xs text-muted-foreground">Gardez de préférence celui que l'élève utilise. L'autre n'est pas supprimé, mais il n'ouvrira plus de formation.</p>
                  </fieldset>
                )}
                {a.blocages.length === 0 && (
                  <div className="rounded-lg border p-3 text-sm space-y-3" data-testid="recapitulatif">
                    <p className="font-semibold">Récapitulatif avant validation</p>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>Une seule personne, {nbDossiers} dossier(s) de formation conservés séparément (notes, signatures, heures, documents, contrats, devis, factures et paiements restent sur leur dossier).</li>
                      <li>{compte
                        ? <>Compte de connexion conservé : celui de la fiche {compte.cote === "principal" ? "principale" : "rattachée"}{compte.email ? ` (${compte.email})` : ""}. Aucun autre compte n'est créé.</>
                        : deuxComptes ? "Choisissez ci-dessus le compte de connexion à garder."
                        : "Aucun compte de connexion n'existe : aucun compte n'est créé par le regroupement."}</li>
                      <li>Aucun e-mail envoyé, aucune fiche supprimée. Séparation possible ensuite, avec un motif.</li>
                    </ul>
                    {aConfirmer.map((x) => (
                      <label key={x.code} className="flex items-start gap-2">
                        <Checkbox className="mt-0.5" checked={confirmations.includes(x.code)} disabled={envoi}
                          onCheckedChange={(v) => setConfirmations((p) => (v === true ? [...p.filter((c) => c !== x.code), x.code] : p.filter((c) => c !== x.code)))} />
                        <span>{x.message}</span>
                      </label>
                    ))}
                    <label className="flex items-start gap-2 font-medium">
                      <Checkbox className="mt-0.5" checked={verifie} disabled={envoi} onCheckedChange={(v) => setVerifie(v === true)} />
                      <span>J'ai vérifié qu'il s'agit bien de la même personne.</span>
                    </label>
                  </div>
                )}
              </>
            )}
            {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" disabled={envoi} onClick={() => fermer(false)}>{fait ? "Fermer" : "Annuler"}</Button>
          {choisi && !fait && (
            <Button disabled={!pret || envoi} onClick={valider}>
              {envoi && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Fusionner ces fiches
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
