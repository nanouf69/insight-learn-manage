import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { INDICATEURS } from "@/lib/qualiopi/referentiel";
import { MOIS, libelleAudit, useProchainsAudits } from "@/lib/qualiopi/prochainsAudits";
import { NotesIndicateur } from "./NotesIndicateur";

export function ProchainAudit() {
  const { audits, recharger, dernier } = useProchainsAudits();
  const [choisi, setChoisi] = useState<string | null>(null);
  const an = new Date().getFullYear();
  const [mois, setMois] = useState(String(new Date().getMonth() + 1));
  const [annee, setAnnee] = useState(String(an));
  const [libelle, setLibelle] = useState("");
  useEffect(() => { if (!choisi && dernier) setChoisi(dernier.id); }, [dernier, choisi]);
  const [avecNote, setAvecNote] = useState<Set<number>>(new Set());
  const [ajoutInd, setAjoutInd] = useState<string>("");
  useEffect(() => {
    supabase.from("qualiopi_notes_audit").select("indicateur, contenu, fichiers").then(({ data }) => {
      setAvecNote(new Set((data ?? []).filter((n) => (n.contenu ?? "").trim() || (Array.isArray(n.fichiers) && n.fichiers.length)).map((n) => n.indicateur)));
    });
  }, []);
  const visibles = INDICATEURS.filter((i) => avecNote.has(i.numero));
  const ajoutable = INDICATEURS.filter((i) => !avecNote.has(i.numero));
  const choixAjout = (
    <div className="flex items-center gap-2">
      <Select value={ajoutInd} onValueChange={(v) => { setAvecNote((s) => new Set(s).add(+v)); setAjoutInd(""); }}>
        <SelectTrigger className="w-80"><SelectValue placeholder="+ Ajouter une note pour un indicateur" /></SelectTrigger>
        <SelectContent>{ajoutable.map((i) => <SelectItem key={i.numero} value={String(i.numero)}>Indicateur {i.numero}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  const ajouter = async () => {
    const { data, error } = await supabase.from("qualiopi_prochains_audits").insert({ mois: +mois, annee: +annee, libelle: libelle.trim() || null }).select("id").single();
    if (error) { toast.error("Audit non enregistré : " + error.message); return; }
    toast.success("Audit ajouté"); setLibelle(""); await recharger(); setChoisi(data.id);
  };
  const audit = audits.find((a) => a.id === choisi) ?? null;

  return (
    <div className="space-y-4">
      <section className="border rounded-md p-3 space-y-2">
        <h4 className="font-semibold">Ajouter une date d'audit</h4>
        <div className="flex flex-wrap gap-2 items-center">
          <Select value={mois} onValueChange={setMois}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{MOIS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent></Select>
          <Select value={annee} onValueChange={setAnnee}><SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{Array.from({ length: 8 }, (_, i) => an - 2 + i).map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select>
          <Input className="w-64" placeholder="Précision (facultatif) : surveillance, renouvellement…" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
          <Button onClick={ajouter}>Ajouter l'audit</Button>
        </div>
      </section>
      {audits.length === 0 ? (
        <>
          <p className="text-sm text-muted-foreground">Aucune date d'audit enregistrée. Voici vos notes actuelles par indicateur ; ajoutez une date pour les rattacher à un audit.</p>
          <NotesIndicateur numero={0} titre="Notes générales" placeholder="Points à préparer, documents à rassembler…" />
          {choixAjout}
          {visibles.map((i) => <NotesIndicateur key={`s-${i.numero}`} numero={i.numero} titre={`Indicateur ${i.numero} — notes`} />)}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <span className="font-semibold">Audit :</span>
            <Select value={choisi ?? undefined} onValueChange={setChoisi}><SelectTrigger className="w-80"><SelectValue /></SelectTrigger>
              <SelectContent>{audits.map((a) => <SelectItem key={a.id} value={a.id}>{libelleAudit(a)}{a.id === dernier?.id ? " (dernier)" : ""}</SelectItem>)}</SelectContent></Select>
          </div>
          {audit && <>
            <h3 className="text-lg font-bold">Audit de {libelleAudit(audit)}</h3>
            <NotesIndicateur key={`g-${audit.id}`} numero={0} auditId={audit.id} titre="Notes générales" placeholder="Points à préparer, documents à rassembler…" />
            {choixAjout}
            {visibles.map((i) => <NotesIndicateur key={`${audit.id}-${i.numero}`} numero={i.numero} auditId={audit.id} titre={`Indicateur ${i.numero} — notes`} />)}
          </>}
        </>
      )}
    </div>
  );
}
