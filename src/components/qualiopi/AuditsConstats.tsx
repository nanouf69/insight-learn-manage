import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

type Audit = { id: string; date_audit: string; heure_debut: string; heure_fin: string; type_audit: string; organisme: string; auditeur: string; lieu: string; prix_ht: number | null; prix_ttc: number | null; note: string; constat: string; created_at: string };
const VIDE = { date_audit: "", heure_debut: "", heure_fin: "", type_audit: "", organisme: "", auditeur: "", lieu: "", prix_ht: "", prix_ttc: "", note: "", constat: "" };
const euro = (v: number | null) => (v == null ? "—" : v.toLocaleString("fr-FR", { style: "currency", currency: "EUR" }));

/** Audit records (append-only): date, time, price, note and findings. */
export function AuditsConstats() {
  const [liste, setListe] = useState<Audit[]>([]);
  const [f, setF] = useState(VIDE);
  const [envoi, setEnvoi] = useState(false);
  const charger = () => supabase.from("qualiopi_audits").select("*").order("date_audit", { ascending: false }).order("created_at", { ascending: false })
    .then(({ data, error }) => { if (error) toast.error("Lecture des audits impossible"); else setListe((data ?? []) as Audit[]); });
  useEffect(() => { charger(); }, []);
  const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
  const sauver = async () => {
    if (!f.date_audit) { toast.error("La date de l'audit est obligatoire"); return; }
    const ht = num(f.prix_ht), ttc = num(f.prix_ttc);
    if ((ht != null && isNaN(ht)) || (ttc != null && isNaN(ttc))) { toast.error("Prix invalide"); return; }
    setEnvoi(true);
    const { error } = await supabase.from("qualiopi_audits").insert({ ...f, prix_ht: ht, prix_ttc: ttc });
    setEnvoi(false);
    if (error) { toast.error("Audit non enregistré : " + error.message); return; }
    toast.success("Audit enregistré"); setF(VIDE); charger();
  };
  const champ = (k: keyof typeof VIDE, label: string, type = "text") => (
    <label className="flex flex-col gap-1 text-sm font-medium">{label}
      <Input type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>);
  return (
    <div className="space-y-4">
      <Card className="no-print"><CardHeader><CardTitle>Nouvel audit — note et constat</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {champ("date_audit", "Date de l'audit *", "date")}
          {champ("heure_debut", "Heure de début", "time")}
          {champ("heure_fin", "Heure de fin", "time")}
          {champ("type_audit", "Type d'audit (initial, surveillance, renouvellement…)")}
          {champ("organisme", "Organisme certificateur")}
          {champ("auditeur", "Nom de l'auditeur")}
          {champ("lieu", "Lieu / modalité (sur site, à distance)")}
          {champ("prix_ht", "Prix HT (€)")}
          {champ("prix_ttc", "Prix TTC (€)")}
          {champ("note", "Note / résultat (ex. : 0 non-conformité, avis favorable)")}
          <label className="flex flex-col gap-1 text-sm font-medium">Constat (déroulé, écarts, remarques)
            <Textarea className="min-h-[140px]" value={f.constat} onChange={(e) => setF({ ...f, constat: e.target.value })} /></label>
          <div className="flex gap-2"><Button disabled={envoi} onClick={sauver}>{envoi ? "Enregistrement…" : "Enregistrer l'audit"}</Button>
            <Button variant="outline" onClick={() => window.print()}>Imprimer</Button></div>
          <p className="text-xs text-muted-foreground">Chaque enregistrement est conservé ; il n'est ni modifié ni supprimé.</p>
        </CardContent></Card>
      {liste.length === 0 && <p className="text-sm text-muted-foreground">Aucun audit enregistré.</p>}
      {liste.map((a) => (
        <Card key={a.id}><CardContent className="pt-4 text-sm space-y-1">
          <p className="font-semibold text-base">Audit du {new Date(a.date_audit + "T12:00:00").toLocaleDateString("fr-FR")}{a.heure_debut && ` · ${a.heure_debut}${a.heure_fin ? " – " + a.heure_fin : ""}`}{a.type_audit && ` · ${a.type_audit}`}</p>
          <p>Organisme : {a.organisme || "—"} · Auditeur : {a.auditeur || "—"} · Lieu : {a.lieu || "—"}</p>
          <p>Prix : {euro(a.prix_ht)} HT · {euro(a.prix_ttc)} TTC</p>
          <p className="font-semibold text-red-600">Note : {a.note || "—"}</p>
          <p className="whitespace-pre-wrap">Constat : {a.constat || "—"}</p>
          <p className="text-xs text-muted-foreground">Saisi le {new Date(a.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}</p>
        </CardContent></Card>))}
    </div>);
}
