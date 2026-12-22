// Rattachement direct depuis le détail d'un chiffre : compte, catégorie et date proposés, modifiables, validés par un clic
// (ligne par ligne ou en lot après récapitulatif). Même enregistrement que la file « À vérifier » : journalisé et annulable.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Pencil, Undo2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { operationsReelles, type ClassementEtat, type Ecriture, type SourcesEtats } from "@/lib/comptabilite/etats/journal";
import type { Mouvement } from "@/lib/comptabilite/etats/etats";
import { annulerClassement, classerOperation, lireClassementActif } from "@/lib/comptabilite/etats/lecture";
import { CLASSEMENT_MANUEL, COMPTES, COMPTES_CLASSEMENT, compteDeCategorie, libelleCompte } from "@/lib/comptabilite/etats/planComptable";
import { CATEGORIES, getCat } from "@/lib/comptabilite/categoriesRapprochement";
import {
  avecCategorie, avecCompte, avecFacture, choixParDefaut, choixRepris, demandeClassement, erreurChoix, lignesSemblables, motsLibelle, propositionRattachement,
  type ChoixRattachement, type PropositionRattachement,
} from "@/lib/comptabilite/etats/rattachementDirect";

const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const jourFr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const aujourdhui = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const libelleCategorie = (v: string) => CLASSEMENT_MANUEL[v]?.libelle ?? getCat(v).label;
// Catégories propres au classement manuel (absentes du rapprochement) d'abord, puis celles du rapprochement qui ont un compte.
const CATEGORIES_CLASSANTES = [
  ...Object.entries(CLASSEMENT_MANUEL).filter(([v]) => !CATEGORIES.some(c => c.value === v)).map(([value, d]) => ({ value, label: d.libelle })),
  ...CATEGORIES.filter(c => compteDeCategorie(c.value)).map(c => ({ value: c.value, label: CLASSEMENT_MANUEL[c.value]?.libelle ?? c.label })),
];

export interface ActionsPanneau { sources: SourcesEtats; ecritures: Ecriture[]; enLecture?: boolean; onChange: () => void }
interface Etat { choix: ChoixRattachement; operationId: string; modifie: boolean; envoi: boolean; fait: { classementId: string; texte: string } | null; erreur: string | null; tranche: boolean }

