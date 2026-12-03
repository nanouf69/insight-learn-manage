import { clicLienPreuve, ouvrirLienPreuve } from "@/lib/qualiopi/lienStockage";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Play, Printer, RotateCcw, FileSpreadsheet } from "lucide-react";
import { csvCollecte, dansPeriode, LACUNES_COLLECTE, type PreuveCollectee } from "@/lib/qualiopi/collecte";

const db = supabase as any;

export function CollecteAutomatique() {
  const [regles, setRegles] = useState<any[]>([]);
  const [execs, setExecs] = useState<any[]>([]);
  const [echecs, setEchecs] = useState<any[]>([]);
  const [preuves, setPreuves] = useState<PreuveCollectee[]>([]);
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const charger = useCallback(async () => {
    const [r, e, f, p] = await Promise.all([
      db.from("qualiopi_collecte_regles").select("*").order("code"),
      db.from("qualiopi_collecte_executions").select("*").order("debut", { ascending: false }).limit(10),
      db.from("qualiopi_collecte_journal").select("id, regle, source_id, action, detail, created_at").in("action", ["echec", "source_inaccessible"]).order("created_at", { ascending: false }).limit(100),
      db.from("qualiopi_preuves").select("id, titre, collecte_regle, collecte_empreinte, date_evenement, collectee_le, source_table, source_id, lien_url, fichiers, remplace_preuve_id").not("collecte_regle", "is", null).order("collectee_le", { ascending: false }).limit(1000),
    ]);
    const err = r.error || e.error || f.error || p.error;
    if (err) { toast.error(`Lecture impossible : ${err.message}`); return; }
    setRegles(r.data ?? []); setExecs(e.data ?? []); setEchecs(f.data ?? []); setPreuves(p.data ?? []);
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const ind = useMemo(() => new Map(regles.map((r) => [r.code, r])), [regles]);
  const filtrees = useMemo(() => preuves.filter((p) => dansPeriode(p, du, au)), [preuves, du, au]);

  const lancer = async () => {
    setBusy("run");
    const { data, error } = await supabase.functions.invoke("qualiopi-collecte", { body: { declencheur: "manuel" } });
    setBusy(null);
    if (error) toast.error(`Collecte non exécutée : ${error.message}`); else toast.success(`Collecte ${data?.statut ?? ""}`);
    charger();
  };
  const relancer = async () => {
    setBusy("retry");
    const { data, error } = await db.rpc("qualiopi_collecte_relancer_echecs");
    setBusy(null);
    if (error) toast.error(error.message); else toast.success(`${data} élément(s) remis en file pour la prochaine collecte`);
    charger();
  };
  const exporter = () => {
    const blob = new Blob([csvCollecte(filtrees, (c) => ind.get(c)?.indicateurs ?? [])], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `collecte-qualiopi-${du || "debut"}-${au || "aujourdhui"}.csv`; a.click();
  };

  return (
    <div className="space-y-4 print:space-y-2" data-testid="collecte-auto">
      <Card>
        <CardHeader><CardTitle>Collecte automatique des preuves</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>Le serveur enregistre chaque événement concerné dès qu'il se produit, puis fait chaque nuit (2 h 15 UTC) un rapprochement complet. Une preuve collectée est <strong>reçue, non vérifiée</strong> : elle ne change aucun statut et ne vaut pas conformité.</p>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button onClick={lancer} disabled={!!busy}>{busy === "run" ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Play className="h-4 w-4 mr-1" />}Lancer une collecte maintenant</Button>
            <Button variant="outline" onClick={relancer} disabled={!!busy}><RotateCcw className="h-4 w-4 mr-1" />Relancer les échecs</Button>
            <Button variant="outline" onClick={exporter}><FileSpreadsheet className="h-4 w-4 mr-1" />Exporter (Excel/CSV)</Button>
            <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4 mr-1" />Imprimer le compte rendu</Button>
          </div>
          <div className="flex flex-wrap gap-3 items-end">
            <div><Label htmlFor="collecte-du">Période d'audit — du</Label><Input id="collecte-du" type="date" value={du} onChange={(e) => setDu(e.target.value)} /></div>
            <div><Label htmlFor="collecte-au">au</Label><Input id="collecte-au" type="date" value={au} onChange={(e) => setAu(e.target.value)} /></div>
            <span className="text-muted-foreground">Filtre sur la date de l'événement. {filtrees.length} preuve(s).</span>
          </div>
        </CardContent>
      </Card>

      <Card><CardHeader><CardTitle className="text-base">Sources surveillées</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left border-b"><th>Source</th><th>Indicateurs</th><th>Collectées</th><th>Dernier passage</th><th>État</th></tr></thead>
          <tbody>{regles.map((r) => (
            <tr key={r.code} className="border-b align-top"><td className="py-1">{r.libelle}{r.sensible && <Badge variant="outline" className="ml-1">accès restreint</Badge>}</td>
              <td>{r.indicateurs.join(", ")}</td><td>{preuves.filter((p) => p.collecte_regle === r.code).length}</td>
              <td>{r.derniere_execution ? new Date(r.derniere_execution).toLocaleString("fr-FR") : "jamais"}</td>
              <td>{!r.actif ? "désactivée" : r.derniere_erreur ? <span className="text-destructive">Source non accessible : {r.derniere_erreur}</span> : "OK"}</td></tr>))}</tbody></table></CardContent></Card>

      <Card><CardHeader><CardTitle className="text-base">Dernières exécutions</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">{execs.length === 0 ? "Aucune exécution." : execs.map((e) => (
          <div key={e.id}><strong>{new Date(e.debut).toLocaleString("fr-FR")}</strong> — {e.declencheur} — <span className={e.statut === "termine" ? "text-green-700" : "text-destructive"}>{e.statut}</span>
            {" "}<span className="text-muted-foreground">{Object.entries(e.compteurs ?? {}).map(([k, v]: any) => `${k}: ${Object.entries(v).map(([a, n]) => `${a} ${n}`).join(", ")}`).join(" · ")}</span>{e.erreur && ` — ${e.erreur}`}</div>))}</CardContent></Card>

      <Card><CardHeader><CardTitle className="text-base">Échecs et sources inaccessibles ({echecs.length})</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-1">{echecs.length === 0 ? "Aucun échec enregistré." : echecs.map((j) => (
          <div key={j.id}>{new Date(j.created_at).toLocaleString("fr-FR")} — {ind.get(j.regle)?.libelle ?? j.regle} — {j.source_id ?? ""} — <span className="text-destructive">{j.action === "source_inaccessible" ? "source non accessible" : "échec"}</span> : {j.detail}</div>))}</CardContent></Card>

      <Card><CardHeader><CardTitle className="text-base">Preuves collectées sur la période</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left border-b"><th>Événement</th><th>Collectée le</th><th>Indicateurs</th><th>Preuve</th><th>Empreinte</th></tr></thead>
          <tbody>{filtrees.slice(0, 300).map((p) => (
            <tr key={p.id} className="border-b align-top"><td>{p.date_evenement ? new Date(p.date_evenement).toLocaleDateString("fr-FR") : "inconnue"}</td>
              <td>{p.collectee_le ? new Date(p.collectee_le).toLocaleDateString("fr-FR") : ""}</td>
              <td>{(ind.get(p.collecte_regle)?.indicateurs ?? []).join(", ")}</td>
              <td>{p.lien_url ? <a className="underline text-primary" href={p.lien_url} target="_blank" rel="noreferrer" onClick={(e) => clicLienPreuve(e, p.lien_url!, (e) => toast.error((e as Error)?.message || "Ouverture impossible"))}>{p.titre}</a> : p.titre}{p.remplace_preuve_id && <Badge variant="outline" className="ml-1">nouvelle version</Badge>}{(p.fichiers?.length ?? 0) > 0 && <Badge variant="outline" className="ml-1">original archivé</Badge>}</td>
              <td className="font-mono text-xs">{p.collecte_empreinte?.slice(0, 12)}</td></tr>))}</tbody></table>
          {filtrees.length > 300 && <p className="text-xs text-muted-foreground mt-1">300 premières affichées ; l'export contient les {filtrees.length}.</p>}
          <p className="text-xs text-muted-foreground mt-2">Chaque preuve est aussi rattachée à ses indicateurs dans « Indicateurs et preuves » (fiches, discours et impressions), où l'original s'ouvre et se télécharge.</p></CardContent></Card>

      <Card><CardHeader><CardTitle className="text-base">Non collecté automatiquement (à fournir manuellement)</CardTitle></CardHeader>
        <CardContent><ul className="list-disc pl-5 text-sm space-y-1">{LACUNES_COLLECTE.map((l) => <li key={l}>{l}</li>)}</ul></CardContent></Card>
    </div>
  );
}
