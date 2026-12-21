/**
 * Relevés bancaires personnels du dirigeant : type de compte, détection de la banque et du mois d'après le nom du fichier,
 * et import des lignes dans la table séparée `operations_personnelles`. Ces lignes n'entrent jamais dans `transactions_bancaires` :
 * le rapprochement, la TVA, les factures et les états de la société ne les lisent donc pas (garde serveur P0580 à P0582).
 */
import { supabase } from "@/integrations/supabase/client";

export type TypeCompte = "societe" | "personnel";
export const LIBELLE_TYPE: Record<TypeCompte, string> = { societe: "Société", personnel: "Personnel" };
export const BANQUES_RELEVES = ["Revolut Bank UAB", "BNP Paribas", "Société Générale", "Crédit Agricole", "LCL", "Caisse d'Épargne", "Banque Postale",
  "American Express", "Boursorama", "Qonto", "BNP Perso", "Autre"];

const net = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const BANQUES_PAR_NOM: [RegExp, string][] = [
  [/bourso/, "Boursorama"], [/qonto/, "Qonto"], [/revolut|account-statement/, "Revolut Bank UAB"], [/amex|american ?express/, "American Express"],
  [/bnp|rlv_chq_30004/, "BNP Paribas"], [/societe ?generale|\bsg\b/, "Société Générale"], [/credit ?agricole/, "Crédit Agricole"], [/\blcl\b/, "LCL"],
  [/caisse ?d.?epargne/, "Caisse d'Épargne"], [/banque ?postale|\blbp\b/, "Banque Postale"],
  // Nom de fichier propre aux relevés Boursorama : « Releve-compte-31-03-2026.pdf ».
  [/^releve-compte-\d{2}-\d{2}-\d{4}/, "Boursorama"],
];
const MOIS_FR: [RegExp, string][] = [[/janv/, "01"], [/fevr|\bfev\b/, "02"], [/mars/, "03"], [/avri|\bavr\b/, "04"], [/\bmai\b/, "05"], [/juin/, "06"],
  [/juil/, "07"], [/aout/, "08"], [/sept/, "09"], [/octo|\boct\b/, "10"], [/nove|\bnov\b/, "11"], [/dece|\bdec\b/, "12"]];
const MOIS_EN: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
const moisValide = (a: string, m: string) => Number(a) >= 2000 && Number(a) <= 2100 && Number(m) >= 1 && Number(m) <= 12 ? `${a}-${m.padStart(2, "0")}` : null;

export interface Detection { banque: string | null; mois: string | null }
/** Banque et mois lus dans le nom du fichier seulement ; ce qui ne se lit pas reste vide et se choisit à la main. Jamais deviné d'après la date du jour. */
export function detecterReleve(nomFichier: string): Detection {
  const nom = net(nomFichier);
  const banque = BANQUES_PAR_NOM.find(([re]) => re.test(nom))?.[1] ?? null;
  let mois: string | null = null, m: RegExpExecArray | null;
  // Revolut : « account-statement_01-Jun-2026_30-Jun-2026 » → mois de la fin de période.
  const anglais = [...nom.matchAll(/(\d{2})-([a-z]{3})-(\d{4})/g)].filter(x => MOIS_EN[x[2]]);
  if (anglais.length) { const x = anglais[anglais.length - 1]; mois = moisValide(x[3], MOIS_EN[x[2]]); }
  else if ((m = /rlv_[a-z]+_\d+_(\d{4})(\d{2})(\d{2})/.exec(nom))) {
    // BNP : le fichier est daté du jour d'édition, début du mois suivant → mois précédent.
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
    if (Number(m[3]) <= 10) d.setUTCMonth(d.getUTCMonth() - 1);
    mois = moisValide(String(d.getUTCFullYear()), String(d.getUTCMonth() + 1));
  }
  else if ((m = /(?:^|\D)(\d{2})[-_.](\d{2})[-_.](\d{4})(?:\D|$)/.exec(nom))) mois = moisValide(m[3], m[2]);
  else if ((m = /(?:^|\D)(\d{4})[-_.](\d{2})(?:\D|$)/.exec(nom))) mois = moisValide(m[1], m[2]);
  else if ((m = /(?:^|\D)(\d{2})[-_.](\d{4})(?:\D|$)/.exec(nom))) mois = moisValide(m[2], m[1]);
  else {
    const annee = /(?:^|\D)(20\d{2})(?:\D|$)/.exec(nom)?.[1], fr = MOIS_FR.find(([re]) => re.test(nom))?.[1];
    if (annee && fr) mois = moisValide(annee, fr);
  }
  return { banque, mois };
}

