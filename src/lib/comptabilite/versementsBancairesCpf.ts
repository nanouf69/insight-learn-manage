import { normaliserNumeroCpf } from "./controleCpf";
import { centimesCpf } from "./ecartsFacturationCpf";
import type { FactureCpfControlee } from "./toutesFacturesCpf";

export interface TransactionBancaireCpf { libelle: string | null; montant: number | string | null; date_operation: string | null }
export interface VersementBancaireCpf { date: string; montant: number }

/** Libellé bancaire « CPF <dossier> <numéro de facture> » : les deux références doivent y figurer en clair. */
const LIBELLE_CPF = /(?:^|\s)CPF\s+(\d{6,})\s+(\S+)\s*$/i;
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
  return versements.map((v) => `Versé sur le compte le ${jour(v.date)}${reglementCpf !== null && centimesCpf(reglementCpf) === centimesCpf(v.montant) ? "" : ` (${v.montant.toFixed(2).replace(".", ",")} EUR reçus)`}`).join("\n");
}
