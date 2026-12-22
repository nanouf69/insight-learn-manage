import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import CpfEnAttentePaiement from "./CpfEnAttentePaiement";
import DetailHorsCpf from "./DetailHorsCpf";
import VirementsSansFacture from "./VirementsSansFacture";
import PanneauComposition, { AideMontants, MontantCliquable, type OuvertureComposition, type OuvrirDetail } from "./PanneauComposition";
import { avecDatesReceptionBanque, compositionEncaisse, compositionFacture, type ColonneMontant } from "@/lib/comptabilite/compositionMontants";
import { cpfEnAttentePaiement } from "@/lib/comptabilite/cpfEnAttentePaiement";
import { detailHorsCpfParAnnee } from "@/lib/comptabilite/detailHorsCpf";
import { CATEGORIES_HORS_CPF, LIBELLES_HORS_CPF } from "@/lib/comptabilite/financeursHorsCpf";
import { analyserVirements, elevesFCSansFacture, type TransactionVirement } from "@/lib/comptabilite/virementsSansFacture";
import { lireTableauBordComptable } from "@/lib/comptabilite/tableauBordComptableLecture";
import { SessionExpireeError } from "@/lib/comptabilite/sessionRequise";
import {
  caEncaisseParAnnee, caFactureParAnnee, filtrerJournal, journalCorrections, totauxCorbeille,
  type Cumul, type CumulsHorsCpf, type TypeJournal,
} from "@/lib/comptabilite/tableauBordComptable";

const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const mois = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
const jour = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const dateHeure = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const PAS_JOURNAL = 100;
const LIBELLE_TYPE: Record<TypeJournal, string> = { corbeille: "Mise à la corbeille", remise: "Remise", modification: "Modification" };
const ND = <span className="text-muted-foreground italic">non disponible</span>;

