import { clicLienPreuve, ouvrirLienPreuve } from "@/lib/qualiopi/lienStockage";
import { useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Printer, ExternalLink, Download, Plus } from "lucide-react";
import { toast } from "sonner";
import { STATUT_LABELS } from "@/lib/qualiopi/referentiel";
import { openPreuveFichier, type QualiopiEtat, type QualiopiPreuve } from "@/lib/qualiopi/data";
import { PreuveVignettes } from "./PreuveVignettes";
import { PreuveOrigineReferencee } from "./PreuveOrigineReferencee";
import { PreuveConsultation } from "./PreuveConsultation";
import { construireZipPreuves } from "@/lib/qualiopi/exportPreuvesIndicateur";
import { downloadBlob } from "@/lib/qualiopi/origineReference";
import { DISCOURS_AUDIT, GUIDE_REFERENCE } from "@/lib/qualiopi/discoursAudit";
import { MatriceIndicateur7 } from './MatriceIndicateur7';
import { NotesIndicateur } from './NotesIndicateur';
import { PreuveFormDialog } from './PreuveFormDialog';
import { useProchainsAudits, libelleAudit } from '@/lib/qualiopi/prochainsAudits';

const SITE_PUBLIC = ["/formation-vtc", "/formation-taxi", "/metier-vtc", "/qualite-accessibilite", "/"];

