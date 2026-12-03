import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Download, Paperclip, X } from "lucide-react";
import { downloadBlob } from "@/lib/qualiopi/origineReference";

type Fichier = { path: string; nom: string; taille?: number; ajoute_le: string };
type Version = { contenu: string; created_at: string; fichiers: Fichier[] };
const asFichiers = (v: unknown): Fichier[] => (Array.isArray(v) ? (v as Fichier[]) : []);

/** Personal audit notes; each save appends a new version (history kept), attached files are kept in private storage. */
export function NotesIndicateur({ numero, titre = "Mes notes", placeholder = "Écrivez vos notes pour cet indicateur…", auditId = null }: { numero: number; titre?: string; placeholder?: string; auditId?: string | null }) {
  const [texte, setTexte] = useState("");
  const [fichiers, setFichiers] = useState<Fichier[]>([]);
  const [enregistre, setEnregistre] = useState<Version | null>(null);
  const [charge, setCharge] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [reprise, setReprise] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCharge(false);
    (async () => {
      let q = supabase.from("qualiopi_notes_audit").select("contenu, created_at, fichiers").eq("indicateur", numero);
      q = auditId ? q.eq("audit_id", auditId) : q.is("audit_id", null);
      const { data, error } = await q.order("created_at", { ascending: false }).limit(1);
      if (error) { toast.error("Lecture des notes impossible"); return; }
      const n = data?.[0] ? { ...data[0], fichiers: asFichiers(data[0].fichiers) } : null;
      setEnregistre(n); setReprise(false);
      let base = n?.contenu ?? ""; let fs = n?.fichiers ?? [];
      if (!n) {
        const { data: prev } = await supabase.from("qualiopi_notes_audit").select("contenu, fichiers").eq("indicateur", numero).order("created_at", { ascending: false }).limit(1);
        if (prev?.[0] && (prev[0].contenu || asFichiers(prev[0].fichiers).length)) { base = prev[0].contenu; fs = asFichiers(prev[0].fichiers); setReprise(true); }
      }
      setTexte(base); setFichiers(fs); setCharge(true);
    })();
  }, [numero, auditId]);

  const enregistrer = async (contenu: string, fs: Fichier[]) => {
    setEnvoi(true);
    const { data, error } = await supabase.from("qualiopi_notes_audit").insert({ indicateur: numero, contenu, audit_id: auditId, fichiers: fs }).select("contenu, created_at, fichiers").single();
    setEnvoi(false);
    if (error) { toast.error("Note non enregistrée : " + error.message); return false; }
    setEnregistre({ ...data, fichiers: asFichiers(data.fichiers) }); setFichiers(fs); setReprise(false); toast.success("Note enregistrée");
    return true;
  };

  const ajouterFichiers = async (liste: FileList | null) => {
    if (!liste?.length) return;
    setEnvoi(true);
    const nouveaux: Fichier[] = [];
    for (const f of Array.from(liste)) {
      const path = `notes-audit/${numero}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
      const { error } = await supabase.storage.from("qualiopi-preuves").upload(path, f, { contentType: f.type || undefined });
      if (error) { toast.error(`${f.name} : envoi impossible (${error.message})`); continue; }
      nouveaux.push({ path, nom: f.name, taille: f.size, ajoute_le: new Date().toISOString() });
    }
    setEnvoi(false);
    if (inputRef.current) inputRef.current.value = "";
    if (nouveaux.length) await enregistrer(texte, [...fichiers, ...nouveaux]);
  };

  const ouvrir = async (f: Fichier) => {
    const { data, error } = await supabase.storage.from("qualiopi-preuves").download(f.path);
    if (error || !data) { toast.error("Téléchargement impossible : " + (error?.message ?? "fichier introuvable")); return; }
    downloadBlob(data, f.nom);
  };

  // Retirer = nouvelle version sans ce fichier ; le fichier reste dans le stockage et dans l'historique.
  const retirer = (f: Fichier) => { if (confirm(`Retirer « ${f.nom} » de la note ? (le fichier est conservé dans l'historique)`)) enregistrer(texte, fichiers.filter((x) => x.path !== f.path)); };

  const modifie = charge && (reprise || texte !== (enregistre?.contenu ?? ""));
  return (
    <section className="border rounded-md p-3 bg-yellow-50/60">
      <h4 className="font-semibold">{titre}</h4>
      <Textarea data-grand={numero === 0} className="no-print mt-1 min-h-[90px]" value={texte} disabled={!charge} placeholder={placeholder} onChange={(e) => setTexte(e.target.value)} />
      <p className="hidden print:block whitespace-pre-wrap">{texte || "—"}</p>
      {fichiers.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {fichiers.map((f) => (
            <li key={f.path} className="flex items-center gap-2">
              <Paperclip className="w-3 h-3" />
              <button type="button" className="underline text-primary" onClick={() => ouvrir(f)}>{f.nom}</button>
              <button type="button" className="no-print text-primary" title="Télécharger" onClick={() => ouvrir(f)}><Download className="w-3 h-3" /></button>
              <span className="text-xs text-muted-foreground">{new Date(f.ajoute_le).toLocaleDateString("fr-FR")}</span>
              <button type="button" className="no-print text-muted-foreground hover:text-destructive" title="Retirer de la note" onClick={() => retirer(f)}><X className="w-3 h-3" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="no-print flex flex-wrap items-center gap-2 mt-2">
        <Button size="sm" disabled={!modifie || envoi} onClick={() => enregistrer(texte, fichiers)}>{envoi ? "Enregistrement…" : "Enregistrer la note"}</Button>
        <input ref={inputRef} type="file" multiple className="hidden" onChange={(e) => ajouterFichiers(e.target.files)} />
        <Button size="sm" variant="outline" className="gap-1" disabled={!charge || envoi} onClick={() => inputRef.current?.click()}><Paperclip className="w-3 h-3" /> Ajouter un document</Button>
        <span className="text-xs text-muted-foreground">{enregistre ? `Dernière version : ${new Date(enregistre.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}` : "Aucune note enregistrée"}{reprise ? " · repris de la note précédente, à enregistrer" : modifie ? " · modifications non enregistrées" : ""}</span>
      </div>
    </section>
  );
}
