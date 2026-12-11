import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { Download, RefreshCw, Upload, ExternalLink, Maximize, Minimize } from "lucide-react";
import { CpfTableViewport } from "./CpfTableViewport";
import { toast } from "sonner";
import { SIRET_CRM, comparerCpf, exporterEcartsCpf, preparerArchiveCpf, type ArchiveCpf, type EcartCpf, type FactureControleCpf } from "@/lib/comptabilite/controleCpf";
import { suppressionsActives, type TraceCorbeilleFacture } from "@/lib/comptabilite/corbeilleFactures";
import { EcartsFacturationCpf } from "./EcartsFacturationCpf";
import { centimesCpf, detaillerFacturationCpf } from "@/lib/comptabilite/ecartsFacturationCpf";
import { perimetreClientCpf } from "@/lib/comptabilite/clientFactureCpf";
import { attacherElevesDossiersCpf, controlerToutesFacturesCpf, type DossierEleveCpf } from "@/lib/comptabilite/toutesFacturesCpf";
import { attribuerVersementsBancairesCpf } from "@/lib/comptabilite/versementsBancairesCpf";
import { ToutesFacturesCpf } from "./ToutesFacturesCpf";
import { construireAnnexesCpf, type JustificatifFactureAnnexe, type TransactionBancaireAnnexe } from "@/lib/comptabilite/toutesFacturesCpfAnnexes";

