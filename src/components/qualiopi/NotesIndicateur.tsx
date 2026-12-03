import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

/** Personal audit notes; each save appends a new version (history kept). */
export function NotesIndicateur({ numero, titre = "Mes notes", placeholder = "Écrivez vos notes pour cet indicateur…", auditId = null }: { numero: number; titre?: string; placeholder?: string; auditId?: string | null }) {
  const [texte, setTexte] = useState("");
  const [enregistre, setEnregistre] = useState<{ contenu: string; created_at: string } | null>(null);
  const [charge, setCharge] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const [reprise, setReprise] = useState(false);
  useEffect(() => {
    setCharge(false);
    (async () => {
      let q = supabase.from("qualiopi_notes_audit").select("contenu, created_at").eq("indicateur", numero);
      q = auditId ? q.eq("audit_id", auditId) : q.is("audit_id", null);
      const { data, error } = await q.order("created_at", { ascending: false }).limit(1);
      if (error) { toast.error("Lecture des notes impossible"); return; }
      let n = data?.[0] ?? null;
      setEnregistre(n);
      let base = n?.contenu ?? "";
      setReprise(false);
      if (!n) {
        // Nouvel audit : reprendre la dernière note connue de cet indicateur (non enregistrée tant qu'on ne clique pas)
        const { data: prev } = await supabase.from("qualiopi_notes_audit").select("contenu").eq("indicateur", numero).order("created_at", { ascending: false }).limit(1);
        if (prev?.[0]?.contenu) { base = prev[0].contenu; setReprise(true); }
      }
      setTexte(base); setCharge(true);
    })();
  }, [numero, auditId]);

  const sauver = async () => {
    setEnvoi(true);
    const { data, error } = await supabase.from("qualiopi_notes_audit").insert({ indicateur: numero, contenu: texte, audit_id: auditId }).select("contenu, created_at").single();
    setEnvoi(false);
    if (error) { toast.error("Note non enregistrée : " + error.message); return; }
    setEnregistre(data); setReprise(false); toast.success("Note enregistrée");
  };

  const modifie = charge && (reprise || texte !== (enregistre?.contenu ?? ""));
  return (
    <section className="border rounded-md p-3 bg-yellow-50/60">
      <h4 className="font-semibold">{titre}</h4>
      <Textarea data-grand={numero === 0} className="no-print mt-1 min-h-[90px] data-[grand=true]:min-h-[360px]" value={texte} disabled={!charge} placeholder={placeholder} onChange={(e) => setTexte(e.target.value)} />
      <p className="hidden print:block whitespace-pre-wrap">{texte || "—"}</p>
      <div className="no-print flex items-center gap-2 mt-2">
        <Button size="sm" disabled={!modifie || envoi} onClick={sauver}>{envoi ? "Enregistrement…" : "Enregistrer la note"}</Button>
        <span className="text-xs text-muted-foreground">{enregistre ? `Dernière version : ${new Date(enregistre.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}` : "Aucune note enregistrée"}{reprise ? " · repris de la note précédente, à enregistrer" : modifie ? " · modifications non enregistrées" : ""}</span>
      </div>
    </section>
  );
}
