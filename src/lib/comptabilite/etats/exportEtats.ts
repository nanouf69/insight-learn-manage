/** Lignes d'export (Excel) des deux états et de leur détail : mêmes chiffres et mêmes mouvements que l'écran. */
import type { Chiffre, Etats, Mouvement } from "./etats";
import { libelleCompte } from "./planComptable";

const jour = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const e = (c: number | null) => (c === null ? "" : c / 100);
export const LIBELLES_SOURCE: Record<string, string> = { facture: "Facture client", banque: "Relevé bancaire", caisse: "Paiement en espèces", fournisseur: "Facture fournisseur", ouverture: "Balance d'ouverture", inventaire: "Écriture d'inventaire" };
export const LIBELLES_CONFIANCE: Record<string, string> = { certaine: "Fiable", moyenne: "À confirmer", a_verifier: "À vérifier" };

export function ligneDetail(m: Mouvement, poste = ""): Record<string, string | number> {
  const x = m.ecriture;
  return {
    ...(poste ? { "Poste": poste } : {}),
    "Date de l'opération": jour(x.dateOperation), "Date de rattachement": jour(x.dateRattachement),
    "Date de paiement ou d'encaissement": x.reglement?.dates.map(jour).join(", ") ?? "", "Paiement / encaissement": x.reglement?.texte ?? "", "Reste à payer ou à encaisser (€)": x.reglement?.reste ? e(x.reglement.reste) : "",
    "Tiers": x.tiers, "Libellé d'origine": x.libelle,
    "Source": LIBELLES_SOURCE[x.source] ?? x.source, "Compte": m.compte, "Intitulé du compte": libelleCompte(m.compte), "Pièce / n° facture": x.piece,
    "HT (€)": e(x.ht), "TVA (€)": e(x.tva), "TTC (€)": e(x.ttc), "Débit (€)": e(m.debit), "Crédit (€)": e(m.credit), "Montant retenu (€)": e(m.retenu),
    "Financement": x.financement ?? "", "Statut": x.statut, "Fiabilité": LIBELLES_CONFIANCE[x.confiance], "Justification du classement": x.justification, "Proposition": x.proposition ?? "",
  };
}
const detail = (c: Chiffre, poste: string) => c.mouvements.map(m => ligneDetail(m, poste));

export function feuillesExport(x: Etats): { nom: string; lignes: Record<string, string | number>[] }[] {
  const mention = x.provisoire ? "PROVISOIRE — données incomplètes, non arrêté par un expert-comptable" : "";
  const resultat: Record<string, string | number>[] = [];
  for (const s of x.resultat.sections) {
    for (const l of s.lignes) {
      resultat.push({ "Rubrique": s.libelle, "Poste": l.libelle, "Montant (€)": e(l.chiffre.montant), "Nombre d'écritures": l.chiffre.mouvements.length });
      for (const d of l.dont ?? []) resultat.push({ "Rubrique": s.libelle, "Poste": `   ${d.libelle}`, "Montant (€)": e(d.chiffre.montant), "Nombre d'écritures": d.chiffre.mouvements.length });
    }
    resultat.push({ "Rubrique": s.libelle, "Poste": `TOTAL ${s.libelle}`, "Montant (€)": e(s.total.montant), "Nombre d'écritures": s.total.mouvements.length });
  }
  for (const [libelle, c] of [["Résultat d'exploitation", x.resultat.resultatExploitation], ["Résultat financier", x.resultat.resultatFinancier], ["Résultat exceptionnel", x.resultat.resultatExceptionnel], ["RÉSULTAT NET (bénéfice ou perte)", x.resultat.resultatNet]] as const) {
    resultat.push({ "Rubrique": "Résultats", "Poste": libelle, "Montant (€)": e(c.montant), "Nombre d'écritures": c.mouvements.length });
  }
  if (mention) resultat.push({ "Rubrique": mention, "Poste": "", "Montant (€)": "", "Nombre d'écritures": "" });
  const bilan: Record<string, string | number>[] = [];
  for (const [cote, lignes] of [["ACTIF", x.bilan.actif], ["PASSIF", x.bilan.passif]] as const) {
    for (const l of lignes) {
      bilan.push({ "Côté": cote, "Rubrique": l.rubrique, "Poste": l.libelle, "Compte": "", "Montant (€)": l.comptes.length ? e(l.chiffre.montant) : x.bilan.ouvertureSaisie ? 0 : "non disponible" });
      for (const c of l.comptes) bilan.push({ "Côté": cote, "Rubrique": l.rubrique, "Poste": `   ${c.libelle}`, "Compte": c.compte, "Montant (€)": e(c.chiffre.montant) });
    }
    if (cote === "PASSIF") bilan.push({ "Côté": cote, "Rubrique": "Capitaux propres", "Poste": "Résultat de l'exercice (calculé)", "Compte": "", "Montant (€)": e(x.bilan.resultat.montant) });
    bilan.push({ "Côté": cote, "Rubrique": "", "Poste": `TOTAL ${cote}`, "Compte": "", "Montant (€)": e(cote === "ACTIF" ? x.bilan.totalActif.montant : x.bilan.totalPassif.montant) });
  }
  bilan.push({ "Côté": "", "Rubrique": "", "Poste": "Écart actif − passif", "Compte": "", "Montant (€)": e(x.bilan.ecart) });
  if (mention) bilan.push({ "Côté": mention, "Rubrique": "", "Poste": "", "Compte": "", "Montant (€)": "" });
  return [
    { nom: "Compte de résultat", lignes: resultat },
    { nom: "Bilan", lignes: bilan },
    { nom: "Détail résultat", lignes: x.resultat.sections.flatMap(s => s.lignes.flatMap(l => detail(l.chiffre, l.libelle))) },
    { nom: "Détail bilan", lignes: [...x.bilan.actif, ...x.bilan.passif].flatMap(l => detail(l.chiffre, l.libelle)) },
    { nom: "Points à vérifier", lignes: x.constats.map(c => ({ "Niveau": c.niveau === "rouge" ? "Bloquant" : "Incertitude", "Constat": c.titre, "Nombre": c.nb, "Montant (€)": e(c.montant), "Conséquence": c.consequence })) },
  ];
}
