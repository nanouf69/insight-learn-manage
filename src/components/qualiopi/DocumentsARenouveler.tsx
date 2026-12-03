import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { personneRenouvelable } from "./renouvellementPerimetre";

// Inventaire des documents intervenants à renouveler. Lecture des données réelles,
// brouillons non signés seulement : aucun envoi ni engagement juridique depuis cet écran.

type Ligne = {
  cle: string; personne: string; categorie: string; type_doc: string; indicateurs: number[];
  source_table: string | null; source_id: string | null; dernier_titre: string | null;
  date_signature: string | null; echeance: string | null; statut: string; motif: string | null;
  brouillon_id: string | null; brouillon_prepare_le: string | null; rappel_j30_le: string | null; rappel_j7_le: string | null; detecte_le: string;
};
const TYPES: Record<string, string> = { competences: "Fiche de compétences", satisfaction: "Enquête de satisfaction intervenant", contrat: "Contrat de prestation" };
const CATS: Record<string, string> = { prestataire_externe: "Prestataire externe", interne: "Interne (statut salarié non vérifié)", fournisseur: "Fournisseur", a_verifier: "À vérifier" };
const STATUTS: Record<string, { l: string; c: string }> = {
  a_renouveler: { l: "À renouveler", c: "bg-orange-100 text-orange-800 border-orange-300" },
  a_signer: { l: "À signer", c: "bg-blue-100 text-blue-800 border-blue-300" },
  a_jour: { l: "À jour", c: "bg-green-100 text-green-800 border-green-300" },
  a_verifier: { l: "À vérifier", c: "bg-red-100 text-red-800 border-red-300 font-bold" },
};
const fr = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");

