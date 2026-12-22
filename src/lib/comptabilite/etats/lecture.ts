/** Lecture des sources et écritures de « Compte de résultat et bilan ». Pages complètes ; toute erreur de lecture est remontée, jamais de somme partielle. */
import { supabase } from "@/integrations/supabase/client";
import { categorieTransmise, type ClassementCategorie } from "./categorieCommune";
import { lireTableauBordComptable } from "../tableauBordComptableLecture";
import { reglementsCdcVerses } from "../tableauBordComptable";
import { analyserVirements, type TransactionVirement } from "../virementsSansFacture";
import type {
  AnalyseCredit, ClassementEtat, EcritureManuelleEtat, FactureEtat, FactureFournisseurEtat, NoteFraisEtat, PaiementFournisseurEtat, RegleEtat, ReleveEtat, SourcesEtats, TransactionEtat,
} from "./journal";

const PAGE = 1000;
async function toutLire<T>(table: string, colonnes: string): Promise<T[]> {
  const lignes: T[] = [];
  for (let debut = 0; ;) {
    const { data, error } = await (supabase.from(table as any) as any).select(colonnes).order("id", { ascending: true }).range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture ${table} : ${error.message}`);
    lignes.push(...((data ?? []) as T[]));
    if (!data || data.length === 0) return lignes;
    debut += data.length;
  }
}

export interface ExerciceEnregistre { id: string; debut: string; fin: string }
export interface DonneesEtats { sources: SourcesEtats; exercices: ExerciceEnregistre[]; nbLignesBancaires: number }

export async function lireSourcesEtats(): Promise<DonneesEtats> {
  const [base, factures, transactions, paiementsClients, apprenants, ff, fournisseurs, paiementsFournisseurs, notesFrais, releves, classements, regles, ecrituresManuelles, exercices] = await Promise.all([
    lireTableauBordComptable(),
    toutLire<FactureEtat>("factures", "id,numero,date_emission,client_nom,type_financement,statut,montant_ht,montant_tva,montant_ttc,apprenant_id,type_prestation,date_paiement"),
    toutLire<TransactionEtat>("transactions_bancaires", "id,date_operation,libelle,montant,banque,reference,categorie,fournisseur_client,justificatif_id,source,releve_id,created_at,updated_at"),
    toutLire<SourcesEtats["paiementsClients"][number]>("facture_paiements", "id,facture_id,date_paiement,montant,moyen_paiement"),
    toutLire<SourcesEtats["apprenants"][number]>("apprenants", "id,nom,prenom,formation_choisie,type_apprenant"),
    toutLire<Omit<FactureFournisseurEtat, "fournisseur"> & { fournisseur_id: string | null }>("fournisseur_factures", "id,fournisseur_id,montant,statut,date_facture,mois_annee,date_paiement,numero_facture"),
    toutLire<{ id: string; nom: string | null }>("fournisseurs", "id,nom"),
    toutLire<PaiementFournisseurEtat>("fournisseur_paiements", "id,facture_id,montant,date_paiement"),
    toutLire<NoteFraisEtat>("notes_frais", "id,date_depense,montant,description,statut"),
    toutLire<ReleveEtat & { id: string; type_compte: string }>("releves_bancaires", "id,banque,mois_annee,nom_fichier,type_compte"),
    toutLire<ClassementEtat>("compta_classements", "id,transaction_id,lignes,date_rattachement,note,cree_le,annule_le,categorie,categorie_synchronisee"),
    toutLire<RegleEtat>("compta_regles", "id,libelle_cle,sens,compte,annule_le"),
    toutLire<EcritureManuelleEtat>("compta_ecritures_manuelles", "id,piece_id,type,date_ecriture,compte,libelle,debit,credit,piece_justificative,annule_le"),
    toutLire<ExerciceEnregistre>("compta_exercices", "id,debut,fin"),
  ]);
  const noms = new Map(fournisseurs.map(f => [f.id, f.nom?.trim() || "Fournisseur"]));
  // Recherche de facture de chaque crédit : même calcul que « Virements reçus sans facture associée ».
  const virements = analyserVirements({
    factures: base.factures, paiements: base.paiements, transactions: transactions as unknown as TransactionVirement[], justificatifs: base.justificatifs, traces: base.traces,
    lignesCdc: base.relevesCdc.flatMap(r => r.lignes), apprenants: base.apprenants, rattachements: base.rattachements, dossiersCpf: base.dossiersCpf, liens: base.liensVirements, societes: base.societes, inscriptionsFC: base.inscriptionsFC,
  });
  const analysesCredits: AnalyseCredit[] = virements.map(v => ({
    ids: v.ids, resultat: v.resultat, motif: v.motif, emetteur: v.emetteur, factureId: v.resultat === "retrouvee" ? v.candidats[0]?.factureId ?? null : null,
  }));
  return {
    exercices: exercices.sort((a, b) => b.debut.localeCompare(a.debut)), nbLignesBancaires: transactions.length,
    sources: {
      factures, traces: base.traces, paiementsClients, apprenants, transactions, analysesCredits,
      facturesFournisseurs: ff.map(f => ({ ...f, fournisseur: noms.get(f.fournisseur_id ?? "") ?? "Fournisseur" })), paiementsFournisseurs, notesFrais,
      // Les relevés personnels du dirigeant n'appartiennent pas au périmètre de la société.
      releves: releves.filter(r => r.type_compte === "societe"),
      classements, regles, ecrituresManuelles,
      reglementsCdc: reglementsCdcVerses(base.importsCdc).lignes.filter(l => l.type === "FACTURE").map(l => ({ numero: l.numero, date: l.dateReglement, montant: l.montant })),
    },
  };
}

const rpc = async <T,>(nom: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await (supabase.rpc as any)(nom, args);
  if (error) throw new Error(error.message);
  return data as T;
};
export interface LigneClassement { compte: string; montant: string }
/** Une erreur d'envoi ne prouve pas l'absence de décision : relire uniquement ces transactions, avec les droits de l'administrateur. */
export async function lireClassementActif(transactionIds: string[]): Promise<ClassementEtat | null> {
  const { data, error } = await supabase.from("compta_classements").select("id,transaction_id,lignes,date_rattachement,note,cree_le,annule_le,categorie,categorie_synchronisee")
    .in("transaction_id", transactionIds).is("annule_le", null).order("cree_le", { ascending: false }).limit(2);
  if (error) throw new Error(`Vérification du classement : ${error.message}`);
  // Deux décisions actives = ambiguïté : aucune disparition silencieuse.
  return data?.length === 1 ? data[0] as unknown as ClassementEtat : null;
}
/**
 * Classement d'une opération. La catégorie (celle choisie, sinon la seule de la liste commune qui mène à ce compte) est posée
 * par le serveur sur l'opération bancaire dans la même transaction : le rapprochement affiche alors la même catégorie.
 */
export const classerOperation = (p: { operationId: string; transactionId: string; lignes: LigneClassement[]; dateRattachement?: string | null; note?: string; regleCle?: string | null; categorie?: string | null }) =>
  rpc<string>("compta_classer_categorie", {
    p_operation_id: p.operationId, p_transaction_id: p.transactionId, p_lignes: p.lignes, p_date_rattachement: p.dateRattachement || null, p_justificatif_id: null,
    p_note: p.note?.trim() || null, p_regle_cle: p.regleCle || null, p_categorie: p.lignes.length === 1 ? categorieTransmise(p.categorie, p.lignes[0].compte) : null,
  });
export const annulerClassement = (id: string) => rpc<boolean>("compta_classement_annuler", { p_id: id });
export const annulerRegle = (id: string) => rpc<boolean>("compta_regle_annuler", { p_id: id });
export interface LigneSaisie { compte: string; libelle: string; debit?: string; credit?: string }
export const enregistrerEcriture = (p: { operationId: string; type: "ouverture" | "inventaire"; date: string; lignes: LigneSaisie[]; piece?: string }) =>
  rpc<string>("compta_ecriture_enregistrer", { p_operation_id: p.operationId, p_type: p.type, p_date: p.date, p_lignes: p.lignes, p_piece_justificative: p.piece?.trim() || null });
export const annulerEcriture = (pieceId: string) => rpc<boolean>("compta_ecriture_annuler", { p_piece_id: pieceId });
export const ajouterExercice = (debut: string, fin: string) => rpc<string>("compta_exercice_ajouter", { p_debut: debut, p_fin: fin });

/** Classements actifs, lus en entier (administrateurs seulement) ; une erreur de lecture est remontée, jamais confondue avec « aucun ». */
export async function lireClassementsActifs(): Promise<Map<string, ClassementCategorie>> {
  const parOperation = new Map<string, ClassementCategorie>();
  for (let debut = 0; ; debut += 1000) {
    const { data, error } = await (supabase.from("compta_classements" as any) as any)
      .select("id,transaction_id,lignes,categorie,categorie_synchronisee,annule_le").is("annule_le", null).order("id", { ascending: true }).range(debut, debut + 999);
    if (error) throw new Error(error.message);
    for (const c of (data ?? []) as ClassementCategorie[]) parOperation.set(c.transaction_id, c);
    if (!data || data.length < 1000) break;
  }
  return parOperation;
}
