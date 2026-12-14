import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PRATIQUE_TYPES } from "@/lib/sessionTypes";
import { planEnregistrementJour, type SlotJour } from "./dayConfigPlan";

export type DayType = "formation_vtc" | "formation_taxi" | "examen_vtc" | "examen_taxi";

type Apprenant = { id: string; nom: string; prenom: string; formation_choisie: string | null };
type Slot = SlotJour;

interface Props {
  open: boolean;
  onClose: () => void;
  date: Date;
  initialType: DayType;
  initialSlots: Slot[];
  onSaved: () => void;
}

const toLocalDateKey = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const DEFAULT_SLOTS = ["08:30", "10:00", "11:30", "13:30", "15:00", "16:30"];

export function DayConfigDialog({ open, onClose, date, initialType, initialSlots, onSaved }: Props) {
  const [type, setType] = useState<DayType>(initialType);
  const [slots, setSlots] = useState<Slot[]>(initialSlots);
  const [allApprenants, setAllApprenants] = useState<Apprenant[]>([]);
  const [saving, setSaving] = useState(false);
  const [pickerOpenIdx, setPickerOpenIdx] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setType(initialType);
      setSlots(initialSlots);
    }
  }, [open, initialType, initialSlots]);

  useEffect(() => {
    if (!open) return;
    (async () => {
      // Pagination : Supabase limite à 1000 lignes par requête, certains apprenants
      // (ex. HAMID ARGA) n'apparaissaient pas dans la liste.
      const PAGE = 1000;
      let from = 0;
      const all: Apprenant[] = [];
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { data, error } = await supabase
          .from("apprenants")
          .select("id, nom, prenom, formation_choisie")
          .is("deleted_at", null)
          .order("nom")
          .order("id")
          .range(from, from + PAGE - 1);
        if (error || !data || data.length === 0) break;
        all.push(...data);
        if (data.length < PAGE) break;
        from += PAGE;
      }
      setAllApprenants(all);
    })();
  }, [open]);

  // Recherche insensible aux accents / à la casse (nom, prénom, ordre inversé)
  const normalize = (s: string) =>
    (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();


  const isExamen = type.startsWith("examen_");
  const isTaxi = type.endsWith("_taxi");
  const dateKey = toLocalDateKey(date);

  const addSlot = () => {
    const nextIdx = slots.length;
    const heure = DEFAULT_SLOTS[nextIdx % DEFAULT_SLOTS.length];
    setSlots([...slots, { apprenant_id: "", nom: "", prenom: "", heure }]);
  };

  const removeSlot = (i: number) => setSlots(slots.filter((_, idx) => idx !== i));

  const updateSlot = (i: number, patch: Partial<Slot>) => {
    setSlots(slots.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Seuls les ajouts, changements d'heure et retraits explicites sont écrits :
      // les autres candidats du jour restent tels quels.
      const { aEcrire, aRetirer } = planEnregistrementJour(initialSlots, slots);
      const validSlots = slots.filter((s) => s.apprenant_id && s.heure);

      if (isExamen) {
        // Pour un examen : date + heure sur la fiche des candidats ajoutés ou modifiés uniquement
        for (const s of aEcrire) {
          const formationLabel = isTaxi ? "TAXI" : "VTC";
          const updates: any = {
            date_examen_pratique: dateKey,
            heure_examen_pratique: s.heure,
          };
          const app = allApprenants.find((a) => a.id === s.apprenant_id);
          if (app && !(app.formation_choisie || "").toUpperCase().includes(formationLabel)) {
            updates.formation_choisie = formationLabel;
          }
          const { error } = await supabase.from("apprenants").update(updates).eq("id", s.apprenant_id);
          if (error) throw error;
        }
        if (aRetirer.length > 0) {
          toast.info("Les candidats retirés de la fenêtre restent inscrits : modifiez leur date d'examen depuis leur fiche.");
        }
        toast.success(`✅ ${aEcrire.length} candidat(s) ajouté(s) ou modifié(s) à l'examen ${isTaxi ? "TAXI" : "VTC"}`);
      } else {
        // Formation pratique : créer/maj une session
        const sessionType = isTaxi ? "TAXI" : "VTC";
        const sessionTypeValue = isTaxi ? "pratique_taxi" : "pratique_vtc";
        const sessionNom = `Formation pratique ${sessionType} - ${date.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}`;

        const { data: existing, error: lectureErr } = await supabase
          .from("sessions")
          .select("id, type_session")
          .in("type_session", PRATIQUE_TYPES)
          .eq("date_debut", dateKey)
          .order("created_at");
        if (lectureErr) throw lectureErr;

        // Session du même type en priorité ; sinon la session pratique déjà ouverte ce jour-là (jamais de doublon).
        let sessionId = (existing?.find((e: any) => e.type_session === sessionTypeValue) ?? existing?.[0])?.id;
        if (!sessionId) {
          if (aEcrire.length === 0) { onSaved(); onClose(); return; }
          const { data: created, error } = await supabase
            .from("sessions")
            .insert({
              nom: sessionNom,
              type_session: sessionTypeValue,
              date_debut: dateKey,
              date_fin: dateKey,
              statut: "planifiee",
            } as any)
            .select("id")
            .single();
          if (error) throw error;
          sessionId = created.id;
        }

        if (aRetirer.length > 0) {
          const { error } = await supabase.from("session_apprenants").delete().eq("session_id", sessionId).in("apprenant_id", aRetirer);
          if (error) throw error;
        }
        if (aEcrire.length > 0) {
          const ids = aEcrire.map((s) => s.apprenant_id);
          const { data: liens, error: liensErr } = await supabase
            .from("session_apprenants").select("apprenant_id").eq("session_id", sessionId).in("apprenant_id", ids);
          if (liensErr) throw liensErr;
          const dejaLies = new Set((liens || []).map((l: any) => l.apprenant_id));
          for (const s of aEcrire.filter((x) => dejaLies.has(x.apprenant_id))) {
            const { error } = await supabase.from("session_apprenants")
              .update({ heure_debut_personnalisee: s.heure } as any).eq("session_id", sessionId).eq("apprenant_id", s.apprenant_id);
            if (error) throw error;
          }
          const rows = aEcrire.filter((x) => !dejaLies.has(x.apprenant_id)).map((s) => ({
            session_id: sessionId!,
            apprenant_id: s.apprenant_id,
            heure_debut_personnalisee: s.heure,
          }));
          if (rows.length > 0) {
            const { error: linkErr } = await supabase.from("session_apprenants").insert(rows as any);
            if (linkErr) throw linkErr;
          }
        }
        toast.success(`✅ Session ${sessionType} enregistrée (${validSlots.length} apprenant(s))`);
      }
      onSaved();
      onClose();
    } catch (err: any) {
      toast.error("Erreur : " + (err.message || "Échec"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Configurer le {date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div>
            <Label>Type de journée</Label>
            <Select value={type} onValueChange={(v) => setType(v as DayType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="formation_vtc">🚗 Entraînement pratique VTC</SelectItem>
                <SelectItem value="formation_taxi">🚕 Entraînement pratique TAXI</SelectItem>
                <SelectItem value="examen_vtc">📋 Examen pratique VTC</SelectItem>
                <SelectItem value="examen_taxi">📋 Examen pratique TAXI</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Apprenants & horaires</Label>
              <Button size="sm" variant="outline" onClick={addSlot} className="gap-1">
                <Plus className="h-3.5 w-3.5" />
                Ajouter
              </Button>
            </div>

            {slots.length === 0 && (
              <p className="text-sm text-muted-foreground italic">Aucun apprenant. Cliquez sur « Ajouter ».</p>
            )}

            <div className="space-y-2">
              {slots.map((s, i) => (
                <div key={i} className="flex items-center gap-2 border border-border rounded-md p-2">
                  <Input
                    type="time"
                    value={s.heure}
                    onChange={(e) => updateSlot(i, { heure: e.target.value })}
                    className="w-28"
                  />
                  <Popover open={pickerOpenIdx === i} onOpenChange={(o) => setPickerOpenIdx(o ? i : null)}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="flex-1 justify-start font-normal">
                        <Search className="h-3.5 w-3.5 mr-2 opacity-60" />
                        {s.apprenant_id ? `${s.nom} ${s.prenom}` : "Sélectionner un apprenant…"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[380px] p-0" align="start">
                      <Command
                        filter={(value, search) => {
                          const q = normalize(search);
                          if (!q) return 1;
                          const v = normalize(value);
                          // « BEN TOURKIA » doit aussi se trouver en tapant « bentourkia ».
                          const colle = v.replace(/[\s'’-]+/g, "");
                          return q.split(/\s+/).every((t) => v.includes(t) || colle.includes(t.replace(/['’-]+/g, ""))) ? 1 : 0;
                        }}
                      >
                        <CommandInput placeholder="Rechercher nom ou prénom…" />
                        <CommandList>
                          <CommandEmpty>Aucun résultat</CommandEmpty>
                          <CommandGroup>
                            {allApprenants.map((a) => (
                              <CommandItem
                                key={a.id}
                                value={`${a.nom} ${a.prenom} ${a.prenom} ${a.nom} ${a.formation_choisie ?? ""} ${a.id}`}
                                onSelect={() => {
                                  updateSlot(i, { apprenant_id: a.id, nom: a.nom, prenom: a.prenom });
                                  setPickerOpenIdx(null);
                                }}
                              >
                                {a.nom} {a.prenom}
                                <span className="ml-auto text-xs text-muted-foreground">
                                  {a.formation_choisie}
                                </span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <Button size="icon" variant="ghost" onClick={() => removeSlot(i)} className="h-8 w-8">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
