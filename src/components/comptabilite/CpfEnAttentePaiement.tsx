import { AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AideMontants, MontantCliquable, type OuvrirDetail } from "./PanneauComposition";
import { compositionAttente, compositionVersements } from "@/lib/comptabilite/compositionMontants";
import { prochainsVersementsCpf, type AvanceCpf, type FactureCpfAttente, type SyntheseCpfAttente, type Total } from "@/lib/comptabilite/cpfEnAttentePaiement";

const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const jour = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const STATUT_CRM: Record<string, string> = { en_attente: "en attente", payee: "payée" };
const resume = (t: Total, mot = "facture") => `${t.nb} ${mot}${t.nb > 1 ? "s" : ""} — ${euros(t.montant)}`;

function TableFactures({ titre, lignes, total, vide, onDetail }: { titre: string; lignes: FactureCpfAttente[]; total: Total; vide: string; onDetail?: OuvrirDetail }) {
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
                <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">
                  <MontantCliquable montant={total.montant} titre={titre} onClick={onDetail && (() => onDetail(() => compositionAttente(titre, lignes), total.montant))} />
                </TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableFooter>
          </Table>
          <AideMontants />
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

export default function CpfEnAttentePaiement({ s, onDetail }: { s: SyntheseCpfAttente; onDetail?: OuvrirDetail }) {
  const t = s.totaux;
  const prochains = prochainsVersementsCpf(s);
  const futurs = prochains.groupes.flatMap(g => g.versements.map(v => ({ ...v, date: g.date })));
  const dans30Jours = futurs.filter(v => v.date <= prochains.fin30Jours);
  const detailVersements = (titre: string, versements: typeof futurs, montant: number) =>
    onDetail && (() => onDetail(() => compositionVersements(titre, versements, s), montant));
  const detailAttente = (titre: string, factures: FactureCpfAttente[], avances: AvanceCpf[], montant: number) =>
    onDetail && (() => onDetail(() => compositionAttente(titre, factures, avances), montant));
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
        <section className="rounded-xl border bg-muted/20 p-4 space-y-4" aria-labelledby="titre-prochains-versements" data-testid="prochains-versements-cpf">
          <div>
            <h3 id="titre-prochains-versements" className="text-base font-semibold">Prochains versements CPF</h3>
            <p className="text-sm text-muted-foreground">
              À partir du {jour(prochains.aujourdhui)}, par ordre chronologique. Dates annoncées par la CDC, ou estimées à émission + 30 jours pour les factures absentes du relevé.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border bg-background p-3" data-testid="total-30-jours">
              <p className="text-sm text-muted-foreground">Total des 30 prochains jours</p>
              <p className="text-xl font-bold tabular-nums">
                <MontantCliquable montant={prochains.total30Jours.montant} titre="Prochains versements CPF — 30 prochains jours" onClick={detailVersements("Prochains versements CPF — 30 prochains jours", dans30Jours, prochains.total30Jours.montant)} />
              </p>
              <p className="text-xs text-muted-foreground">
                {prochains.total30Jours.nb} ligne{prochains.total30Jours.nb > 1 ? "s" : ""} — du {jour(prochains.aujourdhui)} au {jour(prochains.fin30Jours)} inclus
              </p>
            </div>
            <div className="rounded-lg border bg-background p-3" data-testid="total-general-versements">
              <p className="text-sm text-muted-foreground">Total général des versements à venir</p>
              <p className="text-xl font-bold tabular-nums">
                <MontantCliquable montant={prochains.totalGeneral.montant} titre="Prochains versements CPF — total général" onClick={detailVersements("Prochains versements CPF — total général", futurs, prochains.totalGeneral.montant)} />
              </p>
              <p className="text-xs text-muted-foreground">{prochains.totalGeneral.nb} ligne{prochains.totalGeneral.nb > 1 ? "s" : ""} datée{prochains.totalGeneral.nb > 1 ? "s" : ""}</p>
            </div>
          </div>
          {(prochains.sansDate.nb > 0 || prochains.datesPassees.nb > 0) && (
            <div className="text-xs text-muted-foreground space-y-1">
              {prochains.sansDate.nb > 0 && <p>{prochains.sansDate.nb} ligne{prochains.sansDate.nb > 1 ? "s" : ""} en attente sans date exploitable ({euros(prochains.sansDate.montant)}) : non planifiée{prochains.sansDate.nb > 1 ? "s" : ""}.</p>}
              {prochains.datesPassees.nb > 0 && <p>{prochains.datesPassees.nb} ligne{prochains.datesPassees.nb > 1 ? "s" : ""} avec une date antérieure à aujourd'hui ({euros(prochains.datesPassees.montant)}) : non affichée{prochains.datesPassees.nb > 1 ? "s" : ""} comme prochain{prochains.datesPassees.nb > 1 ? "s" : ""} versement{prochains.datesPassees.nb > 1 ? "s" : ""}.</p>}
            </div>
          )}
          {prochains.groupes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun versement daté à partir d'aujourd'hui.</p>
          ) : (
            <div className="space-y-3">
              {prochains.groupes.map(g => (
                <div key={g.date} className="rounded-lg border bg-background p-3 space-y-3" data-testid={`versements-${g.date}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2 sm:gap-4 sm:items-center">
                    <time dateTime={g.date} className="font-semibold">{jour(g.date)}</time>
                    <p className="text-sm text-muted-foreground">
                      {g.nbFactures} facture{g.nbFactures > 1 ? "s" : ""} · {g.nbAvances} avance{g.nbAvances > 1 ? "s" : ""}
                    </p>
                    <p className="font-semibold tabular-nums sm:text-right">
                      <MontantCliquable montant={g.montant} titre={`Versement CPF du ${jour(g.date)}`} onClick={detailVersements(`Versement CPF du ${jour(g.date)}`, g.versements, g.montant)} />
                    </p>
                  </div>
                  <details>
                    <summary className="cursor-pointer text-sm font-medium">Détail (n° + apprenant)</summary>
                    <ul className="mt-3 divide-y rounded-md border">
                      {g.versements.map((v, index) => (
                        <li key={`${v.cle}-${index}`} className="p-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                          <div className="min-w-0 flex-1">
                            <span className="font-medium">{v.numero}</span>
                            <span className="text-muted-foreground"> — {v.apprenant}</span>
                            <span className="block text-xs text-muted-foreground">{v.nature === "facture" ? "Facture" : "Avance"}</span>
                          </div>
                          <Badge variant={v.source === "annoncee_cdc" ? "secondary" : "outline"} className="w-fit font-normal">
                            {v.source === "annoncee_cdc" ? "annoncée par la CDC" : "estimation"}
                          </Badge>
                          <span className="tabular-nums whitespace-nowrap sm:text-right">{euros(v.montant)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              ))}
            </div>
          )}
          <AideMontants />
        </section>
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
            ["En attente au relevé", t.enAttenteReleve, "facture", s.enAttenteReleve, []], ["Pas encore dans le relevé", t.pasEncoreReleve, "facture", s.pasEncoreReleve, []],
            ["Avances en attente", t.avancesEnAttente, "avance", [], s.avancesEnAttente], ["Avances rejetées", t.avancesRejetees, "avance", [], s.avancesRejetees],
          ] as [string, Total, string, FactureCpfAttente[], AvanceCpf[]][]).map(([titre, tot, mot, factures, avances]) => (
            <div key={titre} className="rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">{titre}</p>
              <p className="text-xl font-bold tabular-nums">
                <MontantCliquable montant={tot.montant} titre={`CPF en attente — ${titre}`} onClick={detailAttente(`CPF en attente — ${titre}`, factures, avances, tot.montant)} />
              </p>
              <p className="text-xs text-muted-foreground">{tot.nb} {mot}{tot.nb > 1 ? "s" : ""}</p>
            </div>
          ))}
          <div className="rounded-lg border-2 border-primary/40 p-3" data-testid="total-general-attente">
            <p className="text-sm text-muted-foreground">Total général en attente</p>
            <p className="text-xl font-bold tabular-nums">
              <MontantCliquable
                montant={t.general.montant} titre="CPF en attente — total général"
                onClick={detailAttente("CPF en attente — total général", [...s.enAttenteReleve, ...s.pasEncoreReleve], s.avancesEnAttente, t.general.montant)}
              />
            </p>
            <p className="text-xs text-muted-foreground">{t.general.nb} ligne{t.general.nb > 1 ? "s" : ""} — avances rejetées non comprises</p>
          </div>
        </div>
        <AideMontants />
        {s.enAttenteSansFactureActive.nb > 0 && (
          <p className="text-sm text-muted-foreground">
            À part : {s.enAttenteSansFactureActive.nb} ligne{s.enAttenteSansFactureActive.nb > 1 ? "s" : ""} « En attente » du relevé ({euros(s.enAttenteSansFactureActive.montant)}) sans facture CPF active au même numéro dans le CRM — non comptée{s.enAttenteSansFactureActive.nb > 1 ? "s" : ""} ci-dessus.
          </p>
        )}
        <TableFactures titre="Factures « En attente » dans le relevé de la Caisse des Dépôts" lignes={s.enAttenteReleve} total={t.enAttenteReleve} vide="Aucune facture « En attente » dans le dernier relevé." onDetail={onDetail} />
        <TableFactures titre="Factures pas encore dans le relevé" lignes={s.pasEncoreReleve} total={t.pasEncoreReleve} vide="Aucune facture émise après la dernière date couverte par les relevés." onDetail={onDetail} />
        <TableAvances titre="Avances (acomptes) en attente" lignes={s.avancesEnAttente} total={t.avancesEnAttente} vide="Aucune avance en attente dans le relevé." />
        <TableAvances titre="Avances (acomptes) rejetées" lignes={s.avancesRejetees} total={t.avancesRejetees} vide="Aucune avance rejetée dans le relevé." />
      </CardContent>
    </Card>
  );
}
