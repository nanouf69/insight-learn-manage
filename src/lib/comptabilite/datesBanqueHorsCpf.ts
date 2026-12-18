/**
 * Vue d'ensemble : date réelle du crédit bancaire des factures hors CPF (France Travail, entreprises, particuliers…).
 * Affichage seul, calcul pur : aucun paiement, statut, total ni rapprochement n'est écrit.
 * Trois preuves, chacune affichée avec sa mention :
 *  - « numero »   : le libellé du virement porte le n° exact de la facture ;
 *  - « paiement » : un paiement enregistré sur la facture a la même date et le même montant qu'un crédit du relevé
 *                   (s'il y en a plusieurs ce jour-là pour ce montant, le nom doit aussi figurer dans le libellé) ;
 *  - « nom »      : le libellé porte le nom de l'apprenant ou du client, ce nom ne désigne qu'une seule facture hors CPF,
 *                   et les crédits retenus ne dépassent pas le montant de la facture.
 * Tout cas ambigu reste « non retrouvé ».
 */
import {
  centimes, dedoublonnerTransactions, estFactureCpf,
  type FactureTableau, type PaiementTableau, type TransactionTableau,
} from "./tableauBordComptable";

export type PreuveBanqueHorsCpf = "numero" | "paiement" | "nom";
export interface DateBanqueHorsCpf { date: string; preuve: PreuveBanqueHorsCpf }
export interface SourcesHorsCpf {
  paiements: PaiementTableau[];
  apprenants?: { id: string; nom?: string | null; prenom?: string | null }[];
  rattachements?: { facture_id: string; apprenant_id?: string | null }[];
}

const MOTS_NEUTRES = new Set([
  "SARL", "SAS", "SASU", "EURL", "SA", "SCI", "EI", "M", "MR", "MME", "MLLE", "OU", "ET", "DE", "DU", "LA", "LE", "LES", "DR",
  "TAXI", "TAXIS", "VTC", "FORMATION", "CONTINUE", "FRANCE", "LYON", "SERVICES", "PRO", "TRANSPORT", "VILLE",
]);
const mots = (s: string | null | undefined): string[] =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().match(/[A-Z0-9]+/g) ?? [];
const jours = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);

interface Identite { requis: string[]; prenom: string[] }
const identiteValide = (i: Identite) => i.requis.length > 0 && i.requis.some(m => m.length >= 4 && /[A-Z]/.test(m));
const contient = (libelle: Set<string>, requis: string[]) => requis.every(m => libelle.has(m));