/** Relative proof links point either to the public site or to this CRM; never guess beyond these two hosts. */
export function lienCliquable(url: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (!url.startsWith("/")) return null;
  return SITE_PUBLIC.includes(url.split(/[?#]/)[0]) ? `https://ftransport.fr${url}` : `https://gestion.ftransport.fr${url}`;
}

const APERCU = 12;

interface Props { etats: Record<number, QualiopiEtat>; preuvesParIndicateur: Record<number, QualiopiPreuve[]>; onChanged?: () => void; auditId?: string | null; auditLibelle?: string }

export function PreparationAuditDiscours({ etats, preuvesParIndicateur, onChanged, auditId: auditForce, auditLibelle }: Props) {
  const { dernier } = useProchainsAudits();
  const [ajoutPour, setAjoutPour] = useState<number | null>(null);
  const [toutAfficher, setToutAfficher] = useState(false);
  const [ouverts, setOuverts] = useState<Record<number, boolean>>({});
  const [seul, setSeul] = useState<number | null>(null);
  const [zipEnCours, setZipEnCours] = useState<number | null>(null);

  const telechargerZip = async (n: number, preuves: QualiopiPreuve[]) => {
    setZipEnCours(n);
    try {
      const blob = await construireZipPreuves(n, preuves);
      downloadBlob(blob, `qualiopi-indicateur-${n}-${new Date().toISOString().slice(0, 10)}.zip`);
      toast.success("Archive des originaux lisibles téléchargée");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Archive impossible");
    } finally {
      setZipEnCours(null);
    }
  };

  // Render every proof synchronously, then open a single print dialog.
  const imprimer = () => { flushSync(() => { setSeul(null); setToutAfficher(true); }); window.print(); };
  // Individual print: same rendering (all proofs) restricted to one indicator; reset after the dialog closes.
  const imprimerUn = (n: number) => {
    flushSync(() => { setSeul(n); setOuverts((o) => ({ ...o, [n]: true })); });
    const fin = () => { setSeul(null); window.removeEventListener("afterprint", fin); };
    window.addEventListener("afterprint", fin);
    window.print();
  };
  const dateEdition = useMemo(() => new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" }), []);

  return (
    <div id="discours-audit" className="space-y-6" data-seul={seul ?? undefined}>
      <style>{`#discours-audit .discours-texte h4, #discours-audit .discours-texte p { color: hsl(var(--destructive)); }
      #discours-audit mark.def { background: hsl(var(--warning) / 0.28); color: inherit; padding: 1px 3px; border-radius: 3px; box-decoration-break: clone; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      @media print {
        #discours-audit .discours-texte { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body * { visibility: hidden !important; }
        #discours-audit, #discours-audit * { visibility: visible !important; }
        #discours-audit { position: absolute; left: 0; top: 0; width: 100%; }
        .no-print { display: none !important; }
        .indicateur-discours { break-inside: auto; page-break-before: always; }
        #discours-audit[data-seul] .indicateur-discours:not([data-imprime]), #discours-audit[data-seul] .entete-global { display: none !important; }
        #discours-audit[data-seul] .indicateur-discours { page-break-before: auto; }
        #discours-audit li, #discours-audit p { break-inside: avoid; }
        #discours-audit .preuve-vignettes figure { break-inside: avoid; }
        a[data-href]::after { content: " (" attr(data-href) ")"; font-size: 9px; word-break: break-all; }
      }`}</style>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2"><FileText className="w-5 h-5" />Préparation audit – discours</h2>
          <p className="text-sm text-muted-foreground">Audit du 03/12/2026 · édité le {dateEdition} · lecture seule : aucun statut ni aucune preuve n'est modifié ici.</p>
        </div>
        <div className="flex gap-2 no-print">
          <Button variant="outline" onClick={() => setToutAfficher((v) => !v)}>{toutAfficher ? "Aperçu des preuves" : "Afficher toutes les preuves"}</Button>
          <Button onClick={imprimer}><Printer className="w-4 h-4 mr-2" />Imprimer tout</Button>
        </div>
      </div>
      <div className="text-xs border rounded-lg p-3 bg-muted/40 space-y-1">
        <p><strong>Référence :</strong> {GUIDE_REFERENCE}</p>
        <p><strong>Légende des preuves :</strong> « Original archivé » = fichier présent dans l'espace privé Qualiopi ; « Constat / référence » = fiche sans fichier joint (déclaration, constat daté ou renvoi vers une source), qui n'est pas un original.</p>
        <p>Les résultats aux épreuves théoriques ne sont jamais présentés comme obtention de la certification finale. Un statut « Conforme » est une décision interne, pas celle du certificateur.</p>
      </div>
      <nav className="no-print flex flex-wrap gap-1">{DISCOURS_AUDIT.map((d) => <a key={d.numero} href={`#ind-${d.numero}`} className="text-xs border rounded px-2 py-1 hover:bg-muted">{d.numero}</a>)}</nav>

      {DISCOURS_AUDIT.map((d) => {
        const e = etats[d.numero];
        const preuves = (preuvesParIndicateur[d.numero] || []).filter((p) => !p.archivee);
        const avecFichier = preuves.filter((p) => (p.fichiers || []).length > 0).length;
        const datees = [...preuves].filter((p) => p.date_preuve).sort((a, b) => (b.date_preuve! > a.date_preuve! ? 1 : -1)).slice(0, 5);
        const montrerTout = toutAfficher || ouverts[d.numero];
        const visibles = montrerTout ? preuves : preuves.slice(0, APERCU);
        const na = e?.statut === "non_applicable" || e?.applicable === false;
        return (
          <Card key={d.numero} id={`ind-${d.numero}`} className="indicateur-discours" data-testid={`discours-${d.numero}`} data-imprime={seul === d.numero ? "" : undefined}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex flex-wrap items-center gap-2">
                Indicateur {d.numero}
                <Button size="sm" variant="outline" className="no-print" disabled={zipEnCours === d.numero} onClick={() => telechargerZip(d.numero, preuves)}>
                  <Download className="w-3 h-3 mr-1" />{zipEnCours === d.numero ? "Préparation de l'archive…" : "Télécharger les originaux (ZIP)"}
                </Button>
                <Button size="sm" variant="outline" className="no-print ml-auto order-last" onClick={() => imprimerUn(d.numero)}><Printer className="w-3 h-3 mr-1" />Imprimer cet indicateur</Button>
                <Badge variant="outline" className={na ? "font-bold text-destructive border-destructive" : ""}>Statut enregistré : {e ? STATUT_LABELS[e.statut] : "—"}</Badge>
                <Badge variant="outline">{preuves.length} preuve(s) · {avecFichier} original(aux) archivé(s)</Badge>
              </CardTitle>
              <p className="text-sm"><mark className="def">{d.intituleOfficiel}</mark></p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <section><h4 className="font-semibold">Exigence ({d.sourceNiveau === "V10" ? "niveau attendu, guide V10" : "niveau attendu, formulation V9 – non extraite de V10, à vérifier"})</h4><p>{d.niveauAttendu}</p></section>
              {na && <section className="border-l-4 border-muted-foreground pl-3"><h4 className="font-semibold">Justification de non-applicabilité</h4><p>{d.justificationNA ?? "Justification à reprendre des remarques enregistrées ci-dessous."}</p></section>}
              <NotesIndicateur numero={d.numero} auditId={auditForce !== undefined ? auditForce : (dernier?.id ?? null)} titre={auditLibelle ? `Mes notes — audit de ${auditLibelle}` : dernier ? `Mes notes — audit de ${libelleAudit(dernier)}` : "Mes notes"} />
              <section className="discours-texte"><h4 className="font-semibold">Mon discours</h4>{d.discours.map((t, i) => <p key={i} className="italic">« {t} »</p>)}</section>
              {d.numero === 7 && <details open={toutAfficher || seul === 7}><summary className="cursor-pointer font-semibold">Tableau référentiel / cours — version datée et exports</summary><MatriceIndicateur7 /></details>}
              {e?.script_auditeur && <section><h4 className="font-semibold">Script déjà enregistré dans la fiche</h4><p className="whitespace-pre-wrap">{e.script_auditeur}</p></section>}
              <section><h4 className="font-semibold">Questions probables et réponses</h4><ul className="space-y-1">{d.questions.map((q, i) => <li key={i}><strong>Q : {q.q}</strong><br /><strong>R :</strong> {q.r}</li>)}</ul></section>
              <section><h4 className="font-semibold">Exemples datés</h4>{datees.length ? <ul className="list-disc pl-5">{datees.map((p) => <li key={p.id}>{p.date_preuve} — {p.titre}</li>)}</ul> : <p className="text-muted-foreground">Aucune preuve datée enregistrée.</p>}</section>
              <section className="border-l-4 border-amber-400 pl-3"><h4 className="font-semibold">Réserves explicites</h4>
                {(d.reservesFixes || []).map((r, i) => <p key={i}>• {r}</p>)}
                {e?.points_vigilance && <p className="whitespace-pre-wrap">• {e.points_vigilance}</p>}
                {!d.reservesFixes?.length && !e?.points_vigilance && <p className="text-muted-foreground">Aucune réserve enregistrée.</p>}
              </section>
              {e?.remarques && <details open={toutAfficher || seul === d.numero}><summary className="cursor-pointer font-semibold">Remarques enregistrées (historique)</summary><p className="whitespace-pre-wrap text-xs mt-1">{e.remarques}</p></details>}
              <section><h4 className="font-semibold flex items-center gap-2">Preuves existantes ({preuves.length})<Button size="sm" variant="outline" className="no-print h-7 gap-1" onClick={() => setAjoutPour(d.numero)}><Plus className="w-3 h-3" /> Ajouter une preuve</Button></h4>
                <ol className="list-decimal pl-5 space-y-1">{visibles.map((p) => {
                  const url = lienCliquable(p.lien_url);
                  const fichiers = p.fichiers || [];
                  return <li key={p.id}>
                    <Badge variant="outline" className={fichiers.length ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}>{fichiers.length ? "Original archivé" : "Constat / référence"}</Badge>{" "}
                    <PreuveConsultation preuve={p} />{p.date_preuve ? ` (${p.date_preuve})` : ""}
                    {p.emplacement && <span className="block text-xs text-muted-foreground">Emplacement : {p.emplacement}</span>}
                    {url && <a href={url} data-href={url} target="_blank" rel="noreferrer" onClick={(e) => clicLienPreuve(e, url, (e) => toast.error((e as Error)?.message || "Ouverture impossible"))} className="text-xs text-primary underline inline-flex items-center gap-1">{p.lien_url} <ExternalLink className="w-3 h-3 no-print" /></a>}
                     <div className="mt-1"><PreuveVignettes preuve={p} lectureSeule /></div>
                     <PreuveOrigineReferencee preuve={p} />
                    {fichiers.map((f) => <button key={f.path} type="button" className="block text-xs text-primary underline text-left" onClick={() => openPreuveFichier(f).catch((err) => toast.error(err?.message || "Ouverture impossible"))}>Ouvrir l'original : {f.nom}{f.taille ? ` (${f.taille.toLocaleString("fr-FR")} octets)` : ""} — espace privé : {f.path}</button>)}
                  </li>;
                })}</ol>
                {!montrerTout && preuves.length > APERCU && <Button size="sm" variant="link" className="no-print" onClick={() => setOuverts((o) => ({ ...o, [d.numero]: true }))}>Afficher les {preuves.length} preuves</Button>}
              </section>
            </CardContent>
          </Card>
        );
      })}
    <PreuveFormDialog open={ajoutPour !== null} onOpenChange={(v) => { if (!v) setAjoutPour(null); }} indicateur={ajoutPour ?? 1} remplacePreuveId={null} onSaved={() => { onChanged?.(); }} />
    </div>
  );
}
