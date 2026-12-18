import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Download, ExternalLink, FilePlus2, Link2, Undo2, Upload } from "lucide-react";
import { chargerTableurDossiers } from "@/lib/comptabilite/registreDossiersCpf";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { annulerRapprochementVirement, lireFacturesProches, rapprocherVirement, virementDejaRapproche } from "@/lib/comptabilite/rapprochementVirements";
import { deposerVirementAFacturer, doublonsPossibles, preparerFactureDepuisVirement, type DoublonPossible, type VirementAFacturer } from "@/lib/comptabilite/factureDepuisVirement";
import {
  estFactureAFaire, filtrerVirements, LIBELLES_RESULTAT, lignesExportVirements, resumerVirements,
  type EleveFCSansFacture, type FactureVirement, type FiltreResultat, type ResultatVirement, type VirementAnalyse,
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
  { valeur: "sans_facture", libelle: "Sans facture (facture à faire + à vérifier)" }, { valeur: "tous", libelle: "Tous les virements" },
  ...ORDRE.map(r => ({ valeur: r as FiltreResultat, libelle: LIBELLES_RESULTAT[r] })),
];

interface Props {
  lignes: VirementAnalyse[]; factures: FactureVirement[]; nbLignesImportees: number; enLecture?: boolean; onChange: () => void;
  /** Ouvre le formulaire de facturation existant (remplaçable dans les tests). */
  ouvrirFormulaire?: (url: string) => void;
  /** Élèves de formation continue sans facture, ni à leur nom ni à celui de leur société (information seule). */
  fcSansFacture?: EleveFCSansFacture[];
}
const URL_FORMULAIRE_FACTURE = "/?section=factures";
type Creation = { virement: VirementAFacturer; etat: "controle" | "pret" | "bloque"; doublons: DoublonPossible[]; message?: string; verifie: boolean };

