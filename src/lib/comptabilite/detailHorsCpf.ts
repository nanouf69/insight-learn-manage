import { suppressionsActives, type TraceCorbeilleFacture } from "./corbeilleFactures";
import {
  CATEGORIES_HORS_CPF,
  classificateurHorsCpf,
  nomsApprenantsFacture,
  type CategorieHorsCpf,
  type ContexteFinanceurs,
} from "./financeursHorsCpf";
import {
  centimes,
  estFactureCpf,
  facturesRetenues,
  PREMIERE_ANNEE_TABLEAU,
  type FactureTableau,
  type PaiementTableau,
} from "./tableauBordComptable";

export interface LigneDetailHorsCpf {
  id: string;
  numero: string;
  date: string | null;
  client: string;
  apprenant: string;
  categorie: CategorieHorsCpf;
  /** TTC si la facture est émise cette année, sinon zéro. */
  montantFacture: number;
  /** Paiements de cette facture reçus cette année, sinon zéro. */
  montantEncaisse: number;
}
export interface TotauxDetailHorsCpf { facture: number; encaisse: number }
export interface DetailHorsCpfAnnee {
  annee: number;
  lignes: LigneDetailHorsCpf[];
  totauxCategories: Record<CategorieHorsCpf, TotauxDetailHorsCpf>;
  total: TotauxDetailHorsCpf;
}

const anneeDate = (date: string | null | undefined) => {
  const annee = Number((date ?? "").slice(0, 4));
  return Number.isInteger(annee) && annee > 1900 ? annee : null;
};
const totauxVides = () => Object.fromEntries(
  CATEGORIES_HORS_CPF.map(c => [c, { facture: 0, encaisse: 0 }]),
) as Record<CategorieHorsCpf, TotauxDetailHorsCpf>;

/**
 * Détail de contrôle des deux tableaux. Une facture peut figurer dans son année d'émission puis
 * dans une année d'encaissement ultérieure, avec uniquement le montant correspondant à chaque année.
 */
export function detailHorsCpfParAnnee(p: {
  factures: FactureTableau[];
  paiements: PaiementTableau[];
  traces: TraceCorbeilleFacture[];
  anneeCourante: number;
  contexte?: ContexteFinanceurs;
}): DetailHorsCpfAnnee[] {
  const contexte = p.contexte ?? {};
  const classer = classificateurHorsCpf(contexte);
  const retenues = new Set(facturesRetenues(p.factures, p.traces).map(f => f.id));
  const corbeille = new Set(suppressionsActives(p.traces).map(t => t.facture_id));
  const paiementsParFacture = new Map<string, PaiementTableau[]>();
  for (const paiement of p.paiements) {
    if (!paiement.facture_id) continue;
    paiementsParFacture.set(paiement.facture_id, [...(paiementsParFacture.get(paiement.facture_id) ?? []), paiement]);
  }

  const resultat: DetailHorsCpfAnnee[] = [];
  for (let annee = PREMIERE_ANNEE_TABLEAU; annee <= p.anneeCourante; annee += 1) {
    const lignes: LigneDetailHorsCpf[] = [];
    const totauxCategories = totauxVides();
    const total = { facture: 0, encaisse: 0 };
    for (const f of p.factures) {
      if (estFactureCpf(f)) continue;
      const emissionIci = retenues.has(f.id) && anneeDate(f.date_emission) === annee;
      // Même périmètre que le CA encaissé existant : hors CPF et hors corbeille active.
      const paiementsIci = corbeille.has(f.id) ? [] : (paiementsParFacture.get(f.id) ?? [])
        .filter(paiement => anneeDate(paiement.date_paiement) === annee);
      if (!emissionIci && paiementsIci.length === 0) continue;
      const categorie = classer(f);
      const ligne: LigneDetailHorsCpf = {
        id: f.id,
        numero: f.numero?.trim() || "—",
        date: f.date_emission,
        client: f.client_nom?.trim() || "—",
        apprenant: nomsApprenantsFacture(f, contexte).join(" · ") || "—",
        categorie,
        montantFacture: emissionIci ? centimes(f.montant_ttc) : 0,
        montantEncaisse: paiementsIci.reduce((somme, paiement) => somme + centimes(paiement.montant), 0),
      };
      lignes.push(ligne);
      totauxCategories[categorie].facture += ligne.montantFacture;
      totauxCategories[categorie].encaisse += ligne.montantEncaisse;
      total.facture += ligne.montantFacture;
      total.encaisse += ligne.montantEncaisse;
    }
    lignes.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || a.numero.localeCompare(b.numero) || a.id.localeCompare(b.id));
    resultat.push({ annee, lignes, totauxCategories, total });
  }
  return resultat;
}
