import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, ExternalLink } from "lucide-react";
import { exporterDetailsFacturationCpf, type detaillerFacturationCpf } from "@/lib/comptabilite/ecartsFacturationCpf";
import { ecartFactureCrmReglementCpf, trierFacturesCpfParDateCrm } from "@/lib/comptabilite/toutesFacturesCpf";
import { CpfTableViewport } from "./CpfTableViewport";

const euro = (v: number | null) => v === null ? "Non disponible" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(v);
export function EcartsFacturationCpf({ resultat, erreur, telecharger }: {
  resultat: ReturnType<typeof detaillerFacturationCpf>; erreur: string; telecharger: (csv: string, nom: string) => void;
}) {
  return <div className="min-w-0 space-y-4 py-3">
    {erreur && <p role="alert" className="text-destructive">{erreur}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="font-semibold">{resultat.details.length} observations · {resultat.nonComparables} sans base comparable · À vérifier</p>
      <Button variant="outline" onClick={() => telecharger(exporterDetailsFacturationCpf(resultat.details), "ecarts-facturation-CRM-CPF.csv")}><Download className="mr-2 h-4 w-4" />Exporter le détail CSV</Button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">{resultat.totaux.map((t) => <div key={t.base} className="border-b pb-3 text-sm">
      <h4 className="font-semibold">{t.base === "FACTURATION" ? "Facturé CRM − facturé CPF" : "Réglé CRM − réglé CPF"} · {t.nombre} comparaisons</h4>
      {t.nombre ? <dl className="grid grid-cols-2 gap-1"><dt>Écarts positifs</dt><dd>{euro(t.positifs)}</dd><dt>Écarts négatifs</dt><dd>{euro(t.negatifs)}</dd><dt>Écart net</dt><dd>{euro(t.net)}</dd><dt>Écarts absolus</dt><dd>{euro(t.absolus)}</dd></dl> : <p className="text-muted-foreground">Non quantifié : aucune base comparable prouvée.</p>}
    </div>)}</div>
    {!resultat.details.length ? <p className="text-muted-foreground">Aucune observation dans la période couverte.</p> : <CpfTableViewport><Table className="min-w-[2600px]">
      <TableHeader><TableRow>{["Destinataire", "Nom/prénom apprenant", "Dossier CPF enregistré CRM", "Numéro dossier CPF export", "Numéro de facture CRM", "Numéro de facture CPF", "Date facture CRM", "Date d’émission CPF", "Statut règlement", "Réglé CRM", "Réglé CPF", "Écart (facturé CRM − réglé CPF)", "Motif / contrôle", "CRM"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{trierFacturesCpfParDateCrm(resultat.details).map((d, i) => <TableRow key={`${d.factureId}-${d.numeroCpf}-${i}`}>
        <TableCell className="min-w-48 max-w-64 whitespace-pre-wrap break-words">{d.destinataire || "Non renseigné"}{!d.destinataire && <span className="block text-xs text-muted-foreground">Périmètre CPF : Caisse des Dépôts ; client non fourni par l’export.</span>}</TableCell>
        <TableCell className="min-w-40">{d.nomApprenant || d.prenomApprenant ? `${d.prenomApprenant} ${d.nomApprenant}`.trim() : "Non identifié"}{d.apprenantCrmId && <span className="block text-xs text-muted-foreground">Fiche liée à la facture CRM ; dossier CPF à vérifier séparément.</span>}</TableCell>
        <TableCell className="whitespace-pre">{d.dossierCrm || "Non renseigné"}</TableCell>
        <TableCell className="whitespace-pre">{d.dossierCpf || "Non renseigné"}</TableCell>
        <TableCell className="whitespace-pre">{d.numeroCrm || "Non renseigné"}</TableCell>
        <TableCell className="whitespace-pre">{d.numeroCpf || "Non renseigné"}</TableCell>
        <TableCell className="whitespace-nowrap">{d.dateCrm || "Non renseigné"}</TableCell><TableCell className="whitespace-nowrap">{d.dateCpf || "—"}<span className="block text-xs text-muted-foreground">Réglé CRM : {d.dateReglementCrm || "Non disponible / multiple"}</span><span className="block text-xs text-muted-foreground">Réglé CPF : {d.dateReglementCpf || "—"}</span></TableCell>
        <TableCell>{d.statutReglement || "—"}{!/^FACTURE/i.test(d.type) && <span className="block text-xs text-muted-foreground">{d.type}</span>}</TableCell>
        {[d.reglementCrm, d.reglementCpf].map((v, n) => <TableCell key={n} className="whitespace-nowrap">{euro(v)}</TableCell>)}
        {(() => { const e = ecartFactureCrmReglementCpf(d); return e === null ? <TableCell className="whitespace-nowrap text-muted-foreground">Non calculable</TableCell> : <TableCell className="whitespace-nowrap font-bold text-destructive">{e > 0 ? "+" : e < 0 ? "−" : ""}{euro(Math.abs(e))}</TableCell>; })()}
        <TableCell className="min-w-80"><ul className="list-disc space-y-1 pl-4">{d.motifs.map((m) => <li key={m}>{m}</li>)}</ul><span className="mt-2 block font-semibold">{d.statut}</span></TableCell>
        <TableCell>{(d.apprenantCrmId || d.apprenantId) && <Button variant="ghost" size="icon" title="Ouvrir la fiche CRM" asChild><a href={`/?section=crm&apprenant=${encodeURIComponent(d.apprenantCrmId || d.apprenantId || "")}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>}
          {d.factureId && <Button variant="ghost" size="icon" title="Ouvrir la facture CRM" asChild><a href={`/?section=comptabilite&onglet=factures&facture=${encodeURIComponent(d.factureId)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>}</TableCell>
      </TableRow>)}</TableBody>
    </Table></CpfTableViewport>}
  </div>;
}