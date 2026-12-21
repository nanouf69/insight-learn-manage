/**
 * Recherche dans toutes les opérations des relevés de compte enregistrés. Lecture seule : rien n'est classé, rapproché ni modifié.
 * Toutes les pages sont lues ; une erreur de lecture est remontée, jamais une liste partielle présentée comme complète.
 */
import { supabase } from "@/integrations/supabase/client";
import { getCat } from "./categoriesRapprochement";

export interface OperationReleve {
  id: string; date_operation: string; libelle: string | null; montant: number | string; banque: string | null; reference: string | null;
  categorie: string | null; fournisseur_client: string | null; notes: string | null; justificatif_id: string | null; source: string | null;
}
export interface FiltresReleves { texte: string; banque: string; sens: "tous" | "sorties" | "entrees"; du: string; au: string }
export const FILTRES_VIDES: FiltresReleves = { texte: "", banque: "tous", sens: "tous", du: "", au: "" };

const PAGE = 1000;
export async function lireOperationsReleves(): Promise<OperationReleve[]> {
  const lignes: OperationReleve[] = [];
  for (let debut = 0; ;) {
    const { data, error } = await (supabase.from("transactions_bancaires") as any)
      .select("id,date_operation,libelle,montant,banque,reference,categorie,fournisseur_client,notes,justificatif_id,source")
      .order("id", { ascending: true }).range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture des relevés : ${error.message}`);
    if (!data || data.length === 0) return lignes;
    lignes.push(...(data as OperationReleve[]));
    debut += data.length;
  }
}

/** Lignes des relevés PERSONNELS (table séparée), présentées comme des opérations pour la recherche seule : ni catégorie ni justificatif. */
export async function lireOperationsPersonnellesRecherche(): Promise<OperationReleve[]> {
  const lignes: OperationReleve[] = [];
  for (let debut = 0; ;) {
    const { data, error } = await (supabase.from("operations_personnelles" as any) as any)
      .select("id,date_operation,libelle,montant,banque").order("id", { ascending: true }).range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture des lignes personnelles : ${error.message}`);
    if (!data || data.length === 0) return lignes;
    lignes.push(...(data as any[]).map(l => ({ ...l, reference: null, categorie: null, fournisseur_client: null, notes: null, justificatif_id: null, source: "releve_personnel" })));
    debut += data.length;
  }
}

const net = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const centimesOperation = (o: OperationReleve) => Math.round(Number(o.montant) * 100);
const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Un mot de la recherche : montant (« 240 », « 19927,80 »), date (« 11/03/2026 », « 03/2026 ») ou texte ; un nombre est aussi cherché dans le libellé. */
function motCorrespond(mot: string, o: OperationReleve, texte: string): boolean {
  if (/^\d{1,2}\/\d{4}$/.test(mot)) return dateFr(o.date_operation).endsWith(mot.padStart(7, "0"));
  if (/^\d{1,2}\/\d{1,2}(\/\d{4})?$/.test(mot)) {
    const [j, m, a] = mot.split("/");
    return dateFr(o.date_operation).startsWith(`${j.padStart(2, "0")}/${m.padStart(2, "0")}${a ? `/${a}` : ""}`);
  }
  if (/^-?\d+([.,]\d{1,2})?$/.test(mot)) {
    const abs = Math.abs(centimesOperation(o)), [e, d] = mot.replace("-", "").split(/[.,]/);
    // « 240 » retrouve 240,00 € comme 240,50 € ; « 240,5 » ou « 240,50 » ne retrouvent que 240,50 €.
    const montantOk = d === undefined ? Math.floor(abs / 100) === Number(e) : abs === Number(e) * 100 + Number(d.padEnd(2, "0"));
    return montantOk || texte.includes(mot);
  }
  return texte.includes(mot);
}

/** Opérations qui contiennent TOUS les mots saisis (sans tenir compte des accents ni des majuscules), les plus récentes d'abord. */
export function rechercherOperations(operations: OperationReleve[], f: FiltresReleves): OperationReleve[] {
  const mots = net(f.texte).split(/\s+/).filter(Boolean);
  return operations.filter(o => {
    const c = centimesOperation(o);
    if (f.banque !== "tous" && (o.banque ?? "") !== f.banque) return false;
    if (f.sens === "sorties" && c >= 0) return false;
    if (f.sens === "entrees" && c <= 0) return false;
    if (f.du && o.date_operation < f.du) return false;
    if (f.au && o.date_operation > f.au) return false;
    if (mots.length === 0) return true;
    const texte = net([o.libelle, o.reference, o.fournisseur_client, o.notes, o.banque, o.categorie ? getCat(o.categorie).label : ""].join(" "));
    return mots.every(m => motCorrespond(m, o, texte));
  }).sort((a, b) => b.date_operation.localeCompare(a.date_operation) || a.id.localeCompare(b.id));
}

/** Ce que couvrent les relevés lus : banques, première et dernière opération. Une période sans opération n'est pas « vérifiée ». */
export function couvertureReleves(operations: OperationReleve[]) {
  const parBanque = new Map<string, { nombre: number; du: string; au: string }>();
  for (const o of operations) {
    const b = o.banque || "Banque non renseignée", x = parBanque.get(b);
    if (!x) parBanque.set(b, { nombre: 1, du: o.date_operation, au: o.date_operation });
    else { x.nombre++; if (o.date_operation < x.du) x.du = o.date_operation; if (o.date_operation > x.au) x.au = o.date_operation; }
  }
  return [...parBanque.entries()].map(([banque, x]) => ({ banque, ...x })).sort((a, b) => a.banque.localeCompare(b.banque));
}

export const totauxRecherche = (lignes: OperationReleve[]) => lignes.reduce((t, o) => {
  const c = centimesOperation(o);
  return c < 0 ? { ...t, sorties: t.sorties - c } : { ...t, entrees: t.entrees + c };
}, { entrees: 0, sorties: 0 });

export const lignesExportRecherche = (lignes: OperationReleve[]) => lignes.map(o => ({
  Date: dateFr(o.date_operation), Banque: o.banque ?? "", Libellé: o.libelle ?? "", Référence: o.reference ?? "", Tiers: o.fournisseur_client ?? "",
  Montant: centimesOperation(o) / 100, Catégorie: o.categorie ? getCat(o.categorie).label : "", Justificatif: o.justificatif_id ? "Rattaché" : "Aucun", Notes: o.notes ?? "",
}));