function CellulesCumul({ c, gras, titre, onDetail, onToutesFactures, totalGeneral = false }: { c: Cumul; gras?: boolean; titre: string; onDetail: (base: "ht" | "ttc", montant: number) => void; onToutesFactures: () => void; totalGeneral?: boolean }) {
  const cls = `text-right tabular-nums whitespace-nowrap ${gras ? "font-semibold" : ""} ${totalGeneral ? "border-l border-destructive/20 bg-destructive/5" : ""}`;
  const classeMontant = totalGeneral ? "font-bold text-destructive hover:text-destructive" : "";
  return (
    <>
      <TableCell className={cls}><MontantCliquable className={classeMontant} montant={c.ht} titre={`${titre} HT`} onClick={() => onDetail("ht", c.ht)} /></TableCell>
      <TableCell className={cls}><MontantCliquable className={classeMontant} montant={c.ttc} titre={`${titre} TTC`} onClick={() => onDetail("ttc", c.ttc)} /></TableCell>
      <TableCell className={`${cls} ${totalGeneral ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
        <button
          type="button" onClick={onToutesFactures} title="Voir toutes les factures" aria-label={`Voir toutes les factures — ${titre}`}
          className={`tabular-nums underline decoration-dotted underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm ${totalGeneral ? "hover:text-destructive" : "hover:text-primary"}`}
        >
          {c.nb}
        </button>
      </TableCell>
    </>
  );
}

export default function VueEnsembleComptable() {
  const [params, setParams] = useSearchParams();
  const [limite, setLimite] = useState(PAS_JOURNAL);
  const [ouverture, setOuverture] = useState<OuvertureComposition | null>(null);
  const q = useQuery({ queryKey: ["tableau-bord-comptable"], queryFn: lireTableauBordComptable, staleTime: 0, refetchOnWindowFocus: true });
  const ouvrir: OuvrirDetail = (composer, montantClique, toutAfficher = false) => setOuverture({
    composition: avecDatesReceptionBanque(composer(), q.data?.factures ?? [], q.data?.transactions ?? null, q.data?.justificatifs ?? null, (q.data?.importsCdc ?? []).flat(),
      q.data ? { paiements: q.data.paiements, apprenants: q.data.apprenants, rattachements: q.data.rattachements } : undefined),
    montantClique, toutAfficher,
  });

  const du = params.get("jdu") ?? "";
  const au = params.get("jau") ?? "";
  const type = (params.get("jtype") ?? "tous") as TypeJournal | "tous";
  const regler = (cle: string, valeur: string) => {
    setLimite(PAS_JOURNAL);
    setParams(prev => {
      const p = new URLSearchParams(prev);
      if (valeur && valeur !== "tous") p.set(cle, valeur); else p.delete(cle);
      return p;
    }, { replace: true });
  };

  const calc = useMemo(() => {
    if (!q.data) return null;
    const anneeCourante = Number(new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(new Date()));
    const { factures, paiements, transactions, traces, revisions, importsCdc, relevesCdc, apprenants, rattachements, dossiersCpf } = q.data;
    const contexteFinanceurs = { apprenants, rattachements };
    return {
      sources: { factures, traces, contexte: contexteFinanceurs, anneeCourante },
      facture: caFactureParAnnee(factures, traces, anneeCourante, contexteFinanceurs).reverse(),
      encaisse: caEncaisseParAnnee(transactions, paiements, factures, traces, anneeCourante, importsCdc ?? [], contexteFinanceurs),
      detailHorsCpf: detailHorsCpfParAnnee({ factures, paiements, traces, anneeCourante, contexte: contexteFinanceurs }),
      attente: cpfEnAttentePaiement({ factures, traces, releves: relevesCdc ?? [], apprenants, rattachements, dossiers: dossiersCpf }),
      journal: journalCorrections(traces, revisions),
      corbeille: totauxCorbeille(traces),
      virements: analyserVirements({
        factures, paiements, transactions: transactions as TransactionVirement[], justificatifs: q.data.justificatifs ?? [], traces,
        lignesCdc: (relevesCdc ?? []).flatMap(r => r.lignes), apprenants, rattachements, dossiersCpf, liens: q.data.liensVirements ?? [],
        societes: q.data.societes ?? [], inscriptionsFC: q.data.inscriptionsFC ?? [],
      }),
      fcSansFacture: elevesFCSansFacture({ factures, rattachements, traces, apprenants, societes: q.data.societes ?? [], inscriptionsFC: q.data.inscriptionsFC ?? [] }),
    };
  }, [q.data]);

  const journalFiltre = useMemo(() => (calc ? filtrerJournal(calc.journal, { du, au, type }) : []), [calc, du, au, type]);

  if (q.isLoading) return <Card><CardContent className="py-10 text-center text-muted-foreground">Calcul du tableau de bord…</CardContent></Card>;
  if (q.isError || !calc) {
    return (
      <Card>
        <CardContent className="py-8 text-center space-y-3">
          <p className="text-destructive font-medium">{q.error instanceof SessionExpireeError ? q.error.message : "Tableau de bord indisponible — erreur de lecture. Aucun chiffre n'est affiché pour ne pas montrer de total faux."}</p>
          <Button variant="outline" size="sm" onClick={() => q.refetch()}>Réessayer</Button>
        </CardContent>
      </Card>
    );
  }

  const totalFacture = calc.facture.reduce(
    (t, l) => {
      for (const c of CATEGORIES_HORS_CPF) {
        t.horsCpfCategories[c].ht += l.horsCpfCategories[c].ht;
        t.horsCpfCategories[c].ttc += l.horsCpfCategories[c].ttc;
        t.horsCpfCategories[c].nb += l.horsCpfCategories[c].nb;
      }
      return {
        cpf: { ht: t.cpf.ht + l.cpf.ht, ttc: t.cpf.ttc + l.cpf.ttc, nb: t.cpf.nb + l.cpf.nb },
        horsCpf: { ht: t.horsCpf.ht + l.horsCpf.ht, ttc: t.horsCpf.ttc + l.horsCpf.ttc, nb: t.horsCpf.nb + l.horsCpf.nb },
        horsCpfCategories: t.horsCpfCategories,
        total: { ht: t.total.ht + l.total.ht, ttc: t.total.ttc + l.total.ttc, nb: t.total.nb + l.total.nb },
      };
    },
    {
      cpf: { ht: 0, ttc: 0, nb: 0 }, horsCpf: { ht: 0, ttc: 0, nb: 0 },
      horsCpfCategories: Object.fromEntries(CATEGORIES_HORS_CPF.map(c => [c, { ht: 0, ttc: 0, nb: 0 }])) as CumulsHorsCpf,
      total: { ht: 0, ttc: 0, nb: 0 },
    },
  );
  const LIBELLE_COLONNE = (c: ColonneMontant) =>
    c === "cpf" ? "CPF" : c === "horsCpf" ? "Total Hors CPF" : c === "total" ? "Total général" : LIBELLES_HORS_CPF[c];
  const cumul = (annee: number | null, colonne: ColonneMontant, c: Cumul, gras?: boolean, totalGeneral = false) => {
    const titre = `CA facturé ${annee ?? "toutes années"} — ${LIBELLE_COLONNE(colonne)}`;
    return (
      <CellulesCumul
        key={colonne} c={c} gras={gras} titre={titre} totalGeneral={totalGeneral}
        onDetail={(base, montant) => ouvrir(() => compositionFacture(calc.sources, annee, colonne, base, `${titre} (${base.toUpperCase()})`), montant)}
        onToutesFactures={() => ouvrir(() => compositionFacture(calc.sources, annee, colonne, "ttc", `${titre} — toutes les factures`), c.ttc, true)}
      />
    );
  };
  const encaisse = (annee: number, colonne: ColonneMontant, montant: number) => {
    const titre = `CA encaissé ${annee} — ${colonne === "total" ? "Total encaissé" : colonne === "cpf" ? "CPF encaissé" : LIBELLE_COLONNE(colonne)}`;
    return <MontantCliquable montant={montant} titre={titre} onClick={() => ouvrir(() => compositionEncaisse(calc.sources, calc.encaisse, annee, colonne, titre), montant)} />;
  };
  const { periode, internesEcartes, doublonsEcartes, couvertureParBanque, moisSansVirementCpf, cdc, banqueDejaCouverte } = calc.encaisse;

  return (
    <div className="space-y-6" data-testid="vue-ensemble-comptable">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Calculé en direct depuis la base, en lecture seule{q.dataUpdatedAt ? ` — dernière lecture le ${dateHeure(new Date(q.dataUpdatedAt).toISOString())}` : ""}.
        </p>
        <Button variant="outline" size="sm" className="gap-2" onClick={() => q.refetch()} disabled={q.isFetching}>
          <RefreshCw className={`h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} /> Actualiser
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Chiffre d'affaires facturé par année</CardTitle>
          <CardDescription>
            Par date d'émission. Brouillons, factures annulées et factures à la corbeille exclus ; les avoirs sont déduits.
            CPF = client « Caisse des Dépôts » ou financement CPF.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead rowSpan={2} className="bg-muted/50 font-semibold text-foreground">Année</TableHead>
                  <TableHead colSpan={3} className="border-l bg-muted/50 text-center font-semibold text-foreground">CPF</TableHead>
                  {CATEGORIES_HORS_CPF.map(c => <TableHead key={c} colSpan={3} className="border-l bg-muted/50 text-center font-semibold text-foreground">{LIBELLES_HORS_CPF[c]}</TableHead>)}
                  <TableHead colSpan={3} className="border-l bg-muted/50 text-center font-semibold text-foreground">Total Hors CPF</TableHead>
                  <TableHead colSpan={3} className="border-x border-destructive/20 bg-destructive/10 text-center font-bold text-destructive">Total général</TableHead>
                </TableRow>
                <TableRow className="hover:bg-transparent">
                  {Array.from({ length: 8 }, (_, i) => i).flatMap(i => {
                    const classeGroupe = i === 7 ? "border-destructive/20 bg-destructive/10 font-semibold text-destructive" : "bg-muted/30";
                    return [
                      <TableHead key={`ht${i}`} className={`border-l text-right ${classeGroupe}`}>HT</TableHead>,
                      <TableHead key={`ttc${i}`} className={`text-right ${classeGroupe}`}>TTC</TableHead>,
                      <TableHead key={`nb${i}`} className={`text-right ${classeGroupe}`}>Factures</TableHead>,
                    ];
                  })}
                </TableRow>
              </TableHeader>
              <TableBody className="[&>tr:nth-child(even)]:bg-muted/20">
                {calc.facture.map(l => (
                  <TableRow key={l.annee}>
                    <TableCell className="font-semibold">{l.annee}</TableCell>
                    {cumul(l.annee, "cpf", l.cpf)}
                    {CATEGORIES_HORS_CPF.map(c => cumul(l.annee, c, l.horsCpfCategories[c]))}
                    {cumul(l.annee, "horsCpf", l.horsCpf, true)}{cumul(l.annee, "total", l.total, true, true)}
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter className="border-t-2 bg-muted/70">
                <TableRow className="hover:bg-transparent">
                  <TableCell className="font-bold">Total toutes années</TableCell>
                  {cumul(null, "cpf", totalFacture.cpf, true)}
                  {CATEGORIES_HORS_CPF.map(c => cumul(null, c, totalFacture.horsCpfCategories[c], true))}
                  {cumul(null, "horsCpf", totalFacture.horsCpf, true)}{cumul(null, "total", totalFacture.total, true, true)}
                </TableRow>
              </TableFooter>
            </Table>
          </div>
          <AideMontants />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Chiffre d'affaires encaissé par année</CardTitle>
          <CardDescription>
            CPF = règlements « Versé » (factures et avances) des relevés de la Caisse des Dépôts importés, à leur date de règlement
            {cdc.premierReglement && cdc.dernierReglement
              ? <> (<strong className="text-foreground">{jour(cdc.premierReglement)} → {jour(cdc.dernierReglement)}</strong>, {cdc.nbLignes} règlements)</>
              : <> (aucun relevé importé)</>}
            , complétés par les virements bancaires « CPF » ou « Caisse des Dépôts » uniquement pour les mois qu'aucun relevé ne couvre
            {periode ? <> (relevés bancaires : {mois(periode.debut)} → {mois(periode.fin)})</> : <> (aucun relevé bancaire enregistré)</>}.
            Hors CPF = paiements enregistrés sur les factures hors CPF non mises à la corbeille. Virements internes écartés : {internesEcartes.nb} (
            {euros(internesEcartes.montant)}) ; lignes bancaires en double écartées : {doublonsEcartes}
            {cdc.doublonsEntreImports > 0 && <> ; règlements présents dans plusieurs relevés comptés une seule fois : {cdc.doublonsEntreImports}</>}
            {banqueDejaCouverte.nb > 0 && <> ; virements bancaires déjà couverts par un relevé de la Caisse des Dépôts, non recomptés : {banqueDejaCouverte.nb} ({euros(banqueDejaCouverte.montant)})</>}.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto space-y-3">
          {couvertureParBanque.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Relevés par banque : {couvertureParBanque.map(b => `${b.banque} ${mois(b.debut)} → ${mois(b.fin)}${b.nbMois > 1 ? ` (${b.nbMois} mois)` : ""}`).join(" · ")}.
            </p>
          )}
          {moisSansVirementCpf.length > 0 && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm" data-testid="alerte-mois-sans-cpf">
              <span className="font-semibold">À vérifier :</span> aucun relevé de la Caisse des Dépôts ni virement CPF en banque pour {moisSansVirementCpf.map(mois).join(", ")}.
              Si le CPF a payé ces mois-là, importez l'export Factures/règlements EDOF correspondant : l'encaissé CPF et l'écart sont incomplets.
            </div>
          )}
          {cdc.sansDate.nb > 0 && (
            <p className="text-sm text-muted-foreground" data-testid="cdc-sans-date">
              {cdc.sansDate.nb} ligne{cdc.sansDate.nb > 1 ? "s" : ""} « Versé » du relevé de la Caisse des Dépôts sans date de règlement ({euros(cdc.sansDate.montant)}) : non comptée{cdc.sansDate.nb > 1 ? "s" : ""}.
            </p>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Année</TableHead>
                <TableHead>Relevés bancaires</TableHead>
                <TableHead className="text-right">CPF encaissé</TableHead>
                {CATEGORIES_HORS_CPF.map(c => <TableHead key={c} className="text-right">{LIBELLES_HORS_CPF[c]}</TableHead>)}
                <TableHead className="text-right">Total Hors CPF</TableHead>
                <TableHead className="text-right">Total encaissé</TableHead>
                <TableHead className="text-right">Facturé TTC</TableHead>
                <TableHead className="text-right">Écart facturé − encaissé</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...calc.encaisse.lignes].reverse().map(l => {
                const n = l.moisCouverts.length;
                return (
                  <TableRow key={l.annee}>
                    <TableCell className="font-semibold">{l.annee}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {n === 0 ? <Badge variant="outline">Aucun relevé</Badge>
                        : <Badge variant={n === 12 ? "default" : "secondary"}>{n === 12 ? "12 mois" : `Partiel : ${mois(l.moisCouverts[0])} → ${mois(l.moisCouverts[n - 1])}`}</Badge>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap">
                      {l.cpf === null ? (
                        <span className="text-muted-foreground italic whitespace-normal">importer l'export Factures/règlements EDOF de l'année</span>
                      ) : (
                        <div>
                          {encaisse(l.annee, "cpf", l.cpf)}
                          <div className="text-xs text-muted-foreground">
                            {l.cpfCdc !== 0 && <>relevé Caisse des Dépôts {euros(l.cpfCdc)}</>}
                            {l.cpfVirements !== 0 && <>{l.cpfCdc !== 0 && " · "}banque {euros(l.cpfVirements)}</>}
                            {l.cpfRemboursementsVerses !== 0 && <> · payé au fonds CPF {euros(l.cpfRemboursementsVerses)}</>}
                            {l.cpfRemboursementsRecus !== 0 && <> · remboursement reçu du fonds CPF {euros(l.cpfRemboursementsRecus)}</>}
                          </div>
                          <ul className="mt-1 text-xs text-muted-foreground" data-testid={`sources-cpf-${l.annee}`}>
                            {l.sourcesParMois.map(sm => (
                              <li key={sm.mois}>
                                {mois(sm.mois)} : {sm.source === "cdc" ? "relevé Caisse des Dépôts" : "banque"} — {euros(sm.montant)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </TableCell>
                    {CATEGORIES_HORS_CPF.map(c => (
                      <TableCell key={c} className="text-right tabular-nums whitespace-nowrap">{encaisse(l.annee, c, l.horsCpfCategories[c])}</TableCell>
                    ))}
                    <TableCell className="text-right tabular-nums whitespace-nowrap font-semibold">{encaisse(l.annee, "horsCpf", l.horsCpf)}</TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap font-semibold">{l.total === null ? ND : encaisse(l.annee, "total", l.total)}</TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap">
                      <MontantCliquable
                        montant={l.factureTtc} titre={`CA facturé ${l.annee} — Total général TTC`}
                        onClick={() => ouvrir(() => compositionFacture(calc.sources, l.annee, "total", "ttc", `CA facturé ${l.annee} — Total général (TTC)`), l.factureTtc)}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap font-semibold">
                      {l.ecart === null ? ND : <>{euros(l.ecart)}{l.sourcesParMois.length < 12 && <div className="text-xs font-normal text-muted-foreground">sources partielles ({l.sourcesParMois.length} mois sur 12)</div>}</>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <AideMontants />
        </CardContent>
      </Card>

      <DetailHorsCpf details={calc.detailHorsCpf} />

      <CpfEnAttentePaiement s={calc.attente} onDetail={ouvrir} />
      <PanneauComposition ouverture={ouverture} onFermer={() => setOuverture(null)} />

      <VirementsSansFacture
        lignes={calc.virements} factures={calc.sources.factures} nbLignesImportees={(q.data?.transactions ?? []).filter(t => Number(t.montant) > 0).length}
        enLecture={q.isFetching} onChange={() => q.refetch()} fcSansFacture={calc.fcSansFacture}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Journal des corrections</CardTitle>
          <CardDescription>Mises à la corbeille, remises et modifications de factures, lues en direct.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border-l-4 border-primary bg-muted/50 p-4 text-sm leading-relaxed" data-testid="encadre-rapprochement">
            <p className="font-semibold mb-1">Rapprochement du 16/12/2026</p>
            <p>
              Rapprochement de l'export EDOF, de l'ancien CRM et du relevé CPF de la Caisse des Dépôts (factures 01→11/2026). Les 336 factures du
              relevé CDC sont présentes avec le même n° et le même montant. 53 factures de juin–juillet ont été renumérotées au n° connu de la CDC
              et rattachées à leur apprenant (fiche MATAJ créée). Facture BELLAKEHAL 20260930016 recréée. Montants alignés sur EDOF (LETEMPLE,
              CHARBONNIER, BERNARDOT, TOUVENT). Doublons et factures inconnues de la CDC mis à la corbeille (réversible). Taux de TVA passé de 20 %
              à 0 % sur 1 873 factures de formation émises sans TVA (aucun montant changé). Les locations et prestations hors formation restent à 20 %.
            </p>
            <p className="mt-2">
              Factures de l'ancien CRM : la plupart ont été enregistrées sans que leur PDF soit jamais généré (« Non généré »). En 2026, c'est le
              cas de 233 factures CPF sur 236 et de 9 factures hors CPF sur 19. Pour le CPF, ce n'est pas bloquant : la facture officielle est
              déposée sur EDOF et la Caisse des Dépôts les a payées. Pour le hors CPF, les 8 factures de formation continue d'avril 2026
              (C2026032959 à C2026032970) et l'avoir LUKUDISA IMP00254 n'ont probablement jamais été envoyés.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {([["Corbeille — CPF", calc.corbeille.cpf], ["Corbeille — Hors CPF", calc.corbeille.horsCpf], ["Corbeille — Total", calc.corbeille.total]] as const).map(([titre, t]) => (
              <div key={titre} className="rounded-lg border p-3">
                <p className="text-sm text-muted-foreground">{titre}</p>
                <p className="text-xl font-bold tabular-nums">{euros(t.ttc)}</p>
                <p className="text-xs text-muted-foreground">{t.nb} facture{t.nb > 1 ? "s" : ""} actuellement à la corbeille (TTC)</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="journal-du">Du</Label>
              <Input id="journal-du" type="date" value={du} onChange={e => regler("jdu", e.target.value)} className="w-44" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="journal-au">Au</Label>
              <Input id="journal-au" type="date" value={au} onChange={e => regler("jau", e.target.value)} className="w-44" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="journal-type">Type</Label>
              <Select value={type} onValueChange={v => regler("jtype", v)}>
                <SelectTrigger id="journal-type" className="w-56"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="tous">Tous les types</SelectItem>
                  <SelectItem value="corbeille">Mise à la corbeille</SelectItem>
                  <SelectItem value="remise">Remise</SelectItem>
                  <SelectItem value="modification">Modification</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <p className="text-sm text-muted-foreground pb-2">{journalFiltre.length} entrée{journalFiltre.length > 1 ? "s" : ""}</p>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>N°</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead className="text-right">Montant TTC</TableHead>
                  <TableHead>Motif / champs modifiés</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {journalFiltre.length === 0 && (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Aucune correction sur cette sélection</TableCell></TableRow>
                )}
                {journalFiltre.slice(0, limite).map(e => (
                  <TableRow key={e.id}>
                    <TableCell className="whitespace-nowrap">{dateHeure(e.date)}</TableCell>
                    <TableCell><Badge variant={e.type === "corbeille" ? "destructive" : e.type === "remise" ? "default" : "secondary"}>{LIBELLE_TYPE[e.type]}</Badge></TableCell>
                    <TableCell className="font-medium whitespace-nowrap">
                      {e.numero}
                      {e.pdfNonGenere && <div><Badge variant="outline" className="mt-1 font-normal">PDF non généré (ancien CRM)</Badge></div>}
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate" title={e.client}>
                      {e.client}{e.cpf !== null && <span className="ml-2 text-xs text-muted-foreground">{e.cpf ? "CPF" : "Hors CPF"}</span>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap">{e.montant === null ? "—" : euros(e.montant)}</TableCell>
                    <TableCell className="text-sm">
                      {e.type !== "modification" ? (e.motif || <span className="text-muted-foreground">Sans motif</span>)
                        : e.changements.length === 0 ? <span className="text-muted-foreground">Autre modification (n°, montants et TVA inchangés)</span>
                        : e.changements.map(c => <div key={c.champ}><span className="font-medium">{c.champ}</span> : {c.avant} → {c.apres}</div>)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {journalFiltre.length > limite && (
            <div className="text-center">
              <Button variant="outline" size="sm" onClick={() => setLimite(l => l + PAS_JOURNAL * 5)}>
                Afficher plus ({journalFiltre.length - limite} restantes)
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
