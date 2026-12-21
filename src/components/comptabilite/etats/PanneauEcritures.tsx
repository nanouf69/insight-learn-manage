import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { ArrowUpDown, Download, ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Chiffre, Mouvement } from "@/lib/comptabilite/etats/etats";
import { LIBELLES_CONFIANCE, LIBELLES_SOURCE, ligneDetail } from "@/lib/comptabilite/etats/exportEtats";
import { libelleCompte } from "@/lib/comptabilite/etats/planComptable";
import { BarreRattachement, CelluleRattachement, useRattachements, type ActionsPanneau } from "./ActionsRattachement";

const AUCUN: Mouvement[] = [];

export const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
export const jourFr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const net = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const PAS = 100;
export const STYLE_CONFIANCE: Record<string, string> = { certaine: "bg-emerald-600 text-white", moyenne: "bg-amber-500 text-white", a_verifier: "bg-destructive text-destructive-foreground" };
export function lienSource(m: Mouvement): string | null {
  const l = m.ecriture.lien;
  if (!l) return null;
  return l.type === "facture" ? `/?section=comptabilite&onglet=factures&facture=${encodeURIComponent(l.id)}` : `/?section=comptabilite&onglet=rapprochement&transaction=${encodeURIComponent(l.id)}`;
}
type Tri = "date" | "rattachement" | "reglement" | "tiers" | "compte" | "retenu";
const NON_REGLE = (m: Mouvement) => m.ecriture.reglement?.etat === "non_regle" || m.ecriture.reglement?.etat === "partiel";
export const STYLE_REGLEMENT: Record<string, string> = { regle: "", declare: "text-amber-800", partiel: "font-semibold text-amber-800", sans_date: "text-amber-800", non_regle: "font-bold text-destructive", sans_objet: "text-muted-foreground" };
export interface Ouverture { titre: string; sousTitre?: string; chiffre: Chiffre }