export function useRattachements(mouvements: Mouvement[], actions: ActionsPanneau | undefined) {
  const propositions = useMemo(() => {
    const m = new Map<string, PropositionRattachement>();
    if (actions) for (const x of mouvements) { const p = propositionRattachement(x.ecriture, actions.sources, actions.ecritures); if (p) m.set(x.ecriture.id, p); }
    return m;
    // Les propositions sont figées ; les décisions confirmées sont suivies séparément et masquées par le panneau.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mouvements]);
  const copies = useMemo(() => actions ? operationsReelles(actions.sources.transactions).copies : new Map<string, string[]>(), [actions?.sources.transactions]);
  const idsDe = (p: PropositionRattachement) => copies.get(p.transactionId) ?? [p.transactionId];
  const faitDe = (c: ClassementEtat, p: PropositionRattachement) => ({ classementId: c.id, texte: `Classé en ${c.lignes.map(l => `${l.compte} — ${libelleCompte(l.compte)}`).join(" + ")}, rattaché au ${jourFr(c.date_rattachement ?? p.datePaiement)}` });
  const confirmes = useMemo(() => {
    const resultat = new Map<string, Etat["fait"]>();
    for (const [id, p] of propositions) {
      const ids = copies.get(p.transactionId) ?? [p.transactionId];
      const actifs = actions?.sources.classements.filter(c => !c.annule_le && ids.includes(c.transaction_id)) ?? [];
      if (actifs.length === 1) resultat.set(id, faitDe(actifs[0], p));
    }
    return resultat;
  }, [propositions, copies, actions?.sources.classements]);
  const [etats, setEtats] = useState<Record<string, Etat>>({});
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [edition, setEdition] = useState<string | null>(null);
  const [recap, setRecap] = useState(false);
  const [lot, setLot] = useState(false);
  // Après une validation : autres lignes au même libellé, proposées pour le même classement (jamais appliqué d'office).
  const [semblables, setSemblables] = useState<{ choix: ChoixRattachement; mots: string; ids: string[] } | null>(null);
  const verrou = useRef(new Set<string>());
  useEffect(() => { setEtats({}); setSelection(new Set()); setEdition(null); setRecap(false); setSemblables(null); }, [mouvements]);

  const etatDe = useCallback((id: string): Etat => {
    const e = etats[id] ?? { choix: choixParDefaut(propositions.get(id)!), operationId: "", modifie: false, envoi: false, fait: null, erreur: null, tranche: false };
    return confirmes.has(id) ? { ...e, fait: confirmes.get(id)!, erreur: null } : e;
  }, [etats, propositions, confirmes]);
  const maj = (id: string, v: Partial<Etat>) => setEtats(e => ({ ...e, [id]: { ...(e[id] ?? { choix: choixParDefaut(propositions.get(id)!), operationId: "", modifie: false, envoi: false, fait: null, erreur: null, tranche: false }), ...v } }));
  const changer = (id: string, choix: ChoixRattachement) => maj(id, { choix, modifie: true, tranche: true, erreur: null });

  /** Enregistre une ligne. L'identifiant de décision est gardé pour la ligne : un second envoi ne crée jamais un second classement. */
  const valider = async (id: string, silencieux = false, choixImpose?: ChoixRattachement): Promise<boolean> => {
    const p = propositions.get(id);
    if (!p || !actions || verrou.current.has(id)) return false;
    const e = etatDe(id), choix = choixImpose ?? e.choix;
    if (e.fait) return true;
    const refus = erreurChoix(p, choix, aujourdhui());
    if (refus) { maj(id, { erreur: refus }); return false; }
    const operationId = e.operationId || crypto.randomUUID();
    verrou.current.add(id); maj(id, { envoi: true, erreur: null, operationId, ...(choixImpose ? { choix, modifie: true, tranche: true } : {}) });
    try {
      const classementId = await classerOperation(demandeClassement(p, choix, operationId));
      const texte = `Classé en ${choix.compte} — ${libelleCompte(choix.compte)}, rattaché au ${jourFr(choix.date)}`;
      maj(id, { envoi: false, fait: { classementId, texte }, operationId });
      setSelection(s => { const n = new Set(s); n.delete(id); return n; });
      if (!silencieux) {
        toast.success(texte); actions.onChange();
        if (!choix.factureId) {
          const ids = lignesSemblables(p, propositions.values()).map(x => x.ecritureId).filter(x => x !== id && !etatDe(x).fait && !verrou.current.has(x));
          if (ids.length) setSemblables({ choix, mots: motsLibelle(p.libelle).join(" ").toUpperCase(), ids });
        }
      }
      return true;
    } catch (x) {
      try {
        const confirme = await lireClassementActif(idsDe(p));
        if (confirme) {
          maj(id, { envoi: false, fait: faitDe(confirme, p), erreur: null, operationId });
          setSelection(s => { const n = new Set(s); n.delete(id); return n; });
          if (!silencieux) { toast.success("Classement enregistré confirmé : opération retirée de la liste."); actions.onChange(); }
          return true;
        }
      } catch (verification) {
        maj(id, { envoi: false, erreur: `${(x as Error).message} — ${(verification as Error).message}`, operationId });
        return false;
      }
      maj(id, { envoi: false, erreur: (x as Error).message, operationId });
      if (!silencieux) toast.error(`Rattachement refusé : ${(x as Error).message}`);
      return false;
    } finally { verrou.current.delete(id); }
  };
  const annuler = async (id: string) => {
    const e = etatDe(id);
    if (!e.fait || !actions) return;
    if (!window.confirm("Annuler ce rattachement ? La décision reste dans l'historique ; l'opération revient à sa proposition.")) return;
    try { await annulerClassement(e.fait.classementId); maj(id, { fait: null, operationId: "" }); toast.success("Rattachement annulé"); actions.onChange(); }
    catch (x) { toast.error(`Annulation refusée : ${(x as Error).message}`); }
  };
  const selectionnable = (id: string) => { const p = propositions.get(id), e = p ? etatDe(id) : null; return !!p && !e!.fait && (p.sansAmbiguite || e!.tranche) && !erreurChoix(p, e!.choix, aujourdhui()); };
  const validerLot = async () => {
    if (!actions || lot) return;
    setLot(true);
    let ok = 0, ko = 0;
    for (const id of [...selection]) (await valider(id, true)) ? ok++ : ko++;
    setLot(false); setRecap(false);
    if (ok) toast.success(`${ok} rattachement(s) enregistré(s)${ko ? ` — ${ko} refusé(s), restés sélectionnés avec leur motif` : ""}`);
    else if (ko) toast.error(`${ko} rattachement(s) refusé(s) : le motif est affiché sur chaque ligne`);
    actions.onChange();
  };
  /** Lignes déjà classées dans cette fenêtre : retirées de la liste au fur et à mesure, réaffichables pour annuler. */
  const faits = useMemo(() => new Set([...confirmes.keys(), ...Object.keys(etats).filter(k => etats[k].fait)]), [etats, confirmes]);
  const validerSemblables = async (ids: string[]) => {
    if (!actions || lot || !semblables) return;
    setLot(true);
    let ok = 0, ko = 0;
    for (const id of ids) { const p = propositions.get(id); (p && await valider(id, true, choixRepris(semblables.choix, p))) ? ok++ : ko++; }
    setLot(false); setSemblables(null);
    if (ok) toast.success(`${ok} autre(s) opération(s) classée(s) de la même façon${ko ? ` — ${ko} refusée(s), motif affiché sur la ligne` : ""}`);
    else if (ko) toast.error(`${ko} classement(s) refusé(s) : le motif est affiché sur chaque ligne`);
    actions.onChange();
  };
  return { semblables, setSemblables, validerSemblables, faits, propositions, etatDe, changer, valider, annuler, selection, setSelection, selectionnable, edition, setEdition, recap, setRecap, lot, validerLot, actif: propositions.size > 0, enLecture: !!actions?.enLecture };
}
type Rattachements = ReturnType<typeof useRattachements>;

export function CelluleRattachement({ id, r }: { id: string; r: Rattachements }) {
  const p = r.propositions.get(id);
  if (!p) return <span className="text-xs text-muted-foreground">Aucune action sur cette ligne</span>;
  const e = r.etatDe(id), c = e.choix, enEdition = r.edition === id || !c.compte;
  if (e.fait) return (
    <div className="space-y-1 text-xs" data-testid="rattachement-fait">
      <p className="flex items-start gap-1 font-semibold text-emerald-700"><Check className="mt-0.5 h-3 w-3 shrink-0" />{e.fait.texte}</p>
      <p className="text-muted-foreground">{p.justificatif ? "Justificatif rattaché" : "Justificatif toujours manquant"} — HT et TVA non renseignés.</p>
      <Button size="sm" variant="ghost" className="h-7 gap-1 px-2" onClick={() => r.annuler(id)}><Undo2 className="h-3 w-3" /> Annuler</Button>
    </div>
  );
  const aTrancher = !c.compte || (p.aChoisir && !e.tranche);
  return (
    <div className="space-y-1.5 text-xs" data-testid="rattachement-actions">
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-0.5 h-4 w-4" checked={r.selection.has(id)} disabled={!r.selectionnable(id) || e.envoi}
          onChange={x => r.setSelection(s => { const n = new Set(s); x.target.checked ? n.add(id) : n.delete(id); return n; })}
          aria-label={`Sélectionner l'opération du ${jourFr(p.datePaiement)} de ${euros(p.montant)}`} />
        <span>
          <span className={`block font-semibold ${c.compte ? "" : "text-destructive"}`} data-testid="rattachement-compte">{c.compte ? `${c.compte} — ${libelleCompte(c.compte)}` : "Compte à choisir ci-dessous"}</span>
          <span className="block" data-testid="rattachement-categorie">{c.factureId ? "Règlement d'une facture fournisseur" : c.categorie ? `Catégorie : ${libelleCategorie(c.categorie)}` : "Sans catégorie"}{!e.modifie && p.origine === "analogie" && ` (${p.decisions} décisions identiques)`}</span>
          {p.origine === "attente" && <span className="block text-amber-800" data-testid="rattachement-indication">{p.indication ? `Proposition : ${p.indication}` : "Aucune proposition : opération non classée."}</span>}
          <span className="block" data-testid="rattachement-date">Rattaché au <strong>{jourFr(c.date)}</strong>{c.date === p.datePaiement ? " (date du paiement)" : ` (payé le ${jourFr(p.datePaiement)})`}</span>
        </span>
      </label>
      {!p.justificatif && <p className="text-amber-800">Sans justificatif : le classement ne vaut pas pièce.</p>}
      {p.reserve && <p className="rounded border border-amber-500/60 bg-amber-50 p-1 text-amber-950">À confirmer : {p.reserve}.</p>}
      {p.origine === "attente" && p.options.length > 1 && (
        <div className="space-y-1" data-testid="rattachement-options">
          {p.options.map(k => (
            <Button key={k} size="sm" variant={c.compte === k && e.tranche ? "default" : "outline"} className="block h-auto w-full whitespace-normal py-1 text-left" onClick={() => r.changer(id, avecCompte(c, k))}>
              Classer en {k} — {libelleCompte(k)}
            </Button>
          ))}
        </div>
      )}
      {p.factures.length > 0 && (
        <div className="space-y-1 rounded border border-amber-500/60 bg-amber-50 p-1 text-amber-950" data-testid="rattachement-factures">
          <p>Facture fournisseur compatible, non réglée : choisissez.</p>
          {p.factures.map(f => (
            <Button key={f.id} size="sm" variant={c.factureId === f.id ? "default" : "outline"} className="block h-auto w-full whitespace-normal py-1 text-left" onClick={() => r.changer(id, avecFacture(c, f))}>
              Règle la facture {f.fournisseur} {f.numero}{f.date ? ` du ${jourFr(f.date)}` : ""} ({euros(f.montant)}) — dette soldée, pas de seconde charge
            </Button>
          ))}
          <Button size="sm" variant={e.tranche && !c.factureId ? "default" : "outline"} className="block h-auto w-full whitespace-normal py-1 text-left" onClick={() => r.changer(id, { ...choixParDefaut(p), date: c.date })}>
            {p.compte ? `Autre dépense : classer seul en ${p.compte}` : "Autre dépense : je choisis le compte"}
          </Button>
        </div>
      )}
      {p.reserve && !p.factures.length && !e.tranche && (
        <Button size="sm" variant="outline" className="h-auto whitespace-normal py-1" onClick={() => r.changer(id, c)}>Je confirme le compte {c.compte}</Button>
      )}
      {enEdition && (
        <div className="space-y-1 rounded border p-1.5" data-testid="rattachement-edition">
          <Select value={c.categorie ?? ""} onValueChange={v => r.changer(id, avecCategorie(c, v))}>
            <SelectTrigger className="h-8 text-xs" aria-label="Catégorie"><SelectValue placeholder="Catégorie (facultative)" /></SelectTrigger>
            <SelectContent className="max-h-72">{CATEGORIES_CLASSANTES.map(k => <SelectItem key={k.value} value={k.value}>{k.label} → {compteDeCategorie(k.value)!.compte}</SelectItem>)}</SelectContent>
          </Select>
          {c.categorie && CLASSEMENT_MANUEL[c.categorie] && <p className="text-[11px] text-amber-700" data-testid="rattachement-reserve-manuelle">{CLASSEMENT_MANUEL[c.categorie].reserve}</p>}
          <Select value={c.compte} onValueChange={v => r.changer(id, avecCompte(c, v))}>
            <SelectTrigger className="h-8 text-xs" aria-label="Compte du plan comptable"><SelectValue placeholder="Compte" /></SelectTrigger>
            <SelectContent className="max-h-72">{COMPTES_CLASSEMENT.map(k => <SelectItem key={k} value={k}>{k} — {COMPTES[k]}</SelectItem>)}</SelectContent>
          </Select>
          <Input type="date" className="h-8 text-xs" value={c.date} max={aujourdhui()} onChange={x => r.changer(id, { ...c, date: x.target.value })} aria-label="Date de rattachement" />
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => { r.changer(id, choixParDefaut(p)); r.setEdition(null); }}>Revenir à la proposition</Button>
        </div>
      )}
      {e.erreur && <p className="font-semibold text-destructive" role="alert">{e.erreur}</p>}
      <div className="flex flex-wrap gap-1">
        <Button size="sm" className="h-auto whitespace-normal py-1" disabled={e.envoi || r.enLecture || r.lot || aTrancher} onClick={() => r.valider(id)} data-testid="valider-rattachement"
          aria-label={`Valider le rattachement de l'opération du ${jourFr(p.datePaiement)} de ${euros(p.montant)} en ${c.compte}`}>
          {e.envoi ? "Enregistrement…" : !c.compte ? "Choisissez un compte" : aTrancher ? "Choisissez d'abord" : "Valider le rattachement"}
        </Button>
        <Button size="sm" variant="outline" className="h-auto gap-1 py-1" disabled={e.envoi || !c.compte} onClick={() => r.setEdition(r.edition === id ? null : id)}><Pencil className="h-3 w-3" />{enEdition ? "Fermer" : "Modifier"}</Button>
      </div>
    </div>
  );
}

export function BarreRattachement({ r, visibles }: { r: Rattachements; visibles: string[] }) {
  const eligibles = [...new Set(visibles)].filter(id => r.selectionnable(id));
  const total = [...r.selection].reduce((t, id) => t + (r.propositions.get(id)?.montant ?? 0), 0);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-2 text-sm" data-testid="barre-rattachement">
      <span className="font-medium">Rattachement direct :</span>
      <Button size="sm" variant="outline" disabled={!eligibles.length} onClick={() => r.setSelection(new Set(eligibles))}>Sélectionner les {eligibles.length} proposition(s) sans ambiguïté affichée(s)</Button>
      {r.selection.size > 0 && <Button size="sm" variant="ghost" onClick={() => r.setSelection(new Set())}>Tout désélectionner</Button>}
      <Button size="sm" disabled={!r.selection.size || r.enLecture} onClick={() => r.setRecap(true)} data-testid="valider-selection">Valider la sélection ({r.selection.size} — {euros(total)})</Button>
      <span className="text-xs text-muted-foreground">Rien n'est enregistré sans votre clic. Une proposition à confirmer se valide une à une.</span>
      <Dialog open={r.recap} onOpenChange={o => { if (!o && !r.lot) r.setRecap(false); }}>
        <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col" data-testid="recap-rattachement">
          <DialogHeader>
            <DialogTitle>Valider {r.selection.size} rattachement(s) — {euros(total)}</DialogTitle>
            <DialogDescription>Chaque opération sera classée dans le compte indiqué, à la date indiquée. Aucun HT ni TVA n'est ajouté, et un justificatif manquant reste manquant. Chaque décision est annulable ensuite.</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-background text-left"><tr><th className="p-1.5">Payé le</th><th className="p-1.5">Libellé</th><th className="p-1.5 text-right">Montant</th><th className="p-1.5">Compte</th><th className="p-1.5">Catégorie</th><th className="p-1.5">Rattaché au</th></tr></thead>
              <tbody>{[...r.selection].map(id => { const p = r.propositions.get(id)!, c = r.etatDe(id).choix; return (
                <tr key={id} className="border-t align-top" data-testid="recap-ligne"><td className="whitespace-nowrap p-1.5">{jourFr(p.datePaiement)}</td><td className="p-1.5">{p.libelle}</td><td className="whitespace-nowrap p-1.5 text-right tabular-nums">{euros(p.montant)}</td>
                  <td className="p-1.5">{c.compte} — {libelleCompte(c.compte)}</td><td className="p-1.5">{c.factureId ? "Facture fournisseur" : c.categorie ? libelleCategorie(c.categorie) : "—"}</td><td className="whitespace-nowrap p-1.5">{jourFr(c.date)}</td></tr>
              ); })}</tbody>
            </table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => r.setRecap(false)} disabled={r.lot}>Revenir au tableau</Button>
            <Button onClick={r.validerLot} disabled={r.lot} data-testid="confirmer-selection">{r.lot ? "Enregistrement…" : `Confirmer les ${r.selection.size} rattachement(s)`}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DialogueSemblables r={r} />
    </div>
  );
}

