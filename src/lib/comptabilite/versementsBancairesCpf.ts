import { normaliserNumeroCpf } from "./controleCpf";
import { centimesCpf } from "./ecartsFacturationCpf";
import type { FactureCpfControlee } from "./toutesFacturesCpf";

export interface TransactionBancaireCpf { libelle: string | null; montant: number | string | null; date_operation: string | null }
export interface VersementBancaireCpf { date: string; montant: number; parDossierSeul?: boolean }

/** Libellé bancaire « CPF <dossier> <numéro de facture> » : les deux références doivent y figurer en clair. */
const LIBELLE_CPF = /(?:^|\s)CPF\s+(\d{6,})\s+(\S+)\s*$/i;
/** Libellé « VIR SEPA RECU CPF <dossier> » : numéro de dossier seul, sans numéro de facture. */
const LIBELLE_CPF_DOSSIER = /(?:^|\s)CPF\s+(\d{6,})\s*$/i;
const cle = (dossier: string, numero: string) => `${normaliserNumeroCpf(dossier)}|${normaliserNumeroCpf(numero)}`;

/** Lecture seule du rapprochement : crédits reçus, indexés par dossier + numéro de facture exacts. Les lignes
 * importées plusieurs fois (même date, même montant) ne comptent qu'une fois ; rien n'est additionné. */
export function indexerVersementsBancairesCpf(transactions: TransactionBancaireCpf[]) {
  const index = new Map<string, VersementBancaireCpf[]>();
  for (const t of transactions) {
    const m = LIBELLE_CPF.exec((t.libelle ?? "").trim()), montant = Number(t.montant);
    if (!m || !t.date_operation || !Number.isFinite(montant) || montant <= 0) continue;
    const k = cle(m[1], m[2]), liste = index.get(k) ?? [];
    if (!liste.some((v) => v.date === t.date_operation && centimesCpf(v.montant) === centimesCpf(montant)))
      liste.push({ date: t.date_operation, montant: centimesCpf(montant) / 100 });
    index.set(k, liste);
  }
  for (const liste of index.values()) liste.sort((a, b) => a.date.localeCompare(b.date));
  return index;
}

/** Affichage seul : n'alimente ni les constats, ni les motifs, ni les écarts. null = rapprochement non lu. */
export function versementsBancairesFacture(l: Pick<FactureCpfControlee, "dossierCpf" | "numeroCpf">, index: Map<string, VersementBancaireCpf[]> | null): VersementBancaireCpf[] | null {
  if (!index) return null;
  const trouves: VersementBancaireCpf[] = [];
  for (const d of l.dossierCpf.split(" / ")) for (const n of l.numeroCpf.split(" / "))
    for (const v of index.get(cle(d, n)) ?? [])
      if (!trouves.some((x) => x.date === v.date && x.montant === v.montant)) trouves.push(v);
  return trouves.sort((a, b) => a.date.localeCompare(b.date));
}

const jour = (iso: string) => iso.split("-").reverse().join("/");
/** Texte placé sous « Montant règlement CPF » (écran et PDF). Le montant reçu n'est précisé que s'il diffère. */
export function texteVersementBancaire(versements: VersementBancaireCpf[] | null, reglementCpf: number | null): string {
  if (versements === null) return "Date de versement non vérifiée (rapprochement non lu)";
  if (!versements.length) return "Versement non retrouvé dans le rapprochement";
  return versements.map((v) => `Versé sur le compte le ${jour(v.date)}${reglementCpf !== null && centimesCpf(reglementCpf) === centimesCpf(v.montant) ? "" : ` (${v.montant.toFixed(2).replace(".", ",")} EUR reçus)`}${v.parDossierSeul ? " (virement au n° de dossier)" : ""}`).join("\n");
}

/** Lecture seule : virements portant uniquement le numéro de dossier, indexés par dossier exact (doublons d'import fusionnés). */
export function indexerVersementsDossierSeulCpf(transactions: TransactionBancaireCpf[]) {
  const index = new Map<string, VersementBancaireCpf[]>();
  for (const t of transactions) {
    const m = LIBELLE_CPF_DOSSIER.exec((t.libelle ?? "").trim()), montant = Number(t.montant);
    if (!m || !t.date_operation || !Number.isFinite(montant) || montant <= 0) continue;
    const k = normaliserNumeroCpf(m[1]), liste = index.get(k) ?? [];
    if (!liste.some((v) => v.date === t.date_operation && centimesCpf(v.montant) === centimesCpf(montant)))
      liste.push({ date: t.date_operation, montant: centimesCpf(montant) / 100, parDossierSeul: true });
    index.set(k, liste);
  }
  return index;
}

const JOURS_MAX_APRES_REGLEMENT = 30;
const ecartJours = (de: string, a: string) => (Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000;

/** Affichage seul. Ajoute les versements par n° de dossier seul uniquement quand c'est sans ambiguïté :
 * aucun virement avec n° de facture déjà trouvé, dossier présent sur une seule facture CPF, un seul virement
 * de ce dossier, montant au centime près égal au règlement CPF, et date bancaire entre la date de règlement
 * CPF et 30 jours après. Sinon rien n'est attribué (aucune date supposée). */
export function attribuerVersementsBancairesCpf<T extends FactureCpfControlee>(lignes: T[], transactions: TransactionBancaireCpf[] | null): (T & { versementsBanque: VersementBancaireCpf[] | null })[] {
  if (!transactions) return lignes.map((l) => ({ ...l, versementsBanque: null }));
  const index = indexerVersementsBancairesCpf(transactions), parDossier = indexerVersementsDossierSeulCpf(transactions);
  const occurrences = new Map<string, number>();
  for (const l of lignes) for (const d of new Set(l.dossierCpf.split(" / ").map(normaliserNumeroCpf))) occurrences.set(d, (occurrences.get(d) ?? 0) + 1);
  return lignes.map((l) => {
    const trouves = versementsBancairesFacture(l, index) ?? [];
    if (trouves.length) return { ...l, versementsBanque: trouves };
    const dossiers = l.dossierCpf.split(" / ").map(normaliserNumeroCpf);
    const date = l.dateReglementCpf;
    if (dossiers.length !== 1 || l.reglementCpf === null || !/^\d{4}-\d{2}-\d{2}$/.test(date) || occurrences.get(dossiers[0]) !== 1) return { ...l, versementsBanque: [] };
    const vs = parDossier.get(dossiers[0]) ?? [];
    if (vs.length !== 1) return { ...l, versementsBanque: [] };
    const v = vs[0], e = ecartJours(date, v.date);
    const ok = centimesCpf(v.montant) === centimesCpf(l.reglementCpf) && e >= 0 && e <= JOURS_MAX_APRES_REGLEMENT;
    return { ...l, versementsBanque: ok ? [v] : [] };
  });
}

/** Ligne « Compte bancaire » de la colonne des dates de règlement (écran et PDF). */
export function texteDateBanque(versements: VersementBancaireCpf[] | null): string {
  if (versements === null) return "Compte bancaire : non vérifié";
  if (!versements.length) return "Compte bancaire : non retrouvé";
  return `Compte bancaire : ${versements.map((v) => jour(v.date)).join(" / ")}`;
}
