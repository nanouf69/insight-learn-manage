import { useEffect, useRef, useState } from "react";
import { jsPDF } from "jspdf";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad } from "@/components/onboarding/SignaturePad";
import { openPreuveFichier, type PreuveFichier } from "@/lib/qualiopi/data";

export const CRITERES_DIRIGEANT_I21 = [
  { id: "reglementation", label: "Réglementation T3P / TAXI / VTC" },
  { id: "pedagogie", label: "Pédagogie (animation présentielle et e-learning)" },
  { id: "conduite", label: "Conduite et sécurité routière" },
  { id: "gestion", label: "Gestion d’entreprise" },
  { id: "actualisation", label: "Actualisation des compétences (veille, formations suivies)" },
] as const;
const NIVEAUX = ["Insuffisant", "À renforcer", "Satisfaisant", "Très satisfaisant"];
export const SOURCE_DIRIGEANT_I21 = "evaluation_dirigeant_i21";
type Crit = Record<string, { niveau: string; preuve: string }>;

const vide = (): Crit => Object.fromEntries(CRITERES_DIRIGEANT_I21.map(c => [c.id, { niveau: "", preuve: "" }]));
async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function EvaluationDirigeantI21({ onChanged }: { onChanged: () => void }) {
  const [crit, setCrit] = useState<Crit>(vide);
  const [dateEval, setDateEval] = useState("");
  const [evaluateur, setEvaluateur] = useState("");
  const [qualite, setQualite] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [signature, setSignature] = useState("");
  const [confirme, setConfirme] = useState(false);
  const [nouvelle, setNouvelle] = useState(false);
  const [existantes, setExistantes] = useState<any[] | null>(null);
  const [erreurLecture, setErreurLecture] = useState("");
  const [busy, setBusy] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState("");
  const preuveId = useRef(crypto.randomUUID());
  const enCours = useRef(false);

  const charger = async () => {
    const { data, error } = await supabase.from("qualiopi_preuves").select("id,titre,date_preuve,fichiers,created_at")
      .eq("source_type", SOURCE_DIRIGEANT_I21).eq("archivee", false).order("created_at", { ascending: false });
    if (error) { setErreurLecture("Lecture des évaluations impossible : " + error.message); setExistantes(null); return null; }
    setErreurLecture(""); setExistantes(data ?? []); return data ?? [];
  };
  useEffect(() => { void charger(); }, []);

  const complet = CRITERES_DIRIGEANT_I21.every(c => crit[c.id].niveau) && dateEval && evaluateur.trim() && signature && confirme;
  const bloqueDoublon = (existantes?.length ?? 0) > 0 && !nouvelle;

  const enregistrer = async () => {
    if (enCours.current || !complet || existantes === null || bloqueDoublon) return;
    enCours.current = true; setBusy(true); setMessage("");
    try {
      const signeLe = new Date().toISOString();
      const doc = new jsPDF();
      let y = 18;
      const ligne = (t: string, size = 10, bold = false) => {
        doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size);
        for (const l of doc.splitTextToSize(t, 180)) { if (y > 280) { doc.addPage(); y = 18; } doc.text(l, 15, y); y += size * 0.5; }
        y += 1.5;
      };
      ligne("Évaluation des compétences du dirigeant — Qualiopi indicateur 21", 14, true);
      ligne("Personne évaluée : Naoufal GUENICHI (dirigeant / formateur interne)");
      ligne(`Date de l’évaluation : ${new Date(dateEval + "T12:00:00").toLocaleDateString("fr-FR")}`);
      ligne(`Évaluateur : ${evaluateur.trim()}${qualite.trim() ? " — " + qualite.trim() : ""}`);
      y += 3;
      for (const c of CRITERES_DIRIGEANT_I21) {
        ligne(c.label, 11, true);
        ligne(`Niveau : ${crit[c.id].niveau}`);
        ligne(`Preuves / justification : ${crit[c.id].preuve.trim() || "—"}`);
      }
      if (commentaire.trim()) { ligne("Commentaire", 11, true); ligne(commentaire.trim()); }
      y += 3;
      ligne(`Signé manuscritement le ${new Date(signeLe).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} (Paris).`);
      if (y > 230) { doc.addPage(); y = 18; }
      doc.addImage(signature, "PNG", 15, y, 70, 30);
      const buf = doc.output("arraybuffer");
      const empreinte = await sha256(buf);
      const path = `i21-dirigeant/${preuveId.current}.pdf`;
      const up = await supabase.storage.from("qualiopi-preuves").upload(path, new Blob([buf], { type: "application/pdf" }), { upsert: false, contentType: "application/pdf" });
      if (up.error && !/exist|duplicate/i.test(up.error.message)) throw new Error("Dépôt du PDF impossible : " + up.error.message);
      const fichier: PreuveFichier & { sha256: string } = { nom: `evaluation-dirigeant-i21-${dateEval}.pdf`, path, type: "application/pdf", taille: buf.byteLength, sha256: empreinte };
      const ins = await supabase.from("qualiopi_preuves").insert({
        id: preuveId.current, titre: `Évaluation des compétences du dirigeant I21 — ${dateEval}`,
        description: `Grille signée manuscritement par ${evaluateur.trim()} le ${signeLe}. ${CRITERES_DIRIGEANT_I21.length} critères. Empreinte PDF ${empreinte}.`,
        date_preuve: dateEval, fichiers: [fichier] as any, source_type: SOURCE_DIRIGEANT_I21,
        source_libelle: "Formulaire I21 dirigeant (CRM Qualiopi)", ref_key: `dirigeant-i21-evaluation:${preuveId.current}`,
        ce_que_demontre: "Évaluation signée des compétences du dirigeant ; ne vaut pas conformité automatique.",
      } as any);
      if (ins.error && ins.error.code !== "23505") throw new Error("Enregistrement de la preuve impossible : " + ins.error.message);
      const lien = await supabase.from("qualiopi_preuve_liens").upsert({ preuve_id: preuveId.current, indicateur: 21, justification: "Évaluation dirigeant signée" }, { onConflict: "preuve_id,indicateur" });
      if (lien.error) throw new Error("Rattachement à I21 impossible : " + lien.error.message);
      const relu = await supabase.from("qualiopi_preuves").select("id,fichiers").eq("id", preuveId.current).maybeSingle();
      const lienRelu = await supabase.from("qualiopi_preuve_liens").select("id").eq("preuve_id", preuveId.current).eq("indicateur", 21).maybeSingle();
      const f = (relu.data?.fichiers as any[])?.[0];
      if (relu.error || lienRelu.error || !lienRelu.data || f?.sha256 !== empreinte) throw new Error("Enregistrement non confirmé à la relecture ; rechargez avant de réessayer.");
      setMessage("Évaluation signée relue : PDF privé enregistré et preuve rattachée à I21. Le statut de l’indicateur n’a pas été modifié.");
      setCrit(vide()); setSignature(""); setConfirme(false); setNouvelle(false); setCommentaire("");
      preuveId.current = crypto.randomUUID();
      await charger(); onChanged();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Enregistrement impossible ; votre saisie est conservée.");
    } finally { enCours.current = false; setBusy(false); }
  };

  return <Card className="border-primary/40" data-testid="evaluation-dirigeant-i21">
    <CardHeader>
      <CardTitle className="text-lg">Évaluer et signer — compétences du dirigeant (I21)</CardTitle>
      <CardDescription>Aucun niveau prérempli. Chaque critère, la date réelle, l’évaluateur et la signature manuscrite sont obligatoires.</CardDescription>
      <div className="flex flex-wrap items-center gap-3 pt-2">
        {existantes === null
          ? <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold" data-testid="statut-i21">{erreurLecture ? "Statut inconnu (lecture impossible)" : "Chargement du statut…"}</span>
          : existantes.length > 0
            ? <span className="rounded-full bg-green-600 px-3 py-1 text-sm font-semibold text-white" data-testid="statut-i21">Signée ({existantes.length})</span>
            : <span className="rounded-full bg-destructive px-3 py-1 text-sm font-semibold text-destructive-foreground" data-testid="statut-i21">Non signée</span>}
        <Button size="lg" className="text-base font-bold" onClick={() => setOuvert(o => !o)} aria-expanded={ouvert}>
          {ouvert ? "Fermer le formulaire" : "Évaluer et signer mes compétences"}
        </Button>
      </div>
    </CardHeader>
    {ouvert && <CardContent className="space-y-4">
      {erreurLecture && <p className="text-sm text-destructive">{erreurLecture}</p>}
      {existantes && existantes.length > 0 && <div className="rounded-md border p-3 text-sm space-y-1">
        <p className="font-medium">Évaluations déjà signées ({existantes.length})</p>
        {existantes.map(e => <div key={e.id} className="flex items-center justify-between gap-2">
          <span>{e.titre}</span>
          {e.fichiers?.[0] && <Button size="sm" variant="outline" onClick={() => openPreuveFichier(e.fichiers[0])}>Ouvrir le PDF</Button>}
        </div>)}
        <label className="flex items-center gap-2 pt-2"><Checkbox checked={nouvelle} onCheckedChange={v => setNouvelle(v === true)} />Créer volontairement une nouvelle évaluation (l’ancienne reste conservée)</label>
      </div>}
      {CRITERES_DIRIGEANT_I21.map(c => <div key={c.id} className="space-y-2 rounded-md border p-3">
        <Label className="font-medium">{c.label}</Label>
        <Select value={crit[c.id].niveau} onValueChange={v => setCrit(p => ({ ...p, [c.id]: { ...p[c.id], niveau: v } }))}>
          <SelectTrigger aria-label={`Niveau — ${c.label}`}><SelectValue placeholder="Choisir un niveau" /></SelectTrigger>
          <SelectContent>{NIVEAUX.map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
        </Select>
        <Textarea placeholder="Preuves examinées / justification" value={crit[c.id].preuve} onChange={e => setCrit(p => ({ ...p, [c.id]: { ...p[c.id], preuve: e.target.value } }))} />
      </div>)}
      <div className="space-y-2"><Label htmlFor="i21d-date">Date réelle de l’évaluation</Label><Input id="i21d-date" type="date" value={dateEval} onChange={e => setDateEval(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="i21d-eval">Nom de l’évaluateur</Label><Input id="i21d-eval" value={evaluateur} onChange={e => setEvaluateur(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="i21d-qual">Qualité de l’évaluateur (facultatif)</Label><Input id="i21d-qual" value={qualite} onChange={e => setQualite(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="i21d-com">Commentaire (facultatif)</Label><Textarea id="i21d-com" value={commentaire} onChange={e => setCommentaire(e.target.value)} /></div>
      <div className="space-y-2"><Label>Signature manuscrite de l’évaluateur</Label><SignaturePad value={signature} onChange={setSignature} disabled={busy} /></div>
      <label className="flex items-start gap-2 text-sm"><Checkbox checked={confirme} onCheckedChange={v => setConfirme(v === true)} />Je confirme avoir réellement réalisé cette évaluation et signer moi-même.</label>
      <Button disabled={!complet || busy || existantes === null || bloqueDoublon} onClick={enregistrer}>{busy ? "Enregistrement…" : "Signer et enregistrer la preuve I21"}</Button>
      {message && <p className="text-sm" role="status">{message}</p>}
    </CardContent>}
  </Card>;
}