const euros = (v: number | null) => v === null ? "—" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(v);
function telecharger(contenu: string, nom: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = nom; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function ListeEcarts({ lignes }: { lignes: EcartCpf[] }) {
  if (!lignes.length) return <p className="py-4 text-sm text-muted-foreground">Aucun écart dans le périmètre contrôlé.</p>;
  return <CpfTableViewport><Table className="min-w-[2200px]">
    <TableHeader><TableRow><TableHead>Numéro de facture CRM</TableHead><TableHead>Numéro de facture CPF</TableHead><TableHead>Numéro dossier CPF</TableHead><TableHead>Destinataire</TableHead><TableHead>Nom/prénom apprenant</TableHead><TableHead>Émission</TableHead><TableHead>TTC facturé CRM</TableHead><TableHead>Règlement CPF</TableHead><TableHead>Statut / contrôle</TableHead><TableHead>Motif</TableHead><TableHead>CRM</TableHead></TableRow></TableHeader>
    <TableBody>{lignes.map((l, n) => <TableRow key={`${l.numero}-${l.dossier}-${n}`}>
      <TableCell className="whitespace-pre font-medium">{l.numeroCrm || "Non renseigné"}</TableCell>
      <TableCell className="whitespace-pre font-medium">{l.numeroCpf || "Non renseigné"}</TableCell>
      <TableCell className="whitespace-pre">{l.dossier || "Non renseigné"}</TableCell>
      <TableCell className="min-w-48 max-w-64 whitespace-pre-wrap break-words">{l.destinataire || "Non renseigné"}{!l.destinataire && <span className="block text-xs text-muted-foreground">Périmètre CPF : Caisse des Dépôts ; client non fourni par l’export.</span>}</TableCell>
      <TableCell className="min-w-40">{l.nomApprenant || l.prenomApprenant ? `${l.prenomApprenant} ${l.nomApprenant}`.trim() : l.identite}<span className="block text-xs text-muted-foreground">{l.apprenantCrmId ? "Fiche liée à la facture CRM ; dossier CPF à vérifier séparément." : "Aucun lien CRM identifié."}</span></TableCell>
      <TableCell className="whitespace-nowrap">{l.date || "—"}</TableCell>
      <TableCell className="whitespace-nowrap">{euros(l.montantFacture)}</TableCell><TableCell className="whitespace-nowrap">{euros(l.montantReglement)}<span className="block text-xs text-muted-foreground">{l.dateReglement || "Date non fournie"}</span></TableCell><TableCell>{l.statut || "—"}<span className="block text-xs text-muted-foreground">Contrôle : {l.controle || "—"}</span></TableCell>
      <TableCell className="min-w-56 text-sm">{l.motif}</TableCell><TableCell>
        {(l.apprenantCrmId || l.apprenantId) ? <Button variant="ghost" size="icon" title="Ouvrir la fiche CRM" asChild><a href={`/?section=crm&apprenant=${encodeURIComponent(l.apprenantCrmId || l.apprenantId || "")}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a></Button> : "—"}
        {l.factureId && <Button variant="ghost" size="icon" title="Ouvrir la facture CRM" asChild><a href={`/?section=comptabilite&onglet=factures&facture=${encodeURIComponent(l.factureId)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>}
      </TableCell>
    </TableRow>)}</TableBody>
  </Table></CpfTableViewport>;
}
export function ControleExportCpf({ open, onOpenChange, onArchivesChange }: { open: boolean; onOpenChange: (o: boolean) => void; onArchivesChange?: () => void }) {
  const [pleinEcran, setPleinEcran] = useState(false);
  const [annee, setAnnee] = useState(2026);
  const [siret, setSiret] = useState(SIRET_CRM);
  const [societe, setSociete] = useState("SERVICES PRO / FTRANSPORT");
  const [debut, setDebut] = useState("2026-01-01");
  const [fin, setFin] = useState("2026-11-30");
  const [file, setFile] = useState<File | null>(null);
  const [archives, setArchives] = useState<ArchiveCpf[]>([]);
  const [factures, setFactures] = useState<FactureControleCpf[]>([]);
  const [exclus, setExclus] = useState<Set<string>>(new Set());
  const [charge, setCharge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState("");
  const [confirmeSociete, setConfirmeSociete] = useState(false);
  const [revision, setRevision] = useState(0);
  const [erreurDetails, setErreurDetails] = useState("");
  const [transactions, setTransactions] = useState<TransactionBancaireAnnexe[] | null>(null);
  const [justificatifsFactures, setJustificatifsFactures] = useState<JustificatifFactureAnnexe[] | null>(null);
  const [dossiersEleves, setDossiersEleves] = useState<DossierEleveCpf[] | null>(null);
  useEffect(() => {
    if (!open) return;
    let actif = true;
    setCharge(true); setErreur(""); setErreurDetails("");
    (async () => {
      try {
        const exports: ArchiveCpf[] = [], fs: FactureControleCpf[] = [], traces: TraceCorbeilleFacture[] = [];
        for (let from = 0; ; from += 500) {
          const r = await supabase.from("cpf_exports").select("id,societe,siret,periode_debut,periode_fin,nom_fichier,csv_original,created_at").order("id").range(from, from + 499);
          if (r.error) throw r.error;
          exports.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 500) break;
        }
        for (let from = 0; ; from += 1000) {
          const r = await supabase.from("factures").select("id,numero,date_emission,montant_ttc,type_financement,statut,apprenant_id,client_nom,client_siret").order("id").range(from, from + 999);
          if (r.error) throw r.error;
          fs.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break;
        }
        for (let from = 0; ; from += 1000) {
          const r = await supabase.from("factures_supprimees").select("*").order("id").range(from, from + 999);
          if (r.error) throw r.error;
          traces.push(...(r.data ?? []) as TraceCorbeilleFacture[]); if ((r.data?.length ?? 0) < 1000) break;
        }
        const masquees = new Set(suppressionsActives(traces).map((t) => t.facture_id));
        // Sources complémentaires lues séparément : leur échec ne transforme pas les deux listes en absences.
        try {
          const personnes = new Map<string, { nom: string; prenom: string }>();
          const paiements = new Map<string, { montant: number; date: string; moyen: string | null }[]>();
          for (let from = 0; ; from += 1000) {
            const r = await supabase.from("apprenants").select("id,nom,prenom").order("id").range(from, from + 999);
            if (r.error) throw r.error;
            for (const p of r.data ?? []) personnes.set(p.id, { nom: p.nom, prenom: p.prenom });
            if ((r.data?.length ?? 0) < 1000) break;
          }
          for (let from = 0; ; from += 1000) {
            const r = await supabase.from("facture_paiements").select("id,facture_id,montant,date_paiement,moyen_paiement").order("id").range(from, from + 999);
            if (r.error) throw r.error;
            for (const p of r.data ?? []) paiements.set(p.facture_id, [...(paiements.get(p.facture_id) ?? []), { montant: p.montant, date: p.date_paiement, moyen: p.moyen_paiement }]);
            if ((r.data?.length ?? 0) < 1000) break;
          }
          for (const f of fs) {
            const p = f.apprenant_id ? personnes.get(f.apprenant_id) : undefined;
            if (p) { f.nom = p.nom; f.prenom = p.prenom; }
            const ps = paiements.get(f.id);
            f.montantRegle = ps?.length ? ps.reduce((s, p) => s + centimesCpf(Number(p.montant)), 0) / 100 : null;
            f.dateReglementCrm = ps?.length === 1 ? ps[0].date : null;
            f.paiementsCrm = ps ?? [];
          }
        } catch { if (actif) setErreurDetails("Identités et règlements CRM non vérifiés : lecture complémentaire incomplète. Aucun montant réglé CRM ni écart de règlements n’est supposé."); }
        // Rapprochement bancaire, lu séparément et en lecture seule : son échec n’invente aucune date de versement.
        // Tous les crédits sont nécessaires à la dernière annexe ; le filtre CPF reste appliqué par les libellés.
        // Registre numéro de dossier CPF → titulaire, lu séparément : son échec n'affiche simplement aucun nom.
        let registre: DossierEleveCpf[] | null = [];
        try {
          for (let from = 0; ; from += 1000) {
            const r = await supabase.from("cpf_dossiers_eleves").select("numero_dossier,nom,prenom").order("id").range(from, from + 999);
            if (r.error) throw r.error;
            registre.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break;
          }
        } catch { registre = null; }
        if (actif) setDossiersEleves(registre);
        let txs: TransactionBancaireAnnexe[] | null = [];
        try {
          for (let from = 0; ; from += 1000) {
            const r = await supabase.from("transactions_bancaires").select("id,libelle,montant,date_operation,banque,reference,justificatif_id").gt("montant", 0).order("id").range(from, from + 999);
            if (r.error) throw r.error;
            txs.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break;
          }
        } catch { txs = null; }
        // Le rattachement à une facture ne vient que du justificatif explicitement lié, jamais du libellé ou du montant.
        let justificatifs: JustificatifFactureAnnexe[] | null = [];
        try {
          for (let from = 0; ; from += 1000) {
            const r = await supabase.from("justificatifs").select("id,facture_id").order("id").range(from, from + 999);
            if (r.error) throw r.error;
            justificatifs.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break;
          }
        } catch { justificatifs = null; }
        if (actif) { setArchives(exports); setFactures(fs.filter((f) => !masquees.has(f.id))); setTransactions(txs); setJustificatifsFactures(justificatifs); }
      } catch { if (actif) setErreur("Lecture incomplète des archives ou des factures : aucun résultat d’absence n’est affiché. Réessayez."); }
      finally { if (actif) setCharge(false); }
    })();
    return () => { actif = false; };
  }, [open, revision]);
  const selection = archives.filter((a) => a.siret === siret && a.periode_debut.slice(0, 4) === String(annee));
  const calcul = useMemo(() => {
    if (!confirmeSociete || siret !== SIRET_CRM || charge || erreur) return { resultat: null, erreur: "" };
    try {
      // Les factures historiques n’ont pas de SIRET émetteur ni de référence CPF dédiée.
      // Le périmètre du centre n’est appliqué qu’après confirmation explicite du responsable.
      return { resultat: comparerCpf(factures.map((f) => ({ ...f, siretEmetteur: SIRET_CRM })), archives.filter((a) => !exclus.has(a.id)), annee, siret), erreur: "" };
    } catch (e) { return { resultat: null, erreur: e instanceof Error ? e.message : "Archive illisible" }; }
  }, [archives, factures, annee, siret, confirmeSociete, exclus, charge, erreur]);
  const importer = async () => {
    if (!file || busy) return;
    setBusy(true);
    try {
      if (!/^\d{14}$/.test(siret) || !societe.trim()) throw new Error("Renseignez la société et son SIRET de 14 chiffres.");
      if (file.size > 4194304) throw new Error("Le fichier dépasse 4 Mo.");
      const csv = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
      const lignes = preparerArchiveCpf(csv, debut, fin, annee);
      const { data, error } = await supabase.from("cpf_exports").insert({ societe: societe.trim(), siret, periode_debut: debut, periode_fin: fin, nom_fichier: file.name, csv_original: csv }).select("id").single();
      if (error) {
        if (error.code === "23505") { toast.info("Cet export est déjà conservé pour cette société et cette période."); setRevision((v) => v + 1); return; }
        throw error;
      }
      if (!data?.id) throw new Error("Archivage non confirmé : vérifiez les archives avant de réessayer.");
      const retour = await supabase.from("cpf_exports").select("id,csv_original,siret,periode_debut,periode_fin").eq("id", data.id).single();
      if (retour.error || retour.data?.csv_original !== csv || retour.data?.siret !== siret || retour.data?.periode_debut !== debut || retour.data?.periode_fin !== fin)
        throw new Error("Archivage possible mais relecture non confirmée : réessayez la lecture avant un nouvel import.");
      toast.success(`${lignes.length} lignes conservées (${lignes.filter((l) => l.type === "FACTURE").length} FACTURE / ${lignes.filter((l) => l.type === "AVANCE").length} AVANCE)`);
      onArchivesChange?.();
      setFile(null); setRevision((v) => v + 1);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Import refusé : aucune facture ni paiement modifié."); }
    finally { setBusy(false); }
  };
  const r = calcul.resultat;
  const details = useMemo(() => {
    if (!r) return null;
    return detaillerFacturationCpf(factures.map((f) => ({ ...f, siretEmetteur: SIRET_CRM })), archives.filter((a) => !exclus.has(a.id)), annee, siret);
  }, [r, factures, archives, exclus, annee, siret]);
  const toutes = useMemo(() => r ? controlerToutesFacturesCpf(factures.map((f) => ({ ...f, siretEmetteur: SIRET_CRM })), archives.filter((a) => !exclus.has(a.id)), annee, siret) : [], [r, factures, archives, exclus, annee, siret]);
  const toutesAvecVersements = useMemo(() => attacherElevesDossiersCpf(attribuerVersementsBancairesCpf(toutes, transactions), dossiersEleves), [toutes, transactions, dossiersEleves]);
  const annexes = useMemo(() => r ? construireAnnexesCpf(factures, r.crmAbsentes, r.periodes, transactions, justificatifsFactures) : null, [r, factures, transactions, justificatifsFactures]);
  const clientsIncertain = r ? factures.filter((f) => perimetreClientCpf(f) === "a_verifier" && r.periodes.some((p) => !!f.date_emission && f.date_emission >= p.debut && f.date_emission <= p.fin) && !["brouillon", "annulee"].includes(f.statut ?? "")) : [];
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className={`flex min-w-0 max-w-none flex-col overflow-hidden p-3 sm:p-5 ${pleinEcran ? "h-[100dvh] w-screen rounded-none sm:rounded-none" : "h-[95dvh] w-[98vw]"}`}>
    <DialogHeader className="relative min-w-0 shrink-0 pr-20 text-left"><DialogTitle>Rapprocher l’export CPF (CSV)</DialogTitle><DialogDescription>Contrôle des numéros de facture — facturation CRM et règlements CPF séparés.</DialogDescription><Button variant="outline" size="icon" className="absolute right-8 top-0" title={pleinEcran ? "Restaurer la fenêtre" : "Plein écran"} aria-label={pleinEcran ? "Restaurer la fenêtre" : "Plein écran"} onClick={() => setPleinEcran((v) => !v)}>{pleinEcran ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}</Button></DialogHeader>
    <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden pr-1" data-cpf-dialog-body>
    <section className="min-w-0 space-y-3 border-b pb-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div><Label htmlFor="cpf-annee">Année civile</Label><Input id="cpf-annee" type="number" min={2000} max={2100} value={annee} onChange={(e) => { const n = Number(e.target.value); setAnnee(n); setDebut(`${n}-01-01`); setFin(`${n}-12-31`); }} /></div>
        <div><Label htmlFor="cpf-societe">Société émettrice</Label><Input id="cpf-societe" value={societe} onChange={(e) => setSociete(e.target.value)} /></div>
        <div><Label htmlFor="cpf-siret">SIRET émetteur</Label><Input id="cpf-siret" inputMode="numeric" value={siret} maxLength={14} onChange={(e) => { setSiret(e.target.value.replace(/\s/g, "")); setConfirmeSociete(false); }} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="cpf-debut">Période export — début inclus</Label><Input id="cpf-debut" type="date" value={debut} onChange={(e) => setDebut(e.target.value)} /></div>
        <div><Label htmlFor="cpf-fin">Période export — fin incluse</Label><Input id="cpf-fin" type="date" value={fin} onChange={(e) => setFin(e.target.value)} /></div>
      </div>
      <Label htmlFor="cpf-fichier">Export CPF UTF-8, séparateur « ; » (4 Mo maximum)</Label>
      <Input id="cpf-fichier" className="min-w-0 max-w-full" type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <div className="flex flex-wrap gap-2"><Button onClick={importer} disabled={!file || busy || charge}><Upload className="mr-2 h-4 w-4" />{busy ? "Conservation…" : "Importer et conserver"}</Button><Button variant="outline" disabled={charge || busy} onClick={() => setRevision((v) => v + 1)}><RefreshCw className="mr-2 h-4 w-4" />Actualiser</Button></div>
    </section>
    <section className="min-w-0 space-y-2">
      <h3 className="break-words font-semibold">Exports conservés — {annee} · {siret}</h3>
      {charge && <p role="status">Lecture en cours…</p>}{erreur && <p role="alert" className="text-destructive">{erreur}</p>}
      {!charge && !erreur && !selection.length && <p className="text-sm text-muted-foreground">Aucun export conservé pour cette année et ce SIRET.</p>}
      {selection.map((a) => <div key={a.id} className="flex items-start gap-2 border-b py-2">
        <Checkbox className="shrink-0" id={`archive-${a.id}`} checked={!exclus.has(a.id)} onCheckedChange={(v) => setExclus((prev) => { const n = new Set(prev); if (v) n.delete(a.id); else n.add(a.id); return n; })} />
        <Label htmlFor={`archive-${a.id}`} className="min-w-0 flex-1 break-words">{a.nom_fichier} · {a.societe}<span className="block text-xs text-muted-foreground">{a.periode_debut} au {a.periode_fin} · conservé le {a.created_at?.slice(0, 10)}</span></Label>
        <Button variant="ghost" size="icon" title="Télécharger l’export original" onClick={() => telecharger(a.csv_original, a.nom_fichier)}><Download className="h-4 w-4" /></Button>
      </div>)}
      {siret === SIRET_CRM ? <div className="flex items-start gap-2 py-2"><Checkbox className="shrink-0" id="cpf-confirmation-societe" checked={confirmeSociete} onCheckedChange={(v) => setConfirmeSociete(v === true)} /><Label htmlFor="cpf-confirmation-societe" className="min-w-0 break-words text-sm leading-relaxed">Je confirme que les factures CRM à contrôler concernent SERVICES PRO / FTRANSPORT (SIRET {SIRET_CRM}) et que les périodes des exports sélectionnés couvrent les dates d’émission. Les factures historiques n’ont pas de SIRET émetteur individuel enregistré.</Label></div>
        : <p className="text-sm text-destructive">Exports conservables séparément ; aucune comparaison CRM pour ce SIRET sans preuve de son périmètre.</p>}
    </section>
    {calcul.erreur && <p role="alert" className="text-destructive">Archive invalide : {calcul.erreur}. Aucun résultat d’absence affiché.</p>}
    {r && r.periodes.length > 0 && <section className="min-w-0 space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm">Périodes couvertes : {[...new Set(r.periodes.map((p) => `${p.debut} → ${p.fin}`))].join(" ; ")}</p><Button variant="outline" onClick={() => telecharger(exporterEcartsCpf([
        { categorie: "CRM_ABSENTE_CPF", lignes: r.crmAbsentes }, { categorie: "CPF_ABSENTE_CRM", lignes: r.cpfAbsentes },
        { categorie: "AMBIGUITE_ECART", lignes: r.anomalies }, { categorie: "AVANCE", lignes: r.avances },
      ]), `ecarts-CPF-${siret}-${annee}.csv`)}><Download className="mr-2 h-4 w-4" />Exporter les écarts CSV</Button></div>
      <p className="text-sm text-muted-foreground">{r.nbLignes} lignes distinctes · {r.doublons} répétitions d’import écartées du calcul · {r.horsPeriode} factures CPF CRM hors période (non signalées manquantes).</p>
      <p className="text-sm text-muted-foreground">Client facturé : Caisse des Dépôts et Consignations, libellés enregistrés vérifiés, quel que soit le financement. Aucun identifiant client fiable enregistré ; aucun identifiant supposé.</p>
      {clientsIncertain.length > 0 && <details className="border-t pt-3"><summary className="cursor-pointer font-semibold text-destructive">Client facturé à vérifier — hors comparaison ({clientsIncertain.length})</summary><ul className="space-y-2 py-2">{clientsIncertain.map((f) => <li key={f.id} className="break-words text-sm">{f.numero} · {f.date_emission} · {f.client_nom || "Client absent"} · Financement : {f.type_financement || "Absent"} · À vérifier, non inclus<Button variant="ghost" size="icon" title="Ouvrir la facture CRM" asChild><a href={`/?section=comptabilite&onglet=factures&facture=${encodeURIComponent(f.id)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a></Button></li>)}</ul></details>}
      <Tabs defaultValue="crm" className="min-w-0"><TabsList className="grid h-auto w-full grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"><TabsTrigger value="crm" className="whitespace-normal">Factures CRM absentes du CPF ({r.crmAbsentes.length})</TabsTrigger><TabsTrigger value="cpf" className="whitespace-normal">Factures CPF absentes du CRM ({r.cpfAbsentes.length})</TabsTrigger><TabsTrigger value="ecarts" className="whitespace-normal">Écarts et erreurs de facturation CRM / CPF ({details?.details.length ?? 0})</TabsTrigger><TabsTrigger value="toutes" className="whitespace-normal">Contrôle de toutes les factures CPF ({toutes.length})</TabsTrigger></TabsList>
        <TabsContent value="crm"><p className="py-2 font-semibold">{r.crmAbsentes.length} factures · TTC facturé CRM : {euros(r.totalCrmAbsent)}</p><ListeEcarts lignes={r.crmAbsentes} /></TabsContent>
        <TabsContent value="cpf"><p className="py-2 font-semibold">{r.cpfAbsentes.length} lignes FACTURE · Règlements CPF : {euros(r.totalCpfAbsent)} (montant facturé non fourni par l’export)</p><ListeEcarts lignes={r.cpfAbsentes} /></TabsContent>
        <TabsContent value="ecarts">{details && <EcartsFacturationCpf resultat={details} erreur={erreurDetails} telecharger={telecharger} />}</TabsContent>
        <TabsContent value="toutes"><ToutesFacturesCpf lignes={toutesAvecVersements} erreur={erreurDetails} telecharger={telecharger} annexes={annexes} /></TabsContent>
      </Tabs>
      <details className="border-t pt-3"><summary className="cursor-pointer font-semibold">Ambiguïtés et écarts séparés ({r.anomalies.length})</summary><ListeEcarts lignes={r.anomalies} /></details>
      <details className="border-t pt-3"><summary className="cursor-pointer font-semibold">AVANCE — hors factures ({r.avances.length} · {euros(r.totalAvances)} réglés)</summary><ListeEcarts lignes={r.avances} /></details>
      <p className="text-sm text-muted-foreground">L’apprenant affiché provient de la fiche liée à la facture CRM, jamais du client facturé ou du montant. Sans lien fiable : « Non identifié ». La référence CPF dédiée reste nécessaire pour prouver la concordance du dossier, indépendamment de ce nom. Les numéros retrouvés sans dossier/identité vérifiables restent dans les écarts, pas dans les absences.</p>
    </section>}
    </div>
  </DialogContent></Dialog>;
}