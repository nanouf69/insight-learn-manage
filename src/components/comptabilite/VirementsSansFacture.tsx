import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Download, ExternalLink, Link2, Undo2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { annulerRapprochementVirement, rapprocherVirement } from "@/lib/comptabilite/rapprochementVirements";
import {
  filtrerVirements, LIBELLES_RESULTAT, lignesExportVirements, resumerVirements,
  type FactureVirement, type FiltreResultat, type ResultatVirement, type VirementAnalyse,
} from "@/lib/comptabilite/virementsSansFacture";

const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const jour = (d: string | null) => (d && d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const sansAccents = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const lienFacture = (id: string) => `/?section=comptabilite&onglet=factures&facture=${encodeURIComponent(id)}`;
const PAS = 100;
const ORDRE: ResultatVirement[] = ["non_retrouvee", "a_verifier", "retrouvee", "non_commercial"];
const STYLE: Record<ResultatVirement, string> = {
  non_retrouvee: "bg-destructive text-destructive-foreground", a_verifier: "bg-amber-500 text-white",
  retrouvee: "bg-emerald-600 text-white", non_commercial: "bg-muted text-muted-foreground",
};
const FILTRES: { valeur: FiltreResultat; libelle: string }[] = [
  { valeur: "sans_facture", libelle: "Sans facture (à vérifier + non retrouvée)" }, { valeur: "tous", libelle: "Tous les virements" },
  ...ORDRE.map(r => ({ valeur: r as FiltreResultat, libelle: LIBELLES_RESULTAT[r] })),
];

interface Props {
  lignes: VirementAnalyse[]; factures: FactureVirement[]; nbLignesImportees: number; enLecture?: boolean; onChange: () => void;
}

export default function VirementsSansFacture({ lignes, factures, nbLignesImportees, enLecture, onChange }: Props) {
  const [annee, setAnnee] = useState("toutes");
  const [filtre, setFiltre] = useState<FiltreResultat>("sans_facture");
  const [limite, setLimite] = useState(PAS);
  const [cible, setCible] = useState<{ virement: VirementAnalyse; operationId: string } | null>(null);
  const [recherche, setRecherche] = useState("");
  const [choix, setChoix] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const annees = useMemo(() => [...new Set(lignes.map(l => l.annee))].sort((a, b) => b - a), [lignes]);
  const deLAnnee = useMemo(() => filtrerVirements(lignes, annee === "toutes" ? null : Number(annee), "tous"), [lignes, annee]);
  const resume = useMemo(() => resumerVirements(deLAnnee), [deLAnnee]);
  const affichees = useMemo(() => filtrerVirements(deLAnnee, null, filtre), [deLAnnee, filtre]);
  const total = affichees.reduce((t, v) => t + v.montant, 0);
  const periode = lignes.length ? `du ${jour(lignes[lignes.length - 1].date)} au ${jour(lignes[0].date)}` : "";

  const exporter = () => {
    if (!affichees.length) { toast.error("Aucun virement à exporter"); return; }
    const feuille = XLSX.utils.json_to_sheet(lignesExportVirements(affichees));
    feuille["!cols"] = [10, 12, 14, 28, 60, 30, 28, 70, 70, 10].map(wch => ({ wch }));
    const classeur = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(classeur, feuille, "Virements");
    XLSX.writeFile(classeur, `virements-recus-${annee === "toutes" ? "toutes-annees" : annee}-${filtre}.xlsx`);
  };

  const ouvrir = (v: VirementAnalyse) => {
    setCible({ virement: v, operationId: crypto.randomUUID() });
    setRecherche(""); setNote(""); setChoix(v.candidats.length === 1 ? v.candidats[0].factureId : null);
  };
  const proposees = useMemo(() => {
    if (!cible) return [];
    const q = sansAccents(recherche).trim();
    const candidats = new Map(cible.virement.candidats.map(c => [c.factureId, c.raison]));
    return factures
      .filter(f => f.statut !== "brouillon" && f.statut !== "annulee")
      .filter(f => (q ? sansAccents(`${f.numero} ${f.client_nom}`).includes(q) : candidats.has(f.id)))
      .sort((a, b) => Number(candidats.has(b.id)) - Number(candidats.has(a.id)) || (b.date_emission ?? "").localeCompare(a.date_emission ?? ""))
      .slice(0, 30).map(f => ({ f, raison: candidats.get(f.id) }));
  }, [cible, recherche, factures]);
  const factureChoisie = choix ? factures.find(f => f.id === choix) : undefined;

  const confirmer = async () => {
    if (!cible || !factureChoisie || envoi) return;
    setEnvoi(true);
    try {
      await rapprocherVirement(cible.virement.id, factureChoisie.id, cible.operationId, note);
      toast.success(`Virement rapproché à la facture ${factureChoisie.numero ?? ""}`);
      setCible(null); onChange();
    } catch (e) {
      toast.error(`Rapprochement refusé : ${(e as Error).message}`);
    } finally { setEnvoi(false); }
  };
  const annuler = async (v: VirementAnalyse) => {
    if (!v.lienManuelId || !window.confirm("Annuler ce rapprochement manuel ? La facture et le virement ne sont pas modifiés.")) return;
    try { await annulerRapprochementVirement(v.lienManuelId); toast.success("Rapprochement manuel annulé"); onChange(); }
    catch (e) { toast.error(`Annulation refusée : ${(e as Error).message}`); }
  };

  return (
    <Card data-testid="virements-sans-facture">
      <CardHeader>
        <CardTitle className="text-lg">Virements reçus sans facture associée</CardTitle>
        <CardDescription>
          Tous les virements entrants importés, CPF et hors CPF, recalculés à chaque lecture.{" "}
          <span data-testid="virements-perimetre">
            {lignes.length} virements analysés {periode} ({nbLignesImportees} lignes importées, les copies identiques d'un même virement sont regroupées).
          </span>{" "}
          Une facture n'est dite « non retrouvée » qu'après recherche par n° de facture, n° de dossier, nom, raison sociale, paiement enregistré, montant et date.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ORDRE.map(r => (
            <button
              key={r} type="button" onClick={() => { setFiltre(r); setLimite(PAS); }} data-testid={`virements-resume-${r}`}
              className={`rounded-lg border p-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${filtre === r ? "border-primary" : ""}`}
            >
              <div className="text-sm text-muted-foreground">{LIBELLES_RESULTAT[r]}</div>
              <div className={`text-xl font-semibold tabular-nums ${r === "non_retrouvee" ? "text-destructive" : ""}`}>{euros(resume[r].montant)}</div>
              <div className="text-sm">{resume[r].nb} virement{resume[r].nb > 1 ? "s" : ""}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="virements-annee">Année civile</Label>
            <Select value={annee} onValueChange={v => { setAnnee(v); setLimite(PAS); }}>
              <SelectTrigger id="virements-annee" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="toutes">Toutes les années</SelectItem>
                {annees.map(a => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="virements-resultat">Résultat</Label>
            <Select value={filtre} onValueChange={v => { setFiltre(v as FiltreResultat); setLimite(PAS); }}>
              <SelectTrigger id="virements-resultat" className="w-80"><SelectValue /></SelectTrigger>
              <SelectContent>{FILTRES.map(f => <SelectItem key={f.valeur} value={f.valeur}>{f.libelle}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button variant="outline" className="gap-2" onClick={exporter}><Download className="h-4 w-4" /> Exporter en Excel</Button>
          <p className="ml-auto text-sm font-medium" data-testid="virements-total">
            {affichees.length} virement{affichees.length > 1 ? "s" : ""} — total <span className="tabular-nums">{euros(total)}</span>
          </p>
        </div>

        <div className="overflow-x-auto">
          {affichees.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">Aucun virement pour ce filtre.</p> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead><TableHead className="text-right">Montant</TableHead><TableHead>Émetteur</TableHead>
                  <TableHead>Libellé complet et références</TableHead><TableHead>Résultat et motif de la recherche</TableHead>
                  <TableHead>Facture / candidats</TableHead><TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {affichees.slice(0, limite).map(v => (
                  <TableRow key={v.id} data-testid="virement-ligne">
                    <TableCell className="whitespace-nowrap align-top">{jour(v.date)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right align-top font-medium tabular-nums">{euros(v.montant)}</TableCell>
                    <TableCell className="align-top text-sm">{v.emetteur}<span className="block text-xs text-muted-foreground">{v.banque}</span></TableCell>
                    <TableCell className="min-w-[16rem] align-top text-sm">
                      <span className="break-words">{v.libelle}</span>
                      {v.references.length > 0 && <span className="block text-xs text-muted-foreground">{v.references.join(" · ")}</span>}
                      {v.ids.length > 1 && <span className="block text-xs text-muted-foreground">Importé {v.ids.length} fois, compté une seule fois</span>}
                    </TableCell>
                    <TableCell className="min-w-[18rem] align-top text-sm">
                      <Badge variant="outline" className={`border-transparent ${STYLE[v.resultat]}`}>{LIBELLES_RESULTAT[v.resultat]}</Badge>
                      <span className="mt-1 block text-muted-foreground">{v.motif}</span>
                    </TableCell>
                    <TableCell className="min-w-[14rem] align-top text-sm">
                      {v.candidats.length === 0 ? "—" : v.candidats.map(c => (
                        <div key={c.factureId} className="mb-1">
                          <a href={lienFacture(c.factureId)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline underline-offset-4">
                            {c.numero}<ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                          <span className="block text-xs text-muted-foreground">
                            {c.client} — {euros(c.montant)} — {jour(c.date)}{c.etat !== "active" ? ` — ${c.etat}` : ""}{v.resultat !== "retrouvee" ? ` (${c.raison})` : ""}
                          </span>
                        </div>
                      ))}
                    </TableCell>
                    <TableCell className="align-top">
                      {v.lienManuelId ? (
                        <Button variant="ghost" size="sm" className="gap-1" onClick={() => annuler(v)} aria-label={`Annuler le rapprochement manuel du virement du ${jour(v.date)} de ${euros(v.montant)}`}>
                          <Undo2 className="h-4 w-4" /> Annuler
                        </Button>
                      ) : v.resultat !== "retrouvee" ? (
                        <Button variant="outline" size="sm" className="gap-1" onClick={() => ouvrir(v)} disabled={enLecture} aria-label={`Rapprocher le virement du ${jour(v.date)} de ${euros(v.montant)}`}>
                          <Link2 className="h-4 w-4" /> Rapprocher
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell className="font-semibold">Total</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{euros(total)}</TableCell>
                  <TableCell colSpan={5} className="font-semibold">{affichees.length} virement{affichees.length > 1 ? "s" : ""}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </div>
        {affichees.length > limite && (
          <div className="flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setLimite(l => l + PAS)}>Afficher plus ({affichees.length - limite} restants)</Button>
            <Button variant="outline" size="sm" onClick={() => setLimite(affichees.length)}>Tout afficher</Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Un montant seul ou un nom porté par plusieurs factures ne rapproche jamais d'office : ces virements restent « à vérifier » avec leurs candidats.
          Une facture rejetée, à la corbeille ou connue seulement de la Caisse des Dépôts ne prouve pas qu'il n'y a pas de facture.
          Le rapprochement manuel enregistre seulement le lien entre le virement et la facture : aucune facture, aucun paiement ni rapprochement existant n'est modifié, et aucune facture n'est créée.
        </p>
      </CardContent>

      <Dialog open={!!cible} onOpenChange={o => { if (!o && !envoi) setCible(null); }}>
        <DialogContent className="max-w-2xl">
          {cible && (
            <>
              <DialogHeader>
                <DialogTitle>Rapprocher ce virement à une facture</DialogTitle>
                <DialogDescription>
                  {jour(cible.virement.date)} — {euros(cible.virement.montant)} — {cible.virement.libelle}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="virement-recherche">Rechercher une facture (n° ou client)</Label>
                  <Input id="virement-recherche" value={recherche} onChange={e => setRecherche(e.target.value)} placeholder="Ex. 20260527003 ou nom du client" />
                </div>
                <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2" role="radiogroup" aria-label="Factures proposées">
                  {proposees.length === 0 ? (
                    <p className="p-2 text-sm text-muted-foreground">{recherche.trim() ? "Aucune facture ne correspond à cette recherche." : "Aucun candidat : saisissez un n° de facture ou un nom de client."}</p>
                  ) : proposees.map(({ f, raison }) => (
                    <button
                      key={f.id} type="button" role="radio" aria-checked={choix === f.id} onClick={() => setChoix(f.id)}
                      className={`block w-full rounded-md border p-2 text-left text-sm ${choix === f.id ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted/60"}`}
                    >
                      <span className="font-medium">{f.numero ?? "—"}</span> — {f.client_nom ?? "—"} — {euros(Math.round(Number(f.montant_ttc ?? 0) * 100))} — {jour(f.date_emission)}
                      {raison && <span className="block text-xs text-muted-foreground">Candidat : {raison}</span>}
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="virement-note">Note (facultatif)</Label>
                  <Input id="virement-note" value={note} onChange={e => setNote(e.target.value)} maxLength={500} placeholder="Ex. acompte de la formation de juillet" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCible(null)} disabled={envoi}>Fermer</Button>
                <Button onClick={confirmer} disabled={!factureChoisie || envoi}>
                  {factureChoisie ? `Rapprocher à la facture ${factureChoisie.numero ?? ""}` : "Choisissez une facture"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
