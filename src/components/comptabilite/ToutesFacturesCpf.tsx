import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, ExternalLink, FileDown } from "lucide-react";
import { CONSTATS_CPF, exporterToutesFacturesCpf, ecartFactureCrmReglementCpf, filtrerToutesFacturesCpf, trierFacturesCpfParDateCrm, nomApprenantAffiche, MENTION_FICHE_FACTURE, PAS_DE_FACTURE_CRM, type FactureCpfControlee } from "@/lib/comptabilite/toutesFacturesCpf";
import { texteDateBanque, texteVersementBancaire } from "@/lib/comptabilite/versementsBancairesCpf";
import { telechargerToutesFacturesCpfPdf } from "@/lib/comptabilite/toutesFacturesCpfPdf";
import { toast } from "sonner";
import { CpfTableViewport } from "./CpfTableViewport";

const euro = (v: number | null) => v === null ? "Non disponible" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(v);
const moisFrancais = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function DateAvecMois({ texte }: { texte: string }) {
  return <>{texte.split("\n").map((ligne, index) => {
    const mois = [...ligne.matchAll(/\b(?:\d{4}-(\d{2})-\d{2}|\d{2}\/(\d{2})\/\d{4})\b/g)]
      .map((date) => moisFrancais[Number(date[1] ?? date[2]) - 1])
      .filter(Boolean);
    return <span className="block" key={index}>{ligne}{mois.length > 0 && <span className="block text-xs text-muted-foreground">{[...new Set(mois)].join(" / ")}</span>}</span>;
  })}</>;
}
function EcartCell({ valeur }: { valeur: number | null }) {
  if (valeur === null) return <TableCell className="whitespace-nowrap text-muted-foreground">Non calculable</TableCell>;
  return <TableCell className="whitespace-nowrap font-bold text-destructive">{valeur > 0 ? "+" : valeur < 0 ? "−" : ""}{euro(Math.abs(valeur))}</TableCell>;
}
export function ToutesFacturesCpf({ lignes, erreur, telecharger }: { lignes: FactureCpfControlee[]; erreur: string; telecharger: (csv: string, nom: string) => void }) {
  const [constat, setConstat] = useState("tous"), [statut, setStatut] = useState("tous");
  const [debut, setDebut] = useState(""), [fin, setFin] = useState("");
  const periodeInvalide = !!debut && !!fin && debut > fin;
  const visibles = useMemo(() => periodeInvalide ? [] : trierFacturesCpfParDateCrm(filtrerToutesFacturesCpf(lignes, { constat: constat === "tous" ? "" : constat, statut: statut === "tous" ? "" : statut, debut, fin })), [lignes, constat, statut, debut, fin, periodeInvalide]);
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
    <p className="text-sm text-muted-foreground">FACTURE uniquement ; avances et avoirs séparés sous les onglets. Classement par date de facture CRM. Écart = montant facturé CRM − règlement CPF, affiché à titre indicatif. Un numéro retrouvé ne suffit pas à conclure « Conforme ». Date de versement : lue dans le rapprochement bancaire, uniquement si le libellé du virement porte le même numéro de dossier et le même numéro de facture, ou à défaut le seul numéro de dossier quand il ne concerne qu’une facture, un seul virement, au même montant que le règlement CPF et dans les 30 jours.</p>
    {!visibles.length ? <p className="py-3 text-muted-foreground">Aucune facture dans le périmètre et les filtres sélectionnés.</p> : <CpfTableViewport><Table className="min-w-[2600px]">
      <TableHeader><TableRow>{["Destinataire", "Nom/prénom apprenant", "Numéro dossier CPF", "Numéro original facture CPF", "Numéro original facture CRM", "Date facture CRM", "Montant facturé CRM", "Montant règlement CPF", "Écart (facturé CRM − réglé CPF)", "Montant réglé CRM", "Dates de règlement CPF / CRM", "Constat / motifs", "Facture CRM"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{visibles.map((l) => <TableRow key={l.cle}>
        <TableCell className="min-w-48 whitespace-pre-wrap">{l.destinataire || "Non renseigné"}{!l.destinataire && <span className="block text-xs text-muted-foreground">Périmètre Caisse des Dépôts ; destinataire absent de l’export.</span>}</TableCell>
        <TableCell>{(() => { const n = nomApprenantAffiche(l); return <>{n.texte}{n.source === "fiche" && <span className="block text-xs text-muted-foreground">{MENTION_FICHE_FACTURE}</span>}</>; })()}</TableCell>
        <TableCell className="whitespace-pre">CPF : {l.dossierCpf}<span className="block">CRM : {l.dossierCrm || "Non renseigné"}</span></TableCell>
        <TableCell className="whitespace-pre font-medium">{l.numeroCpf}</TableCell><TableCell className={`whitespace-pre font-medium ${l.numeroCrm ? "" : "font-bold text-red-600"}`}>{l.numeroCrm || PAS_DE_FACTURE_CRM}</TableCell>
        <TableCell className={`whitespace-nowrap ${l.numeroCrm ? "" : "font-bold text-red-600"}`}><DateAvecMois texte={l.dateCrm || (l.numeroCrm ? "Non renseigné" : PAS_DE_FACTURE_CRM)} /></TableCell>
        <TableCell className="whitespace-nowrap">{euro(l.factureCrm)}</TableCell>
        <TableCell className="whitespace-nowrap">{euro(l.reglementCpf)}<span className={`block whitespace-pre-line text-xs ${l.versementsBanque?.length ? "font-semibold" : "text-muted-foreground"}`}><DateAvecMois texte={texteVersementBancaire(l.versementsBanque ?? null, l.reglementCpf)} /></span></TableCell><EcartCell valeur={ecartFactureCrmReglementCpf(l)} /><TableCell className="whitespace-nowrap">{euro(l.reglementCrm)}</TableCell>
        <TableCell><DateAvecMois texte={`CPF : ${l.dateReglementCpf || "Non disponible"}`} /><DateAvecMois texte={`CRM : ${l.dateReglementCrm || "Non disponible / multiple"}`} /><span className={`block ${l.versementsBanque?.length ? "font-semibold" : "text-muted-foreground"}`}><DateAvecMois texte={texteDateBanque(l.versementsBanque ?? null)} /></span></TableCell>
        <TableCell className="min-w-64"><strong>{l.constat}</strong><ul className="mt-2 list-disc space-y-1 pl-4 text-sm">{l.motifs.map((m) => <li key={m}>{m}</li>)}</ul></TableCell>
        <TableCell>{l.factureId ? <Button variant="link" className="h-auto whitespace-normal p-0 text-left" asChild><a href={`/?section=comptabilite&onglet=factures&facture=${encodeURIComponent(l.factureId)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1 h-4 w-4 shrink-0" />Ouvrir la facture CRM</a></Button> : "Non renseigné"}</TableCell>
      </TableRow>)}</TableBody>
    </Table></CpfTableViewport>}
  </div>;
}