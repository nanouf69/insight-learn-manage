/** Lectures seules du tableau de bord comptable : pages complètes, toute erreur de lecture est remontée. */
import { supabase } from "@/integrations/supabase/client";
import { lireReglementsCpf } from "./controleCpf";
import { exigerSessionActive } from "./sessionRequise";
import type { ApprenantNom, DossierEleve, FactureAttente, RattachementNom, ReleveCdc } from "./cpfEnAttentePaiement";
import type { InscriptionFC, LienManuelVirement, SocieteApprenant } from "./virementsSansFacture";
import type { LigneReleveCdc, FactureTableau, PaiementTableau, RevisionTableau, TraceTableau, TransactionTableau } from "./tableauBordComptable";

const PAGE = 1000;
async function toutLire<T>(table: string, colonnes: string, tri: string): Promise<T[]> {
  const lignes: T[] = [];
  for (let debut = 0; ;) {
    let q = (supabase.from(table as any) as any).select(colonnes).order(tri, { ascending: true });
    if (tri !== "id") q = q.order("id", { ascending: true });
    const { data, error } = await q.range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture ${table} : ${error.message}`);
    lignes.push(...((data ?? []) as T[]));
    if (!data || data.length === 0) return lignes;
    debut += data.length;
  }
}

export interface DonneesTableauBord {
  factures: FactureAttente[]; paiements: PaiementTableau[]; transactions: TransactionTableau[];
  traces: TraceTableau[]; revisions: RevisionTableau[];
  /** Relevés de la Caisse des Dépôts (cpf_exports), un tableau de lignes par import ; un relevé illisible fait échouer la lecture. */
  importsCdc: LigneReleveCdc[][];
  /** Mêmes relevés avec leur date d'import, pour « CPF en attente de paiement ». */
  relevesCdc: ReleveCdc[];
  apprenants: ApprenantNom[]; rattachements: RattachementNom[]; dossiersCpf: DossierEleve[];
  justificatifs: { id: string; facture_id: string | null }[];
  /** Rapprochements manuels virement → facture (table ajoutée le 18/12/2026, jamais de modification des factures). */
  liensVirements: LienManuelVirement[];
  /** Société de chaque apprenant (financeur professionnel) et inscriptions en formation continue, pour la recherche de facture. */
  societes: SocieteApprenant[]; inscriptionsFC: InscriptionFC[];
}

export async function lireTableauBordComptable(): Promise<DonneesTableauBord> {
  await exigerSessionActive();
  const [factures, paiements, transactions, traces, revisions, exportsCdc, apprenants, rattachements, dossiersCpf, justificatifs, liensVirements, societes, sessions, inscriptions] = await Promise.all([
    toutLire<FactureAttente>("factures", "id,numero,date_emission,date_echeance,apprenant_id,client_nom,client_siret,type_financement,statut,montant_ht,montant_ttc,numero_dossier_cpf", "id"),
    toutLire<PaiementTableau>("facture_paiements", "id,facture_id,date_paiement,montant", "id"),
    toutLire<TransactionTableau>("transactions_bancaires", "id,date_operation,libelle,montant,banque,reference,justificatif_id,categorie,fournisseur_client", "id"),
    toutLire<TraceTableau>("factures_supprimees", "id,facture_id,numero,client_nom,type_financement,montant_ttc,date_emission,deleted_at,deleted_by_email,motif,snapshot", "id"),
    toutLire<RevisionTableau>("facture_revisions",
      "id,created_at,av_numero:avant->>numero,ap_numero:apres->>numero,av_ht:avant->>montant_ht,ap_ht:apres->>montant_ht,av_ttc:avant->>montant_ttc,ap_ttc:apres->>montant_ttc,av_tva:avant->>tva_taux,ap_tva:apres->>tva_taux,ap_client:apres->>client_nom", "id"),
    toutLire<{ id: string; nom_fichier: string | null; csv_original: string; created_at: string | null }>("cpf_exports", "id,nom_fichier,csv_original,created_at", "id"),
    toutLire<ApprenantNom>("apprenants", "id,nom,prenom", "id"),
    toutLire<RattachementNom & { id: string }>("facture_apprenants_rattachements", "id,facture_id,apprenant_id,nom_apprenant", "id"),
    toutLire<DossierEleve & { id: string }>("cpf_dossiers_eleves", "id,numero_dossier,nom,prenom", "id"),
    toutLire<{ id: string; facture_id: string | null }>("justificatifs", "id,facture_id", "id"),
    toutLire<LienManuelVirement>("virements_factures_rapprochements", "id,transaction_id,facture_id,cree_le,annule_le,note", "id"),
    toutLire<SocieteApprenant & { id: string }>("financeurs_fc", "id,apprenant_id,raison_sociale,siret", "id"),
    toutLire<{ id: string; nom: string | null; date_debut: string | null; date_fin: string | null }>("sessions", "id,nom,date_debut,date_fin", "id"),
    toutLire<{ id: string; session_id: string | null; apprenant_id: string | null }>("session_apprenants", "id,session_id,apprenant_id", "id"),
  ]);
  const sessionsFC = new Map(sessions.filter(x => /formation\s+continue/i.test(x.nom ?? "")).map(x => [x.id, x]));
  const inscriptionsFC: InscriptionFC[] = inscriptions.flatMap(i => {
    const x = i.session_id ? sessionsFC.get(i.session_id) : undefined;
    return x ? [{ apprenant_id: i.apprenant_id, session: x.nom, debut: x.date_debut, fin: x.date_fin }] : [];
  });
  const relevesCdc: ReleveCdc[] = exportsCdc.map(e => {
    try { return { created_at: e.created_at, lignes: lireReglementsCpf(e.csv_original) }; }
    catch (err) { throw new Error(`Relevé Caisse des Dépôts illisible (${e.nom_fichier ?? e.id}) : ${(err as Error).message}`); }
  });
  const importsCdc = relevesCdc.map(r => r.lignes);
  return { factures, paiements, transactions, traces, revisions, importsCdc, relevesCdc, apprenants, rattachements, dossiersCpf, justificatifs, liensVirements, societes, inscriptionsFC };
}
