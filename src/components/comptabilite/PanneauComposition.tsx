import { useEffect, useState } from "react";
import { Copy, Download, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { telechargerFactures } from "@/lib/comptabilite/telechargerFactures";
import { numerosComposition, type Composition } from "@/lib/comptabilite/compositionMontants";

const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const jour = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const PAS = 200;
const MENTIONS_HORS_CPF = {
  numero: "Compte bancaire — n° de facture dans le libellé du virement",
  paiement: "Compte bancaire — même date et même montant que le paiement enregistré",
  nom: "Compte bancaire — nom dans le libellé du virement",
} as const;

export interface OuvertureComposition { composition: Composition; montantClique: number; toutAfficher?: boolean }
export type OuvrirDetail = (composer: () => Composition, montantClique: number, toutAfficher?: boolean) => void;

/** Montant cliquable : ouvre la liste des factures qui le composent. Sans `onClick`, le montant reste un simple texte. */
export function MontantCliquable({ montant, titre, onClick, className = "" }: { montant: number; titre: string; onClick?: () => void; className?: string }) {
  if (!onClick) return <span className={className}>{euros(montant)}</span>;
  return (
    <button
      type="button" onClick={onClick} title="Voir les factures" aria-label={`Voir les factures — ${titre}`}
      className={`tabular-nums underline decoration-dotted underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm ${className}`}
    >
      {euros(montant)}
    </button>
  );
}
export const AideMontants = () => <p className="text-xs text-muted-foreground mt-2">Cliquez sur un montant pour voir les factures.</p>;

export default function PanneauComposition({ ouverture, onFermer }: { ouverture: OuvertureComposition | null; onFermer: () => void }) {
  const [limite, setLimite] = useState(PAS);
  useEffect(() => setLimite(ouverture?.toutAfficher ? Number.MAX_SAFE_INTEGER : PAS), [ouverture]);
  const c = ouverture?.composition;
  const egal = !!ouverture && c!.total === ouverture.montantClique;
  const avecReglement = !!c?.lignes.some(l => l.reglement);
  const ids = [...new Set((c?.lignes ?? []).flatMap(l => (l.factureId ? [l.factureId] : [])))];
  const [enCours, setEnCours] = useState<string | null>(null);
  const [avance, setAvance] = useState(0);
  const telecharger = async (cle: string, factures: string[]) => {
    if (enCours) return;
    setEnCours(cle); setAvance(0);
    try {
      const n = await telechargerFactures(factures, setAvance);
      toast.success(n > 1 ? `${n} factures téléchargées` : "Facture téléchargée");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Téléchargement impossible, réessayez."); }
    finally { setEnCours(null); }
  };
  const copier = async () => {
    const texte = c ? numerosComposition(c) : "";
    if (!texte) { toast.error("Aucun n° de facture à copier"); return; }
    try {
      await navigator.clipboard.writeText(texte);
      toast.success(`${texte.split("\n").length} n° de facture copié(s)`);
    } catch { toast.error("Copie impossible sur ce navigateur"); }
  };
  return (
    <Sheet open={!!ouverture} onOpenChange={o => { if (!o) onFermer(); }}>
      <SheetContent side="right" className="w-full sm:max-w-5xl overflow-y-auto" data-testid="panneau-composition">
        {c && ouverture && (
          <>
            <SheetHeader>
              <SheetTitle>{c.titre}</SheetTitle>
              <SheetDescription>
                {ouverture.toutAfficher ? "Toutes les factures sont affichées." : "Factures qui composent ce montant."} Lecture seule : rien n'est modifié.
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="font-semibold" data-testid="panneau-resume">
                  {c.nbFactures} facture{c.nbFactures > 1 ? "s" : ""}
                  {c.nbSansFacture > 0 && <> · {c.nbSansFacture} ligne{c.nbSansFacture > 1 ? "s" : ""} sans facture du CRM</>}
                  {" — "}total <span className="tabular-nums" data-testid="panneau-total">{euros(c.total)}</span>
                </p>
                <p className={`text-sm ${egal ? "text-muted-foreground" : "text-destructive font-medium"}`} data-testid="panneau-controle">
                  {egal ? "Égal au montant cliqué." : `Écart avec le montant cliqué (${euros(ouverture.montantClique)}) : ${euros(c.total - ouverture.montantClique)}.`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {ids.length > 0 && (
                  <Button size="sm" className="gap-2" disabled={!!enCours} onClick={() => telecharger("toutes", ids)}>
                    {enCours === "toutes" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    {enCours === "toutes" ? `Préparation ${avance}/${ids.length}` : `Tout télécharger (${ids.length})`}
                  </Button>
                )}
                <Button variant="outline" size="sm" className="gap-2" onClick={copier}><Copy className="h-4 w-4" /> Copier la liste des n°</Button>
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              {c.lignes.length === 0 ? <p className="text-sm text-muted-foreground">Aucune facture dans ce montant.</p> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>N° de facture</TableHead><TableHead>Date</TableHead><TableHead>Client</TableHead><TableHead>Apprenant</TableHead>
                      <TableHead className="text-right">Montant</TableHead><TableHead>Versement sur mon compte bancaire</TableHead>
                      {avecReglement && <TableHead>Règlement</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.lignes.slice(0, limite).map(l => (
                      <TableRow key={l.cle}>
                        <TableCell className="font-medium whitespace-nowrap">
                          {l.factureId ? (<span className="inline-flex items-center gap-1">
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" disabled={!!enCours} title="Télécharger la facture en PDF"
                              aria-label={`Télécharger la facture ${l.numero}`} onClick={() => telecharger(l.cle, [l.factureId!])}>
                              {enCours === l.cle ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                            </Button>
                            <a
                              href={`/?section=comptabilite&onglet=factures&facture=${encodeURIComponent(l.factureId)}`} target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-primary underline underline-offset-4" title="Ouvrir la facture dans « Toutes les factures »"
                            >
                              {l.numero}<ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            </a>
                          </span>) : l.numero}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{jour(l.date)}</TableCell>
                        <TableCell>{l.client}</TableCell>
                        <TableCell>{l.apprenant}</TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap">{euros(l.montant)}</TableCell>
                        <TableCell className="text-sm min-w-[12rem]">
                          {!!l.datesBanque?.length && l.datesBanque.map(d => <div key={d}><time dateTime={d}>{jour(d)}</time><span className="block text-xs text-muted-foreground">Compte bancaire</span></div>)}
                          {l.datesBanqueDossier?.map(d => <div key={`${d.date}-${d.nature}`}><time dateTime={d.date}>{jour(d.date)}</time><span className="block text-xs text-muted-foreground">{d.nature === "acompte" ? "Compte bancaire — acompte (virement au n° de dossier)" : "Compte bancaire — virement au n° de dossier"}</span></div>)}
                          {l.datesBanqueAutres?.map(d => <div key={`${d.date}-${d.preuve}`}><time dateTime={d.date}>{jour(d.date)}</time><span className="block text-xs text-muted-foreground">{MENTIONS_HORS_CPF[d.preuve]}</span></div>)}
                          {!l.datesBanque?.length && !l.datesBanqueDossier?.length && !l.datesBanqueAutres?.length && <span className="text-destructive font-semibold">{l.datesBanque == null ? "Date bancaire non vérifiée" : "Date bancaire non retrouvée"}</span>}
                        </TableCell>
                        {avecReglement && <TableCell className="text-sm text-muted-foreground min-w-[14rem]">{l.reglement ?? "—"}</TableCell>}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Uniquement les dates de crédits retrouvés sur vos relevés bancaires et reliés à cette facture. Un virement qui porte seulement le n° de dossier (acompte compris) est repris quand ce dossier correspond à une seule facture. Pour les autres financements, le virement est repris quand son libellé porte le n° de la facture, quand il a la même date et le même montant qu’un paiement enregistré sur la facture, ou quand il porte le nom de l’apprenant ou du client d’une seule facture. Les dates de règlement de la Caisse des Dépôts et les paiements déclarés ne remplacent jamais une date bancaire manquante. « Date bancaire non retrouvée » ne signifie pas que la facture est impayée.</p>
            {c.lignes.length > limite && (
              <div className="mt-3 flex justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setLimite(l => l + PAS * 5)}>Afficher plus ({c.lignes.length - limite} restantes)</Button>
                <Button variant="ghost" size="sm" onClick={() => setLimite(Number.MAX_SAFE_INTEGER)}>Tout afficher</Button>
              </div>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
