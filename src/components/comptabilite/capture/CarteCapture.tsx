import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, Link2, Loader2, Pencil, RefreshCw, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CATEGORIES, getCat } from "@/lib/comptabilite/categoriesRapprochement";
import {
  annulerAssociation, associerCapture, COMPTES_BANCAIRES, corrigerCapture, dateFr, euros, lienOriginal, lireCapture,
  listerCandidats, MESSAGE_ATTENTE_BANQUE, NOMBRE_LECTURES_MAX, rapprochementAutomatiquePossible, statutReel, texteCategorieTransaction, texteTva, type CaptureJustificatif, type Correction,
} from "@/lib/comptabilite/captureJustificatifs";

export const CLE_CAPTURES = ["captures-justificatifs"];
const AUCUN = "__aucun__";
const variante = { ok: "default", action: "secondary", attente: "outline", erreur: "destructive" } as const;

const message = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue");

export function CarteCapture({ capture }: { capture: CaptureJustificatif }) {
  const client = useQueryClient();
  const rafraichir = () => client.invalidateQueries({ queryKey: CLE_CAPTURES });
  const statut = statutReel(capture);
  const [original, setOriginal] = useState<string | null>(null);
  const [edition, setEdition] = useState(false);
  const [choix, setChoix] = useState(false);
  const [annulation, setAnnulation] = useState(false);
  const categorie = capture.categorie ?? capture.categorie_suggeree;
  const estPdf = capture.mime === "application/pdf";

  const voir = useMutation({
    mutationFn: () => lienOriginal(capture.storage_path),
    onSuccess: setOriginal,
    onError: (e) => toast.error(message(e)),
  });
  const lire = useMutation({
    mutationFn: () => lireCapture(capture.id, true),
    onSuccess: (r) => {
      if (r.lecture === "echouee") toast.error(r.message ?? "Lecture échouée.");
      else if (r.lecture === "non_lancee") toast.info("Lecture déjà en cours ou nombre maximal atteint.");
      else toast.success(r.rapprochement?.resultat === "associe" ? "Ticket lu et associé à sa transaction." : "Ticket lu.");
    },
    onError: (e) => toast.error(message(e)),
    onSettled: rafraichir,
  });
  const annuler = useMutation({
    mutationFn: () => annulerAssociation(capture.id),
    onSuccess: () => toast.success("Association annulée. Le ticket reste enregistré."),
    onError: (e) => toast.error(message(e)),
    onSettled: () => { setAnnulation(false); rafraichir(); },
  });

  const lectureBloquee = capture.analyse_statut === "en_cours"
    && !!capture.analyse_debut && Date.now() - new Date(capture.analyse_debut).getTime() > 10 * 60 * 1000;
  const peutLire = !capture.transaction && capture.analyse_tentatives < NOMBRE_LECTURES_MAX
    && (capture.analyse_statut === "en_attente" || capture.analyse_statut === "echouee" || lectureBloquee);

  return (
    <Card data-testid="carte-capture">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold truncate">{capture.fournisseur || "Fournisseur non lu"}</p>
            <p className="text-sm text-muted-foreground">
              {dateFr(capture.date_piece)} · reçu le {dateFr(capture.created_at)}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-lg font-bold tabular-nums">{capture.montant_ttc == null ? "Montant non lu" : euros(capture.montant_ttc, capture.devise)}</p>
            <Badge variant={variante[statut.ton]}>{statut.libelle}</Badge>
          </div>
        </div>

        <p className="text-sm">{statut.detail}</p>
        {rapprochementAutomatiquePossible(capture) && (
          <p role="note" className="rounded-md border-2 border-destructive bg-destructive/10 p-3 text-base font-bold text-destructive">
            {MESSAGE_ATTENTE_BANQUE}
          </p>
        )}

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{categorie ? getCat(categorie).label : "Catégorie non proposée"}{!capture.categorie && categorie ? " (suggestion)" : ""}</span>
          {capture.montant_ht != null && <span>HT : {euros(capture.montant_ht, capture.devise)}</span>}
          <span>{texteTva(capture)}</span>
          {capture.banque && <span>Compte : {capture.banque}</span>}
          {capture.sens === "recette" && <span>Avoir / remboursement</span>}
        </div>
        {capture.tva_a_verifier && <Badge variant="destructive">TVA à vérifier sur l'original</Badge>}

        {capture.transaction && (
          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <p className="font-medium">Transaction associée</p>
            <p className="break-words">{capture.transaction.libelle}</p>
            <p className="text-muted-foreground">
              {dateFr(capture.transaction.date_operation)} · {euros(capture.transaction.montant)} · {capture.transaction.banque}
            </p>
            <p>{texteCategorieTransaction(capture, (v) => getCat(v).label)}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => voir.mutate()} disabled={voir.isPending}>
            <Eye className="h-4 w-4 mr-1" /> Voir l'original
          </Button>
          {!capture.transaction && capture.analyse_statut !== "en_cours" && (
            <Button variant="outline" size="sm" onClick={() => setEdition(true)}>
              <Pencil className="h-4 w-4 mr-1" /> {statut.code === "a_completer" || capture.analyse_statut !== "reussie" ? "Compléter" : "Modifier"}
            </Button>
          )}
          {peutLire && (
            <Button variant="outline" size="sm" onClick={() => lire.mutate()} disabled={lire.isPending}>
              {lire.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}
              {capture.analyse_statut === "en_attente" ? "Lancer la lecture" : "Relancer la lecture"}
            </Button>
          )}
          {!capture.transaction && capture.nb_candidats > 0 && (
            <Button size="sm" onClick={() => setChoix(true)}>
              <Link2 className="h-4 w-4 mr-1" /> Choisir la transaction ({capture.nb_candidats})
            </Button>
          )}
          {capture.transaction && (
            <Button variant="outline" size="sm" onClick={() => setAnnulation(true)}>
              <Undo2 className="h-4 w-4 mr-1" /> Annuler l'association
            </Button>
          )}
        </div>
      </CardContent>

      <Dialog open={!!original} onOpenChange={(o) => !o && setOriginal(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Original</DialogTitle>
            <DialogDescription>{capture.nom_fichier} — fichier conservé tel qu'il a été reçu.</DialogDescription>
          </DialogHeader>
          {original && (estPdf || capture.mime.includes("hei") ? (
            <Button asChild><a href={original} target="_blank" rel="noopener noreferrer">Ouvrir le fichier original</a></Button>
          ) : (
            <img src={original} alt={`Justificatif ${capture.fournisseur ?? capture.nom_fichier}`} className="w-full rounded-md" />
          ))}
        </DialogContent>
      </Dialog>

      {edition && <EditionCapture capture={capture} fermer={() => setEdition(false)} />}
      {choix && <ChoixTransaction capture={capture} fermer={() => setChoix(false)} />}

      <AlertDialog open={annulation} onOpenChange={setAnnulation}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler cette association ?</AlertDialogTitle>
            <AlertDialogDescription>
              La transaction redevient sans justificatif, dans son état précédent. Le ticket reste enregistré et ne sera plus proposé automatiquement pour cette transaction.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Garder l'association</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); annuler.mutate(); }} disabled={annuler.isPending}>
              Annuler l'association
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function EditionCapture({ capture, fermer }: { capture: CaptureJustificatif; fermer: () => void }) {
  const client = useQueryClient();
  const initial = {
    fournisseur: capture.fournisseur ?? "", date_piece: capture.date_piece ?? "",
    montant_ttc: capture.montant_ttc?.toString() ?? "", montant_ht: capture.montant_ht?.toString() ?? "",
    devise: capture.devise ?? "EUR", sens: capture.sens, categorie: capture.categorie ?? capture.categorie_suggeree ?? "",
    banque: capture.banque ?? "",
  };
  const [f, setF] = useState(initial);
  const champ = (k: keyof typeof initial) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const nombre = (v: string) => v.trim().replace(",", ".");
  const enregistrer = useMutation({
    mutationFn: async () => {
      const envoi: Correction = {};
      (Object.keys(initial) as (keyof typeof initial)[]).forEach((k) => {
        const valeur = k === "montant_ttc" || k === "montant_ht" ? nombre(f[k]) : f[k].trim();
        const avant = k === "montant_ttc" || k === "montant_ht" ? nombre(initial[k]) : initial[k];
        // On n'envoie que ce qui a changé ; une suggestion acceptée telle quelle devient un choix confirmé.
        if (valeur !== avant || (k === "categorie" && valeur && !capture.categorie) || (k === "devise" && valeur && !capture.devise)) {
          (envoi as Record<string, string>)[k] = valeur;
        }
      });
      if (envoi.montant_ttc !== undefined && !(Number(envoi.montant_ttc) > 0)) throw new Error("Montant TTC invalide.");
      if (envoi.montant_ht !== undefined && envoi.montant_ht !== "" && !(Number(envoi.montant_ht) >= 0)) throw new Error("Montant HT invalide.");
      if (envoi.devise !== undefined && !/^[A-Za-z]{3}$/.test(envoi.devise)) throw new Error("Devise sur trois lettres (EUR).");
      if (Object.keys(envoi).length === 0) return null;
      return corrigerCapture(capture.id, envoi);
    },
    onSuccess: (r) => {
      toast.success(r?.resultat === "associe" ? "Enregistré et associé à sa transaction." : "Informations enregistrées.");
      client.invalidateQueries({ queryKey: CLE_CAPTURES });
      fermer();
    },
    onError: (e) => toast.error(message(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && fermer()}>
      <DialogContent className="max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>Informations du justificatif</DialogTitle>
          <DialogDescription>Recopiez ce qui figure sur l'original. Le HT reste vide s'il n'est pas imprimé.</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); enregistrer.mutate(); }}>
          <div className="space-y-1"><Label htmlFor="cj-fournisseur">Fournisseur</Label><Input id="cj-fournisseur" value={f.fournisseur} onChange={champ("fournisseur")} /></div>
          <div className="space-y-1"><Label htmlFor="cj-date">Date du document</Label><Input id="cj-date" type="date" value={f.date_piece} onChange={champ("date_piece")} /></div>
          <div className="space-y-1"><Label htmlFor="cj-ttc">Montant TTC</Label><Input id="cj-ttc" inputMode="decimal" value={f.montant_ttc} onChange={champ("montant_ttc")} /></div>
          <div className="space-y-1"><Label htmlFor="cj-ht">Montant HT (si imprimé)</Label><Input id="cj-ht" inputMode="decimal" value={f.montant_ht} onChange={champ("montant_ht")} /></div>
          <div className="space-y-1"><Label htmlFor="cj-devise">Devise</Label><Input id="cj-devise" maxLength={3} value={f.devise} onChange={champ("devise")} /></div>
          <div className="space-y-1">
            <Label>Nature</Label>
            <Select value={f.sens} onValueChange={(v) => setF((p) => ({ ...p, sens: v as "depense" | "recette" }))}>
              <SelectTrigger aria-label="Nature"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="depense">Dépense</SelectItem><SelectItem value="recette">Avoir / remboursement reçu</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Catégorie</Label>
            <Select value={f.categorie || AUCUN} onValueChange={(v) => setF((p) => ({ ...p, categorie: v === AUCUN ? "" : v }))}>
              <SelectTrigger aria-label="Catégorie"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={AUCUN}>Aucune</SelectItem>
                {CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Compte bancaire</Label>
            <Select value={f.banque || AUCUN} onValueChange={(v) => setF((p) => ({ ...p, banque: v === AUCUN ? "" : v }))}>
              <SelectTrigger aria-label="Compte bancaire"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={AUCUN}>Tous les comptes</SelectItem>
                {COMPTES_BANCAIRES.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={fermer}>Fermer</Button>
            <Button type="submit" disabled={enregistrer.isPending}>
              {enregistrer.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Enregistrer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ChoixTransaction({ capture, fermer }: { capture: CaptureJustificatif; fermer: () => void }) {
  const client = useQueryClient();
  const candidats = useQuery({ queryKey: ["candidats-capture", capture.id], queryFn: () => listerCandidats(capture.id) });
  const associer = useMutation({
    mutationFn: (transactionId: string) => associerCapture(capture.id, transactionId),
    onSuccess: () => { toast.success("Justificatif associé."); fermer(); },
    onError: (e) => toast.error(message(e)),
    onSettled: () => client.invalidateQueries({ queryKey: CLE_CAPTURES }),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && fermer()}>
      <DialogContent className="max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>Choisir la transaction</DialogTitle>
          <DialogDescription>
            {capture.fournisseur} · {dateFr(capture.date_piece)} · {euros(capture.montant_ttc, capture.devise)}. Transactions de même montant, sans justificatif.
          </DialogDescription>
        </DialogHeader>
        {candidats.isLoading && <p className="text-sm text-muted-foreground">Recherche…</p>}
        {candidats.isError && <p className="text-sm text-destructive">La recherche a échoué : {message(candidats.error)}</p>}
        {candidats.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucune transaction ne correspond plus.</p>}
        <ul className="space-y-2">
          {candidats.data?.map((k) => (
            <li key={k.transaction_id} className="rounded-md border p-3 space-y-2">
              <p className="text-sm font-medium break-words">{k.libelle}</p>
              <p className="text-sm text-muted-foreground">
                {dateFr(k.date_operation)} · {euros(k.montant)} · {k.banque} ·{" "}
                {k.ecart_jours === 0 ? "même jour" : `${Math.abs(k.ecart_jours)} j ${k.ecart_jours > 0 ? "après" : "avant"}`}
              </p>
              <div className="flex items-center justify-between gap-2">
                <Badge variant={k.fournisseur_concorde ? "default" : "outline"}>
                  {k.fournisseur_concorde ? "Fournisseur retrouvé" : "Fournisseur non retrouvé"}
                </Badge>
                <Button size="sm" disabled={associer.isPending} onClick={() => associer.mutate(k.transaction_id)}>Associer</Button>
              </div>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