export default function VirementsSansFacture({ lignes, factures, nbLignesImportees, enLecture, onChange, ouvrirFormulaire = url => window.location.assign(url), fcSansFacture = [] }: Props) {
  const [creation, setCreation] = useState<Creation | null>(null);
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
    feuille["!cols"] = [10, 12, 14, 28, 60, 34, 30, 28, 70, 70, 10].map(wch => ({ wch }));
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
  // Dernier contrôle des doublons, relu sur le serveur, avant d'ouvrir le formulaire de facturation existant.
  const creer = async (v: VirementAnalyse) => {
    const virement = preparerFactureDepuisVirement(v);
    if (!virement) { toast.error("Ce virement n'est pas une facture à faire confirmée."); return; }
    setCreation({ virement, etat: "controle", doublons: [], verifie: false });
    try {
      const [dejaLie, proches] = await Promise.all([virementDejaRapproche(virement.transactionIds), lireFacturesProches(virement.montant, virement.apprenantId)]);
      if (dejaLie) {
        setCreation({ virement, etat: "bloque", doublons: [], verifie: false, message: "Ce virement est déjà rapproché à une facture : aucune nouvelle facture à créer." });
        onChange(); return;
      }
      setCreation({ virement, etat: "pret", doublons: doublonsPossibles(virement, proches), verifie: false });
    } catch (e) {
      setCreation({ virement, etat: "bloque", doublons: [], verifie: false, message: `Contrôle des doublons impossible (${(e as Error).message}) : la création est suspendue, réessayez.` });
    }
  };
  const ouvrirCreation = () => {
    if (!creation || creation.etat !== "pret" || (creation.doublons.length > 0 && !creation.verifie)) return;
    try { deposerVirementAFacturer(creation.virement); } catch { toast.error("Impossible de transmettre le virement au formulaire."); return; }
    setCreation(null);
    ouvrirFormulaire(URL_FORMULAIRE_FACTURE);
  };
  const aFaire = resume.non_retrouvee;
  const [chargement, setChargement] = useState(false);
  // Tableur des dossiers Mon Compte Formation : sert seulement à nommer le titulaire d'un dossier CPF.
  const chargerDossiers = async (fichier: File | undefined) => {
    if (!fichier || chargement) return;
    setChargement(true);
    try {
      const r = await chargerTableurDossiers(fichier);
      toast.success(`${r.ajoutes} dossier(s) ajouté(s), ${r.dejaConnus} déjà connu(s)${r.ecartees ? `, ${r.ecartees} ligne(s) écartée(s)` : ""}`);
      onChange();
    } catch (e) { toast.error(`Tableur non chargé : ${(e as Error).message}`); }
    finally { setChargement(false); }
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
          Une facture n'est dite « non retrouvée » qu'après recherche par n° de facture, n° de dossier, nom, raison sociale, société de l'apprenant, élèves de formation continue, paiement enregistré, montant et date.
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
              <div className={`text-sm ${r === "non_retrouvee" ? "font-semibold text-destructive" : ""}`}>{resume[r].nb} virement{resume[r].nb > 1 ? "s" : ""}</div>
            </button>
          ))}
        </div>

        <div role="status" data-testid="factures-a-faire" className="rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-destructive">
          <span className="text-lg font-bold">FACTURE À FAIRE : <span className="tabular-nums">{aFaire.nb}</span> encaissement{aFaire.nb > 1 ? "s" : ""} — total <span className="tabular-nums">{euros(aFaire.montant)}</span></span>
          <span className="block text-sm">Encaissements commerciaux dont l'absence de facture est confirmée après toutes les recherches. Les cas ambigus restent en orange « à vérifier ».</span>
        </div>

        {fcSansFacture.length > 0 && (
          <details data-testid="fc-sans-facture" className="rounded-lg border border-amber-500 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
            <summary className="cursor-pointer font-semibold">
              Formation continue : {fcSansFacture.length} élève{fcSansFacture.length > 1 ? "s" : ""} inscrit{fcSansFacture.length > 1 ? "s" : ""} sans facture, ni à leur nom ni à celui de leur société
            </summary>
            <p className="mt-2 text-muted-foreground">Information seule : aucune facture n'est créée d'ici. Un virement sans nom peut venir de l'un d'eux.</p>
            <ul className="mt-2 space-y-1">
              {fcSansFacture.map(e => (
                <li key={e.apprenantId}>
                  <span className="font-medium">{e.nom}</span> — {e.sessions.join(" ; ") || "session non précisée"}
                  {e.societe && <> — société : {e.societe}</>}
                  {e.autres && <span className="text-muted-foreground"> — seulement {e.autres}</span>}
                </li>
              ))}
            </ul>
          </details>
        )}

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
          <label className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium hover:bg-accent ${chargement ? "pointer-events-none opacity-50" : ""}`}
            title="Tableur des dossiers Mon Compte Formation (n° de dossier, nom, prénom) : sert à retrouver l'élève d'un virement CPF. Aucune facture n'est créée.">
            <Upload className="h-4 w-4" /> {chargement ? "Chargement…" : "Charger le tableur des dossiers"}
            <input type="file" accept=".csv,.txt,.xlsx,.xls" className="sr-only" data-testid="tableur-dossiers" disabled={chargement}
              onChange={e => { void chargerDossiers(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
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
                  <TableRow key={v.id} data-testid="virement-ligne" data-facture-a-faire={estFactureAFaire(v) || undefined}
                    className={estFactureAFaire(v) ? "border-l-4 border-l-destructive bg-destructive/10 text-destructive hover:bg-destructive/15" : v.resultat === "a_verifier" ? "border-l-4 border-l-amber-500" : ""}>
                    <TableCell className="whitespace-nowrap align-top">{jour(v.date)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right align-top font-medium tabular-nums">{euros(v.montant)}</TableCell>
                    <TableCell className="align-top text-sm">{v.emetteur}<span className="block text-xs text-muted-foreground">{v.banque}</span></TableCell>
                    <TableCell className="min-w-[16rem] align-top text-sm">
                      <span className="break-words">{v.libelle}</span>
                      {v.references.length > 0 && <span className="block text-xs text-muted-foreground">{v.references.join(" · ")}</span>}
                      {v.eleve && <span className="block text-xs font-semibold" data-testid="virement-eleve">Élève : {v.eleve.nom} <span className="font-normal text-muted-foreground">({v.eleve.source})</span></span>}
                      {v.ids.length > 1 && <span className="block text-xs text-muted-foreground">Importé {v.ids.length} fois, compté une seule fois</span>}
                    </TableCell>
                    <TableCell className="min-w-[18rem] align-top text-sm">
                      <Badge variant="outline" className={`border-transparent ${STYLE[v.resultat]}`}>{LIBELLES_RESULTAT[v.resultat]}</Badge>
                      <span className={`mt-1 block ${estFactureAFaire(v) ? "" : "text-muted-foreground"}`}>{v.motif}</span>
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
                        <div className="flex flex-col gap-1">
                        {estFactureAFaire(v) && (
                          <Button variant="destructive" size="sm" className="gap-1" onClick={() => creer(v)} disabled={enLecture} aria-label={`Créer la facture du virement du ${jour(v.date)} de ${euros(v.montant)}`}>
                            <FilePlus2 className="h-4 w-4" /> Créer la facture
                          </Button>
                        )}
                        <Button variant="outline" size="sm" className="gap-1 text-foreground" onClick={() => ouvrir(v)} disabled={enLecture} aria-label={`Rapprocher le virement du ${jour(v.date)} de ${euros(v.montant)}`}>
                          <Link2 className="h-4 w-4" /> Rapprocher
                        </Button>
                        </div>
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
          Le rapprochement manuel enregistre seulement le lien entre le virement et la facture : aucune facture, aucun paiement ni rapprochement existant n'est modifié.
          « Créer la facture » ouvre le formulaire de facturation habituel, prérempli avec le montant encaissé, la date de paiement, la référence et l'apprenant s'il est connu ; rien n'est créé sans votre validation, la TVA, la prestation et l'identité ne sont jamais déduites, et la date d'émission n'est jamais antérieure au jour de création.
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

      <Dialog open={!!creation} onOpenChange={o => { if (!o) setCreation(null); }}>
        <DialogContent className="max-w-2xl">
          {creation && (
            <>
              <DialogHeader>
                <DialogTitle>Créer la facture de ce virement</DialogTitle>
                <DialogDescription>
                  {jour(creation.virement.datePaiement)} — {euros(creation.virement.montant)} — {creation.virement.libelle}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <ul className="space-y-1 rounded-md border p-3">
                  <li><strong>Montant encaissé :</strong> {euros(creation.virement.montant)}</li>
                  <li><strong>Date de paiement :</strong> {jour(creation.virement.datePaiement)} ({creation.virement.banque})</li>
                  <li><strong>Référence :</strong> {creation.virement.reference || "aucune référence dans le libellé"}</li>
                  <li><strong>Apprenant :</strong> {creation.virement.apprenantNom ?? "non identifié — à choisir dans le formulaire"}</li>
                  <li><strong>Date d'émission :</strong> la date du jour de création, jamais antérieure</li>
                  <li><strong>Prestation et TVA :</strong> à saisir dans le formulaire, rien n'est déduit du virement</li>
                </ul>
                {creation.etat === "controle" && <p role="status">Dernier contrôle des doublons en cours…</p>}
                {creation.etat === "bloque" && <p role="alert" className="font-semibold text-destructive">{creation.message}</p>}
                {creation.etat === "pret" && creation.doublons.length === 0 && (
                  <p role="status" className="text-emerald-700">Dernier contrôle : aucune facture existante de même montant à une date proche{creation.virement.apprenantId ? " ni au nom de cet apprenant" : ""}.</p>
                )}
                {creation.etat === "pret" && creation.doublons.length > 0 && (
                  <div role="alert" className="space-y-2 rounded-md border border-amber-500 bg-amber-50 p-3 text-amber-950">
                    <p className="font-semibold">Attention : {creation.doublons.length} facture{creation.doublons.length > 1 ? "s existent déjà et pourraient" : " existe déjà et pourrait"} correspondre à ce virement.</p>
                    <ul className="max-h-40 space-y-1 overflow-y-auto">
                      {creation.doublons.map(d => (
                        <li key={d.facture.id}>
                          <a href={lienFacture(d.facture.id)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{d.facture.numero ?? "—"}</a>
                          {" "}— {d.facture.client_nom ?? "—"} — {euros(Math.round(Number(d.facture.montant_ttc ?? 0) * 100))} — {jour(d.facture.date_emission)} ({d.raison})
                        </li>
                      ))}
                    </ul>
                    <label className="flex items-start gap-2 font-medium">
                      <input type="checkbox" className="mt-1 h-4 w-4" checked={creation.verifie} onChange={e => setCreation(c => (c ? { ...c, verifie: e.target.checked } : c))} />
                      J'ai vérifié : aucune de ces factures ne correspond à ce virement.
                    </label>
                    <p>Si l'une d'elles correspond, fermez et utilisez « Rapprocher » au lieu de créer une facture.</p>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreation(null)}>Fermer</Button>
                <Button variant="destructive" onClick={ouvrirCreation} disabled={creation.etat !== "pret" || (creation.doublons.length > 0 && !creation.verifie)}>
                  Ouvrir le formulaire de facturation
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
