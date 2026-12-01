import { useEffect, useRef, useState } from "react";
import { jsPDF } from "jspdf";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad } from "@/components/onboarding/SignaturePad";
import { openPreuveFichier, type PreuveFichier } from "@/lib/qualiopi/data";

/** Rôles déclarés par le dirigeant le 01/12/2026 ; preuves CRM indiquées pour chacun. */
export const ROLES_I18 = [
  { nom: "Naoufal GUENICHI", statut: "Actuel", role: "Dirigeant, responsable pédagogique et formateur (TAXI/VTC)", preuve: "Agenda : 141 créneaux du 16/03 au 26/10/2026 ; CV, diplômes" },
  { nom: "Albert AKONO", statut: "Actuel", role: "Intervenant externe — anglais", preuve: "Contrat-cadre signé 25/11/2026 ; agenda : 8 créneaux mars–mai 2026" },
  { nom: "Meryem BAISSA", statut: "Actuel", role: "Alternante — fonctions administratives", preuve: "Plan de développement des compétences 2026-2027" },
  { nom: "Rim TOUIL", statut: "Historique", role: "Ancienne intervenante externe TAXI/TA — ne travaille plus au centre", preuve: "Agenda : 34 créneaux mars–août 2026 ; confirmation dirigeant 25/11/2026" },
] as const;
export const SOURCE_ORGANIGRAMME_I18 = "organigramme_i18";