export function DocumentsARenouveler() {
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [chargement, setChargement] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [delais, setDelais] = useState({ c: 12, s: 12 });
  const [historique, setHistorique] = useState<{ titre: string; docs: any[] } | null>(null);

  const charger = useCallback(async () => {
    setChargement(true);
    const [{ data, error }, { data: cfg }] = await Promise.all([
      supabase.from("qualiopi_renouvellements_suivi").select("*").order("personne").order("type_doc"),
      supabase.from("qualiopi_renouvellements_config").select("delai_competences_mois, delai_satisfaction_mois").eq("id", 1).maybeSingle(),
    ]);
    if (error) toast.error("Lecture impossible : " + error.message);
    setLignes(((data ?? []) as Ligne[]).filter((ligne) => personneRenouvelable(ligne.personne)));
    if (cfg) setDelais({ c: cfg.delai_competences_mois, s: cfg.delai_satisfaction_mois });
    setChargement(false);
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const detecter = async () => {
    setBusy("detecter");
    const { error } = await supabase.rpc("qualiopi_renouvellements_detecter");
    setBusy(null);
    if (error) return toast.error("Détection impossible : " + error.message);
    toast.success("Inventaire actualisé (aucun envoi)"); charger();
  };
  const enregistrerDelais = async () => {
    const { error } = await supabase.from("qualiopi_renouvellements_config")
      .update({ delai_competences_mois: delais.c, delai_satisfaction_mois: delais.s, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) return toast.error("Enregistrement impossible : " + error.message);
    toast.success("Délais enregistrés"); detecter();
  };
  const preparer = async (l: Ligne) => {
    setBusy(l.cle);
    const { error } = await supabase.rpc("qualiopi_renouvellement_brouillon", { _cle: l.cle });
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success("Brouillon non signé préparé — champs à vérifier, rien n'est envoyé"); charger();
  };
  const voirHistorique = async (l: Ligne) => {
    let docs: any[] = [];
    if (l.source_table === "contrats_fournisseurs") {
      const { data: src } = await supabase.from("contrats_fournisseurs").select("fournisseur_id").eq("id", l.source_id!).maybeSingle();
      const { data } = await supabase.from("contrats_fournisseurs").select("id, titre, status, sent_at, signed_at, created_at").eq("fournisseur_id", src?.fournisseur_id ?? "").order("created_at");
      docs = (data ?? []).map((d) => ({ id: d.id, nom: d.titre, statut: d.status, signed_at: d.signed_at, created_at: d.created_at }));
    } else if (l.source_id) {
      const { data: src } = await supabase.from("documents_a_signer").select("modele_code, identite_figee").eq("id", l.source_id).maybeSingle();
      const fid = (src?.identite_figee as any)?.formateur_id;
      if (src?.modele_code && fid) {
        const { data } = await supabase.from("documents_a_signer").select("id, nom, statut, signed_at, created_at").eq("modele_code", src.modele_code).eq("identite_figee->>formateur_id", fid).order("created_at");
        docs = data ?? [];
      }
    }
    setHistorique({ titre: `${l.personne} — ${TYPES[l.type_doc]}`, docs });
  };

  const compte = (s: string) => lignes.filter((l) => l.statut === s).length;
  return (
    <div className="space-y-4">
      <div className="rounded-lg border p-4 space-y-3">
        <h2 className="text-lg font-semibold">Documents à renouveler</h2>
        <p className="text-sm text-muted-foreground">Inventaire tiré des fiches formateurs, documents signés et contrats réellement enregistrés. La revue périodique des compétences et de la satisfaction est un choix interne paramétrable, pas une obligation réglementaire annuelle. Les contrats suivent leurs clauses réelles ; aucun contrat n'est renouvelé, envoyé ni signé automatiquement. Les brouillons sont des copies non signées des anciens modèles, les originaux ne sont jamais modifiés. Rappels internes automatiques à J-30 et J-7.</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">Revue compétences (mois)<Input type="number" min={1} max={60} className="w-28" value={delais.c} onChange={(e) => setDelais({ ...delais, c: Number(e.target.value) })} /></label>
          <label className="text-sm">Revue satisfaction (mois)<Input type="number" min={1} max={60} className="w-28" value={delais.s} onChange={(e) => setDelais({ ...delais, s: Number(e.target.value) })} /></label>
          <Button variant="outline" onClick={enregistrerDelais}>Enregistrer les délais</Button>
          <Button onClick={detecter} disabled={busy === "detecter"}>{busy === "detecter" ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <RefreshCw className="w-4 h-4 mr-1" />}Actualiser l'inventaire</Button>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">{Object.entries(STATUTS).map(([k, v]) => <span key={k} className={`px-2 py-0.5 rounded border ${v.c}`}>{v.l} : {compte(k)}</span>)}</div>
      </div>
      {chargement ? <Loader2 className="w-6 h-6 animate-spin" /> : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted"><tr>{["Personne", "Type", "Document", "Dernier document", "Signé le", "Échéance", "Statut", "Actions"].map((h) => <th key={h} className="text-left p-2">{h}</th>)}</tr></thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.cle} className="border-t align-top">
                  <td className="p-2 font-medium">{l.personne}</td>
                  <td className="p-2">{CATS[l.categorie] ?? l.categorie}</td>
                  <td className="p-2">{TYPES[l.type_doc]}<div className="text-xs text-muted-foreground">Ind. {l.indicateurs.join("/")}</div></td>
                  <td className="p-2">{l.dernier_titre ?? "Aucun"}<div className="text-xs text-muted-foreground">{l.motif}</div>
                    {l.brouillon_id && <div className="text-xs text-blue-700">Brouillon non signé préparé le {fr(l.brouillon_prepare_le)} — à vérifier</div>}</td>
                  <td className="p-2">{fr(l.date_signature)}</td>
                  <td className="p-2">{fr(l.echeance)}{l.rappel_j30_le && <div className="text-xs">Rappel J-30 fait</div>}{l.rappel_j7_le && <div className="text-xs">Rappel J-7 fait</div>}</td>
                  <td className="p-2"><Badge variant="outline" className={STATUTS[l.statut]?.c}>{STATUTS[l.statut]?.l ?? l.statut}</Badge></td>
                  <td className="p-2 space-y-1">
                    <Button size="sm" variant="outline" className="w-full" disabled={busy === l.cle || l.source_table !== "documents_a_signer" || !!l.brouillon_id} onClick={() => preparer(l)}>Préparer</Button>
                    <Button size="sm" variant="outline" className="w-full" disabled title="L'envoi se fait après validation administrateur depuis CRM > Formateurs > fiche de l'intervenant">{l.type_doc === "satisfaction" ? "Envoyer le questionnaire" : "Envoyer pour signature"}</Button>
                    <Button size="sm" variant="ghost" className="w-full" disabled={!l.source_id} onClick={() => voirHistorique(l)}>Historique</Button>
                  </td>
                </tr>
              ))}
              {!lignes.length && <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">Aucun document détecté.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Envoi : réservé à une validation administrateur depuis la fiche de l'intervenant (CRM &gt; Formateurs). Les documents signés et réponses finalisées remontent automatiquement dans cet inventaire et dans les preuves Qualiopi via la collecte quotidienne.</p>
      <Dialog open={!!historique} onOpenChange={(o) => !o && setHistorique(null)}>
        <DialogContent><DialogHeader><DialogTitle>Historique — {historique?.titre}</DialogTitle></DialogHeader>
          <ul className="text-sm space-y-1">{historique?.docs.map((d) => <li key={d.id}>{fr(d.created_at)} — {d.nom} — {d.statut}{d.signed_at ? ` — signé le ${fr(d.signed_at)}` : ""}</li>)}
            {!historique?.docs.length && <li>Aucun document lisible.</li>}</ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