export function datesBanqueHorsCpf(
  factures: FactureTableau[], transactions: TransactionTableau[], justificatifs: { id: string; facture_id: string | null }[], s: SourcesHorsCpf,
): Map<string, DateBanqueHorsCpf[]> {
  const actives = factures.filter(f => !estFactureCpf(f) && f.statut !== "brouillon" && f.statut !== "annulee" && centimes(f.montant_ttc) > 0);
  const parId = new Map(actives.map(f => [f.id, f]));
  const apprenants = new Map((s.apprenants ?? []).map(a => [a.id, a]));
  const identites = new Map<string, Identite[]>();
  for (const f of actives) {
    const liste: Identite[] = [];
    const ids = [f.apprenant_id, ...(s.rattachements ?? []).filter(r => r.facture_id === f.id).map(r => r.apprenant_id)];
    for (const id of ids) {
      const a = id ? apprenants.get(id) : undefined;
      if (a) liste.push({ requis: mots(a.nom), prenom: mots(a.prenom) });
    }
    liste.push({ requis: mots(f.client_nom).filter(m => !MOTS_NEUTRES.has(m)), prenom: [] });
    identites.set(f.id, liste.filter(identiteValide));
  }
  const nomme = (id: string, libelle: Set<string>) => (identites.get(id) ?? []).some(i => contient(libelle, i.requis));
  const prenomme = (id: string, libelle: Set<string>) =>
    (identites.get(id) ?? []).some(i => i.prenom.length > 0 && contient(libelle, i.requis) && contient(libelle, i.prenom));

  const lies = new Map(justificatifs.map(j => [j.id, j.facture_id]));
  const credits = dedoublonnerTransactions(transactions).filter(t =>
    centimes(t.montant) > 0 && /^\d{4}-\d{2}-\d{2}/.test(t.date_operation ?? "")
    && !/(?:^|\s)CPF\s+\d{6,}/i.test(t.libelle ?? "") && !(t.justificatif_id && lies.get(t.justificatif_id)),
  ).map(t => ({ date: t.date_operation!.slice(0, 10), montant: centimes(t.montant), libelle: new Set(mots(t.libelle)), pris: false }));

  const resultat = new Map<string, DateBanqueHorsCpf[]>();
  const retenir = (id: string, date: string, preuve: PreuveBanqueHorsCpf) => {
    const liste = resultat.get(id) ?? [];
    if (!liste.some(d => d.date === date)) liste.push({ date, preuve });
    resultat.set(id, liste);
  };

  // 1. N° exact de la facture dans le libellé, quand ce numéro ne désigne qu'une facture.
  const parNumero = new Map<string, string[]>();
  for (const f of actives) {
    const n = mots(f.numero).join("");
    if (n.length >= 8) parNumero.set(n, [...(parNumero.get(n) ?? []), f.id]);
  }
  for (const c of credits) {
    const cibles = [...new Set([...c.libelle].flatMap(m => parNumero.get(m) ?? []))];
    if (cibles.length === 1) { retenir(cibles[0], c.date, "numero"); c.pris = true; }
  }

  // 2. Paiement enregistré : même jour et même montant qu'un crédit du relevé.
  const groupes = new Map<string, Set<string>>();
  for (const p of s.paiements) {
    const d = (p.date_paiement ?? "").slice(0, 10);
    if (!p.facture_id || !parId.has(p.facture_id) || !/^\d{4}-\d{2}-\d{2}$/.test(d) || centimes(p.montant) <= 0) continue;
    const k = `${d}|${centimes(p.montant)}`;
    groupes.set(k, (groupes.get(k) ?? new Set()).add(p.facture_id));
  }
  for (const [k, ids] of groupes) {
    const candidats = credits.filter(c => !c.pris && `${c.date}|${c.montant}` === k);
    if (ids.size === 1 && candidats.length === 1) { retenir([...ids][0], candidats[0].date, "paiement"); candidats[0].pris = true; continue; }
    for (const c of candidats) {
      const cibles = [...ids].filter(id => nomme(id, c.libelle));
      if (cibles.length === 1) { retenir(cibles[0], c.date, "paiement"); c.pris = true; }
    }
  }

  // 3. Nom dans le libellé : une seule facture désignée, crédits proches de la facture et sans dépasser son montant.
  const parNom = new Map<string, typeof credits>();
  for (const c of credits) {
    if (c.pris) continue;
    let cibles = actives.filter(f => nomme(f.id, c.libelle)).map(f => f.id);
    if (cibles.length > 1) cibles = cibles.filter(id => prenomme(id, c.libelle));
    if (cibles.length !== 1) continue;
    const f = parId.get(cibles[0])!;
    const ecart = f.date_emission ? jours(c.date, f.date_emission.slice(0, 10)) : NaN;
    if (!(ecart >= -120 && ecart <= 365)) continue;
    parNom.set(f.id, [...(parNom.get(f.id) ?? []), c]);
  }
  for (const [id, liste] of parNom) {
    if (liste.reduce((t, c) => t + c.montant, 0) > centimes(parId.get(id)!.montant_ttc)) continue;
    for (const c of liste) retenir(id, c.date, "nom");
  }
  for (const liste of resultat.values()) liste.sort((a, b) => a.date.localeCompare(b.date));
  return resultat;
}