export default function PanneauEcritures({ ouverture, onFermer, actions }: { ouverture: Ouverture | null; onFermer: () => void; actions?: ActionsPanneau }) {
  const r = useRattachements(ouverture?.chiffre.mouvements ?? AUCUN, actions);
  const [recherche, setRecherche] = useState("");
  const [tri, setTri] = useState<{ cle: Tri; sens: 1 | -1 }>({ cle: "date", sens: 1 });
  const [limite, setLimite] = useState(PAS);
  const [seulNonRegle, setSeulNonRegle] = useState(false);
  const [voirClassees, setVoirClassees] = useState(false);
  useEffect(() => { setRecherche(""); setLimite(PAS); setSeulNonRegle(false); setVoirClassees(false); setTri({ cle: "date", sens: 1 }); }, [ouverture]);
  const lignes = useMemo(() => {
    if (!ouverture) return [];
    const q = net(recherche).trim();
    const valeur = (m: Mouvement) => tri.cle === "date" ? m.ecriture.dateOperation : tri.cle === "rattachement" ? m.ecriture.dateRattachement : tri.cle === "reglement" ? (m.ecriture.reglement?.dates[0] ?? (NON_REGLE(m) ? "9999" : "0000")) : tri.cle === "tiers" ? net(m.ecriture.tiers) : tri.cle === "compte" ? m.compte : m.retenu;
    return ouverture.chiffre.mouvements
      .filter(m => voirClassees || !r.faits.has(m.ecriture.id))
      .filter(m => !seulNonRegle || NON_REGLE(m))
      .filter(m => !q || net(`${m.ecriture.tiers} ${m.ecriture.libelle} ${m.ecriture.piece} ${m.compte} ${m.ecriture.justification} ${jourFr(m.ecriture.dateOperation)} ${m.ecriture.reglement?.texte ?? ""}`).includes(q))
      .sort((a, b) => { const x = valeur(a), y = valeur(b); return (x < y ? -1 : x > y ? 1 : 0) * tri.sens || a.ecriture.id.localeCompare(b.ecriture.id); });
  }, [ouverture, recherche, tri, seulNonRegle, voirClassees, r.faits]);
  if (!ouverture) return null;
  const total = lignes.reduce((t, m) => t + m.retenu, 0);
  const filtre = lignes.length !== ouverture.chiffre.mouvements.length;
  // Factures ni payées ni encaissées parmi les écritures de ce chiffre (une facture comptée une fois, pour son reste dû).
  const nonRegles = [...new Map(ouverture.chiffre.mouvements.filter(NON_REGLE).map(m => [m.ecriture.id, m.ecriture])).values()];
  const resteNonRegle = nonRegles.reduce((t, x) => t + (x.reglement?.reste ?? 0), 0);
  const exporter = () => {
    const feuille = XLSX.utils.json_to_sheet(lignes.map(m => ligneDetail(m)));
    const classeur = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(classeur, feuille, "Détail");
    XLSX.writeFile(classeur, `detail-${net(ouverture.titre).replace(/[^a-z0-9]+/g, "-").slice(0, 60)}.xlsx`);
  };
  const Tete = ({ cle, children, droite }: { cle: Tri; children: React.ReactNode; droite?: boolean }) => (
    <TableHead className={droite ? "text-right" : ""}>
      <button type="button" className="inline-flex items-center gap-1 font-medium hover:underline" onClick={() => setTri(t => ({ cle, sens: t.cle === cle ? (t.sens === 1 ? -1 : 1) : 1 }))} aria-label={`Trier par ${String(children)}`}>
        {children}<ArrowUpDown className="h-3 w-3" />
      </button>
    </TableHead>
  );
  return (
    <Dialog open onOpenChange={o => { if (!o) onFermer(); }}>
      <DialogContent className="flex max-h-[92vh] w-[98vw] max-w-[1500px] flex-col" data-testid="panneau-ecritures">
        <DialogHeader>
          <DialogTitle>{ouverture.titre} — <span className="tabular-nums" data-testid="panneau-montant">{euros(ouverture.chiffre.montant)}</span></DialogTitle>
          <DialogDescription>
            {ouverture.sousTitre ? `${ouverture.sousTitre} — ` : ""}{ouverture.chiffre.mouvements.length} écriture{ouverture.chiffre.mouvements.length > 1 ? "s" : ""} composent ce chiffre.
            Le « montant retenu » est la part exacte de chaque écriture dans le chiffre cliqué ; leur somme lui est égale au centime.
            La colonne « Paiement / encaissement » donne la date réelle du paiement (charge) ou de la réception (produit) ; une facture non payée ou non encaissée reste comptée et est signalée en rouge.
          </DialogDescription>
        </DialogHeader>
        {ouverture.chiffre.mouvements.length === 0 ? (
          <p className="rounded-md border bg-muted/40 p-4 text-sm" data-testid="panneau-vide">{ouverture.chiffre.vide || "Aucune écriture."}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Input value={recherche} onChange={e => { setRecherche(e.target.value); setLimite(PAS); }} placeholder="Rechercher (tiers, libellé, n° de pièce, compte, date)" className="max-w-md" aria-label="Rechercher dans le détail" />
              <Button variant="outline" size="sm" className="gap-2" onClick={exporter}><Download className="h-4 w-4" /> Exporter en Excel</Button>
              {nonRegles.length > 0 && (
                <label className="flex items-center gap-2 rounded-md border border-destructive bg-destructive/10 px-2 py-1 text-sm font-semibold text-destructive" data-testid="panneau-non-regles">
                  <input type="checkbox" checked={seulNonRegle} onChange={e => { setSeulNonRegle(e.target.checked); setLimite(PAS); }} />
                  {nonRegles.length} facture{nonRegles.length > 1 ? "s" : ""} non payée{nonRegles.length > 1 ? "s" : ""} ou non encaissée{nonRegles.length > 1 ? "s" : ""} — reste {euros(resteNonRegle)} (n'afficher qu'elles)
                </label>
              )}
              <span className="ml-auto text-sm" data-testid="panneau-total">
                {filtre ? `${lignes.length} écriture(s) filtrée(s) — sous-total ` : `${lignes.length} écriture(s) — total `}<strong className="tabular-nums">{euros(total)}</strong>
              </span>
            </div>
            {r.faits.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-600/40 bg-emerald-50 px-2 py-1 text-sm text-emerald-900" data-testid="panneau-classees">
                <span><strong>{r.faits.size}</strong> opération{r.faits.size > 1 ? "s" : ""} classée{r.faits.size > 1 ? "s" : ""} {voirClassees ? "affichée" : "retirée"}{r.faits.size > 1 ? "s" : ""} {voirClassees ? "dans" : "de"} la liste.</span>
                <Button variant="outline" size="sm" className="h-7" onClick={() => setVoirClassees(v => !v)}>{voirClassees ? "Les masquer" : "Les afficher (pour annuler)"}</Button>
              </div>
            )}
            {r.actif && <BarreRattachement r={r} visibles={lignes.map(m => m.ecriture.id)} />}
            <div className="min-h-0 flex-1 overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 bg-background">
                  <TableRow>
                    <Tete cle="date">Opération</Tete><Tete cle="rattachement">Rattachement</Tete><Tete cle="reglement">Paiement / encaissement</Tete><Tete cle="tiers">Tiers</Tete><TableHead>Libellé d'origine et pièce</TableHead>
                    <Tete cle="compte">Compte</Tete><TableHead className="text-right">HT / TVA / TTC</TableHead><TableHead className="text-right">Débit</TableHead><TableHead className="text-right">Crédit</TableHead>
                    <Tete cle="retenu" droite>Montant retenu</Tete><TableHead>Statut et justification</TableHead>
                    {r.actif && <TableHead className="sticky right-0 z-10 min-w-[17rem] border-l bg-background shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.25)]">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lignes.slice(0, limite).map((m, i) => {
                    const x = m.ecriture, lien = lienSource(m);
                    return (
                      <TableRow key={`${x.id}|${m.compte}|${i}`} data-testid="panneau-ligne" className="align-top text-sm">
                        <TableCell className="whitespace-nowrap">{jourFr(x.dateOperation)}</TableCell>
                        <TableCell className="whitespace-nowrap">{jourFr(x.dateRattachement)}</TableCell>
                        <TableCell className={`min-w-[11rem] text-xs ${STYLE_REGLEMENT[x.reglement?.etat ?? "sans_objet"]}`} data-testid="panneau-reglement" data-etat={x.reglement?.etat ?? "inconnu"}>
                          {x.reglement?.texte ?? "—"}
                        </TableCell>
                        <TableCell className="min-w-[8rem]">{x.tiers || "—"}{x.financement && <span className="block text-xs text-muted-foreground">{x.financement}</span>}</TableCell>
                        <TableCell className="min-w-[14rem]">
                          <span className="break-words">{x.libelle}</span>
                          <span className="block text-xs text-muted-foreground">{LIBELLES_SOURCE[x.source]}{x.piece ? ` — ${x.piece}` : ""}</span>
                          {lien && <a href={lien} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-4">Ouvrir {x.lien!.type === "facture" ? "la facture" : "l'opération dans le rapprochement"}<ExternalLink className="h-3 w-3" /></a>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{m.compte}<span className="block max-w-[12rem] whitespace-normal text-xs text-muted-foreground">{libelleCompte(m.compte)}</span></TableCell>
                        <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">
                          {x.ht !== null ? euros(x.ht) : "HT non connu"}<br />{x.tva !== null ? euros(x.tva) : "TVA non connue"}<br />{x.ttc !== null ? euros(x.ttc) : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">{m.debit ? euros(m.debit) : ""}</TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">{m.credit ? euros(m.credit) : ""}</TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{euros(m.retenu)}</TableCell>
                        <TableCell className="min-w-[18rem]">
                          <Badge variant="outline" className={`border-transparent ${STYLE_CONFIANCE[x.confiance]}`}>{LIBELLES_CONFIANCE[x.confiance]}</Badge>
                          <span className="ml-2 text-xs">{x.statut}</span>
                          <span className="mt-1 block text-xs text-muted-foreground">{x.justification}</span>
                          {x.proposition && <span className="mt-1 block text-xs font-medium text-amber-700">Proposition : {x.proposition}</span>}
                        </TableCell>
                        {r.actif && <TableCell className="sticky right-0 min-w-[17rem] border-l bg-background shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.25)]" data-testid="panneau-actions"><p className="mb-1 whitespace-nowrap text-base font-bold tabular-nums" data-testid="panneau-actions-montant">{euros(m.retenu)}</p><CelluleRattachement id={x.id} r={r} /></TableCell>}
                      </TableRow>
                    );
                  })}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={9} className="font-semibold">{filtre ? "Sous-total des écritures filtrées" : "Total du détail"}</TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{euros(total)}</TableCell><TableCell />{r.actif && <TableCell className="sticky right-0 border-l bg-muted" />}
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
            {lignes.length > limite && (
              <div className="flex justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setLimite(l => l + PAS)}>Afficher 100 de plus ({lignes.length - limite} restantes)</Button>
                <Button variant="outline" size="sm" onClick={() => setLimite(lignes.length)}>Tout afficher</Button>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
