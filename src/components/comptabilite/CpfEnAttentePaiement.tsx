import { AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import type { AvanceCpf, FactureCpfAttente, SyntheseCpfAttente, Total } from "@/lib/comptabilite/cpfEnAttentePaiement";

const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const jour = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const STATUT_CRM: Record<string, string> = { en_attente: "en attente", payee: "payée" };
const resume = (t: Total, mot = "facture") => `${t.nb} ${mot}${t.nb > 1 ? "s" : ""} — ${euros(t.montant)}`;

function TableFactures({ titre, lignes, total, vide }: { titre: string; lignes: FactureCpfAttente[]; total: Total; vide: string }) {
  return (
    <div className="space-y-2">
      <h4 className="font-semibold">{titre} <span className="font-normal text-muted-foreground">({resume(total)})</span></h4>
      {lignes.length === 0 ? <p className="text-sm text-muted-foreground">{vide}</p> : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>N°</TableHead><TableHead>Émise le</TableHead><TableHead>Apprenant</TableHead>
                <TableHead className="text-right">Montant TTC</TableHead><TableHead>Statut</TableHead><TableHead>Paiement prévu</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lignes.map(l => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium whitespace-nowrap">{l.numero}</TableCell>
                  <TableCell className="whitespace-nowrap">{jour(l.dateEmission)}</TableCell>
                  <TableCell>{l.apprenant}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{euros(l.montant)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="font-normal">{l.statut}</Badge>
                    {l.statutCrm && <div className="text-xs text-muted-foreground mt-1">CRM : {STATUT_CRM[l.statutCrm] ?? l.statutCrm}</div>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {l.datePrevue ? jour(l.datePrevue) : <span className="text-muted-foreground">non connue</span>}
                    {l.echeance && <div className="text-xs text-muted-foreground">échéance de la facture : {jour(l.echeance)}</div>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={3} className="font-semibold">Total</TableCell>
                <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">{euros(total.montant)}</TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      )}
    </div>
  );
}

function TableAvances({ titre, lignes, total, vide }: { titre: string; lignes: AvanceCpf[]; total: Total; vide: string }) {
  return (
    <div className="space-y-2">
      <h4 className="font-semibold">{titre} <span className="font-normal text-muted-foreground">({resume(total, "avance")})</span></h4>
      {lignes.length === 0 ? <p className="text-sm text-muted-foreground">{vide}</p> : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dossier CPF</TableHead><TableHead>N° d'avance</TableHead><TableHead>Émise le</TableHead><TableHead>Titulaire du dossier</TableHead>
                <TableHead className="text-right">Montant</TableHead><TableHead>Statut</TableHead><TableHead>Paiement prévu</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lignes.map(l => (
                <TableRow key={`${l.dossier}|${l.numero}|${l.dateEmission}`}>
                  <TableCell className="whitespace-nowrap">{l.dossier}</TableCell>
                  <TableCell className="font-medium whitespace-nowrap">{l.numero}</TableCell>
                  <TableCell className="whitespace-nowrap">{jour(l.dateEmission)}</TableCell>
                  <TableCell>{l.eleve}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{euros(l.montant)}</TableCell>
                  <TableCell><Badge variant="secondary" className="font-normal">{l.statut}</Badge></TableCell>
                  <TableCell className="whitespace-nowrap">{l.datePrevue ? jour(l.datePrevue) : <span className="text-muted-foreground">non connue</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export default function CpfEnAttentePaiement({ s }: { s: SyntheseCpfAttente }) {
  const t = s.totaux;
  return (
    <Card data-testid="cpf-en-attente">
      <CardHeader>
        <CardTitle className="text-lg">CPF en attente de paiement</CardTitle>
        <CardDescription>
          Factures CPF actives (hors brouillons et corbeille) pas encore payées par la Caisse des Dépôts, d'après les relevés importés.
          {s.derniereEmissionReleve
            ? <> Dernière facture présente dans les relevés : émise le <strong className="text-foreground">{jour(s.derniereEmissionReleve)}</strong>{s.dernierImport ? <> (dernier relevé importé le {jour(s.dernierImport.slice(0, 10))})</> : null}. Les factures émises après cette date et absentes de tous les relevés sont « pas encore dans le relevé ».</>
            : <> Aucun relevé de la Caisse des Dépôts importé : la liste ne peut pas être établie.</>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {s.rejeteesActives.length > 0 && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm space-y-1" data-testid="alerte-rejetees">
            <p className="font-semibold flex items-center gap-2 text-destructive"><AlertTriangle className="h-4 w-4" /> {s.rejeteesActives.length} facture{s.rejeteesActives.length > 1 ? "s" : ""} « Rejeté » dans le relevé, encore active{s.rejeteesActives.length > 1 ? "s" : ""} dans le CRM</p>
            <ul className="list-disc pl-5">
              {s.rejeteesActives.map(l => <li key={l.id}>{l.numero} — {jour(l.dateEmission)} — {l.apprenant} — {euros(l.montant)}</li>)}
            </ul>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {([
            ["En attente au relevé", t.enAttenteReleve, "facture"], ["Pas encore dans le relevé", t.pasEncoreReleve, "facture"],
            ["Avances en attente", t.avancesEnAttente, "avance"], ["Avances rejetées", t.avancesRejetees, "avance"],
          ] as const).map(([titre, tot, mot]) => (
            <div key={titre} className="rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">{titre}</p>
              <p className="text-xl font-bold tabular-nums">{euros(tot.montant)}</p>
              <p className="text-xs text-muted-foreground">{tot.nb} {mot}{tot.nb > 1 ? "s" : ""}</p>
            </div>
          ))}
          <div className="rounded-lg border-2 border-primary/40 p-3" data-testid="total-general-attente">
            <p className="text-sm text-muted-foreground">Total général en attente</p>
            <p className="text-xl font-bold tabular-nums">{euros(t.general.montant)}</p>
            <p className="text-xs text-muted-foreground">{t.general.nb} ligne{t.general.nb > 1 ? "s" : ""} — avances rejetées non comprises</p>
          </div>
        </div>
        {s.enAttenteSansFactureActive.nb > 0 && (
          <p className="text-sm text-muted-foreground">
            À part : {s.enAttenteSansFactureActive.nb} ligne{s.enAttenteSansFactureActive.nb > 1 ? "s" : ""} « En attente » du relevé ({euros(s.enAttenteSansFactureActive.montant)}) sans facture CPF active au même numéro dans le CRM — non comptée{s.enAttenteSansFactureActive.nb > 1 ? "s" : ""} ci-dessus.
          </p>
        )}
        <TableFactures titre="Factures « En attente » dans le relevé de la Caisse des Dépôts" lignes={s.enAttenteReleve} total={t.enAttenteReleve} vide="Aucune facture « En attente » dans le dernier relevé." />
        <TableFactures titre="Factures pas encore dans le relevé" lignes={s.pasEncoreReleve} total={t.pasEncoreReleve} vide="Aucune facture émise après la dernière date couverte par les relevés." />
        <TableAvances titre="Avances (acomptes) en attente" lignes={s.avancesEnAttente} total={t.avancesEnAttente} vide="Aucune avance en attente dans le relevé." />
        <TableAvances titre="Avances (acomptes) rejetées" lignes={s.avancesRejetees} total={t.avancesRejetees} vide="Aucune avance rejetée dans le relevé." />
      </CardContent>
    </Card>
  );
}
