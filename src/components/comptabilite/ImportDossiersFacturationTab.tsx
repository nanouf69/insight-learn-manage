import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertTriangle, CheckCheck, Eye, FileSpreadsheet, Loader2, Pencil, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PRESTATIONS_FACTURE } from "@/lib/comptabilite/prestationsFacture";
import { validerBrouillonImporte, lireProchainNumeroFacture, numerosPrevisionnels } from "@/lib/comptabilite/numeroFacture";
import {
  CHAMPS_DOSSIER, LIBELLES_CATEGORIE, associerColonnes, champsObligatoiresManquants, classerLignes,
  financeurCompteFormation, lignesACreer, lignesDepuisTableau, normaliser, tableauDepuisFichier,
  type Association, type Categorie, type Cellule, type ChampDossier, type Corrections,
  type FactureExistante, type FicheApprenant, type LigneClassee,
} from "@/lib/comptabilite/importDossiersFacturation";

export interface BrouillonImporte {
  id: string; numero: string; statut: string | null; montant_ttc: number; client_nom: string;
  type_prestation?: string | null; updated_at?: string; numero_dossier_cpf?: string | null;
  import_dossier?: { stagiaire?: string | null; intitule?: string | null } | null;
}

interface Props {
  /** Brouillons importés encore à valider (déjà filtrés : hors corbeille). */
  brouillons: BrouillonImporte[];
  onApercu: (id: string) => void;
  onModifier: (id: string) => void;
  /** Relit la liste des factures de la rubrique après une création ou une validation. */
  onChange: () => Promise<void> | void;
}

interface FichierLu { nom: string; tableau: Cellule[][]; association: Association }
interface Rapport { crees: { id: string; numero: string; numero_dossier: string }[]; doublons: { numero_dossier: string; facture: string }[]; aCorriger: number; nonFacturables: number; dejaFactures: number; doublonsApercu: number }

const STATUT_PRIORITAIRE = "service fait valide";
const euro = (n: number | null) => (n === null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n));
const dateFr = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const COULEUR: Record<Categorie, string> = {
  pret: "bg-primary/10 text-primary border-primary/30",
  a_corriger: "bg-destructive/10 text-destructive border-destructive/30",
  non_facturable: "bg-muted text-muted-foreground border-border",
  deja_facture: "bg-muted text-muted-foreground border-border",
  doublon: "bg-secondary text-secondary-foreground border-border",
  doublon_probable: "bg-secondary text-secondary-foreground border-border",
};

async function toutesLesPages<T>(lire: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const tout: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await lire(from, from + 999);
    if (error) throw new Error(error.message);
    tout.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return tout;
  }
}

async function chargerContexte() {
  const [fiches, factures, liens, organismes] = await Promise.all([
    toutesLesPages<FicheApprenant>((a, b) => supabase.from("apprenants").select("id,nom,prenom,email,telephone,notes,deleted_at").order("id").range(a, b)),
    toutesLesPages<FactureExistante>((a, b) => supabase.from("factures").select("id,numero,statut,type_financement,client_nom,montant_ttc,apprenant_id,numero_dossier_cpf,numero_convention,numero_engagement").order("id").range(a, b)),
    toutesLesPages<{ facture_id: string; apprenant_id: string }>((a, b) => supabase.from("facture_apprenants_rattachements").select("facture_id,apprenant_id").order("id").range(a, b)),
    toutesLesPages<{ id: string; nom: string | null }>((a, b) => supabase.from("organismes").select("id,nom").order("id").range(a, b)),
  ]);
  const parFacture = new Map<string, string[]>();
  for (const l of liens) parFacture.set(l.facture_id, [...(parFacture.get(l.facture_id) ?? []), l.apprenant_id]);
  return { fiches, organismes, factures: factures.map((f) => ({ ...f, apprenantsRattaches: parFacture.get(f.id) ?? [] })) };
}

