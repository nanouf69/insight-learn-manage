/**
 * Compte de résultat et bilan calculés à partir du journal : une seule logique pour les chiffres et pour leur détail,
 * si bien que la liste ouverte au clic totalise exactement le chiffre cliqué, au centime.
 */
import type { Constat, Ecriture, Journal } from "./journal";
import { POSTES_BILAN, SECTIONS_RESULTAT, libelleCompte, posteBilan, posteResultat, type PosteBilan } from "./planComptable";

export interface Exercice { debut: string; fin: string; /** Date d'arrêté, entre le début et la fin. */ arrete: string }
/** Une ligne de détail : un mouvement d'un compte, avec le montant exact retenu dans le chiffre affiché. */
export interface Mouvement { ecriture: Ecriture; compte: string; debit: number; credit: number; retenu: number }
export interface Chiffre { montant: number; mouvements: Mouvement[]; /** Explication quand il n'y a aucune ligne. */ vide: string }

export interface LigneResultat { cle: string; libelle: string; chiffre: Chiffre; dont?: { libelle: string; chiffre: Chiffre }[] }
export interface CompteResultat {
  sections: { cle: string; libelle: string; nature: "produit" | "charge"; lignes: LigneResultat[]; total: Chiffre }[];
  resultatExploitation: Chiffre; resultatFinancier: Chiffre; resultatExceptionnel: Chiffre; resultatNet: Chiffre;
}
export interface LigneBilan { cle: string; libelle: string; rubrique: string; chiffre: Chiffre; comptes: { compte: string; libelle: string; chiffre: Chiffre; ouvertureSaisie: boolean }[] }
export interface Bilan {
  actif: LigneBilan[]; passif: LigneBilan[]; resultat: Chiffre;
  totalActif: Chiffre; totalPassif: Chiffre; ecart: number; ouvertureSaisie: boolean;
}
export interface Etats { exercice: Exercice; resultat: CompteResultat; bilan: Bilan; constats: Constat[]; provisoire: boolean; nbEcritures: number }

const dansPeriode = (e: Ecriture, x: Exercice) => e.dateRattachement >= x.debut && e.dateRattachement <= x.arrete;
const chiffre = (mouvements: Mouvement[], vide: string): Chiffre => ({ montant: mouvements.reduce((t, m) => t + m.retenu, 0), mouvements, vide });
const reunir = (parties: Chiffre[], vide: string, signes?: number[]): Chiffre =>
  chiffre(parties.flatMap((p, i) => p.mouvements.map(m => ({ ...m, retenu: m.retenu * (signes?.[i] ?? 1) }))), vide);

