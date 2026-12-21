import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { AlertTriangle, Download, Printer, RefreshCw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { construireJournal } from "@/lib/comptabilite/etats/journal";
import { aDesEcritures, aDesOperationsBancaires, calculerEtats, exercicePrecedent, restesARegler, type Chiffre, type Etats, type Exercice } from "@/lib/comptabilite/etats/etats";
import { feuillesExport } from "@/lib/comptabilite/etats/exportEtats";
import { ajouterExercice, lireSourcesEtats } from "@/lib/comptabilite/etats/lecture";
import PanneauEcritures, { euros, jourFr, type Ouverture } from "./PanneauEcritures";
import FileAVerifier from "./FileAVerifier";
import EcrituresManuelles from "./EcrituresManuelles";

const aujourdhui = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const DATE = /^\d{4}-\d{2}-\d{2}$/;
type Ouvrir = (titre: string, chiffre: Chiffre, sousTitre?: string) => void;

function Montant({ titre, chiffre, ouvrir, sousTitre, gras, indisponible }: { titre: string; chiffre: Chiffre; ouvrir: Ouvrir; sousTitre?: string; gras?: boolean; indisponible?: boolean }) {
  return (
    <button type="button" onClick={() => ouvrir(titre, chiffre, sousTitre)} data-testid="montant-cliquable"
      aria-label={`${titre}${sousTitre ? `, ${sousTitre}` : ""} : ${indisponible ? "non disponible" : euros(chiffre.montant)} — voir le détail`}
      className={`rounded px-1 tabular-nums underline decoration-dotted underline-offset-4 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${gras ? "font-bold" : ""} ${indisponible ? "text-muted-foreground" : chiffre.montant < 0 ? "text-destructive" : ""}`}>
      {indisponible ? "non disponible" : euros(chiffre.montant)}
    </button>
  );
}

export default function EtatsFinanciers() {
  const q = useQuery({ queryKey: ["compta-etats-financiers"], queryFn: lireSourcesEtats, staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true });
  const annee = aujourdhui().slice(0, 4);
  const [exercice, setExercice] = useState<Exercice>({ debut: `${annee}-01-01`, fin: `${annee}-12-31`, arrete: aujourdhui() });
  const [ouverture, setOuverture] = useState<Ouverture | null>(null);
  const ouvrir: Ouvrir = (titre, chiffre, sousTitre) => setOuverture({ titre, chiffre, sousTitre });

  const journal = useMemo(() => {
    if (!q.data) return null;
    try { return { journal: construireJournal(q.data.sources), erreur: null as string | null }; }
    catch (e) { return { journal: null, erreur: (e as Error).message }; }
  }, [q.data]);
  const valide = DATE.test(exercice.debut) && DATE.test(exercice.fin) && DATE.test(exercice.arrete) && exercice.debut < exercice.fin && exercice.arrete >= exercice.debut && exercice.arrete <= exercice.fin;
  const etats = useMemo(() => (journal?.journal && valide ? calculerEtats(journal.journal, exercice) : null), [journal, exercice, valide]);
  const restes = useMemo(() => (journal?.journal && valide ? restesARegler(journal.journal, exercice) : null), [journal, exercice, valide]);
  const precedent = useMemo(() => {
    if (!journal?.journal || !valide) return null;
    const x = exercicePrecedent(exercice);
    return aDesEcritures(journal.journal, x) ? { etats: calculerEtats(journal.journal, x), banque: aDesOperationsBancaires(journal.journal, x) } : null;
  }, [journal, exercice, valide]);
  const ecrituresPeriode = useMemo(() => journal?.journal?.ecritures.filter(e => valide && e.dateRattachement >= exercice.debut && e.dateRattachement <= exercice.arrete) ?? [], [journal, exercice, valide]);

  if (q.isLoading) return <p className="p-6 text-muted-foreground">Lecture de toutes les sources comptables…</p>;
  if (q.error || journal?.erreur || !q.data) return (
    <Card className="border-destructive"><CardContent className="p-6 text-destructive" role="alert">
      Les états ne sont pas affichés : {(q.error as Error | null)?.message ?? journal?.erreur ?? "lecture impossible"}. Aucun chiffre partiel n'est montré.
      <div className="mt-3"><Button variant="outline" onClick={() => q.refetch()}>Réessayer</Button></div>
    </CardContent></Card>
  );

  const libelleExercice = `du ${jourFr(exercice.debut)} au ${jourFr(exercice.fin)}, arrêté au ${jourFr(exercice.arrete)}`;
  const choisir = (v: string) => {
    const [debut, fin] = v.split("|");
    setExercice({ debut, fin, arrete: fin < aujourdhui() ? fin : aujourdhui() < debut ? debut : aujourdhui() });
  };
  const annees = [...new Set([annee, ...(journal?.journal?.ecritures ?? []).map(e => e.dateRattachement.slice(0, 4))])].sort().reverse();
  const enregistrer = async () => {
    try { await ajouterExercice(exercice.debut, exercice.fin); toast.success("Exercice enregistré"); q.refetch(); }
    catch (e) { toast.error(`Exercice refusé : ${(e as Error).message}`); }
  };
  const exporter = () => {
    if (!etats) return;
    const classeur = XLSX.utils.book_new();
    for (const f of feuillesExport(etats)) XLSX.utils.book_append_sheet(classeur, XLSX.utils.json_to_sheet(f.lignes.length ? f.lignes : [{ "Information": "Aucune ligne" }]), f.nom);
    XLSX.writeFile(classeur, `compte-de-resultat-et-bilan-${exercice.debut}-${exercice.arrete}${etats.provisoire ? "-PROVISOIRE" : ""}.xlsx`);
  };
  const rouges = etats?.constats.filter(c => c.niveau === "rouge") ?? [], oranges = etats?.constats.filter(c => c.niveau === "orange") ?? [];
  const nbAttente = ecrituresPeriode.filter(e => e.lignes.some(l => l.compte.startsWith("471"))).length;
  const chiffreConstat = (ids: string[] | undefined): Chiffre => {
    const s = new Set(ids ?? []);
    const m = ecrituresPeriode.filter(e => s.has(e.id)).flatMap(e => {
      const l = e.lignes.find(x => x.compte.startsWith("471")) ?? e.lignes.find(x => /^[67]/.test(x.compte)) ?? e.lignes[0];
      return [{ ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: e.ttc ?? Math.abs(l.debit - l.credit) }];
    });
    return { montant: m.reduce((t, x) => t + x.retenu, 0), mouvements: m, vide: "Ce constat porte sur les sources elles-mêmes : il n'a pas de liste d'écritures." };
  };

  return (
    <div className="space-y-4" data-testid="etats-financiers">
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Compte de résultat et bilan</CardTitle>
          <CardDescription>
            Comptabilité d'engagement, reconstituée en partie double à partir des factures, des relevés bancaires, des factures fournisseurs et des décisions de classement.
            Périmètre : SERVICES PRO / FTRANSPORT, seule société présente dans les données comptables (aucune écriture d'une autre société n'est mélangée).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="exercice-choix">Exercice</Label>
            <Select value={`${exercice.debut}|${exercice.fin}`} onValueChange={choisir}>
              <SelectTrigger id="exercice-choix" className="w-64"><SelectValue placeholder="Dates personnalisées" /></SelectTrigger>
              <SelectContent>
                {q.data.exercices.map(x => <SelectItem key={x.id} value={`${x.debut}|${x.fin}`}>Enregistré : {jourFr(x.debut)} → {jourFr(x.fin)}</SelectItem>)}
                {annees.filter(a => !q.data!.exercices.some(x => x.debut === `${a}-01-01` && x.fin === `${a}-12-31`)).map(a => <SelectItem key={a} value={`${a}-01-01|${a}-12-31`}>Année civile {a}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label htmlFor="exercice-debut">Début</Label><Input id="exercice-debut" type="date" className="w-40" value={exercice.debut} onChange={e => setExercice(x => ({ ...x, debut: e.target.value }))} /></div>
          <div className="space-y-1"><Label htmlFor="exercice-fin">Fin</Label><Input id="exercice-fin" type="date" className="w-40" value={exercice.fin} onChange={e => setExercice(x => ({ ...x, fin: e.target.value, arrete: x.arrete > e.target.value ? e.target.value : x.arrete }))} /></div>
          <div className="space-y-1"><Label htmlFor="exercice-arrete">Date d'arrêté</Label><Input id="exercice-arrete" type="date" className="w-40" min={exercice.debut} max={exercice.fin} value={exercice.arrete} onChange={e => setExercice(x => ({ ...x, arrete: e.target.value }))} /></div>
          <Button variant="outline" onClick={enregistrer} disabled={!valide || q.data.exercices.some(x => x.debut === exercice.debut && x.fin === exercice.fin)}>Enregistrer cet exercice</Button>
          <Button variant="outline" className="gap-2" onClick={() => q.refetch()} disabled={q.isFetching}><RefreshCw className="h-4 w-4" /> {q.isFetching ? "Recalcul…" : "Recalculer"}</Button>
          <Button variant="outline" className="gap-2" onClick={exporter} disabled={!etats}><Download className="h-4 w-4" /> Exporter en Excel</Button>
          <Button variant="outline" className="gap-2" onClick={() => window.print()} disabled={!etats}><Printer className="h-4 w-4" /> Imprimer / PDF</Button>
        </CardContent>
      </Card>

      {!valide && <p role="alert" className="rounded-md border border-destructive p-3 text-destructive">Dates invalides : la fin doit suivre le début, et la date d'arrêté se situer dans l'exercice.</p>}
      {etats && (
        <>
          <div role="status" data-testid="etats-provisoire" className={`rounded-lg border-2 p-3 ${etats.provisoire ? "border-destructive bg-destructive/10" : "border-emerald-600 bg-emerald-50"}`}>
            <p className="flex items-center gap-2 font-bold">
              {etats.provisoire && <AlertTriangle className="h-5 w-5 text-destructive" />}
              {etats.provisoire ? "ÉTATS PROVISOIRES — ils ne constituent ni un bilan officiel ni des comptes arrêtés" : "Aucune anomalie détectée par les contrôles automatiques"}
            </p>
            <p className="text-sm">Exercice {libelleExercice} — {etats.nbEcritures} écritures. {etats.provisoire ? `${rouges.length} point(s) bloquant(s) et ${oranges.length} incertitude(s) restent à lever ; chaque constat ci-dessous donne le nombre, le montant et la conséquence.` : "À faire valider par votre expert-comptable avant tout usage officiel."}</p>
          </div>

          <Tabs defaultValue="resultat">
            <TabsList className="h-auto flex-wrap print:hidden">
              <TabsTrigger value="resultat">Compte de résultat</TabsTrigger>
              <TabsTrigger value="bilan">Bilan</TabsTrigger>
              <TabsTrigger value="verifier" className={nbAttente ? "text-amber-700 data-[state=active]:text-amber-700" : ""}>À vérifier ({nbAttente})</TabsTrigger>
              <TabsTrigger value="ecritures">Ouverture et inventaire</TabsTrigger>
            </TabsList>

            <TabsContent value="resultat" className="space-y-4">
              <CompteResultat etats={etats} precedent={precedent} ouvrir={ouvrir} libelle={libelleExercice} />
              {restes && (
                <Card data-testid="restes-a-regler">
                  <CardHeader><CardTitle className="text-lg">Factures de l'exercice non encaissées ou non payées à ce jour</CardTitle>
                    <CardDescription>Ces factures sont déjà comptées dans les produits et les charges ci-dessus (date de facture) : elles ne s'ajoutent pas au résultat. Le montant est le reste dû ; cliquez pour la liste. Un paiement non retrouvé en banque ni enregistré compte comme non réglé.</CardDescription></CardHeader>
                  <CardContent className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-md border-l-4 border-l-destructive bg-destructive/10 p-3 text-sm">
                      <p className="font-semibold text-destructive">Produits facturés NON ENCAISSÉS — {restes.produits.mouvements.length} facture(s)</p>
                      <Montant titre="Produits facturés non encaissés (reste dû)" chiffre={restes.produits} ouvrir={ouvrir} sousTitre="Exercice N" gras />
                    </div>
                    <div className="rounded-md border-l-4 border-l-destructive bg-destructive/10 p-3 text-sm">
                      <p className="font-semibold text-destructive">Charges facturées NON PAYÉES — {restes.charges.mouvements.length} facture(s)</p>
                      <Montant titre="Charges facturées non payées (reste dû)" chiffre={restes.charges} ouvrir={ouvrir} sousTitre="Exercice N" gras />
                    </div>
                  </CardContent>
                </Card>
              )}
              <Constats etats={etats} ouvrir={ouvrir} chiffre={chiffreConstat} />
            </TabsContent>
            <TabsContent value="bilan" className="space-y-4">
              <BilanVue etats={etats} precedent={precedent?.etats ?? null} ouvrir={ouvrir} libelle={libelleExercice} />
              <Constats etats={etats} ouvrir={ouvrir} chiffre={chiffreConstat} />
            </TabsContent>
            <TabsContent value="verifier"><FileAVerifier ecritures={ecrituresPeriode} sources={q.data.sources} enLecture={q.isFetching} onChange={() => q.refetch()} /></TabsContent>
            <TabsContent value="ecritures"><EcrituresManuelles ecritures={q.data.sources.ecrituresManuelles} debut={exercice.debut} fin={exercice.fin} onChange={() => q.refetch()} /></TabsContent>
          </Tabs>
        </>
      )}
      <PanneauEcritures ouverture={ouverture} onFermer={() => setOuverture(null)} actions={q.data ? { sources: q.data.sources, ecritures: journal?.journal?.ecritures ?? [], enLecture: q.isFetching, onChange: () => q.refetch() } : undefined} />
    </div>
  );
}

function Constats({ etats, ouvrir, chiffre }: { etats: Etats; ouvrir: Ouvrir; chiffre: (ids?: string[]) => Chiffre }) {
  if (!etats.constats.length) return null;
  return (
    <Card data-testid="etats-constats">
      <CardHeader><CardTitle className="text-lg">Anomalies, incertitudes et données manquantes</CardTitle>
        <CardDescription>Rouge : point bloquant pour une clôture fiable. Orange : incertitude à lever. Rien n'est masqué ni compensé par un poste d'ajustement.</CardDescription></CardHeader>
      <CardContent className="space-y-2">
        {[...etats.constats].sort((a, b) => (a.niveau === b.niveau ? 0 : a.niveau === "rouge" ? -1 : 1)).map(c => (
          <div key={c.cle} data-niveau={c.niveau} className={`rounded-md border-l-4 p-3 text-sm ${c.niveau === "rouge" ? "border-l-destructive bg-destructive/10" : "border-l-amber-500 bg-amber-50"}`}>
            <p className={`font-semibold ${c.niveau === "rouge" ? "text-destructive" : "text-amber-900"}`}>
              {c.titre} — {c.nb}{c.montant !== null && <> — {c.ecritureIds ? <Montant titre={c.titre} chiffre={chiffre(c.ecritureIds)} ouvrir={ouvrir} /> : euros(c.montant)}</>}
            </p>
            <p>{c.consequence}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function CompteResultat({ etats, precedent, ouvrir, libelle }: { etats: Etats; precedent: { etats: Etats; banque: boolean } | null; ouvrir: Ouvrir; libelle: string }) {
  const n1 = precedent?.etats ?? null;
  const col = (titre: string, c: Chiffre, cPrec: Chiffre | undefined, opts: { gras?: boolean; retrait?: boolean } = {}) => (
    <tr key={titre} className={`border-b last:border-0 ${opts.gras ? "bg-muted/50" : ""}`}>
      <td className={`py-1.5 pr-2 ${opts.gras ? "font-bold" : ""} ${opts.retrait ? "pl-8 text-muted-foreground" : "pl-3"}`}>{titre}</td>
      <td className="py-1.5 text-right"><Montant titre={titre.trim()} chiffre={c} ouvrir={ouvrir} sousTitre="Exercice N" gras={opts.gras} /></td>
      {n1 && <td className="py-1.5 text-right">{cPrec ? <Montant titre={titre.trim()} chiffre={cPrec} ouvrir={ouvrir} sousTitre="Exercice N-1" gras={opts.gras} /> : "—"}</td>}
    </tr>
  );
  const r = etats.resultat, p = n1?.resultat;
  return (
    <Card data-testid="compte-resultat">
      <CardHeader>
        <CardTitle className="text-lg">Compte de résultat {etats.provisoire && <span className="text-destructive">— provisoire</span>}</CardTitle>
        <CardDescription>
          Exercice {libelle}. Produits et charges rattachés à l'exercice (date de facture, ou date de rattachement validée), hors taxes quand la TVA est connue ; sinon le montant payé est repris et signalé.
          Cliquez sur n'importe quel montant pour voir toutes les écritures qui le composent.
          {n1 && !precedent!.banque && <span className="mt-1 block font-medium text-amber-800">N-1 : seules les factures clients existent pour cet exercice (aucun relevé bancaire importé) — ses charges ne sont pas disponibles, elles ne sont pas nulles.</span>}
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead><tr className="border-b text-left"><th className="py-2 pl-3">Poste</th><th className="py-2 text-right">Exercice N</th>{n1 && <th className="py-2 text-right">Exercice N-1</th>}</tr></thead>
          <tbody>
            {r.sections.flatMap((s, i) => [
              ...s.lignes.filter(l => s.lignes.length > 1).flatMap(l => {
                const lp = p?.sections[i].lignes.find(x => x.cle === l.cle);
                return [col(l.libelle, l.chiffre, lp?.chiffre), ...(l.dont ?? []).map((d, j) => col(`   ${d.libelle} (${l.libelle.replace("Chiffre d'affaires — ", "")})`, d.chiffre, lp?.dont?.[j]?.chiffre, { retrait: true }))];
              }),
              col(`Total ${s.libelle.toLowerCase()}`, s.total, p?.sections[i].total, { gras: true }),
              ...(s.cle === "charges_exploitation" ? [col("RÉSULTAT D'EXPLOITATION", r.resultatExploitation, p?.resultatExploitation, { gras: true })] : []),
              ...(s.cle === "charges_financieres" ? [col("RÉSULTAT FINANCIER", r.resultatFinancier, p?.resultatFinancier, { gras: true })] : []),
              ...(s.cle === "charges_exceptionnelles" ? [col("RÉSULTAT EXCEPTIONNEL", r.resultatExceptionnel, p?.resultatExceptionnel, { gras: true })] : []),
            ])}
            {col(r.resultatNet.montant >= 0 ? "BÉNÉFICE (résultat net)" : "PERTE (résultat net)", r.resultatNet, p?.resultatNet, { gras: true })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function BilanVue({ etats, precedent, ouvrir, libelle }: { etats: Etats; precedent: Etats | null; ouvrir: Ouvrir; libelle: string }) {
  const b = etats.bilan;
  const cote = (titre: "Actif" | "Passif", lignes: Etats["bilan"]["actif"], total: Chiffre) => {
    const prec = precedent ? (titre === "Actif" ? precedent.bilan.actif : precedent.bilan.passif) : null;
    const rubriques = [...new Set(lignes.map(l => l.rubrique))];
    return (
      <div className="min-w-0 flex-1" data-testid={`bilan-${titre.toLowerCase()}`}>
        <h3 className="mb-2 text-base font-bold">{titre}</h3>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left"><th className="py-2 pl-2">Poste</th><th className="py-2 text-right">N</th>{prec && <th className="py-2 text-right">N-1</th>}</tr></thead>
          <tbody>
            {rubriques.flatMap(rubrique => [
              <tr key={rubrique}><td colSpan={3} className="pt-3 pb-1 pl-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{rubrique}</td></tr>,
              ...lignes.filter(l => l.rubrique === rubrique).flatMap(l => {
                const lp = prec?.find(x => x.cle === l.cle);
                const attente = l.cle.startsWith("attente") && l.comptes.length > 0;
                return [
                  <tr key={l.cle} className={`border-b ${attente ? "bg-amber-50" : ""}`}>
                    <td className="py-1.5 pl-2">{l.libelle}</td>
                    <td className="py-1.5 text-right"><Montant titre={l.libelle} chiffre={l.chiffre} ouvrir={ouvrir} sousTitre={`${titre}, exercice N — solde d'ouverture et mouvements`} indisponible={!l.comptes.length && !b.ouvertureSaisie} /></td>
                    {prec && <td className="py-1.5 text-right">{lp ? <Montant titre={l.libelle} chiffre={lp.chiffre} ouvrir={ouvrir} sousTitre={`${titre}, exercice N-1`} indisponible={!lp.comptes.length && !precedent!.bilan.ouvertureSaisie} /> : "—"}</td>}
                  </tr>,
                  ...l.comptes.filter(() => l.comptes.length > 1 || l.cle === "disponibilites" || l.cle === "decouverts").map(c => (
                    <tr key={`${l.cle}-${c.compte}`} className="border-b text-muted-foreground">
                      <td className="py-1 pl-8">{c.compte} — {c.libelle}{!c.ouvertureSaisie && /^5/.test(c.compte) && <span className="ml-2 rounded bg-destructive/10 px-1 text-xs text-destructive">solde d'ouverture non saisi : mouvements de la période seulement</span>}</td>
                      <td className="py-1 text-right"><Montant titre={`${c.compte} — ${c.libelle}`} chiffre={c.chiffre} ouvrir={ouvrir} sousTitre={`${titre}, exercice N`} /></td>
                      {prec && <td />}
                    </tr>
                  )),
                ];
              }),
              ...(titre === "Passif" && rubrique === "Capitaux propres" ? [
                <tr key="resultat" className="border-b">
                  <td className="py-1.5 pl-2">Résultat de l'exercice (égal au compte de résultat)</td>
                  <td className="py-1.5 text-right"><Montant titre="Résultat de l'exercice" chiffre={b.resultat} ouvrir={ouvrir} sousTitre="Produits moins charges, exercice N" /></td>
                  {prec && <td className="py-1.5 text-right"><Montant titre="Résultat de l'exercice" chiffre={precedent!.bilan.resultat} ouvrir={ouvrir} sousTitre="Produits moins charges, exercice N-1" /></td>}
                </tr>] : []),
            ])}
            <tr className="bg-muted/50">
              <td className="py-2 pl-2 font-bold">TOTAL {titre.toUpperCase()}</td>
              <td className="py-2 text-right"><Montant titre={`Total ${titre.toLowerCase()}`} chiffre={total} ouvrir={ouvrir} sousTitre="Exercice N" gras /></td>
              {prec && <td className="py-2 text-right"><Montant titre={`Total ${titre.toLowerCase()}`} chiffre={titre === "Actif" ? precedent!.bilan.totalActif : precedent!.bilan.totalPassif} ouvrir={ouvrir} sousTitre="Exercice N-1" gras /></td>}
            </tr>
          </tbody>
        </table>
      </div>
    );
  };
  return (
    <Card data-testid="bilan">
      <CardHeader>
        <CardTitle className="text-lg">Bilan au {jourFr(etats.exercice.arrete)} {etats.provisoire && <span className="text-destructive">— provisoire</span>}</CardTitle>
        <CardDescription>
          Exercice {libelle}. Chaque poste est le solde de ses comptes : solde d'ouverture saisi, plus les mouvements jusqu'à la date d'arrêté. Un solde de banque est un stock à cette date, pas un chiffre d'affaires.
          « Non disponible » signifie qu'aucune donnée ne permet de chiffrer le poste ; ce n'est pas un zéro vérifié.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-8 xl:flex-row">
          {cote("Actif", b.actif, b.totalActif)}
          {cote("Passif", b.passif, b.totalPassif)}
        </div>
        <div data-testid="bilan-equilibre" className={`rounded-md border-2 p-3 text-sm ${b.ecart === 0 && b.ouvertureSaisie ? "border-emerald-600 bg-emerald-50" : b.ecart === 0 ? "border-amber-500 bg-amber-50" : "border-destructive bg-destructive/10"}`}>
          <p className="font-semibold">Actif {euros(b.totalActif.montant)} — Passif {euros(b.totalPassif.montant)} — écart exact : {euros(b.ecart)}</p>
          <p>
            {b.ecart === 0
              ? "Les totaux sont égaux parce que chaque écriture est passée en partie double ; aucun poste d'ajustement n'est ajouté."
              : "Les totaux diffèrent : une écriture saisie n'est pas équilibrée. Ce n'est pas compensé."}
            {!b.ouvertureSaisie && " Cet équilibre ne prouve pas que le bilan est complet : sans balance d'ouverture, les soldes de banque, le capital, les réserves, les emprunts, les immobilisations et les créances et dettes antérieures manquent. Les opérations non classées figurent dans les comptes d'attente, visibles ci-dessus."}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