function ChoixApprenant({ c, fiches, onChoisir }: { c: LigneClassee; fiches: FicheApprenant[]; onChoisir: (id: string | undefined) => void }) {
  const [recherche, setRecherche] = useState("");
  const nom = (f: FicheApprenant) => `${f.prenom ?? ""} ${(f.nom ?? "").toUpperCase()}`.trim();
  const choisie = c.apprenantId ? fiches.find((f) => f.id === c.apprenantId) : undefined;
  if (choisie) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Fiche : <strong>{nom(choisie)}</strong>{choisie.email ? ` — ${choisie.email}` : ""}</span>
        <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => onChoisir(undefined)}>Changer</Button>
      </div>
    );
  }
  const candidats = c.rapprochement.type === "ambigu" ? c.rapprochement.candidats : [];
  const mots = normaliser(recherche).split(" ").filter(Boolean);
  const trouves = mots.length && recherche.trim().length >= 2
    ? fiches.filter((f) => !f.deleted_at && mots.every((m) => normaliser(`${f.prenom} ${f.nom} ${f.email}`).includes(m))).slice(0, 6)
    : [];
  return (
    <div className="space-y-2">
      {candidats.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {candidats.map((f) => (
            <Button key={f.id} type="button" size="sm" variant="outline" className="h-auto min-h-8 whitespace-normal text-left" onClick={() => onChoisir(f.id)}>
              {nom(f)}{f.email ? ` — ${f.email}` : ""}
            </Button>
          ))}
        </div>
      )}
      <Input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher la fiche apprenant (nom, prénom ou e-mail)" aria-label={`Chercher la fiche apprenant du dossier ${c.ligne.numeroDossier}`} className="h-9" />
      {trouves.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {trouves.map((f) => (
            <Button key={f.id} type="button" size="sm" variant="secondary" className="h-auto min-h-8 whitespace-normal text-left" onClick={() => onChoisir(f.id)}>
              {nom(f)}{f.email ? ` — ${f.email}` : ""}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ImportDossiersFacturationTab({ brouillons, onApercu, onModifier, onChange }: Props) {
  const client = useQueryClient();
  const contexte = useQuery({ queryKey: ["import-dossiers-contexte"], queryFn: chargerContexte, staleTime: 0 });
  const [fichiers, setFichiers] = useState<FichierLu[]>([]);
  const [corrections, setCorrections] = useState<Record<string, Corrections>>({});
  const [decochees, setDecochees] = useState<Set<string>>(new Set());
  const [forcees, setForcees] = useState<Set<string>>(new Set());
  const [filtreCategorie, setFiltreCategorie] = useState<"toutes" | Categorie>("toutes");
  const [filtreStatut, setFiltreStatut] = useState("tous");
  const [survol, setSurvol] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [creation, setCreation] = useState(false);
  const [rapport, setRapport] = useState<Rapport | null>(null);
  const operation = useRef<string>("");
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [confirmerValidation, setConfirmerValidation] = useState(false);
  const [validation, setValidation] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  // Numéros prévus : lecture seule, à la suite de la dernière facture enregistrée.
  const prochainNumero = useQuery({ queryKey: ["prochain-numero-facture", brouillons.length], queryFn: lireProchainNumeroFacture, staleTime: 0, enabled: brouillons.length > 0 });
  const numerosPrevus = useMemo(() => {
    const ordre = selection.size ? brouillons.filter((b) => selection.has(b.id)) : brouillons;
    return numerosPrevisionnels(prochainNumero.data, ordre.map((b) => b.id));
  }, [prochainNumero.data, brouillons, selection]);
  const listePrevus = Object.values(numerosPrevus);

  const financeur = useMemo(() => (contexte.data ? financeurCompteFormation(contexte.data.organismes) : null), [contexte.data]);

  const classees = useMemo<LigneClassee[]>(() => {
    if (!contexte.data) return [];
    const lignes = fichiers.flatMap((f) => (champsObligatoiresManquants(f.association).length ? [] : lignesDepuisTableau(f.nom, f.tableau, f.association)));
    return classerLignes(lignes, contexte.data.fiches, contexte.data.factures, corrections);
  }, [fichiers, corrections, contexte.data]);

  // Par défaut : seuls les dossiers prêts au statut « Service fait validé » sont cochés.
  const cochees = useMemo(() => {
    const s = new Set<string>();
    for (const c of classees) {
      const cle = c.ligne.cle;
      if (c.categorie === "pret" && !decochees.has(cle) && (forcees.has(cle) || normaliser(c.ligne.statut) === STATUT_PRIORITAIRE)) s.add(cle);
      if (c.categorie === "doublon_probable" && forcees.has(cle)) s.add(cle);
    }
    return s;
  }, [classees, decochees, forcees]);
  const aCreer = useMemo(() => lignesACreer(classees, cochees), [classees, cochees]);
  const compte = (cat: Categorie) => classees.filter((c) => c.categorie === cat).length;
  const statuts = useMemo(() => Array.from(new Set(classees.map((c) => c.ligne.statut || "(vide)"))).sort(), [classees]);
  const affichees = classees.filter((c) => (filtreCategorie === "toutes" || c.categorie === filtreCategorie) && (filtreStatut === "tous" || (c.ligne.statut || "(vide)") === filtreStatut));

  const basculer = (c: LigneClassee, coche: boolean) => {
    const cle = c.ligne.cle;
    setDecochees((s) => { const n = new Set(s); if (coche) n.delete(cle); else n.add(cle); return n; });
    setForcees((s) => { const n = new Set(s); if (coche) n.add(cle); else n.delete(cle); return n; });
  };
  const cocherAffichees = (coche: boolean) => {
    const cles = affichees.filter((c) => c.categorie === "pret").map((c) => c.ligne.cle);
    setDecochees((s) => { const n = new Set(s); cles.forEach((k) => (coche ? n.delete(k) : n.add(k))); return n; });
    setForcees((s) => { const n = new Set(s); cles.forEach((k) => (coche ? n.add(k) : n.delete(k))); return n; });
  };

  const ajouterFichiers = async (liste: FileList | File[]) => {
    const nouveaux: FichierLu[] = [];
    for (const f of Array.from(liste)) {
      try {
        if (fichiers.some((x) => x.nom === f.name) || nouveaux.some((x) => x.nom === f.name)) { toast.error(`${f.name} : fichier déjà ajouté.`); continue; }
        const tableau = tableauDepuisFichier(f.name, new Uint8Array(await f.arrayBuffer()));
        if (tableau.length < 2) { toast.error(`${f.name} : aucune ligne à lire.`); continue; }
        nouveaux.push({ nom: f.name, tableau, association: associerColonnes(tableau[0]) });
      } catch (e) {
        toast.error(`${f.name} : ${e instanceof Error ? e.message : "lecture impossible"}`);
      }
    }
    if (nouveaux.length) { setFichiers((x) => [...x, ...nouveaux]); setRapport(null); }
    if (champ.current) champ.current.value = "";
  };
  const retirerFichier = (nom: string) => setFichiers((x) => x.filter((f) => f.nom !== nom));
  const associer = (nom: string, c: ChampDossier, v: string) =>
    setFichiers((x) => x.map((f) => (f.nom === nom ? { ...f, association: { ...f.association, [c]: v === "aucune" ? null : Number(v) } } : f)));
  const corriger = (cle: string, patch: Corrections) => setCorrections((x) => ({ ...x, [cle]: { ...x[cle], ...patch } }));

  const creerBrouillons = async () => {
    if (!financeur || !aCreer.length || creation) return;
    setCreation(true);
    try {
      const { data, error } = await supabase.rpc("importer_dossiers_brouillons", { _operation: operation.current, _organisme: financeur.id, _lignes: aCreer as never });
      if (error) throw new Error(error.message);
      const r = data as unknown as { crees?: Rapport["crees"]; doublons?: Rapport["doublons"] } | null;
      if (!r || !Array.isArray(r.crees) || !Array.isArray(r.doublons)) throw new Error("Confirmation non reçue. Vérifiez la liste des brouillons avant de réessayer.");
      setRapport({
        crees: r.crees, doublons: r.doublons, aCorriger: compte("a_corriger"), nonFacturables: compte("non_facturable"),
        dejaFactures: compte("deja_facture"), doublonsApercu: compte("doublon") + classees.filter((c) => c.categorie === "doublon_probable" && !cochees.has(c.ligne.cle)).length,
      });
      setConfirmation(false);
      setFichiers([]); setCorrections({}); setDecochees(new Set()); setForcees(new Set());
      toast.success(`${r.crees.length} brouillon(s) créé(s). Aucune facture n'est validée ni envoyée.`);
      await Promise.all([client.invalidateQueries({ queryKey: ["import-dossiers-contexte"] }), onChange()]);
    } catch (e) {
      toast.error(`Aucun brouillon créé : ${e instanceof Error ? e.message : "erreur inconnue"}`);
    } finally {
      setCreation(false);
    }
  };

  const validerSelection = async () => {
    if (validation) return;
    setValidation(true);
    const cibles = brouillons.filter((b) => selection.has(b.id));
    const reussies: string[] = [], echecs: string[] = [];
    for (const b of cibles) {
      try { reussies.push((await validerBrouillonImporte(b)).numero); }
      catch (e) { echecs.push(`${b.numero_dossier_cpf ?? b.numero} : ${e instanceof Error ? e.message : "erreur"}`); }
    }
    setValidation(false); setConfirmerValidation(false); setSelection(new Set());
    if (reussies.length) toast.success(`${reussies.length} facture(s) validée(s) : ${reussies.join(", ")}`);
    if (echecs.length) toast.error(`${echecs.length} brouillon(s) non validé(s) — ${echecs.join(" ; ")}`, { duration: 15000 });
    await Promise.all([client.invalidateQueries({ queryKey: ["import-dossiers-contexte"] }), client.invalidateQueries({ queryKey: ["prochain-numero-facture"] }), onChange()]);
  };

  return (
    <div className="space-y-6 min-w-0">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><FileSpreadsheet className="h-5 w-5" /> Importer des dossiers Excel/CSV</CardTitle>
          <p className="text-sm text-muted-foreground">
            Déposez l'export « Dossiers à facturer » de Mon Compte Formation. Rien n'est créé avant votre confirmation, et l'import ne crée que des <strong>brouillons</strong> : aucune facture n'est validée, numérotée définitivement ni envoyée.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {contexte.isError && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              Lecture des factures et des fiches impossible : l'import est bloqué pour éviter tout doublon.{" "}
              <Button variant="link" className="h-auto p-0 text-destructive underline" onClick={() => contexte.refetch()}>Réessayer</Button>
            </div>
          )}
          {contexte.data && !financeur && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              Financeur à corriger : la fiche « Caisse des Dépôts et Consignations » est absente ou en plusieurs exemplaires dans les organisations. Aucun brouillon ne peut être créé tant qu'une seule fiche n'existe pas.
            </div>
          )}
          <label
            onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
            onDragLeave={() => setSurvol(false)}
            onDrop={(e) => { e.preventDefault(); setSurvol(false); if (e.dataTransfer.files.length) void ajouterFichiers(e.dataTransfer.files); }}
            className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-colors", survol ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50")}
          >
            <Upload className="h-6 w-6 text-muted-foreground" />
            <span className="font-medium">Déposez un ou plusieurs fichiers, ou touchez pour choisir</span>
            <span className="text-xs text-muted-foreground">.csv (séparateur point-virgule), .xlsx ou .xls</span>
            <input ref={champ} type="file" multiple accept=".csv,.txt,.xlsx,.xls" className="sr-only" aria-label="Fichiers de dossiers à facturer" onChange={(e) => e.target.files && void ajouterFichiers(e.target.files)} />
          </label>

          {fichiers.map((f) => {
            const manquants = champsObligatoiresManquants(f.association);
            return (
              <details key={f.nom} open={manquants.length > 0} className="rounded-md border">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 p-3 text-sm">
                  <span className="font-medium break-all">{f.nom}</span>
                  <Badge variant="outline">{f.tableau.length - 1} ligne(s)</Badge>
                  {manquants.length > 0
                    ? <Badge variant="destructive">Colonnes obligatoires à associer : {manquants.join(", ")}</Badge>
                    : <span className="text-muted-foreground">Colonnes reconnues — toucher pour corriger l'association</span>}
                  <Button type="button" size="sm" variant="ghost" className="ml-auto h-7" onClick={(e) => { e.preventDefault(); retirerFichier(f.nom); }} aria-label={`Retirer ${f.nom}`}><X className="h-4 w-4" /></Button>
                </summary>
                <div className="grid gap-3 border-t p-3 sm:grid-cols-2 lg:grid-cols-3">
                  {CHAMPS_DOSSIER.map((c) => (
                    <div key={c.champ} className="space-y-1">
                      <label className={cn("text-xs font-medium", c.obligatoire && f.association[c.champ] === null && "text-destructive")}>{c.libelle}{c.obligatoire ? " *" : ""}</label>
                      <Select value={f.association[c.champ] === null ? "aucune" : String(f.association[c.champ])} onValueChange={(v) => associer(f.nom, c.champ, v)}>
                        <SelectTrigger className="h-9" aria-label={`Colonne pour ${c.libelle}`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="aucune">— Aucune colonne —</SelectItem>
                          {f.tableau[0].map((e, i) => <SelectItem key={i} value={String(i)}>{String(e ?? "") || `Colonne ${i + 1}`}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </details>
            );
          })}
        </CardContent>
      </Card>

      {rapport && (
        <Card data-testid="recapitulatif-import">
          <CardHeader><CardTitle className="text-lg">Récapitulatif de l'import</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border p-3"><div className="text-2xl font-semibold">{rapport.crees.length}</div>Brouillons créés</div>
              <div className="rounded-md border p-3"><div className="text-2xl font-semibold">{rapport.doublons.length + rapport.doublonsApercu}</div>Doublons ignorés</div>
              <div className="rounded-md border p-3"><div className="text-2xl font-semibold">{rapport.aCorriger}</div>Lignes à corriger</div>
              <div className="rounded-md border p-3"><div className="text-2xl font-semibold">{rapport.nonFacturables + rapport.dejaFactures}</div>Lignes non facturables</div>
            </div>
            {rapport.doublons.length > 0 && <p>Ignorés à l'enregistrement (facture déjà présente) : {rapport.doublons.map((d) => `${d.numero_dossier} → ${d.facture}`).join(", ")}</p>}
            <p className="text-muted-foreground">Les brouillons sont listés ci-dessous et dans « Toutes les factures » (statut Brouillon). Ils restent modifiables jusqu'à votre validation.</p>
          </CardContent>
        </Card>
      )}

      {classees.length > 0 && (
        <Card>
          <CardHeader className="space-y-3">
            <CardTitle className="text-lg">Aperçu avant création</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={filtreCategorie === "toutes" ? "default" : "outline"} onClick={() => setFiltreCategorie("toutes")}>Tous ({classees.length})</Button>
              {(Object.keys(LIBELLES_CATEGORIE) as Categorie[]).map((cat) => (
                <Button key={cat} size="sm" variant={filtreCategorie === cat ? "default" : "outline"} onClick={() => setFiltreCategorie(cat)}>{LIBELLES_CATEGORIE[cat]} ({compte(cat)})</Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={filtreStatut} onValueChange={setFiltreStatut}>
                <SelectTrigger className="h-9 w-full sm:w-[260px]" aria-label="Filtrer par statut du dossier"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="tous">Tous les statuts de dossier</SelectItem>
                  {statuts.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" onClick={() => cocherAffichees(true)}>Cocher les dossiers prêts affichés</Button>
              <Button size="sm" variant="outline" onClick={() => cocherAffichees(false)}>Tout décocher</Button>
            </div>
            <p className="text-sm text-muted-foreground">Sont cochés par défaut les dossiers prêts au statut « Service fait validé ». Le montant proposé est le montant facturable de l'export, sans TVA (régime des factures existantes de ce financeur).</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {affichees.length === 0 && <p className="text-sm text-muted-foreground">Aucune ligne pour ce filtre.</p>}
            {affichees.map((c) => {
              const l = c.ligne;
              const cochable = c.categorie === "pret" || c.categorie === "doublon_probable";
              const facturable = (l.montantFacturable ?? 0) > 0 && !l.erreurs.length && c.categorie !== "doublon" && c.categorie !== "deja_facture";
              return (
                <div key={l.cle} data-testid="ligne-dossier" data-categorie={c.categorie} className="rounded-md border p-3">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start">
                    <div className="flex items-start gap-3 md:w-[34%]">
                      <Checkbox className="mt-1 shrink-0" checked={cochees.has(l.cle)} disabled={!cochable} onCheckedChange={(v) => basculer(c, v === true)} aria-label={`Facturer le dossier ${l.numeroDossier || `ligne ${l.rang}`}`} />
                      <div className="min-w-0 space-y-1 text-sm">
                        <div className="font-medium break-words">{l.prenom} {l.nom.toUpperCase()}</div>
                        <div className="text-muted-foreground break-all">Dossier n° {l.numeroDossier || "—"}</div>
                        <div className="break-words">{l.intitule || "Formation non précisée"}</div>
                        <div className="text-muted-foreground">Du {dateFr(l.dateDebut)} au {dateFr(l.dateFin)}</div>
                      </div>
                    </div>
                    <div className="space-y-1 text-sm md:w-[22%]">
                      <div>Statut : <strong>{l.statut || "—"}</strong></div>
                      <div>Facturable : <strong className="text-base">{euro(l.montantFacturable)}</strong></div>
                      <div className="text-muted-foreground">Formation {euro(l.montantFormation)} · Frais annexes {euro(l.montantFraisAnnexes)}</div>
                      <div className="text-muted-foreground">Déjà facturé : {euro(l.montantFacture)}</div>
                    </div>
                    <div className="min-w-0 flex-1 space-y-2 text-sm">
                      <Badge variant="outline" className={COULEUR[c.categorie]}>{LIBELLES_CATEGORIE[c.categorie]}</Badge>
                      {c.motifs.map((m) => <div key={m} className="flex items-start gap-1"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{m}</div>)}
                      {c.avertissements.map((m) => <div key={m} className="text-muted-foreground">{m}</div>)}
                      {c.categorie === "doublon_probable" && <div className="text-muted-foreground">Ignoré par défaut. Cochez la ligne seulement après vérification, si une seconde facture est réellement due.</div>}
                      {facturable && (
                        <>
                          <ChoixApprenant c={c} fiches={contexte.data?.fiches ?? []} onChoisir={(id) => corriger(l.cle, { apprenantId: id })} />
                          <div className="flex flex-wrap items-center gap-2">
                            <span>Formation facturée :</span>
                            <Select value={c.prestation ?? "aucune"} onValueChange={(v) => corriger(l.cle, { prestation: v === "aucune" ? undefined : v })}>
                              <SelectTrigger className="h-9 w-full sm:w-[260px]" aria-label={`Formation facturée pour le dossier ${l.numeroDossier}`}><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="aucune">— À préciser —</SelectItem>
                                {PRESTATIONS_FACTURE.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="sticky bottom-0 flex flex-col gap-2 border-t bg-background pt-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm">{aCreer.length} dossier(s) coché(s) — total {euro(aCreer.reduce((s, x) => s + x.montant, 0))}{financeur ? ` — facturés à ${financeur.nom?.trim()}` : ""}</span>
              <Button disabled={!aCreer.length || !financeur || contexte.isFetching} onClick={() => { operation.current = crypto.randomUUID(); setConfirmation(true); }}>
                Créer {aCreer.length} brouillon(s)
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="space-y-2">
          <CardTitle className="text-lg">Brouillons importés à vérifier ({brouillons.length})</CardTitle>
          <p className="text-sm text-muted-foreground">Vérifiez chaque brouillon, puis validez. Le numéro définitif n'est attribué qu'à la validation.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {brouillons.length === 0 && <p className="text-sm text-muted-foreground">Aucun brouillon importé en attente.</p>}
          {brouillons.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setSelection(selection.size === brouillons.length ? new Set() : new Set(brouillons.map((b) => b.id)))}>
                {selection.size === brouillons.length ? "Tout désélectionner" : "Tout sélectionner"}
              </Button>
              <Button size="sm" disabled={!selection.size || validation} onClick={() => setConfirmerValidation(true)}>
                <CheckCheck className="mr-2 h-4 w-4" /> Valider la sélection ({selection.size})
              </Button>
            </div>
          )}
          {listePrevus.length > 0 && (
            <div data-testid="numeros-prevus" className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
              <p className="font-medium">
                {listePrevus.length === 1
                  ? <>Numéro de facture prévu : {listePrevus[0]}</>
                  : <>Numéros de facture prévus : du {listePrevus[0]} au {listePrevus[listePrevus.length - 1]} ({listePrevus.length} factures)</>}
              </p>
              <p className="text-muted-foreground">
                Ils suivent la dernière facture enregistrée. {selection.size ? "Calculés pour les brouillons sélectionnés, dans l'ordre de la liste." : "Calculés si tous les brouillons sont validés dans l'ordre de la liste."} Ces numéros sont indicatifs : ils ne sont attribués qu'à la validation et peuvent se décaler si une autre facture est créée entre-temps.
              </p>
            </div>
          )}
          {prochainNumero.isError && <p className="text-sm text-destructive">Numéros prévus indisponibles (lecture impossible).</p>}
          {brouillons.map((b) => (
            <div key={b.id} data-testid="brouillon-importe" className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center">
              <div className="flex flex-1 items-start gap-3 min-w-0">
                <Checkbox className="mt-1 shrink-0" checked={selection.has(b.id)} onCheckedChange={(v) => setSelection((s) => { const n = new Set(s); if (v === true) n.add(b.id); else n.delete(b.id); return n; })} aria-label={`Sélectionner le brouillon du dossier ${b.numero_dossier_cpf}`} />
                <div className="min-w-0 text-sm">
                  <div className="font-medium break-words">{b.import_dossier?.stagiaire || "Apprenant"} — {euro(Number(b.montant_ttc))}</div>
                  <div className="text-muted-foreground break-all">Dossier n° {b.numero_dossier_cpf} · {b.type_prestation || "Formation à préciser"} · {b.client_nom?.trim()}</div>
                  {numerosPrevus[b.id] && <div data-testid="numero-prevu" className="font-medium text-primary">N° de facture prévu : {numerosPrevus[b.id]}</div>}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => onApercu(b.id)}><Eye className="mr-1 h-4 w-4" /> Vérifier</Button>
                <Button size="sm" variant="outline" onClick={() => onModifier(b.id)}><Pencil className="mr-1 h-4 w-4" /> Modifier</Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <AlertDialog open={confirmation} onOpenChange={(o) => { if (!creation) setConfirmation(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Créer {aCreer.length} brouillon(s) de facture ?</AlertDialogTitle>
            <AlertDialogDescription>
              Total {euro(aCreer.reduce((s, x) => s + x.montant, 0))}, facturé à {financeur?.nom?.trim()}. Les brouillons sont créés tous ensemble ou pas du tout. Aucune facture n'est validée, numérotée définitivement ni envoyée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={creation}>Annuler</AlertDialogCancel>
            <AlertDialogAction disabled={creation} onClick={(e) => { e.preventDefault(); void creerBrouillons(); }}>
              {creation && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Créer les brouillons
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmerValidation} onOpenChange={(o) => { if (!validation) setConfirmerValidation(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Valider {selection.size} facture(s) ?</AlertDialogTitle>
            <AlertDialogDescription>
              Chaque brouillon sélectionné reçoit son numéro définitif et devient une facture en attente de paiement. Cette validation ne peut pas être annulée : une facture validée ne redevient pas un brouillon.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={validation}>Annuler</AlertDialogCancel>
            <AlertDialogAction disabled={validation} onClick={(e) => { e.preventDefault(); void validerSelection(); }}>
              {validation && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Valider définitivement
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
