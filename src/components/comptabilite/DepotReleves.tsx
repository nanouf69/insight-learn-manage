import { useRef, useState } from "react";
import { FileText, RefreshCw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { BANQUES_RELEVES, LIBELLE_TYPE, detecterReleve, importerLignesPersonnelles, type TypeCompte } from "@/lib/comptabilite/relevesPersonnels";

interface Attente {
  cle: string; fichier: File; type: TypeCompte | ""; banque: string; mois: string; notes: string; importer: boolean;
  banqueDetectee: boolean; moisDetecte: boolean; etat: "attente" | "en_cours" | "fait" | "erreur"; message: string;
}
const euros = (c: number) => (c / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const estPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const TAILLE_MAX = 20 * 1024 * 1024;

/** Dépôt de plusieurs relevés à la fois : rien n'est enregistré avant le clic sur « Enregistrer ». */
export default function DepotReleves({ onChange }: { onChange: () => void | Promise<void> }) {
  const [liste, setListe] = useState<Attente[]>([]);
  const [survol, setSurvol] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  const maj = (cle: string, p: Partial<Attente>) => setListe(l => l.map(x => x.cle === cle ? { ...x, ...p } : x));

  const ajouter = (fichiers: FileList | File[] | null) => {
    const nouveaux = Array.from(fichiers ?? []).map((fichier, i): Attente => {
      const d = detecterReleve(fichier.name);
      return { cle: `${Date.now()}-${i}-${fichier.name}`, fichier, type: "", banque: d.banque ?? "", mois: d.mois ?? "", notes: "", importer: estPdf(fichier),
        banqueDetectee: !!d.banque, moisDetecte: !!d.mois, etat: fichier.size > TAILLE_MAX ? "erreur" : "attente", message: fichier.size > TAILLE_MAX ? "Fichier de plus de 20 Mo : non déposé." : "" };
    });
    setListe(l => [...l, ...nouveaux]);
  };
  const manque = (x: Attente) => !x.type ? "type de compte" : !x.banque ? "banque" : !/^\d{4}-\d{2}$/.test(x.mois) ? "mois" : null;
  const aEnregistrer = liste.filter(x => x.etat === "attente" || (x.etat === "erreur" && x.fichier.size <= TAILLE_MAX));
  const prets = aEnregistrer.filter(x => !manque(x));

  const enregistrer = async () => {
    setOccupe(true);
    let deposes = 0;
    for (const x of prets) {
      maj(x.cle, { etat: "en_cours", message: "Dépôt en cours…" });
      try {
        const chemin = `${x.type}/${Date.now()}_${x.fichier.name.replace(/[^\w.\-]+/g, "_")}`;
        const envoi = await supabase.storage.from("releves-bancaires").upload(chemin, x.fichier, { contentType: x.fichier.type || undefined });
        if (envoi.error) throw envoi.error;
        const lien = await supabase.storage.from("releves-bancaires").createSignedUrl(chemin, 60 * 60 * 24 * 365);
        if (lien.error || !lien.data?.signedUrl) throw lien.error ?? new Error("Lien du fichier indisponible");
        const ecrit = await (supabase.from("releves_bancaires") as any)
          .insert({ nom_fichier: x.fichier.name, url: lien.data.signedUrl, mois_annee: x.mois, banque: x.banque, notes: x.notes.trim() || null, type_compte: x.type })
          .select("id,banque,type_compte,nom_fichier").single();
        if (ecrit.error) throw ecrit.error;
        deposes++;
        if (x.type === "personnel" && x.importer) {
          maj(x.cle, { message: "Relevé déposé. Lecture des lignes… (jusqu'à 30 secondes)" });
          try {
            const r = await importerLignesPersonnelles(ecrit.data, x.fichier);
            maj(x.cle, { etat: "fait", message: `Déposé — ${r.nombre} ligne(s) personnelle(s) importée(s) : entrées ${euros(r.entrees)}, sorties ${euros(r.sorties)}.` });
          } catch (e) {
            // Le relevé est bien déposé ; seules ses lignes manquent : ne pas le redéposer, relancer « Importer les lignes » depuis la liste.
            maj(x.cle, { etat: "fait", message: `Déposé, mais lignes NON importées : ${e instanceof Error ? e.message : "erreur"} Utilisez « Importer les lignes » dans la liste.` });
          }
        } else maj(x.cle, { etat: "fait", message: x.type === "personnel" ? "Déposé (lignes non importées)." : "Déposé. Les lignes de la société s'importent depuis le rapprochement bancaire." });
      } catch (e) {
        maj(x.cle, { etat: "erreur", message: `Non déposé : ${e instanceof Error ? e.message : "erreur inconnue"}` });
      }
    }
    setOccupe(false);
    if (deposes > 0) { toast.success(`${deposes} relevé(s) déposé(s).`); await onChange(); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><Upload className="h-5 w-5" /> Déposer des relevés de compte</CardTitle>
        <p className="text-sm text-muted-foreground">Plusieurs fichiers à la fois. La banque et le mois sont lus dans le nom du fichier quand c'est possible ; vérifiez-les, choisissez « Société » ou « Personnel », puis enregistrez. Les lignes d'un relevé personnel restent hors comptabilité de la société.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={cn("flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 transition-all", survol ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/50")}
          onDragOver={e => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)}
          onDrop={e => { e.preventDefault(); setSurvol(false); ajouter(e.dataTransfer.files); }} onClick={() => champ.current?.click()} data-testid="depot-releves-zone">
          <FileText className="h-8 w-8 text-primary" />
          <p className="font-medium">Glissez vos relevés ici (plusieurs possibles)</p>
          <p className="text-sm text-muted-foreground">ou cliquez pour parcourir vos fichiers — PDF, OFX, CSV, max 20 Mo chacun</p>
        </div>
        <input ref={champ} type="file" multiple accept=".pdf,.ofx,.csv,.xlsx,.qif" className="hidden" data-testid="depot-releves-fichiers"
          onChange={e => { ajouter(e.target.files); e.target.value = ""; }} />

        {liste.length > 0 && (
          <div className="space-y-3">
            {liste.map(x => {
              const fige = x.etat === "fait" || x.etat === "en_cours" || occupe;
              return (
                <div key={x.cle} className="rounded-md border p-3" data-testid="depot-releves-ligne">
                  <div className="flex flex-wrap items-end gap-2">
                    <span className="min-w-48 flex-1 break-all text-sm font-medium">{x.fichier.name}</span>
                    <label className="text-xs text-muted-foreground">Type de compte
                      <Select value={x.type} onValueChange={v => maj(x.cle, { type: v as TypeCompte })} disabled={fige}>
                        <SelectTrigger className={cn("h-9 w-36", !x.type && "border-amber-500")} aria-label="Type de compte"><SelectValue placeholder="À choisir" /></SelectTrigger>
                        <SelectContent>{(["societe", "personnel"] as TypeCompte[]).map(t => <SelectItem key={t} value={t}>{LIBELLE_TYPE[t]}</SelectItem>)}</SelectContent>
                      </Select>
                    </label>
                    <label className="text-xs text-muted-foreground">Banque {x.banqueDetectee ? "(détectée)" : ""}
                      <Select value={x.banque} onValueChange={banque => maj(x.cle, { banque, banqueDetectee: false })} disabled={fige}>
                        <SelectTrigger className={cn("h-9 w-44", !x.banque && "border-amber-500")} aria-label="Banque"><SelectValue placeholder="À choisir" /></SelectTrigger>
                        <SelectContent>{BANQUES_RELEVES.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent>
                      </Select>
                    </label>
                    <label className="text-xs text-muted-foreground">Mois {x.moisDetecte ? "(détecté)" : ""}
                      <Input type="month" className={cn("h-9 w-40", !x.mois && "border-amber-500")} value={x.mois} disabled={fige} aria-label="Mois"
                        onChange={e => maj(x.cle, { mois: e.target.value, moisDetecte: false })} />
                    </label>
                    <label className="text-xs text-muted-foreground">Notes
                      <Input className="h-9 w-44" value={x.notes} disabled={fige} onChange={e => maj(x.cle, { notes: e.target.value })} placeholder="Facultatif" />
                    </label>
                    {!fige && <Button variant="outline" size="sm" className="h-9" aria-label="Retirer de la liste" onClick={() => setListe(l => l.filter(y => y.cle !== x.cle))}><Trash2 className="h-3 w-3" /></Button>}
                  </div>
                  {x.type === "personnel" && estPdf(x.fichier) && x.etat !== "fait" && (
                    <label className="mt-2 flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={x.importer} disabled={fige} onChange={e => maj(x.cle, { importer: e.target.checked })} />
                      Importer aussi ses lignes, marquées « Personnel » (jamais dans le rapprochement, la TVA ni la comptabilité de la société)
                    </label>
                  )}
                  {x.etat === "attente" && manque(x) && <p className="mt-2 text-xs text-amber-700">À compléter avant l'enregistrement : {manque(x)}.</p>}
                  {x.message && <p className={cn("mt-2 text-xs", x.etat === "erreur" || /NON importées/.test(x.message) ? "font-medium text-destructive" : "text-muted-foreground")} data-testid="depot-releves-message">{x.message}</p>}
                </div>
              );
            })}
            {!occupe && aEnregistrer.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                Mettre tous les fichiers en attente en :
                {(["societe", "personnel"] as TypeCompte[]).map(t => (
                  <Button key={t} variant="outline" size="sm" className="h-7" onClick={() => setListe(l => l.map(x => x.etat === "fait" || x.etat === "en_cours" ? x : { ...x, type: t }))}>{LIBELLE_TYPE[t]}</Button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={enregistrer} disabled={occupe || prets.length === 0} className="gap-2" data-testid="depot-releves-enregistrer">
                {occupe ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Enregistrer {prets.length} relevé(s)
              </Button>
              {aEnregistrer.length > prets.length && <span className="text-xs text-amber-700">{aEnregistrer.length - prets.length} fichier(s) à compléter.</span>}
              {!occupe && liste.some(x => x.etat === "fait") && <Button variant="ghost" size="sm" onClick={() => setListe(l => l.filter(x => x.etat !== "fait"))}>Retirer de la liste ceux qui sont déposés</Button>}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
