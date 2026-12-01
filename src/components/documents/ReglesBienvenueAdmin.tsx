import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { lireVersionCourante, publierRegles, reglesActives, type RegleBienvenue } from "@/lib/bienvenueRegles";

const CLE = ["bienvenue-regles-courante"];

export function ReglesBienvenueAdmin() {
  const qc = useQueryClient();
  const { data: courante, isLoading, error, refetch } = useQuery({ queryKey: CLE, queryFn: lireVersionCourante });
  const [brouillon, setBrouillon] = useState<RegleBienvenue[]>([]);
  const [baseVersion, setBaseVersion] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Charge le serveur dans l'éditeur seulement si aucune modification locale n'est en cours.
  const modifie = baseVersion !== null && JSON.stringify(brouillon) !== JSON.stringify(courante?.regles ?? []);
  useEffect(() => {
    if (isLoading || error) return;
    if (baseVersion === null || (!modifie && (courante?.version ?? 0) !== baseVersion)) {
      setBrouillon(courante?.regles ?? []); setBaseVersion(courante?.version ?? 0);
    }
  }, [courante, isLoading, error]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ch = supabase.channel(`admin-bienvenue-regles-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "bienvenue_regles_versions" }, () => qc.invalidateQueries({ queryKey: CLE }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  const conflit = baseVersion !== null && courante && courante.version !== baseVersion;
  const maj = (i: number, p: Partial<RegleBienvenue>) => setBrouillon((b) => b.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const deplacer = (i: number, d: -1 | 1) => setBrouillon((b) => {
    const j = i + d; if (j < 0 || j >= b.length) return b;
    const n = [...b]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });

  const enregistrer = async () => {
    if (brouillon.some((r) => !r.texte.trim())) { toast.error("Chaque règle doit contenir un texte."); return; }
    setSaving(true);
    try {
      const v = await publierRegles(brouillon, baseVersion ?? 0);
      qc.setQueryData(CLE, v);
      setBrouillon(v.regles); setBaseVersion(v.version);
      toast.success(`Version ${v.version} enregistrée et relue sur le serveur.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally { setSaving(false); }
  };

  const apercu = reglesActives({ id: "", version: 0, created_at: "", regles: brouillon });

  if (isLoading) return <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>;
  if (error) return <div className="text-sm text-destructive">Lecture impossible. <Button variant="link" onClick={() => refetch()}>Réessayer</Button></div>;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Règles supplémentaires du document de bienvenue</CardTitle>
          <p className="text-sm text-muted-foreground">
            {courante
              ? <>Dernière sauvegarde confirmée : version {courante.version}, le {new Date(courante.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}</>
              : "Aucune règle enregistrée pour l’instant."}
            {modifie && <span className="ml-2 font-medium text-amber-600">• Modifications non enregistrées</span>}
          </p>
          <p className="text-xs text-muted-foreground">Les engagements existants restent affichés. Chaque enregistrement crée une nouvelle version ; les dossiers déjà envoyés et leurs PDF ne changent pas.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {conflit && (
            <div className="rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900">
              Une autre version ({courante?.version}) a été enregistrée ailleurs.
              <Button size="sm" variant="outline" className="ml-2" onClick={() => { setBrouillon(courante?.regles ?? []); setBaseVersion(courante?.version ?? 0); }}>
                <Undo2 className="h-4 w-4 mr-1" /> Charger cette version
              </Button>
            </div>
          )}
          {brouillon.length === 0 && <p className="text-sm text-muted-foreground">Aucune règle. Ajoutez-en une.</p>}
          {brouillon.map((r, i) => (
            <div key={r.id} className="rounded-md border p-3 space-y-2">
              <Textarea value={r.texte} onChange={(e) => maj(i, { texte: e.target.value })} placeholder="Texte de la règle à cocher" rows={3} />
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm"><Switch checked={r.actif} onCheckedChange={(v) => maj(i, { actif: v })} /> {r.actif ? "Active" : "Désactivée"}</label>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" aria-label="Monter" disabled={i === 0} onClick={() => deplacer(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Descendre" disabled={i === brouillon.length - 1} onClick={() => deplacer(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Supprimer" onClick={() => { if (confirm("Supprimer cette règle des prochaines versions ?")) setBrouillon((b) => b.filter((_, j) => j !== i)); }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-2">
            <Button variant="outline" onClick={() => setBrouillon((b) => [...b, { id: crypto.randomUUID(), texte: "", actif: true }])}><Plus className="h-4 w-4 mr-1" /> Ajouter une règle</Button>
            <Button onClick={enregistrer} disabled={saving || !modifie || !!conflit}>
              {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />} Enregistrer
            </Button>
            {modifie && <Button variant="ghost" onClick={() => setBrouillon(courante?.regles ?? [])}>Annuler les modifications</Button>}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Aperçu côté élève</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {apercu.length === 0 && <p className="text-sm text-muted-foreground">Aucune règle active : rien d’ajouté au parcours.</p>}
          {apercu.map((r) => (
            <div key={r.id} className="rounded-xl p-4 border-2 border-red-300 bg-red-50">
              <label className="flex items-start gap-3">
                <input type="checkbox" disabled className="mt-1 w-5 h-5" />
                <span className="text-sm font-medium whitespace-pre-line">{r.texte} <span className="text-red-600">*</span></span>
              </label>
            </div>
          ))}
          {apercu.length > 0 && <p className="text-xs text-muted-foreground">Cases obligatoires, non précochées : l’envoi du dossier reste bloqué tant qu’elles ne sont pas toutes cochées.</p>}
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Les 12 étapes du dossier de bienvenue</CardTitle></CardHeader>
        <CardContent>
          <ol className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-6">
            {ETAPES_BIENVENUE.map((e, i) => (
              <li key={e} className="rounded-xl border p-3 text-center">
                <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center mx-auto mb-1">{i + 1}</div>
                <span className="text-sm">{e}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground mt-3">Les règles supplémentaires ci-dessus s’affichent à l’étape 12 (Confirmation), avant la signature.</p>
        </CardContent>
      </Card>
      <ApercuEtapesEleve />
    </div>
  );
}

const ETAPES_BIENVENUE = ["Documents requis", "Inscription CMA", "Département", "Type d'épreuve", "Date d'examen", "Formulaire", "Mot de passe", "Validation email", "Activer compte", "Documents CMA", "Numéro dossier", "Confirmation"];

function ApercuEtapesEleve() {
  const [etape, setEtape] = useState(0);
  const [hauteur, setHauteur] = useState(1200);
  const url = etape === 0 ? "/bienvenue" : `/bienvenue/etape-${etape}`;
  const ajuster = (f: HTMLIFrameElement) => {
    const mesurer = () => {
      try {
        const d = f.contentDocument; if (!d) return;
        let h = d.documentElement.scrollHeight;
        d.querySelectorAll("*").forEach((el) => { const e = el as HTMLElement; if (e.scrollHeight > e.clientHeight + 5) h = Math.max(h, e.scrollHeight + e.getBoundingClientRect().top); });
        d.querySelectorAll<HTMLElement>("*").forEach((e) => { if (e.scrollHeight > e.clientHeight + 5) { e.style.overflow = "visible"; e.style.height = "auto"; e.style.maxHeight = "none"; } });
        setHauteur(Math.max(h, 1200) + 40);
      } catch { /* ignore */ }
    };
    mesurer();
    let n = 0;
    const t = setInterval(() => { mesurer(); if (++n > 10) clearInterval(t); }, 500);
  };
  return (
    <Card className="lg:col-span-2">
      <CardHeader><CardTitle>Ce que voit l’élève (aperçu, lecture seule)</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {["Accueil", ...ETAPES_BIENVENUE].map((e, i) => (
            <button key={e} type="button" onClick={() => setEtape(i)}
              className={`rounded-full border px-3 py-1 text-sm ${etape === i ? "bg-primary text-primary-foreground" : "bg-background"}`}>
              {i === 0 ? e : `${i}. ${e}`}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Page réelle affichée telle que l’élève la voit, sans ses données personnelles. Aucun clic n’est possible dans l’aperçu : rien n’est enregistré.</p>
        <iframe key={url} src={url} title={`Aperçu ${url}`} onLoad={(ev) => ajuster(ev.currentTarget)}
          className="w-full rounded-xl border pointer-events-none" style={{ height: hauteur }} tabIndex={-1} />
      </CardContent>
    </Card>
  );
}