export function calculerEtats(journal: Journal, exercice: Exercice): Etats {
  const ecritures = journal.ecritures.filter(e => dansPeriode(e, exercice));
  // Une balance d'ouverture datée d'un autre jour que le début de l'exercice ne concerne pas cet exercice.
  const retenues = ecritures.filter(e => e.source !== "ouverture" || e.dateRattachement === exercice.debut);
  const ouvertureSaisie = retenues.some(e => e.source === "ouverture");

  // Compte de résultat.
  const parPoste = new Map<string, Mouvement[]>();
  for (const e of retenues) for (const l of e.lignes) {
    const p = posteResultat(l.compte);
    if (!p) continue;
    const retenu = p.section.nature === "produit" ? l.credit - l.debit : l.debit - l.credit;
    parPoste.set(p.poste.cle, [...(parPoste.get(p.poste.cle) ?? []), { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu }]);
  }
  const AUCUN = "Aucune écriture de cette nature sur la période : soit il n'y en a pas, soit les opérations concernées ne sont pas encore classées (voir « À vérifier »).";
  const sections = SECTIONS_RESULTAT.map(section => {
    const lignes: LigneResultat[] = section.postes.map(poste => {
      const m = parPoste.get(poste.cle) ?? [];
      const ligne: LigneResultat = { cle: poste.cle, libelle: poste.libelle, chiffre: chiffre(m, AUCUN) };
      if (poste.cle.startsWith("ca_") && m.length) {
        ligne.dont = (["CPF", "Hors CPF"] as const).map(f => ({ libelle: `dont ${f}`, chiffre: chiffre(m.filter(x => x.ecriture.financement === f), `Aucune facture ${f} dans ce poste.`) }));
      }
      return ligne;
    });
    return { cle: section.cle, libelle: section.libelle, nature: section.nature, lignes, total: reunir(lignes.map(l => l.chiffre), AUCUN) };
  });
  const sec = (cle: string) => sections.find(x => x.cle === cle)!.total;
  const difference = (produits: string, charges: string) => reunir([sec(produits), sec(charges)], AUCUN, [1, -1]);
  const resultatExploitation = difference("produits_exploitation", "charges_exploitation");
  const resultatFinancier = difference("produits_financiers", "charges_financieres");
  const resultatExceptionnel = difference("produits_exceptionnels", "charges_exceptionnelles");
  const resultatNet = reunir([resultatExploitation, resultatFinancier, resultatExceptionnel, sec("impot_benefices")], AUCUN, [1, 1, 1, -1]);

  // Bilan : soldes des comptes de classes 1 à 5 (ouverture + mouvements jusqu'à la date d'arrêté).
  const parCompte = new Map<string, Mouvement[]>();
  for (const e of retenues) for (const l of e.lignes) {
    if (!/^[1-5]/.test(l.compte)) continue;
    parCompte.set(l.compte, [...(parCompte.get(l.compte) ?? []), { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: l.debit - l.credit }]);
  }
  const lignesBilan = new Map<string, LigneBilan>();
  for (const [compte, mouvements] of [...parCompte.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const solde = mouvements.reduce((t, m) => t + m.retenu, 0);
    const poste = posteBilan(compte, solde);
    if (!poste) continue;
    // À l'actif le montant retenu est débit − crédit ; au passif crédit − débit.
    const signe = poste.cote === "actif" ? 1 : -1;
    const c = chiffre(mouvements.map(m => ({ ...m, retenu: m.retenu * signe })), "");
    const ligne = lignesBilan.get(poste.cle) ?? { cle: poste.cle, libelle: poste.libelle, rubrique: poste.rubrique, chiffre: chiffre([], ""), comptes: [] };
    ligne.comptes.push({ compte, libelle: libelleCompte(compte), chiffre: c, ouvertureSaisie: mouvements.some(m => m.ecriture.source === "ouverture") });
    lignesBilan.set(poste.cle, ligne);
  }
  const VIDE_BILAN = ouvertureSaisie ? "Aucun mouvement sur ce poste à la date d'arrêté."
    : "Non disponible : aucune balance d'ouverture n'est saisie et aucun mouvement n'est enregistré sur ce poste. Ce n'est pas un zéro vérifié.";
  const cote = (c: PosteBilan["cote"]) => POSTES_BILAN.filter(p => p.cote === c).map(p => {
    const l = lignesBilan.get(p.cle);
    return { cle: p.cle, libelle: p.libelle, rubrique: p.rubrique, comptes: l?.comptes ?? [], chiffre: reunir((l?.comptes ?? []).map(x => x.chiffre), VIDE_BILAN) };
  });
  const actif = cote("actif"), passif = cote("passif");
  const resultat: Chiffre = { ...resultatNet, vide: "Aucun produit ni charge sur la période." };
  const totalActif = reunir(actif.map(l => l.chiffre), VIDE_BILAN);
  const totalPassif = reunir([...passif.map(l => l.chiffre), resultat], VIDE_BILAN);

  const constats: Constat[] = [];
  const ids = new Set(retenues.map(e => e.id));
  for (const c of journal.constats) {
    if (!c.ecritureIds) { constats.push(c); continue; }
    const presentes = c.ecritureIds.filter(id => ids.has(id));
    if (!presentes.length) continue;
    const montant = c.montant === null ? null : retenues.filter(e => presentes.includes(e.id)).reduce((t, e) => t + (e.ttc ?? 0), 0);
    constats.push({ ...c, nb: presentes.length, montant, ecritureIds: presentes });
  }
  if (!ouvertureSaisie) constats.unshift({ cle: "ouverture_absente", niveau: "rouge", titre: `Aucune balance d'ouverture au ${exercice.debut.slice(8, 10)}/${exercice.debut.slice(5, 7)}/${exercice.debut.slice(0, 4)}`, nb: 1, montant: null,
    consequence: "Les soldes de banque, les créances et dettes antérieures, le capital, les réserves, les emprunts et les immobilisations ne sont pas connus : les postes du bilan ne montrent que les mouvements de la période. Saisissez la balance d'ouverture (balance ou FEC de votre expert-comptable)." });
  const anterieures = retenues.filter(e => e.source === "banque" && e.lien && e.lignes.some(l => l.compte === "411" && l.credit > 0));
  const facturesPeriode = new Set(retenues.filter(e => e.source === "facture").map(e => e.piece));
  const horsPeriode = anterieures.filter(e => e.piece && !facturesPeriode.has(e.piece));
  if (horsPeriode.length && !ouvertureSaisie) constats.push({ cle: "encaissements_factures_anterieures", niveau: "orange", titre: "Encaissements de factures émises avant l'exercice", nb: horsPeriode.length,
    montant: horsPeriode.reduce((t, e) => t + (e.ttc ?? 0), 0), consequence: "Ils soldent des créances d'ouverture qui ne sont pas saisies : le poste clients est minoré d'autant (il peut apparaître créditeur).", ecritureIds: horsPeriode.map(e => e.id) });
  if (!retenues.some(e => e.lignes.some(l => /^2/.test(l.compte)))) constats.push({ cle: "immobilisations_absentes", niveau: "orange", titre: "Aucune immobilisation ni amortissement enregistré", nb: 1, montant: null,
    consequence: "Non disponible (et non « zéro ») : véhicules, matériel et dotations aux amortissements sont à saisir par la balance d'ouverture et les écritures d'inventaire." });
  const interne = retenues.flatMap(e => e.lignes.filter(l => l.compte === "58").map(l => l.debit - l.credit)).reduce((a, b) => a + b, 0);
  if (interne !== 0) constats.push({ cle: "virements_internes_non_denoues", niveau: "orange", titre: "Virements internes dont une seule moitié est importée", nb: 1, montant: Math.abs(interne),
    consequence: "L'autre compte (ou l'autre sens) n'est pas importé : le solde du compte 58 devrait être nul. Il figure au bilan tel quel, sans être compté en produit ni en charge." });
  if (!retenues.some(e => e.lignes.some(l => l.compte.startsWith("69")))) constats.push({ cle: "impot_benefices_inconnu", niveau: "orange", titre: "Impôt sur les bénéfices de l'exercice non connu", nb: 1, montant: null,
    consequence: "Le résultat affiché est avant impôt tant que la charge d'impôt n'est pas saisie en écriture d'inventaire." });

  const provisoire = constats.some(c => c.niveau === "rouge" || c.niveau === "orange");
  return {
    exercice, constats, provisoire, nbEcritures: retenues.length,
    resultat: { sections, resultatExploitation, resultatFinancier, resultatExceptionnel, resultatNet },
    bilan: { actif, passif, resultat, totalActif, totalPassif, ecart: totalActif.montant - totalPassif.montant, ouvertureSaisie },
  };
}

/**
 * Factures de l'exercice ni payées ni encaissées à ce jour (ou en partie seulement) : produits facturés restant à encaisser et
 * charges facturées restant à payer. Le montant retenu est le reste dû de chaque facture. Information : ces factures sont déjà comptées
 * dans les produits et les charges (comptabilité d'engagement), rien n'est ajouté une seconde fois.
 */
export function restesARegler(journal: Journal, x: Exercice): { produits: Chiffre; charges: Chiffre } {
  const de = (source: Ecriture["source"], compte: string, vide: string) => chiffre(journal.ecritures
    .filter(e => e.source === source && dansPeriode(e, x) && (e.reglement?.etat === "non_regle" || e.reglement?.etat === "partiel") && (e.reglement.reste ?? 0) > 0)
    .map(e => { const l = e.lignes.find(y => y.compte === compte) ?? e.lignes[0]; return { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: e.reglement!.reste! }; }), vide);
  return {
    produits: de("facture", "411", "Toutes les factures clients de la période ont un encaissement retrouvé ou enregistré."),
    charges: de("fournisseur", "401", "Toutes les factures fournisseurs de la période ont un paiement retrouvé ou déclaré."),
  };
}

/** Exercice précédent de même durée ; proposé seulement s'il contient des écritures. */
export function exercicePrecedent(x: Exercice): Exercice {
  const veille = new Date(Date.parse(x.debut) - 86_400_000).toISOString().slice(0, 10);
  const debut = new Date(Date.UTC(Number(x.debut.slice(0, 4)) - 1, Number(x.debut.slice(5, 7)) - 1, Number(x.debut.slice(8, 10)))).toISOString().slice(0, 10);
  return { debut, fin: veille, arrete: veille };
}
export const aDesEcritures = (journal: Journal, x: Exercice) => journal.ecritures.some(e => e.source !== "ouverture" && dansPeriode(e, x));
export const aDesOperationsBancaires = (journal: Journal, x: Exercice) => journal.ecritures.some(e => e.source === "banque" && dansPeriode(e, x));
