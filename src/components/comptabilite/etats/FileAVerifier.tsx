import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Plus, Trash2, Undo2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Ecriture, SourcesEtats } from "@/lib/comptabilite/etats/journal";
import { cleLibelle } from "@/lib/comptabilite/etats/journal";
import { annulerClassement, annulerRegle, classerOperation } from "@/lib/comptabilite/etats/lecture";
import { COMPTES, COMPTES_CLASSEMENT, libelleCompte } from "@/lib/comptabilite/etats/planComptable";
import { comptesProposesAvecIntitule } from "@/lib/comptabilite/etats/intitulesConnus";
import { euros, jourFr } from "./PanneauEcritures";

const centimes = (s: string) => Math.round(Number(s.replace(",", ".")) * 100);
const NATURES: { valeur: string; libelle: string; compte: string }[] = [
  { valeur: "4711", libelle: "Sorties bancaires à classer", compte: "4711" }, { valeur: "4712", libelle: "Encaissements à identifier", compte: "4712" },
  { valeur: "4713", libelle: "Paiements fournisseurs non retrouvés en banque", compte: "4713" },
];
const PAS = 100;
interface Props { ecritures: Ecriture[]; sources: SourcesEtats; enLecture?: boolean; onChange: () => void }

export default function FileAVerifier({ ecritures, sources, enLecture, onChange }: Props) {
  const [nature, setNature] = useState("4711");
  const [recherche, setRecherche] = useState("");
  const [limite, setLimite] = useState(PAS);
  const [cible, setCible] = useState<{ ecriture: Ecriture; operationId: string } | null>(null);
  const [lignes, setLignes] = useState<{ compte: string; montant: string }[]>([]);
  const [rattachement, setRattachement] = useState("");
  const [note, setNote] = useState("");
  const [regle, setRegle] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const enAttente = useMemo(() => ecritures.filter(e => e.lignes.some(l => l.compte.startsWith("471"))), [ecritures]);
  const montantDe = (e: Ecriture) => e.ttc ?? 0;
  const resume = NATURES.map(n => { const l = enAttente.filter(e => e.lignes.some(x => x.compte === n.compte)); return { ...n, nb: l.length, montant: l.reduce((t, e) => t + montantDe(e), 0) }; });
  const affichees = useMemo(() => {
    const q = recherche.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    return enAttente.filter(e => e.lignes.some(l => l.compte === nature))
      .filter(e => !q || `${e.libelle} ${e.tiers} ${e.piece} ${jourFr(e.dateOperation)}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(q))
      .sort((a, b) => montantDe(b) - montantDe(a) || a.id.localeCompare(b.id));
  }, [enAttente, nature, recherche]);
  const classementsActifs = sources.classements.filter(c => !c.annule_le);
  const reglesActives = sources.regles.filter(r => !r.annule_le);
  const transactions = useMemo(() => new Map(sources.transactions.map(t => [t.id, t])), [sources.transactions]);

  const ouvrir = (e: Ecriture) => {
    const proposes = comptesProposesAvecIntitule(e.proposition, e.libelle).comptes;
    setCible({ ecriture: e, operationId: crypto.randomUUID() });
    // Une proposition à un seul compte est préremplie ; elle n'est enregistrée qu'au clic sur « Valider le classement ».
    setLignes([{ compte: proposes.length === 1 ? proposes[0] : "", montant: (montantDe(e) / 100).toFixed(2) }]); setRattachement(""); setNote(""); setRegle(false);
  };
  const dateReglement = (e: Ecriture) => `${e.reglement?.nature === "encaissement" ? "Reçu" : "Payé"} le ${jourFr(e.dateOperation)}`;
  const [validation, setValidation] = useState<string | null>(null);
  /** Validation directe de la proposition : même enregistrement que le classement manuel, à la date du paiement, annulable dans le journal. */
  const validerProposition = async (e: Ecriture, compte: string) => {
    if (!e.lien || validation) return;
    setValidation(e.id);
    try {
      await classerOperation({ operationId: crypto.randomUUID(), transactionId: e.lien.id, lignes: [{ compte, montant: (montantDe(e) / 100).toFixed(2) }], dateRattachement: null, note: "Proposition validée", regleCle: null, categorie: /^« (.+?) »/.exec(e.proposition ?? "")?.[1] ?? null });
      toast.success(`Classé en ${compte} — ${libelleCompte(compte)}, ${dateReglement(e).toLowerCase()}`);
      onChange();
    } catch (x) { toast.error(`Classement refusé : ${(x as Error).message}`); }
    finally { setValidation(null); }
  };
  const total = lignes.reduce((t, l) => t + (Number.isFinite(centimes(l.montant)) ? centimes(l.montant) : 0), 0);
  const attendu = cible ? montantDe(cible.ecriture) : 0;
  const cle = cible ? cleLibelle(cible.ecriture.libelle) : "";
  const valide = !!cible && lignes.length > 0 && lignes.every(l => l.compte && centimes(l.montant) > 0) && total === attendu;
  const confirmer = async () => {
    if (!cible || !valide || envoi || !cible.ecriture.lien) return;
    setEnvoi(true);
    try {
      await classerOperation({
        operationId: cible.operationId, transactionId: cible.ecriture.lien.id, lignes: lignes.map(l => ({ compte: l.compte, montant: (centimes(l.montant) / 100).toFixed(2) })),
        dateRattachement: rattachement || null, note, regleCle: regle && lignes.length === 1 && cle.length >= 3 ? cle : null,
      });
      toast.success("Opération classée — les deux états sont recalculés");
      setCible(null); onChange();
    } catch (e) { toast.error(`Classement refusé : ${(e as Error).message}`); }
    finally { setEnvoi(false); }
  };
  const annuler = async (action: () => Promise<boolean>, quoi: string) => {
    if (!window.confirm(`Annuler ${quoi} ? La décision reste dans l'historique ; l'opération revient « à vérifier ».`)) return;
    try { await action(); toast.success("Annulé"); onChange(); } catch (e) { toast.error(`Annulation refusée : ${(e as Error).message}`); }
  };

  return (
    <div className="space-y-4" data-testid="file-a-verifier">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Opérations à vérifier</CardTitle>
          <CardDescription>
            Ces opérations ne sont comptées ni en produit ni en charge : elles attendent dans un compte d'attente, visible au bilan, tant qu'un administrateur ne les a pas classées.
            Rien n'est tranché sur le seul sens du mouvement, le nom ou le montant.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            {resume.map(r => (
              <button key={r.valeur} type="button" onClick={() => { setNature(r.valeur); setLimite(PAS); }} data-testid={`attente-${r.valeur}`}
                className={`rounded-lg border-2 p-3 text-left hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${r.valeur === "4711" ? "border-destructive/60" : "border-amber-500/60"} ${nature === r.valeur ? "bg-muted" : ""}`}>
                <div className="text-sm">{r.libelle}</div>
                <div className={`text-xl font-semibold tabular-nums ${r.valeur === "4711" ? "text-destructive" : "text-amber-700"}`}>{euros(r.montant)}</div>
                <div className="text-sm">{r.nb} opération{r.nb > 1 ? "s" : ""}</div>
              </button>
            ))}
          </div>
          {nature === "4712" && <p className="rounded-md border border-amber-500/60 bg-amber-50 p-3 text-sm text-amber-950">
            Pour un encaissement commercial sans facture, utilisez « Virements reçus sans facture associée » dans la Vue d'ensemble (rapprocher, ou « Créer la facture ») : aucune facture n'est créée d'ici.
            Classez ici seulement ce qui n'est pas une vente (apport, remboursement, indemnité…).
          </p>}
          <Input value={recherche} onChange={e => { setRecherche(e.target.value); setLimite(PAS); }} placeholder="Rechercher (libellé, tiers, date)" className="max-w-md" aria-label="Rechercher une opération à vérifier" />
          {affichees.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Aucune opération de cette nature sur la période.</p> : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Date de paiement ou de réception</TableHead><TableHead className="text-right">Montant</TableHead><TableHead>Libellé complet</TableHead><TableHead>Motif</TableHead><TableHead>Proposition</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {affichees.slice(0, limite).map(e => (
                    <TableRow key={e.id} className="align-top text-sm" data-testid="attente-ligne">
                      <TableCell className="whitespace-nowrap font-medium" data-testid="attente-date">{e.source === "banque" ? dateReglement(e) : (e.reglement?.texte ?? jourFr(e.dateOperation))}</TableCell>
                      <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">{euros(montantDe(e))}</TableCell>
                      <TableCell className="min-w-[14rem]"><span className="break-words">{e.libelle}</span>
                        <span className="block text-xs text-muted-foreground">{e.tiers ? `${e.tiers} — ` : ""}{e.lien?.type === "transaction" ? (transactions.get(e.lien.id)?.banque ?? "") : "Facture fournisseur"} — {e.statut}</span>
                        {e.lien?.type === "transaction" && <a className="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={`/?section=comptabilite&onglet=rapprochement&transaction=${encodeURIComponent(e.lien.id)}`}>Ouvrir dans le rapprochement<ExternalLink className="h-3 w-3" /></a>}
                      </TableCell>
                      <TableCell className="min-w-[16rem] text-muted-foreground">{e.justification}</TableCell>
                      <TableCell className="min-w-[14rem] space-y-1">{comptesProposesAvecIntitule(e.proposition, e.libelle).nom
                          ? <Badge variant="outline" className="whitespace-normal border-amber-500 text-amber-800">« {comptesProposesAvecIntitule(e.proposition, e.libelle).nom} » reconnu dans l'intitulé</Badge>
                          : e.proposition ? <Badge variant="outline" className="whitespace-normal border-amber-500 text-amber-800">{e.proposition}</Badge> : "—"}
                        {e.lien?.type === "transaction" && comptesProposesAvecIntitule(e.proposition, e.libelle).comptes.map(c => (
                          <Button key={c} size="sm" className="block h-auto whitespace-normal py-1 text-left" disabled={enLecture || !!validation} onClick={() => validerProposition(e, c)} data-testid="valider-proposition"
                            aria-label={`Valider la proposition ${c} pour l'opération du ${jourFr(e.dateOperation)} de ${euros(montantDe(e))}`}>
                            {validation === e.id ? "Enregistrement…" : <>Valider : {c} — {libelleCompte(c)}<span className="block text-xs font-normal opacity-90">{dateReglement(e)}</span></>}
                          </Button>
                        ))}
                      </TableCell>
                      <TableCell>{e.lien?.type === "transaction" && <Button size="sm" variant="outline" disabled={enLecture} onClick={() => ouvrir(e)} aria-label={`Classer l'opération du ${jourFr(e.dateOperation)} de ${euros(montantDe(e))}`}>Classer</Button>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {affichees.length > limite && <div className="flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setLimite(l => l + PAS)}>Afficher plus ({affichees.length - limite} restantes)</Button>
            <Button variant="outline" size="sm" onClick={() => setLimite(affichees.length)}>Tout afficher</Button>
          </div>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-lg">Journal des classements et règles validées</CardTitle>
          <CardDescription>{classementsActifs.length} classement(s) actif(s), {sources.classements.length - classementsActifs.length} annulé(s) ; {reglesActives.length} règle(s) active(s). Une annulation ne supprime rien.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {reglesActives.length > 0 && <Table>
            <TableHeader><TableRow><TableHead>Règle : libellé reconnu</TableHead><TableHead>Sens</TableHead><TableHead>Compte</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{reglesActives.map(r => (
              <TableRow key={r.id}><TableCell>{r.libelle_cle}</TableCell><TableCell>{r.sens < 0 ? "Sortie" : "Entrée"}</TableCell><TableCell>{r.compte} — {libelleCompte(r.compte)}</TableCell>
                <TableCell><Button size="sm" variant="ghost" className="gap-1" onClick={() => annuler(() => annulerRegle(r.id), "cette règle")}><Undo2 className="h-4 w-4" /> Annuler</Button></TableCell></TableRow>
            ))}</TableBody>
          </Table>}
          {sources.classements.length === 0 ? <p className="text-sm text-muted-foreground">Aucun classement enregistré pour l'instant.</p> : <Table>
            <TableHeader><TableRow><TableHead>Décidé le</TableHead><TableHead>Opération</TableHead><TableHead>Classement</TableHead><TableHead>État</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{[...sources.classements].sort((a, b) => (b.cree_le ?? "").localeCompare(a.cree_le ?? "")).map(c => {
              const t = transactions.get(c.transaction_id);
              return (
                <TableRow key={c.id} className="text-sm align-top">
                  <TableCell className="whitespace-nowrap">{c.cree_le ? `${jourFr(c.cree_le.slice(0, 10))} ${c.cree_le.slice(11, 16)}` : "—"}</TableCell>
                  <TableCell>{t ? `${jourFr((t.date_operation ?? "").slice(0, 10))} — ${t.libelle} — ${euros(Math.round(Number(t.montant) * 100))}` : "Opération introuvable"}</TableCell>
                  <TableCell>{c.lignes.map(l => `${l.compte} ${libelleCompte(l.compte)} : ${euros(Math.round(Number(l.montant) * 100))}`).join(" ; ")}{c.date_rattachement ? ` — rattaché au ${jourFr(c.date_rattachement)}` : ""}{c.note ? ` — ${c.note}` : ""}</TableCell>
                  <TableCell>{c.annule_le ? `Annulé le ${jourFr(c.annule_le.slice(0, 10))}` : "Actif"}</TableCell>
                  <TableCell>{!c.annule_le && <Button size="sm" variant="ghost" className="gap-1" onClick={() => annuler(() => annulerClassement(c.id), "ce classement")}><Undo2 className="h-4 w-4" /> Annuler</Button>}</TableCell>
                </TableRow>
              );
            })}</TableBody>
          </Table>}
        </CardContent>
      </Card>

      <Dialog open={!!cible} onOpenChange={o => { if (!o && !envoi) setCible(null); }}>
        <DialogContent className="max-w-2xl">
          {cible && <>
            <DialogHeader>
              <DialogTitle>Classer cette opération</DialogTitle>
              <DialogDescription><strong>{dateReglement(cible.ecriture)}</strong> — {euros(attendu)} — {cible.ecriture.libelle}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              {cible.ecriture.proposition && <p className="rounded-md border border-amber-500/60 bg-amber-50 p-2 text-amber-950">Proposition (à confirmer par la pièce) : {cible.ecriture.proposition}</p>}
              {comptesProposesAvecIntitule(cible.ecriture.proposition, cible.ecriture.libelle).comptes.length > 1 && lignes.length === 1 && (
                <div className="flex flex-wrap gap-2">{comptesProposesAvecIntitule(cible.ecriture.proposition, cible.ecriture.libelle).comptes.map(c => (
                  <Button key={c} size="sm" variant={lignes[0].compte === c ? "default" : "outline"} onClick={() => setLignes(x => [{ ...x[0], compte: c }])}>{c} — {libelleCompte(c)}</Button>
                ))}</div>
              )}
              {lignes.map((l, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[16rem] flex-1 space-y-1">
                    <Label htmlFor={`compte-${i}`}>Compte du plan comptable</Label>
                    <Select value={l.compte} onValueChange={v => setLignes(x => x.map((y, j) => (j === i ? { ...y, compte: v } : y)))}>
                      <SelectTrigger id={`compte-${i}`}><SelectValue placeholder="Choisir un compte" /></SelectTrigger>
                      <SelectContent className="max-h-72">{COMPTES_CLASSEMENT.map(c => <SelectItem key={c} value={c}>{c} — {COMPTES[c]}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="w-32 space-y-1"><Label htmlFor={`montant-${i}`}>Montant (€)</Label>
                    <Input id={`montant-${i}`} inputMode="decimal" value={l.montant} onChange={e => setLignes(x => x.map((y, j) => (j === i ? { ...y, montant: e.target.value } : y)))} /></div>
                  {lignes.length > 1 && <Button variant="ghost" size="icon" aria-label="Retirer cette ligne" onClick={() => setLignes(x => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>}
                </div>
              ))}
              <Button variant="outline" size="sm" className="gap-1" onClick={() => setLignes(x => [...x, { compte: "", montant: ((attendu - total) / 100).toFixed(2) }])}><Plus className="h-4 w-4" /> Ventiler sur un autre compte</Button>
              <p className={total === attendu ? "text-emerald-700" : "font-semibold text-destructive"} role="status">Ventilation : {euros(total)} sur {euros(attendu)}{total === attendu ? " — égale au montant de l'opération" : " — la somme doit être égale au montant de l'opération"}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label htmlFor="rattachement">Date de rattachement (si différente du paiement)</Label>
                  <Input id="rattachement" type="date" value={rattachement} onChange={e => setRattachement(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="note-classement">Note ou référence de la pièce</Label>
                  <Input id="note-classement" value={note} onChange={e => setNote(e.target.value)} maxLength={300} /></div>
              </div>
              {lignes.length === 1 && cle.length >= 3 && cible.ecriture.lignes.some(l => l.compte === "4711") && (
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-1 h-4 w-4" checked={regle} onChange={e => setRegle(e.target.checked)} />
                  <span>Valider aussi comme règle : toute sortie au libellé « <strong>{cle}</strong> » sera classée dans ce compte, y compris aux prochains imports. À ne cocher que si ce libellé désigne toujours la même nature de dépense.</span>
                </label>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCible(null)} disabled={envoi}>Fermer</Button>
              <Button onClick={confirmer} disabled={!valide || envoi}>Valider le classement</Button>
            </DialogFooter>
          </>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
