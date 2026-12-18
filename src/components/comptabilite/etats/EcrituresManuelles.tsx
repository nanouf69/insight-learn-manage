import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Undo2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { EcritureManuelleEtat } from "@/lib/comptabilite/etats/journal";
import { annulerEcriture, enregistrerEcriture } from "@/lib/comptabilite/etats/lecture";
import { libelleCompte } from "@/lib/comptabilite/etats/planComptable";
import { euros, jourFr } from "./PanneauEcritures";

type Ligne = { compte: string; libelle: string; debit: string; credit: string };
const VIDE: Ligne = { compte: "", libelle: "", debit: "", credit: "" };
const c = (s: string) => (s.trim() ? Math.round(Number(s.replace(/\s/g, "").replace(",", ".")) * 100) : 0);
const COMPTE = /^[1-7][0-9]{2,7}$/;

/** Lit des lignes collées « compte ; libellé ; débit ; crédit » (séparateur point-virgule ou tabulation), par exemple depuis une balance ou un FEC. */
export function lireLignesCollees(texte: string): Ligne[] {
  return texte.split(/\r?\n/).map(l => l.split(/[;\t]/).map(x => x.trim())).filter(p => COMPTE.test(p[0] ?? ""))
    .map(p => ({ compte: p[0], libelle: p[1] || libelleCompte(p[0]), debit: p[2] ?? "", credit: p[3] ?? "" }));
}

