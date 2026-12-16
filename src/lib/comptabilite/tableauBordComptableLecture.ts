/** Lectures seules du tableau de bord comptable : pages complètes, toute erreur de lecture est remontée. */
import { supabase } from "@/integrations/supabase/client";
import { lireReglementsCpf } from "./controleCpf";
import type { LigneReleveCdc, FactureTableau, PaiementTableau, RevisionTableau, TraceTableau, TransactionTableau } from "./tableauBordComptable";

const PAGE = 1000;
async function toutLire<T>(table: string, colonnes: string, tri: string): Promise<T[]> {
  const lignes: T[] = [];
  for (let debut = 0; ; debut += PAGE) {
    let q = (supabase.from(table as any) as any).select(colonnes).order(tri, { ascending: true });
    if (tri !== "id") q = q.order("id", { ascending: true });
    const { data, error } = await q.range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture ${table} : ${error.message}`);
    lignes.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return lignes;
  }
}

export interface DonneesTableauBord {
  factures: FactureTableau[]; paiements: PaiementTableau[]; transactions: TransactionTableau[];
  traces: TraceTableau[]; revisions: RevisionTableau[];
  /** Relevés de la Caisse des Dépôts (cpf_exports), un tableau de lignes par import ; un relevé illisible fait échouer la lecture. */
  importsCdc: LigneReleveCdc[][];
}

export async function lireTableauBordComptable(): Promise<DonneesTableauBord> {
  const [factures, paiements, transactions, traces, revisions, exportsCdc] = await Promise.all([
    toutLire<FactureTableau>("factures", "id,numero,date_emission,client_nom,type_financement,statut,montant_ht,montant_ttc", "id"),
    toutLire<PaiementTableau>("facture_paiements", "id,facture_id,date_paiement,montant", "id"),
    toutLire<TransactionTableau>("transactions_bancaires", "id,date_operation,libelle,montant,banque,reference", "id"),
    toutLire<TraceTableau>("factures_supprimees", "id,facture_id,numero,client_nom,type_financement,montant_ttc,date_emission,deleted_at,deleted_by_email,motif,snapshot", "id"),
    toutLire<RevisionTableau>("facture_revisions",
      "id,created_at,av_numero:avant->>numero,ap_numero:apres->>numero,av_ht:avant->>montant_ht,ap_ht:apres->>montant_ht,av_ttc:avant->>montant_ttc,ap_ttc:apres->>montant_ttc,av_tva:avant->>tva_taux,ap_tva:apres->>tva_taux,ap_client:apres->>client_nom", "id"),
    toutLire<{ id: string; nom_fichier: string | null; csv_original: string }>("cpf_exports", "id,nom_fichier,csv_original", "id"),
  ]);
  const importsCdc = exportsCdc.map(e => {
    try { return lireReglementsCpf(e.csv_original); }
    catch (err) { throw new Error(`Relevé Caisse des Dépôts illisible (${e.nom_fichier ?? e.id}) : ${(err as Error).message}`); }
  });
  return { factures, paiements, transactions, traces, revisions, importsCdc };
}
