import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, ExternalLink, FileDown } from "lucide-react";
import { CONSTATS_CPF, exporterToutesFacturesCpf, filtrerToutesFacturesCpf, type FactureCpfControlee } from "@/lib/comptabilite/toutesFacturesCpf";
import { telechargerToutesFacturesCpfPdf } from "@/lib/comptabilite/toutesFacturesCpfPdf";
import { toast } from "sonner";
import { CpfTableViewport } from "./CpfTableViewport";

const euro = (v: number | null) => v === null ? "Non disponible" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(v);
export function ToutesFacturesCpf({ lignes, erreur, telecharger }: { lignes: FactureCpfControlee[]; erreur: string; telecharger: (csv: string, nom: string) => void }) {
  const [constat, setConstat] = useState("tous"), [statut, setStatut] = useState("tous");
  const [debut, setDebut] = useState(""), [fin, setFin] = useState("");
  const periodeInvalide = !!debut && !!fin && debut > fin;
  const visibles = useMemo(() => periodeInvalide ? [] : filtrerToutesFacturesCpf(lignes, { constat: constat === "tous" ? "" : constat, statut: statut === "tous" ? "" : statut, debut, fin }), [lignes, constat, statut, debut, fin, periodeInvalide]);
  const statuts = [...new Set(lignes.flatMap((l) => l.statutsReglement))].filter(Boolean).sort();
  const exporterPdf = () => {
    try {
      telechargerToutesFacturesCpfPdf(visibles, {
        constat: constat === "tous" ? "" : constat,
        statut: statut === "tous" ? "" : statut,
        debut,
        fin,
      });
    } catch {
      toast.error("Le PDF n’a pas pu être créé. Aucune facture ni aucun paiement n’a été modifié.");
    }
  };
  return <div className="min-w-0 space-y-4 py-3">
    {erreur && <p role="alert" className="text-destructive">{erreur}</p>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div><Label htmlFor="toutes-cpf-constat">Constat</Label><Select value={constat} onValueChange={setConstat}><SelectTrigger id="toutes-cpf-constat"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="tous">Tous les constats</SelectItem>{CONSTATS_CPF.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
      <div><Label htmlFor="toutes-cpf-statut">Statut règlement CPF</Label><Select value={statut} onValueChange={setStatut}><SelectTrigger id="toutes-cpf-statut"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="tous">Tous les statuts</SelectItem>{statuts.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
      <div><Label htmlFor="toutes-cpf-debut">Émission CPF — du</Label><Input id="toutes-cpf-debut" type="date" value={debut} onChange={(e) => setDebut(e.target.value)} /></div>
      <div><Label htmlFor="toutes-cpf-fin">Émission CPF — au</Label><Input id="toutes-cpf-fin" type="date" value={fin} onChange={(e) => setFin(e.target.value)} /></div>
    </div>
    {periodeInvalide && <p role="alert" className="text-destructive">La fin de période doit être postérieure ou égale au début.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{visibles.length} / {lignes.length} factures CPF distinctes</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={periodeInvalide} onClick={() => telecharger(exporterToutesFacturesCpf(visibles), "controle-toutes-factures-CPF.csv")}><Download className="mr-2 h-4 w-4" />Exporter toutes les factures affichées CSV</Button><Button variant="outline" disabled={periodeInvalide || !visibles.length} onClick={exporterPdf}><FileDown className="mr-2 h-4 w-4" />Télécharger les factures affichées en PDF</Button></div></div>
    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">{CONSTATS_CPF.map((c) => <p key={c}>{c} : <strong>{visibles.filter((l) => l.constat === c).length}</strong></p>)}</div>
    <p className="text-sm text-muted-foreground">FACTURE uniquement ; avances et avoirs séparés sous les onglets. Montants facturés et règlements restent distincts. Un numéro retrouvé ne suffit pas à conclure « Conforme ».</p>
    {!visibles.length ? <p className="py-3 text-muted-foreground">Aucune facture dans le périmètre et les filtres sélectionnés.</p> : <CpfTableViewport><Table className="min-w-[3000px]">
      <TableHeader><TableRow>{["Destinataire", "Nom/prénom apprenant", "Numéro dossier CPF", "Numéro original facture CPF", "Numéro original facture CRM", "Dates d’émission CPF / CRM", "Type / statut règlement", "Montant règlement CPF", "Montant facturé CRM", "Montant facturé CPF", "Montant réglé CRM", "Dates de règlement CPF / CRM", "Écart comparable CRM − CPF", "Constat / motifs", "Facture CRM"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{visibles.map((l) => <TableRow key={l.cle}>
        <TableCell className="min-w-48 whitespace-pre-wrap">{l.destinataire || "Non renseigné"}{!l.destinataire && <span className="block text-xs text-muted-foreground">Périmètre Caisse des Dépôts ; destinataire absent de l’export.</span>}</TableCell>
        <TableCell>{l.nom || l.prenom ? `${l.prenom} ${l.nom}`.trim() : "Non identifié"}</TableCell>
        <TableCell className="whitespace-pre">CPF : {l.dossierCpf}<span className="block">CRM : {l.dossierCrm || "Non renseigné"}</span></TableCell>
        <TableCell className="whitespace-pre font-medium">{l.numeroCpf}</TableCell><TableCell className="whitespace-pre font-medium">{l.numeroCrm || "Non renseigné"}</TableCell>
        <TableCell>CPF : {l.dateCpf}<span className="block">CRM : {l.dateCrm || "Non renseigné"}</span></TableCell>
        <TableCell>FACTURE<span className="block">{l.statutReglement || "Non renseigné"}</span><span className="block text-xs text-muted-foreground">En contrôle : {l.controle || "Non renseigné"}</span></TableCell>
        {[l.reglementCpf, l.factureCrm, l.factureCpf, l.reglementCrm].map((v, i) => <TableCell key={i} className="whitespace-nowrap">{euro(v)}</TableCell>)}
        <TableCell>CPF : {l.dateReglementCpf || "Non disponible"}<span className="block">CRM : {l.dateReglementCrm || "Non disponible / multiple"}</span></TableCell>
        <TableCell>{l.comparaisons.length ? l.comparaisons.map((c) => <p key={c.base}>{c.base === "FACTURATION" ? "Facturation" : "Règlements"} : {c.signe > 0 ? "+" : ""}{euro(c.signe)}<span className="block">Absolu : {euro(c.absolu)}</span></p>) : "Non comparable"}</TableCell>
        <TableCell className="min-w-64"><strong>{l.constat}</strong><ul className="mt-2 list-disc space-y-1 pl-4 text-sm">{l.motifs.map((m) => <li key={m}>{m}</li>)}</ul></TableCell>
        <TableCell>{l.factureId ? <Button variant="link" className="h-auto whitespace-normal p-0 text-left" asChild><a href={`/?section=comptabilite&onglet=factures&facture=${encodeURIComponent(l.factureId)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1 h-4 w-4 shrink-0" />Ouvrir la facture CRM</a></Button> : "Non renseigné"}</TableCell>
      </TableRow>)}</TableBody>
    </Table></CpfTableViewport>}
  </div>;
}