async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function OrganigrammeI18({ onChanged }: { onChanged: () => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [dateDoc, setDateDoc] = useState("");
  const [signataire, setSignataire] = useState("");
  const [coordination, setCoordination] = useState("");
  const [signature, setSignature] = useState("");
  const [confirme, setConfirme] = useState(false);
  const [nouvelle, setNouvelle] = useState(false);
  const [existantes, setExistantes] = useState<any[] | null>(null);
  const [erreurLecture, setErreurLecture] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const preuveId = useRef(crypto.randomUUID());
  const enCours = useRef(false);

  const charger = async () => {
    const { data, error } = await supabase.from("qualiopi_preuves").select("id,titre,fichiers,created_at")
      .eq("source_type", SOURCE_ORGANIGRAMME_I18).eq("archivee", false).order("created_at", { ascending: false });
    if (error) { setErreurLecture("Lecture impossible : " + error.message); setExistantes(null); return; }
    setErreurLecture(""); setExistantes(data ?? []);
  };
  useEffect(() => { void charger(); }, []);

  const complet = dateDoc && signataire.trim() && signature && confirme;
  const bloqueDoublon = (existantes?.length ?? 0) > 0 && !nouvelle;

  const enregistrer = async () => {
    if (enCours.current || !complet || existantes === null || bloqueDoublon) return;
    enCours.current = true; setBusy(true); setMessage("");
    try {
      const signeLe = new Date().toISOString();
      const doc = new jsPDF(); let y = 18;
      const ligne = (t: string, size = 10, bold = false) => {
        doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size);
        for (const l of doc.splitTextToSize(t, 180)) { if (y > 280) { doc.addPage(); y = 18; } doc.text(l, 15, y); y += size * 0.5; }
        y += 1.5;
      };
      ligne("Organigramme et fiche des rôles — Qualiopi indicateur 18", 14, true);
      ligne("SERVICES PRO / FTRANSPORT");
      ligne(`Date du document : ${new Date(dateDoc + "T12:00:00").toLocaleDateString("fr-FR")}`);
      y += 3;
      for (const r of ROLES_I18) { ligne(`${r.nom} — ${r.statut}`, 11, true); ligne(`Rôle : ${r.role}`); ligne(`Preuves CRM : ${r.preuve}`); }
      ligne("Coordination des acteurs", 11, true);
      ligne(coordination.trim() || "Coordination tracée par l'agenda des affectations et les traces d'intervention signées. Aucune réunion de coordination n'est déclarée dans ce document.");
      y += 3;
      ligne(`Signé manuscritement par ${signataire.trim()} le ${new Date(signeLe).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} (Paris).`);
      if (y > 230) { doc.addPage(); y = 18; }
      doc.addImage(signature, "PNG", 15, y, 70, 30);
      const buf = doc.output("arraybuffer");
      const empreinte = await sha256(buf);
      const path = `i18-organigramme/${preuveId.current}.pdf`;
      const up = await supabase.storage.from("qualiopi-preuves").upload(path, new Blob([buf], { type: "application/pdf" }), { upsert: false, contentType: "application/pdf" });
      if (up.error && !/exist|duplicate/i.test(up.error.message)) throw new Error("Dépôt du PDF impossible : " + up.error.message);
      const fichier: PreuveFichier & { sha256: string } = { nom: `organigramme-i18-${dateDoc}.pdf`, path, type: "application/pdf", taille: buf.byteLength, sha256: empreinte };
      const ins = await supabase.from("qualiopi_preuves").insert({
        id: preuveId.current, titre: `Organigramme et rôles I18 — signé ${dateDoc}`,
        description: `Organigramme signé manuscritement par ${signataire.trim()} le ${signeLe}. Empreinte PDF ${empreinte}.`,
        date_preuve: dateDoc, fichiers: [fichier] as any, source_type: SOURCE_ORGANIGRAMME_I18,
        source_libelle: "Formulaire organigramme I18 (CRM Qualiopi)", ref_key: `organigramme-i18:${preuveId.current}`,
        ce_que_demontre: "Organigramme et rôles signés ; ne vaut pas conformité automatique.",
      } as any);
      if (ins.error && ins.error.code !== "23505") throw new Error("Enregistrement impossible : " + ins.error.message);
      const lien = await supabase.from("qualiopi_preuve_liens").upsert({ preuve_id: preuveId.current, indicateur: 18, justification: "Organigramme signé" }, { onConflict: "preuve_id,indicateur" });
      if (lien.error) throw new Error("Rattachement à I18 impossible : " + lien.error.message);
      const relu = await supabase.from("qualiopi_preuves").select("fichiers").eq("id", preuveId.current).maybeSingle();
      const lienRelu = await supabase.from("qualiopi_preuve_liens").select("id").eq("preuve_id", preuveId.current).eq("indicateur", 18).maybeSingle();
      const f = (relu.data?.fichiers as any[])?.[0];
      if (relu.error || lienRelu.error || !lienRelu.data || f?.sha256 !== empreinte) throw new Error("Enregistrement non confirmé à la relecture ; rechargez avant de réessayer.");
      setMessage("Organigramme signé relu : PDF privé enregistré et rattaché à I18. Le statut n’a pas été modifié.");
      setSignature(""); setConfirme(false); setNouvelle(false);
      preuveId.current = crypto.randomUUID();
      await charger(); onChanged();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Enregistrement impossible ; votre saisie est conservée.");
    } finally { enCours.current = false; setBusy(false); }
  };

  return <Card className="border-primary/40" data-testid="organigramme-i18">
    <CardHeader>
      <CardTitle className="text-lg">Organigramme et fiche des rôles (I18)</CardTitle>
      <CardDescription>Rôles déclarés par le dirigeant, avec les preuves présentes dans le CRM. Date réelle, signataire et signature manuscrite obligatoires.</CardDescription>
      <div className="flex flex-wrap items-center gap-3 pt-2">
        {existantes === null
          ? <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">{erreurLecture ? "Statut inconnu (lecture impossible)" : "Chargement du statut…"}</span>
          : existantes.length > 0
            ? <span className="rounded-full bg-green-600 px-3 py-1 text-sm font-semibold text-white">Signé ({existantes.length})</span>
            : <span className="rounded-full bg-destructive px-3 py-1 text-sm font-semibold text-destructive-foreground">Non signé</span>}
        <Button size="lg" className="text-base font-bold" onClick={() => setOuvert(o => !o)} aria-expanded={ouvert}>
          {ouvert ? "Fermer le formulaire" : "Signer l’organigramme"}
        </Button>
      </div>
    </CardHeader>
    {ouvert && <CardContent className="space-y-4">
      {erreurLecture && <p className="text-sm text-destructive">{erreurLecture}</p>}
      {existantes && existantes.length > 0 && <div className="rounded-md border p-3 text-sm space-y-1">
        <p className="font-medium">Organigrammes déjà signés ({existantes.length})</p>
        {existantes.map(e => <div key={e.id} className="flex items-center justify-between gap-2">
          <span>{e.titre}</span>
          {e.fichiers?.[0] && <Button size="sm" variant="outline" onClick={() => openPreuveFichier(e.fichiers[0])}>Ouvrir le PDF</Button>}
        </div>)}
        <label className="flex items-center gap-2 pt-2"><Checkbox checked={nouvelle} onCheckedChange={v => setNouvelle(v === true)} />Créer volontairement une nouvelle version (l’ancienne reste conservée)</label>
      </div>}
      <div className="space-y-2">
        {ROLES_I18.map(r => <div key={r.nom} className={`rounded-md border p-3 text-sm ${r.statut === "Historique" ? "opacity-70" : ""}`}>
          <p className="font-semibold">{r.nom} <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs">{r.statut}</span></p>
          <p>{r.role}</p>
          <p className="text-muted-foreground">Preuves CRM : {r.preuve}</p>
        </div>)}
      </div>
      <div className="space-y-2"><Label htmlFor="i18-coord">Coordination des acteurs (facultatif, uniquement des faits réels)</Label><Textarea id="i18-coord" value={coordination} onChange={e => setCoordination(e.target.value)} placeholder="Laisser vide : le PDF indiquera agenda et traces signées, sans réunion déclarée." /></div>
      <div className="space-y-2"><Label htmlFor="i18-date">Date réelle du document</Label><Input id="i18-date" type="date" value={dateDoc} onChange={e => setDateDoc(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="i18-sig">Nom du signataire</Label><Input id="i18-sig" value={signataire} onChange={e => setSignataire(e.target.value)} /></div>
      <div className="space-y-2"><Label>Signature manuscrite</Label><SignaturePad value={signature} onChange={setSignature} disabled={busy} /></div>
      <label className="flex items-start gap-2 text-sm"><Checkbox checked={confirme} onCheckedChange={v => setConfirme(v === true)} />Je confirme que cet organigramme est exact et je signe moi-même.</label>
      <Button disabled={!complet || busy || existantes === null || bloqueDoublon} onClick={enregistrer}>{busy ? "Enregistrement…" : "Signer et enregistrer la preuve I18"}</Button>
      {message && <p className="text-sm" role="status">{message}</p>}
    </CardContent>}
  </Card>;
}
