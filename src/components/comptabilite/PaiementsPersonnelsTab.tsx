import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import { suppressionsActives, type TraceCorbeilleFacture } from "@/lib/comptabilite/corbeilleFactures";
import { exporterPaiementsPersonnels, filtrerPaiementsPersonnels, projeterPaiementsPersonnels, totauxPaiementsPersonnels, type FiltresPaiements, type SoldePersonnel } from "@/lib/comptabilite/paiementsPersonnels";

const euro = (n: number | null) => n === null ? "Non quantifié" : new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);
function Choix({ id, titre, value, options, onChange }: { id: string; titre: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return <div className="min-w-0 space-y-1"><Label htmlFor={id}>{titre}</Label><Select value={value} onValueChange={onChange}><SelectTrigger id={id} className="h-auto min-h-10 [&>span]:whitespace-normal [&>span]:text-left"><SelectValue /></SelectTrigger><SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select></div>;
}
function Lien({ href, titre }: { href: string; titre: string }) { return <Button asChild variant="ghost" size="icon" title={titre} aria-label={titre}><a href={href} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>; }
export function PaiementsPersonnelsTab() {
  const [rows, setRows] = useState<SoldePersonnel[]>([]), [formations, setFormations] = useState<string[]>([]);
  const [charge, setCharge] = useState(true), [erreur, setErreur] = useState(""), [revision, setRevision] = useState(0);
  const [filtre, setFiltre] = useState<FiltresPaiements>({ anneeFacturation: "2026", anneeEncaissement: "toutes", formation: "toutes", financement: "tous", apprenant: "tous", statut: "tous", debut: "", fin: "", axeDates: "facturation" });
  useEffect(() => {
    let actif = true; setCharge(true); setErreur("");
    (async () => {
      try {
        // Each mandatory source must finish successfully; no partial balance is announced.
        const fs = [], ps = [], ts = [], rs = [], ds = [], dossierDeclarations = [], corbeille: TraceCorbeilleFacture[] = [], catalogue = [];
        for (let from = 0; ; from += 1000) { const r = await supabase.from("factures").select("id,numero,client_nom,type_financement,apprenant_id,date_emission,montant_ttc,statut,type_prestation,lignes_apprenants").order("id").range(from, from + 999); if (r.error) throw r.error; fs.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break; }
        for (let from = 0; ; from += 1000) { const r = await supabase.from("apprenants").select("id,nom,prenom,formation_choisie").order("id").range(from, from + 999); if (r.error) throw r.error; ps.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break; }
        for (let from = 0; ; from += 1000) { const r = await supabase.from("transactions_bancaires").select("id,date_operation,montant,apprenant_id,justificatif_id,categorie,statut,reference,banque,libelle").order("id").range(from, from + 999); if (r.error) throw r.error; ts.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break; }
        for (let from = 0; ; from += 1000) { const r = await supabase.from("justificatifs").select("id,facture_id,date_operation,montant_ttc,categorie,statut,url,nom_fichier").order("id").range(from, from + 999); if (r.error) throw r.error; rs.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break; }
        for (let from = 0; ; from += 1000) { const r = await supabase.from("facture_paiements").select("id,facture_id,montant,date_paiement,moyen_paiement,notes").order("id").range(from, from + 999); if (r.error) throw r.error; ds.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break; }
        for (let from = 0; ; from += 1000) { const r = await supabase.from("apprenant_paiements").select("id,apprenant_id,montant,date_paiement,moyen_paiement,formation,transaction_bancaire_id").order("id").range(from, from + 999); if (r.error) throw r.error; dossierDeclarations.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break; }
        for (let from = 0; ; from += 1000) { const r = await supabase.from("factures_supprimees").select("*").order("id").range(from, from + 999); if (r.error) throw r.error; corbeille.push(...(r.data ?? []) as TraceCorbeilleFacture[]); if ((r.data?.length ?? 0) < 1000) break; }
        for (let from = 0; ; from += 1000) { const r = await supabase.from("formations").select("id,nom").order("id").range(from, from + 999); if (r.error) throw r.error; catalogue.push(...(r.data ?? [])); if ((r.data?.length ?? 0) < 1000) break; }
        const masquees = new Set(suppressionsActives(corbeille).map((t) => t.facture_id));
        // Keep hidden invoice IDs in the bank exclusion boundary without showing retired obligations.
        const projection = projeterPaiementsPersonnels(fs.map((f) => masquees.has(f.id) ? { ...f, statut: "annulee" } : f), ps, ts, rs, ds, dossierDeclarations);
        if (actif) { setRows(projection); setFormations([...new Set([...catalogue.map((f) => f.nom), ...projection.map((r) => r.formation)])].filter(Boolean).sort()); }
      } catch { if (actif) { setRows([]); setErreur("Lecture incomplète des factures, rapprochements ou preuves : aucun solde n’est annoncé. Réessayez."); } }
      finally { if (actif) setCharge(false); }
    })(); return () => { actif = false; };
  }, [revision]);
  const changer = (key: keyof FiltresPaiements, value: string) => setFiltre((f) => ({ ...f, [key]: value }));
  const datesInvalides = !!filtre.debut && !!filtre.fin && filtre.debut > filtre.fin;
  const visibles = useMemo(() => datesInvalides ? [] : filtrerPaiementsPersonnels(rows, filtre), [rows, filtre, datesInvalides]);
  const total = totauxPaiementsPersonnels(visibles, filtre.anneeEncaissement, filtre.axeDates === "encaissement" ? filtre.debut : "", filtre.axeDates === "encaissement" ? filtre.fin : ""), global = totauxPaiementsPersonnels(rows, "toutes");
  const annees = [...new Set(["2026", ...rows.flatMap((r) => [r.dateFacture?.slice(0, 4), ...r.paiements.map((p) => p.date.slice(0, 4))])])].filter((v): v is string => !!v && /^\d{4}$/.test(v)).sort().reverse();
  const anneeOptions = [{ value: "toutes", label: "Toutes les années" }, ...annees.map((a) => ({ value: a, label: a }))];
  const personnes = [...new Map(rows.filter((r) => r.apprenantId).map((r) => [r.apprenantId, { value: r.apprenantId ?? "", label: `${r.prenom} ${r.nom}`.trim() }])).values()].sort((a, b) => a.label.localeCompare(b.label));
  const exporter = () => { const url = URL.createObjectURL(new Blob([exporterPaiementsPersonnels(visibles)], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = `paiements-hors-CPF-facturation-${filtre.anneeFacturation}-encaissement-${filtre.anneeEncaissement}.csv`; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); };
  return <section className="min-w-0 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Paiements personnels et autres financements</h2><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={charge} onClick={() => setRevision((v) => v + 1)}><RefreshCw className="mr-2 h-4 w-4" />Actualiser</Button><Button variant="outline" disabled={charge || !!erreur || datesInvalides} onClick={exporter}><Download className="mr-2 h-4 w-4" />Exporter CSV</Button></div></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Choix id="perso-annee-facture" titre="Année de facturation" value={filtre.anneeFacturation} options={anneeOptions} onChange={(v) => changer("anneeFacturation", v)} />
      <Choix id="perso-annee-encaissement" titre="Année d’encaissement" value={filtre.anneeEncaissement} options={anneeOptions} onChange={(v) => changer("anneeEncaissement", v)} />
      <Choix id="perso-formation" titre="Formation" value={filtre.formation} options={[{ value: "toutes", label: "Toutes les formations" }, ...formations.map((f) => ({ value: f, label: f }))]} onChange={(v) => changer("formation", v)} />
      <Choix id="perso-financement" titre="Financement" value={filtre.financement} options={[{ value: "tous", label: "Tous les financements hors CPF" }, ...[...new Set(rows.map((r) => r.financement))].sort().map((f) => ({ value: f, label: f }))]} onChange={(v) => changer("financement", v)} />
      <Choix id="perso-apprenant" titre="Apprenant" value={filtre.apprenant} options={[{ value: "tous", label: "Tous les apprenants" }, ...personnes]} onChange={(v) => changer("apprenant", v)} />
      <Choix id="perso-statut" titre="Statut" value={filtre.statut} options={[{ value: "tous", label: "Tous les statuts" }, ...["Payé", "Partiel", "Impayé", "À vérifier"].map((s) => ({ value: s, label: s }))]} onChange={(v) => changer("statut", v)} />
      <Choix id="perso-axe" titre="Dates filtrées" value={filtre.axeDates} options={[{ value: "facturation", label: "Dates de facturation" }, { value: "encaissement", label: "Dates d’encaissement" }]} onChange={(v) => changer("axeDates", v)} />
      <div className="grid grid-cols-2 gap-2"><div className="min-w-0"><Label htmlFor="perso-debut">Du</Label><Input id="perso-debut" type="date" value={filtre.debut} onChange={(e) => changer("debut", e.target.value)} /></div><div className="min-w-0"><Label htmlFor="perso-fin">Au</Label><Input id="perso-fin" type="date" value={filtre.fin} onChange={(e) => changer("fin", e.target.value)} /></div></div>
    </div>
    {charge ? <p role="status">Lecture des preuves de paiement…</p> : erreur ? <p role="alert" className="text-destructive">{erreur}</p> : datesInvalides ? <p role="alert" className="text-destructive">La date de fin précède la date de début.</p> : <>
      <p className="text-sm text-muted-foreground">Soldes globaux toutes années, avant filtres : reste calculable {euro(global.reste)} · trop-perçu calculable {euro(global.tropPercu)} · {global.aVerifier} lignes à vérifier. Les parts et affectations inconnues ne sont pas quantifiées.</p>
      <dl className="grid grid-cols-2 gap-4 border-y py-4 lg:grid-cols-6">{[["Dû hors CPF calculable — factures sélectionnées", visibles.some((r) => r.du !== null) ? total.du : null], [`Encaissé vérifié — ${filtre.anneeEncaissement}`, total.encaisse], ["Remboursé vérifié", total.rembourse], ["Reste global calculable des factures sélectionnées", visibles.some((r) => r.reste !== null) ? total.reste : null], ["Trop-perçu global calculable", visibles.some((r) => r.tropPercu !== null) ? total.tropPercu : null]].map(([label, value]) => <div key={String(label)}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-lg font-semibold">{euro(value === null ? null : Number(value))}</dd></div>)}<div><dt className="text-xs text-muted-foreground">À vérifier / lignes</dt><dd className="text-lg font-semibold">{total.aVerifier} / {visibles.length}</dd></div></dl>
      <div className="max-w-full overflow-x-auto"><Table><TableHeader><TableRow>{["Apprenant / formation", "Facture / financement", "Financeur / client facturé", "Dû hors CPF", "Encaissé / remboursé global", "Reste / trop-perçu global", "Statut et preuves", "Liens"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{visibles.map((r) => <TableRow key={r.id}>
        <TableCell className="min-w-40">{r.prenom} {r.nom}<span className="block text-xs text-muted-foreground">{r.formation}</span></TableCell>
        <TableCell className="min-w-40">{r.numero}<span className="block">{r.dateFacture || "Date absente"}</span><span className="block text-xs text-muted-foreground">{r.financement}</span></TableCell>
        <TableCell className="min-w-40 max-w-64 whitespace-normal break-words">{r.clientFacture || "Non renseigné"}</TableCell>
        <TableCell className="whitespace-nowrap">{euro(r.du)}</TableCell><TableCell className="whitespace-nowrap">{euro(r.encaisse)}<span className="block text-xs text-muted-foreground">Remboursé : {euro(r.rembourse)}</span></TableCell>
        <TableCell className="whitespace-nowrap">{euro(r.reste)}<span className="block text-xs text-muted-foreground">Trop-perçu : {euro(r.tropPercu)}</span></TableCell>
        <TableCell className="min-w-80"><span className={r.statut === "À vérifier" ? "font-semibold text-destructive" : "font-semibold"}>{r.statut}</span><details className="mt-2"><summary className="cursor-pointer">{r.paiements.length} paiements / observations</summary><ul className="space-y-3 py-2">{r.paiements.map((p) => <li key={p.id} className="text-sm">{p.date} · {p.mode} · {euro(p.montant)}<span className="block font-medium">{p.verifie ? "Preuve vérifiée" : "À vérifier — non compté"}</span><span className="block text-xs text-muted-foreground">{p.motif}</span>{p.transactionId && <Lien titre="Ouvrir la transaction bancaire" href={`/?section=comptabilite&onglet=rapprochement&transaction=${encodeURIComponent(p.transactionId)}`} />}{p.justificatifId && <Lien titre="Ouvrir les justificatifs" href={`/?section=comptabilite&onglet=justificatifs&justificatif=${encodeURIComponent(p.justificatifId)}`} />}</li>)}</ul></details><ul className="mt-2 space-y-1 text-xs text-muted-foreground">{r.motifs.map((m) => <li key={m}>{m}</li>)}</ul></TableCell>
        <TableCell>{r.apprenantId && <Lien titre="Ouvrir la fiche apprenant" href={`/?section=crm&apprenant=${encodeURIComponent(r.apprenantId)}`} />}{r.factureId && <Lien titre="Ouvrir la facture" href={`/?section=comptabilite&facture=${encodeURIComponent(r.factureId)}`} />}</TableCell>
      </TableRow>)}</TableBody></Table></div>{!visibles.length && <p className="text-sm text-muted-foreground">Aucune ligne dans ces filtres.</p>}
    </>}
  </section>;
}