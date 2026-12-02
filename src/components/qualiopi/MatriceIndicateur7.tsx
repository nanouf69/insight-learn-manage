import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { FileDown, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { COUVERTURES, ENTETES_MATRICE, cellulesMatrice, filtrerMatrice, filtrerVersionParcours, versionMatrice, verificationMatrice, bilanMatrice, VERSION_ANCIENNE, type LigneMatrice } from './matrice';
import { lirePagesQualiopi } from '@/lib/qualiopi/lectureComplete';

export function MatriceIndicateur7() {
  const [rows, setRows] = useState<LigneMatrice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [matiere, setMatiere] = useState('all');
  const [couverture, setCouverture] = useState('all');
  const [recherche, setRecherche] = useState('');
  const [version, setVersion] = useState('');
  const [parcours, setParcours] = useState('all');
  const charger = async () => {
    setLoading(true); setError('');
    try {
      const data = await lirePagesQualiopi((from, to) => supabase.from('qualiopi_matrice_correspondance').select('*').order('id').range(from, to));
      setRows(data);
      const versions = [...new Set(data.map(versionMatrice))].filter(v => v !== VERSION_ANCIENNE).sort().reverse();
      setVersion(v => v || versions[0] || VERSION_ANCIENNE);
    } catch (e) { setError(e instanceof Error ? e.message : 'Lecture interrompue'); setRows([]); }
    setLoading(false);
  };
  useEffect(() => { void charger(); }, []);
  const selection = useMemo(() => filtrerVersionParcours(rows, version, parcours), [rows, version, parcours]);
  const visibles = useMemo(() => filtrerMatrice(selection, matiere, couverture, recherche), [selection, matiere, couverture, recherche]);
  const bilan = bilanMatrice(selection);
  const versions = [...new Set(rows.map(versionMatrice))].sort().reverse();
  const ouvrirSupport = async (url: string) => {
    try {
      if (/\/storage\/v1\/object\//.test(url)) {
        const path = new URL(url).pathname.replace(/^.*\/storage\/v1\/object\/(?:public\/)?/, '');
        const slash = path.indexOf('/');
        if (slash < 1) throw new Error('Référence de fichier invalide');
        const signed = await supabase.storage.from(path.slice(0, slash)).createSignedUrl(decodeURIComponent(path.slice(slash + 1)), 300);
        if (signed.error || !signed.data?.signedUrl) throw signed.error ?? new Error('Lien privé indisponible');
        window.open(signed.data.signedUrl, '_blank', 'noopener,noreferrer');
      } else window.open(url, '_blank', 'noopener,noreferrer');
    } catch { toast.error('Lecture du support impossible ; aucune preuve d’absence déduite.'); }
  };
  const excel = async () => {
    try {
      const XLSX = await import('xlsx');
      const workbook = XLSX.utils.book_new();
      const sheet = XLSX.utils.aoa_to_sheet([ENTETES_MATRICE, ...visibles.map(cellulesMatrice)]);
      sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: visibles.length, c: ENTETES_MATRICE.length - 1 } }) };
      sheet['!cols'] = ENTETES_MATRICE.map((_, i) => ({ wch: [24, 65, 65, 55, 65, 25, 75, 55][i] ?? 25 }));
      XLSX.utils.book_append_sheet(workbook, sheet, 'Correspondance I7');
      XLSX.writeFile(workbook, `qualiopi-7-${version.slice(0, 10)}.xlsx`);
    } catch { toast.error('Export Excel impossible'); }
  };
  const pdf = async () => {
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
      const doc = new jsPDF({ orientation: 'landscape', format: 'a3' });
      doc.setFontSize(12); doc.text('Qualiopi 7 — correspondance documentaire (non-certification)', 12, 12);
      doc.setFontSize(9); doc.text(`${version} — ${visibles.length} lignes exportées — ${parcours === 'all' ? 'Tous parcours' : parcours}`, 12, 18);
      autoTable(doc, { head: [ENTETES_MATRICE], body: visibles.map(cellulesMatrice), startY: 24, styles: { fontSize: 7, overflow: 'linebreak', cellPadding: 2 }, margin: 12, horizontalPageBreak: true, horizontalPageBreakRepeat: [0, 1] });
      doc.save('qualiopi-7-matrice.pdf');
    } catch { toast.error('Export PDF impossible'); }
  };
  return <section className="space-y-4">
    <h2 className="text-lg font-semibold">Matrice croisée — indicateur 7</h2>
    <div className="flex flex-wrap gap-2 no-print">
      <Select value={version || undefined} onValueChange={setVersion}><SelectTrigger className="w-72" aria-label="Version de la matrice"><SelectValue placeholder="Version" /></SelectTrigger><SelectContent>{versions.map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select>
      <Select value={parcours} onValueChange={setParcours}><SelectTrigger className="w-44" aria-label="Parcours"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tous parcours</SelectItem>{['TAXI', 'VTC', 'TA', 'VA'].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select>
      <Input aria-label="Rechercher dans la matrice" placeholder="Compétence, contenu, référence…" value={recherche} onChange={e => setRecherche(e.target.value)} className="max-w-sm" />
      <Select value={matiere} onValueChange={setMatiere}><SelectTrigger className="w-64" aria-label="Matière"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toutes les matières</SelectItem>{[...new Set(rows.map(r => r.matiere))].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select>
      <Select value={couverture} onValueChange={setCouverture}><SelectTrigger className="w-44" aria-label="Couverture"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toutes couvertures</SelectItem>{Object.entries(COUVERTURES).map(([k,v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select>
      <Button variant="outline" disabled={loading || !!error || !visibles.length} onClick={() => void excel()}><FileSpreadsheet className="mr-2 h-4 w-4" />Excel</Button>
      <Button variant="outline" disabled={loading || !!error || !visibles.length} onClick={pdf}><FileDown className="mr-2 h-4 w-4" />PDF</Button>
      <Button variant="ghost" size="icon" aria-label="Relire la matrice" onClick={() => void charger()}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    <p className="text-sm text-muted-foreground">{loading ? 'Chargement…' : `${visibles.length} / ${selection.length} lignes par parcours · ${version}`} · Aucun statut Qualiopi modifié</p>
    {version !== VERSION_ANCIENNE && !loading && <p className="text-sm">{bilan.completes} complètes · {bilan.partielles} partielles · {bilan.manquantes} manquantes · {bilan.nonVerifiees} non vérifiées</p>}
    {error && <p role="alert" className="text-destructive">Lecture impossible : {error}</p>}
    <div className="overflow-x-auto"><table className="w-full min-w-[1200px] text-sm"><thead><tr>{ENTETES_MATRICE.map(h => <th key={h} className="border-b p-3 text-left align-top">{h}</th>)}</tr></thead><tbody>{visibles.map(r => <tr key={r.ref_key}>{cellulesMatrice(r).map((c,i) => <td key={i} className="border-b p-3 align-top whitespace-pre-wrap break-words max-w-xs">{i === 7 && c ? <a className="text-primary underline" href={c} target="_blank" rel="noopener noreferrer">Source officielle</a> : c}</td>)}</tr>)}</tbody></table></div>
    <details><summary className="cursor-pointer font-medium">Supports contrôlés — liens et empreintes</summary><ul className="space-y-2 mt-2 text-xs">{[...new Map(visibles.flatMap(r => verificationMatrice(r)?.supports ?? []).map(s => [s.url, s])).values()].map(s => <li key={s.url}><Button variant="link" className="h-auto p-0 whitespace-normal text-left" onClick={() => void ouvrirSupport(s.url)}>{s.fichier}</Button><span className="block break-all">SHA-256 : {s.sha256}</span></li>)}</ul></details>
  </section>;
}