export interface LigneReleve { date_operation: string; libelle: string; montant: number; solde: number | null }
/** Lignes lues dans le PDF : tout ou rien. Une seule ligne illisible (date ou montant) fait refuser l'import entier. */
export function lignesValides(brut: unknown): { lignes: LigneReleve[]; refus: string | null } {
  if (!Array.isArray(brut) || brut.length === 0) return { lignes: [], refus: "Aucune ligne n'a été lue dans ce relevé." };
  const lignes: LigneReleve[] = [];
  for (const [i, x] of brut.entries()) {
    const date = String((x as any)?.date_operation ?? ""), montant = Number((x as any)?.montant), solde = (x as any)?.solde;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { lignes: [], refus: `Ligne ${i + 1} : date illisible. Rien n'a été importé.` };
    if (!Number.isFinite(montant) || (x as any)?.montant === null || (x as any)?.montant === "") return { lignes: [], refus: `Ligne ${i + 1} : montant illisible. Rien n'a été importé.` };
    lignes.push({ date_operation: date, libelle: String((x as any)?.libelle ?? "").trim(), montant: Math.round(montant * 100) / 100, solde: solde === null || solde === undefined || !Number.isFinite(Number(solde)) ? null : Math.round(Number(solde) * 100) / 100 });
  }
  return { lignes, refus: null };
}
export const totauxLignes = (lignes: LigneReleve[]) => lignes.reduce((t, l) => {
  const c = Math.round(l.montant * 100);
  return c < 0 ? { ...t, sorties: t.sorties - c } : { ...t, entrees: t.entrees + c };
}, { entrees: 0, sorties: 0 });

const base64 = (octets: Uint8Array) => { let s = ""; for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000)); return btoa(s); };

/** Nombre de lignes personnelles déjà importées par relevé. Erreur de lecture remontée, jamais « zéro ». */
export async function compterLignesPersonnelles(): Promise<Map<string, number>> {
  const compte = new Map<string, number>();
  for (let debut = 0; ;) {
    const { data, error } = await (supabase.from("operations_personnelles" as any) as any).select("id,releve_id").order("id", { ascending: true }).range(debut, debut + 999);
    if (error) throw new Error(`Lecture des lignes personnelles : ${error.message}`);
    if (!data || data.length === 0) return compte;
    for (const l of data) compte.set(l.releve_id, (compte.get(l.releve_id) ?? 0) + 1);
    debut += data.length;
  }
}

export interface ReleveAImporter { id: string; banque: string; type_compte: TypeCompte; nom_fichier: string }
/**
 * Lit les lignes du PDF d'un relevé PERSONNEL et les enregistre en une seule écriture dans `operations_personnelles`.
 * Refuse un relevé de la société, un relevé déjà importé, un PDF illisible ; n'écrit jamais dans `transactions_bancaires`.
 */
export async function importerLignesPersonnelles(releve: ReleveAImporter, pdf: Blob): Promise<{ nombre: number; entrees: number; sorties: number }> {
  if (releve.type_compte !== "personnel") throw new Error("Ce relevé est un relevé de la société : ses lignes s'importent depuis le rapprochement bancaire.");
  const deja = await (supabase.from("operations_personnelles" as any) as any).select("id", { count: "exact", head: true }).eq("releve_id", releve.id);
  if (deja.error) throw new Error(`Vérification impossible : ${deja.error.message}`);
  if ((deja.count ?? 0) > 0) throw new Error(`Les lignes de ce relevé sont déjà importées (${deja.count}).`);
  const { data, error } = await supabase.functions.invoke("parse-bank-pdf", { body: { fileBase64: base64(new Uint8Array(await pdf.arrayBuffer())), fileName: releve.nom_fichier } });
  if (error) throw new Error(`Lecture du PDF impossible : ${error.message}`);
  if (data?.error) throw new Error(`Lecture du PDF impossible : ${data.error}`);
  const { lignes, refus } = lignesValides(data?.transactions);
  if (refus) throw new Error(refus);
  const ecriture = await (supabase.from("operations_personnelles" as any) as any)
    .insert(lignes.map((l, i) => ({ releve_id: releve.id, rang: i + 1, date_operation: l.date_operation, libelle: l.libelle, montant: l.montant, solde: l.solde, banque: releve.banque })));
  if (ecriture.error) throw new Error(/duplicate|unique/i.test(ecriture.error.message) ? "Les lignes de ce relevé sont déjà importées." : `Enregistrement refusé : ${ecriture.error.message}`);
  return { nombre: lignes.length, ...totauxLignes(lignes) };
}