/** Après une validation : propose le même classement aux autres lignes de mêmes mots ; rien n'est enregistré sans confirmation. */
function DialogueSemblables({ r }: { r: Rattachements }) {
  const s = r.semblables;
  const [exclus, setExclus] = useState<Set<string>>(new Set());
  useEffect(() => { setExclus(new Set()); }, [s]);
  if (!s) return null;
  const retenus = s.ids.filter(id => !exclus.has(id));
  const total = retenus.reduce((t, id) => t + (r.propositions.get(id)?.montant ?? 0), 0);
  return (
    <Dialog open onOpenChange={o => { if (!o && !r.lot) r.setSemblables(null); }}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col" data-testid="semblables-rattachement">
        <DialogHeader>
          <DialogTitle>{s.ids.length} autre(s) opération(s) avec les mêmes mots : « {s.mots} »</DialogTitle>
          <DialogDescription>
            Les classer aussi en <strong>{s.choix.compte} — {libelleCompte(s.choix.compte)}</strong>{s.choix.categorie ? ` (${libelleCategorie(s.choix.categorie)})` : ""} ? Chacune garde sa propre date de paiement.
            Aucun HT ni TVA n'est ajouté, un justificatif manquant reste manquant, et chaque décision est annulable ensuite. Décochez celles à laisser.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto rounded-md border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-background text-left"><tr><th className="p-1.5" /><th className="p-1.5">Payé le</th><th className="p-1.5">Libellé</th><th className="p-1.5 text-right">Montant</th></tr></thead>
            <tbody>{s.ids.map(id => { const p = r.propositions.get(id)!; return (
              <tr key={id} className="border-t align-top" data-testid="semblable-ligne">
                <td className="p-1.5"><input type="checkbox" className="h-4 w-4" checked={!exclus.has(id)} disabled={r.lot} aria-label={`Classer aussi l'opération du ${jourFr(p.datePaiement)} de ${euros(p.montant)}`}
                  onChange={x => setExclus(e => { const n = new Set(e); x.target.checked ? n.delete(id) : n.add(id); return n; })} /></td>
                <td className="whitespace-nowrap p-1.5">{jourFr(p.datePaiement)}</td><td className="p-1.5">{p.libelle}</td><td className="whitespace-nowrap p-1.5 text-right tabular-nums">{euros(p.montant)}</td>
              </tr>
            ); })}</tbody>
          </table>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => r.setSemblables(null)} disabled={r.lot}>Non, seulement celle-ci</Button>
          <Button onClick={() => r.validerSemblables(retenus)} disabled={r.lot || r.enLecture || !retenus.length} data-testid="confirmer-semblables">{r.lot ? "Enregistrement…" : `Classer aussi ces ${retenus.length} opération(s) — ${euros(total)}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