function Saisie({ type, date, dateModifiable, min, max, onChange }: { type: "ouverture" | "inventaire"; date: string; dateModifiable?: boolean; min?: string; max?: string; onChange: () => void }) {
  const [lignes, setLignes] = useState<Ligne[]>([{ ...VIDE }, { ...VIDE }]);
  const [jour, setJour] = useState(date);
  const [piece, setPiece] = useState("");
  const [colle, setColle] = useState("");
  const [operation, setOperation] = useState(() => crypto.randomUUID());
  const [envoi, setEnvoi] = useState(false);
  const remplies = lignes.filter(l => l.compte || l.libelle || l.debit || l.credit);
  const debit = remplies.reduce((t, l) => t + (c(l.debit) || 0), 0), credit = remplies.reduce((t, l) => t + (c(l.credit) || 0), 0);
  const erreurs = [
    remplies.length < 2 && "au moins deux lignes",
    remplies.some(l => !COMPTE.test(l.compte)) && "un compte du plan comptable par ligne (3 à 8 chiffres)",
    remplies.some(l => !l.libelle.trim()) && "un libellé par ligne",
    remplies.some(l => (c(l.debit) > 0) === (c(l.credit) > 0) || !Number.isFinite(c(l.debit)) || !Number.isFinite(c(l.credit))) && "un seul montant positif par ligne, au débit ou au crédit",
    type === "ouverture" && remplies.some(l => /^[67]/.test(l.compte)) && "uniquement des comptes de bilan (classes 1 à 5) dans une balance d'ouverture",
    debit !== credit && `total débit ${euros(debit)} ≠ total crédit ${euros(credit)}`,
    type === "inventaire" && (!jour || (min && jour < min) || (max && jour > max)) && "une date dans l'exercice",
  ].filter(Boolean) as string[];
  const enregistrer = async () => {
    if (erreurs.length || envoi) return;
    setEnvoi(true);
    try {
      await enregistrerEcriture({
        operationId: operation, type, date: type === "ouverture" ? date : jour, piece,
        lignes: remplies.map(l => ({ compte: l.compte, libelle: l.libelle.trim(), ...(c(l.debit) > 0 ? { debit: (c(l.debit) / 100).toFixed(2) } : { credit: (c(l.credit) / 100).toFixed(2) }) })),
      });
      toast.success(type === "ouverture" ? "Balance d'ouverture enregistrée" : "Écriture d'inventaire enregistrée");
      setLignes([{ ...VIDE }, { ...VIDE }]); setPiece(""); setColle(""); setOperation(crypto.randomUUID()); onChange();
    } catch (e) { toast.error(`Enregistrement refusé : ${(e as Error).message}`); }
    finally { setEnvoi(false); }
  };
  const champ = (i: number, k: keyof Ligne, v: string) => setLignes(x => x.map((y, j) => (j === i ? { ...y, [k]: v } : y)));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {dateModifiable && <div className="space-y-1"><Label htmlFor={`date-${type}`}>Date de l'écriture</Label><Input id={`date-${type}`} type="date" min={min} max={max} value={jour} onChange={e => setJour(e.target.value)} /></div>}
        <div className="space-y-1"><Label htmlFor={`piece-${type}`}>Pièce justificative (référence du document)</Label><Input id={`piece-${type}`} value={piece} onChange={e => setPiece(e.target.value)} placeholder="Ex. balance 2025 du cabinet, tableau d'amortissement" maxLength={200} /></div>
      </div>
      <div className="space-y-2">
        {lignes.map((l, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[7rem_1fr_8rem_8rem_auto]">
            <Input aria-label={`Compte, ligne ${i + 1}`} placeholder="Compte" inputMode="numeric" value={l.compte} onChange={e => champ(i, "compte", e.target.value.trim())} />
            <Input aria-label={`Libellé, ligne ${i + 1}`} placeholder={l.compte && COMPTE.test(l.compte) ? libelleCompte(l.compte) : "Libellé"} value={l.libelle} onChange={e => champ(i, "libelle", e.target.value)} />
            <Input aria-label={`Débit, ligne ${i + 1}`} placeholder="Débit" inputMode="decimal" value={l.debit} onChange={e => champ(i, "debit", e.target.value)} />
            <Input aria-label={`Crédit, ligne ${i + 1}`} placeholder="Crédit" inputMode="decimal" value={l.credit} onChange={e => champ(i, "credit", e.target.value)} />
            <Button variant="ghost" size="icon" aria-label={`Retirer la ligne ${i + 1}`} onClick={() => setLignes(x => (x.length > 2 ? x.filter((_, j) => j !== i) : x))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
      <Button variant="outline" size="sm" className="gap-1" onClick={() => setLignes(x => [...x, { ...VIDE }])}><Plus className="h-4 w-4" /> Ajouter une ligne</Button>
      <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Coller des lignes depuis un tableur (balance, FEC)</summary>
        <p className="my-2 text-muted-foreground">Une ligne par compte : <code>compte ; libellé ; débit ; crédit</code> (point-virgule ou tabulation). Les lignes sont seulement recopiées dans le formulaire ci-dessus, rien n'est enregistré avant votre validation.</p>
        <Textarea aria-label="Lignes à coller" rows={4} value={colle} onChange={e => setColle(e.target.value)} />
        <Button variant="outline" size="sm" className="mt-2" onClick={() => { const l = lireLignesCollees(colle); if (!l.length) { toast.error("Aucune ligne reconnue"); return; } setLignes(l); toast.success(`${l.length} ligne(s) recopiée(s) — vérifiez avant d'enregistrer`); }}>Recopier dans le formulaire</Button>
      </details>
      <p role="status" className={erreurs.length ? "text-sm font-medium text-destructive" : "text-sm text-emerald-700"}>
        Débit {euros(debit)} — Crédit {euros(credit)}. {erreurs.length ? `Il manque : ${erreurs.join(" ; ")}.` : "Écriture équilibrée."}
      </p>
      <Button onClick={enregistrer} disabled={erreurs.length > 0 || envoi}>{type === "ouverture" ? "Enregistrer la balance d'ouverture" : "Enregistrer l'écriture d'inventaire"}</Button>
    </div>
  );
}

export default function EcrituresManuelles({ ecritures, debut, fin, onChange }: { ecritures: EcritureManuelleEtat[]; debut: string; fin: string; onChange: () => void }) {
  const pieces = new Map<string, EcritureManuelleEtat[]>();
  for (const l of ecritures) pieces.set(l.piece_id, [...(pieces.get(l.piece_id) ?? []), l]);
  const liste = [...pieces.entries()].sort((a, b) => b[1][0].date_ecriture.localeCompare(a[1][0].date_ecriture));
  const ouvertureActive = liste.some(([, l]) => l[0].type === "ouverture" && l[0].date_ecriture === debut && !l[0].annule_le);
  const annuler = async (piece: string) => {
    if (!window.confirm("Annuler cette écriture ? Elle reste dans l'historique et sort des deux états.")) return;
    try { await annulerEcriture(piece); toast.success("Écriture annulée"); onChange(); } catch (e) { toast.error(`Annulation refusée : ${(e as Error).message}`); }
  };
  return (
    <div className="space-y-4" data-testid="ecritures-manuelles">
      <Card>
        <CardHeader><CardTitle className="text-lg">Balance d'ouverture au {jourFr(debut)}</CardTitle>
          <CardDescription>Soldes des comptes de bilan à l'ouverture de l'exercice (banques, clients, fournisseurs, capital, réserves, emprunts, immobilisations et amortissements), repris de la balance ou du FEC de l'exercice précédent. Elle doit être équilibrée : aucun poste d'ajustement n'est ajouté.</CardDescription></CardHeader>
        <CardContent>{ouvertureActive ? <p className="text-sm">Une balance d'ouverture est enregistrée à cette date (voir ci-dessous). Annulez-la pour la remplacer.</p> : <Saisie type="ouverture" date={debut} onChange={onChange} />}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-lg">Écritures d'inventaire</CardTitle>
          <CardDescription>Immobilisations et amortissements, charges à payer, produits constatés d'avance, impôt sur les bénéfices, affectation du résultat, notes de frais payées personnellement… Chaque écriture est en partie double et datée dans l'exercice.</CardDescription></CardHeader>
        <CardContent><Saisie type="inventaire" date={fin} dateModifiable min={debut} max={fin} onChange={onChange} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-lg">Écritures enregistrées ({liste.length})</CardTitle></CardHeader>
        <CardContent>
          {liste.length === 0 ? <p className="text-sm text-muted-foreground">Aucune balance d'ouverture ni écriture d'inventaire enregistrée.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Lignes</TableHead><TableHead>Pièce</TableHead><TableHead>État</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>{liste.map(([piece, l]) => (
                <TableRow key={piece} className="align-top text-sm">
                  <TableCell className="whitespace-nowrap">{jourFr(l[0].date_ecriture)}</TableCell>
                  <TableCell>{l[0].type === "ouverture" ? "Balance d'ouverture" : "Inventaire"}</TableCell>
                  <TableCell>{l.map(x => <div key={x.id}>{x.compte} {x.libelle} — {Number(x.debit) ? `débit ${euros(Math.round(Number(x.debit) * 100))}` : `crédit ${euros(Math.round(Number(x.credit) * 100))}`}</div>)}</TableCell>
                  <TableCell>{l[0].piece_justificative ?? "—"}</TableCell>
                  <TableCell>{l[0].annule_le ? `Annulée le ${jourFr(l[0].annule_le.slice(0, 10))}` : "Active"}</TableCell>
                  <TableCell>{!l[0].annule_le && <Button size="sm" variant="ghost" className="gap-1" onClick={() => annuler(piece)}><Undo2 className="h-4 w-4" /> Annuler</Button>}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
