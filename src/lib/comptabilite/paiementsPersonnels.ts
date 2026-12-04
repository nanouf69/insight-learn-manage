import { perimetreClientCpf } from "./clientFactureCpf";
import { centimesCpf } from "./ecartsFacturationCpf";
import { dateCpf } from "./controleCpf";

export interface FacturePaiementPersonnel {
  id: string; numero: string; client_nom: string | null; type_financement: string | null;
  apprenant_id: string | null; date_emission: string | null; montant_ttc: number; statut: string | null;
  type_prestation?: string | null; lignes_apprenants?: unknown;
}
export interface PersonnePaiement { id: string; nom: string; prenom: string; formation_choisie: string | null }
export interface TransactionPaiement {
  id: string; date_operation: string; montant: number; apprenant_id: string | null; justificatif_id: string | null;
  categorie: string | null; statut: string; reference: string | null; banque: string; libelle: string;
}
export interface RecuPaiement { id: string; facture_id: string | null; date_operation: string | null; montant_ttc: number | null; categorie: string | null; statut: string; url: string; nom_fichier: string }
export interface PaiementDeclare { id: string; facture_id: string; montant: number; date_paiement: string; moyen_paiement: string; notes: string | null }
export interface PaiementDossierDeclare { id: string; apprenant_id: string; montant: number; date_paiement: string | null; moyen_paiement: string | null; formation: string | null; transaction_bancaire_id: string | null }
export interface ObservationPaiement {
  id: string; transactionId: string | null; justificatifId: string | null; date: string; mode: string;
  montant: number; verifie: boolean; motif: string;
}
export interface SoldePersonnel {
  id: string; factureId: string | null; numero: string; apprenantId: string | null; nom: string; prenom: string;
  formation: string; financement: string; clientFacture: string | null; dateFacture: string | null; du: number | null;
  paiements: ObservationPaiement[]; encaisse: number; rembourse: number; net: number;
  reste: number | null; tropPercu: number | null; statut: "Payé" | "Partiel" | "Impayé" | "À vérifier";
  motifs: string[];
}
const valideDate = (s: string | null) => !!s && !!dateCpf(s);
const argent = (n: number) => centimesCpf(n) / 100;

/** Invoice allocations require explicit justificatif.facture_id, never names or similar amounts. */
export function projeterPaiementsPersonnels(factures: FacturePaiementPersonnel[], personnes: PersonnePaiement[], transactions: TransactionPaiement[], recus: RecuPaiement[], declares: PaiementDeclare[], declarationsDossier: PaiementDossierDeclare[] = []) {
  const personnesId = new Map(personnes.map((p) => [p.id, p]));
  const recusId = new Map(recus.map((r) => [r.id, r]));
  const txId = new Map<string, TransactionPaiement>();
  const conflitIds = new Set<string>();
  for (const t of transactions) { const prev = txId.get(t.id); if (prev && JSON.stringify(prev) !== JSON.stringify(t)) conflitIds.add(t.id); else txId.set(t.id, t); }
  const refs = new Map<string, string[]>();
  for (const t of txId.values()) if (t.reference?.trim()) { const k = `${t.banque}|${t.reference.trim()}`; refs.set(k, [...(refs.get(k) ?? []), t.id]); }
  const doublons = new Set([...refs.values()].filter((ids) => ids.length > 1).flat());
  const empreintesSansReference = new Map<string, string[]>();
  for (const t of txId.values()) if (!t.reference?.trim()) {
    const k = JSON.stringify([t.banque, t.date_operation, centimesCpf(t.montant), t.libelle.trim().replace(/\s+/g, " ").toUpperCase()]);
    empreintesSansReference.set(k, [...(empreintesSansReference.get(k) ?? []), t.id]);
  }
  for (const ids of empreintesSansReference.values()) if (ids.length > 1) ids.forEach((id) => doublons.add(id));
  const resultats: SoldePersonnel[] = [];
  const txUtilisees = new Set<string>();
  const factureIds = new Set(factures.map((f) => f.id));
  const numeros = new Map<string, number>();
  for (const f of factures) numeros.set(f.numero.trim().toUpperCase(), (numeros.get(f.numero.trim().toUpperCase()) ?? 0) + 1);
  const finir = (r: SoldePersonnel) => {
    const ps = r.paiements.filter((p) => p.verifie);
    const somme = (pred: (p: ObservationPaiement) => boolean) => ps.filter(pred).reduce((s, p) => s + centimesCpf(p.montant), 0) / 100;
    r.encaisse = somme((p) => p.montant > 0); r.rembourse = Math.abs(somme((p) => p.montant < 0)); r.net = argent(r.encaisse - r.rembourse);
    if (r.du !== null) { const solde = argent(r.du - r.net); r.reste = Math.max(0, solde); r.tropPercu = Math.max(0, -solde); }
    if (r.paiements.some((p) => !p.verifie)) r.motifs.push("Paiement déclaré ou rapprochement non vérifiable : non compté");
    r.statut = r.motifs.length || r.du === null || r.du < 0 || (r.tropPercu ?? 0) > 0 ? "À vérifier" : r.reste === 0 && r.paiements.some((p) => p.verifie) ? "Payé" : r.net > 0 ? "Partiel" : "Impayé";
    resultats.push(r);
  };
  const ligne = (id: string, apprenantId: string | null, formation = ""): SoldePersonnel => {
    const p = apprenantId ? personnesId.get(apprenantId) : undefined;
    return { id, factureId: null, numero: "Non affecté à une facture", apprenantId: p?.id ?? null, nom: p?.nom ?? "Non identifié", prenom: p?.prenom ?? "", formation: formation || p?.formation_choisie || "Non renseignée", financement: "Non renseigné", clientFacture: null, dateFacture: null, du: null, paiements: [], encaisse: 0, rembourse: 0, net: 0, reste: null, tropPercu: null, statut: "À vérifier", motifs: [] };
  };
  for (const f of factures) {
    if (perimetreClientCpf(f) === "cdc" || ["brouillon", "annulee"].includes(f.statut ?? "") || f.id.startsWith("draft-")) continue;
    const r = ligne(f.id, f.apprenant_id, f.type_prestation ?? "");
    r.factureId = f.id; r.numero = f.numero; r.dateFacture = f.date_emission; r.financement = f.type_financement || "Non renseigné";
    r.clientFacture = f.client_nom?.trim() || null;
    const mixte = /cpf|mixte/i.test(f.type_financement ?? "");
    r.du = mixte || !Number.isFinite(Number(f.montant_ttc)) ? null : argent(Number(f.montant_ttc));
    if (mixte) r.motifs.push("Financement CPF/mixte : part hors CPF non ventilée, montant dû non quantifié");
    if (perimetreClientCpf(f) === "a_verifier") r.motifs.push("Client facturé absent ou incertain : exclusion CPF à vérifier");
    if (!f.apprenant_id || !personnesId.has(f.apprenant_id)) r.motifs.push("Lien apprenant absent ou non vérifié ; aucune attribution par nom du client");
    if (Array.isArray(f.lignes_apprenants) && f.lignes_apprenants.length > 1) r.motifs.push("Facture collective : aucune répartition individuelle supposée");
    if (!valideDate(f.date_emission)) r.motifs.push("Date de facturation absente ou invalide");
    if (!f.numero.trim() || (numeros.get(f.numero.trim().toUpperCase()) ?? 0) > 1) r.motifs.push("Numéro de facture absent ou dupliqué");
    if ((r.du ?? 0) < 0) { r.motifs.push("Avoir distinct : facture d’origine non prouvée, aucun solde individuel compensé"); r.du = null; }
    for (const t of txId.values()) {
      const recu = t.justificatif_id ? recusId.get(t.justificatif_id) : undefined;
      if (recu?.facture_id !== f.id) continue;
      txUtilisees.add(t.id);
      const conflit = !!t.apprenant_id && t.apprenant_id !== f.apprenant_id;
      const verifie = !conflit && !conflitIds.has(t.id) && !doublons.has(t.id) && t.statut === "justifie" && t.categorie === "recette_formation" && valideDate(t.date_operation) && Number.isFinite(Number(t.montant)) && !!recu.url;
      r.paiements.push({ id: `banque:${t.id}`, transactionId: t.id, justificatifId: recu.id, date: t.date_operation, mode: `Banque · ${t.banque}`, montant: argent(Number(t.montant)), verifie,
        motif: verifie ? "Transaction bancaire avec justificatif lié à cette facture" : "Lien bancaire incertain, non justifié, CPF, conflit d’identité ou référence dupliquée : non compté" });
    }
    const dejaRecus = new Set(r.paiements.map((p) => p.justificatifId));
    const declarations = declares.filter((p) => p.facture_id === f.id);
    for (const p of declarations) {
      // Only a specifically classified payment receipt can prove cash; an invoice/expense PDF cannot.
      const candidats = recus.filter((recu) => recu.facture_id === f.id && recu.categorie === "recu_paiement" && recu.statut === "justifie" && !!recu.url && recu.date_operation === p.date_paiement && recu.montant_ttc !== null && centimesCpf(recu.montant_ttc) === centimesCpf(p.montant));
      const uniqueDeclaration = declarations.filter((q) => q.date_paiement === p.date_paiement && centimesCpf(q.montant) === centimesCpf(p.montant)).length === 1;
      const recu = candidats.length === 1 ? candidats[0] : undefined;
      if (recu && dejaRecus.has(recu.id)) continue; // bank proof already counted, not another cash receipt
      const verifie = p.moyen_paiement.toLowerCase() === "espèces" && uniqueDeclaration && !!recu && valideDate(p.date_paiement) && Number.isFinite(p.montant);
      if (verifie && recu) dejaRecus.add(recu.id);
      r.paiements.push({ id: `declare:${p.id}`, transactionId: null, justificatifId: recu?.id ?? null, date: p.date_paiement, mode: p.moyen_paiement, montant: argent(p.montant), verifie,
        motif: verifie ? "Espèces : reçu de paiement justifié, daté et lié à la facture" : "Enregistrement de paiement sans preuve d’encaissement certaine : non compté" });
    }
    finir(r);
  }
  for (const t of txId.values()) {
    if (txUtilisees.has(t.id) || t.categorie === "cpf" || (!t.apprenant_id && !t.justificatif_id)) continue;
    const recu = t.justificatif_id ? recusId.get(t.justificatif_id) : undefined;
    if (recu?.facture_id && factureIds.has(recu.facture_id)) continue; // CPF/retired invoices remain outside this projection
    const r = ligne(`tx:${t.id}`, t.apprenant_id);
    r.motifs.push("Encaissement sans affectation explicite à une facture hors CPF : aucun reste dû déduit");
    const verifie = !!t.apprenant_id && personnesId.has(t.apprenant_id) && t.statut === "justifie" && t.categorie === "recette_formation" && !doublons.has(t.id) && !conflitIds.has(t.id) && valideDate(t.date_operation) && Number.isFinite(Number(t.montant));
    r.paiements.push({ id: `banque:${t.id}`, transactionId: t.id, justificatifId: t.justificatif_id, date: t.date_operation, mode: `Banque · ${t.banque}`, montant: argent(Number(t.montant)), verifie, motif: verifie ? "Transaction réelle liée au dossier, affectation facture manquante" : "Transaction non vérifiable pour cette facturation : non comptée" });
    finir(r);
  }
  for (const p of declarationsDossier) {
    if (p.transaction_bancaire_id && txId.has(p.transaction_bancaire_id)) continue; // banking observation is authoritative, never count its journal mirror
    const r = ligne(`dossier:${p.id}`, p.apprenant_id, p.formation ?? "");
    r.motifs.push("Paiement dossier sans affectation facture ni preuve bancaire relue : non compté");
    r.paiements.push({ id: `dossier:${p.id}`, transactionId: p.transaction_bancaire_id, justificatifId: null, date: p.date_paiement ?? "", mode: p.moyen_paiement ?? "Non renseigné", montant: argent(p.montant), verifie: false, motif: "Déclaration conservée pour vérification ; aucun paiement validé sur statut ou nom seul" });
    finir(r);
  }
  return resultats;
}

export interface FiltresPaiements { anneeFacturation: string; anneeEncaissement: string; formation: string; financement: string; apprenant: string; statut: string; debut: string; fin: string; axeDates: "facturation" | "encaissement" }
export function filtrerPaiementsPersonnels(rows: SoldePersonnel[], f: FiltresPaiements) {
  return rows.filter((r) => (f.anneeFacturation === "toutes" || r.dateFacture?.slice(0, 4) === f.anneeFacturation) &&
    (f.anneeEncaissement === "toutes" || r.paiements.some((p) => p.date.slice(0, 4) === f.anneeEncaissement)) &&
    (f.formation === "toutes" || r.formation === f.formation) && (f.financement === "tous" || r.financement === f.financement) &&
    (f.apprenant === "tous" || r.apprenantId === f.apprenant) && (f.statut === "tous" || r.statut === f.statut) &&
    (!f.debut && !f.fin || (f.axeDates === "facturation" ? [r.dateFacture ?? ""] : r.paiements.map((p) => p.date)).some((d) => !!d && (!f.debut || d >= f.debut) && (!f.fin || d <= f.fin))));
}
export function totauxPaiementsPersonnels(rows: SoldePersonnel[], annee: string, debut = "", fin = "") {
  const somme = (values: number[]) => values.reduce((s, v) => s + centimesCpf(v), 0) / 100;
  const paiements = rows.flatMap((r) => r.paiements.filter((p) => p.verifie && (annee === "toutes" || p.date.slice(0, 4) === annee) && (!debut || p.date >= debut) && (!fin || p.date <= fin)));
  return { du: somme(rows.flatMap((r) => r.du === null ? [] : [r.du])), encaisse: somme(paiements.filter((p) => p.montant > 0).map((p) => p.montant)), rembourse: Math.abs(somme(paiements.filter((p) => p.montant < 0).map((p) => p.montant))),
    reste: somme(rows.flatMap((r) => r.reste === null ? [] : [r.reste])), tropPercu: somme(rows.flatMap((r) => r.tropPercu === null ? [] : [r.tropPercu])), aVerifier: rows.filter((r) => r.statut === "À vérifier").length };
}
export function exporterPaiementsPersonnels(rows: SoldePersonnel[]) {
  const c = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+@\-\t\r]/.test(s) && !/^-?\d+\.\d{2}$/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const m = (v: number | null) => v === null ? "" : v.toFixed(2);
  return "\uFEFF" + [["NOM", "PRENOM", "FORMATION", "FINANCEMENT", "FACTURE", "DATE_FACTURATION", "DU_HORS_CPF", "ENCAISSE_GLOBAL_VERIFIE", "REMBOURSE_GLOBAL_VERIFIE", "RESTE_GLOBAL", "TROP_PERCU", "STATUT", "DATE_PAIEMENT", "MODE", "MONTANT_OBSERVE", "PREUVE_VERIFIEE", "ID_TRANSACTION", "ID_JUSTIFICATIF", "ID_FACTURE", "ID_APPRENANT", "MOTIF", "CLIENT_FACTURE"].map(c).join(";"),
    ...rows.flatMap((r) => (r.paiements.length ? r.paiements : [null]).map((p) => [r.nom, r.prenom, r.formation, r.financement, r.numero, r.dateFacture, m(r.du), m(r.encaisse), m(r.rembourse), m(r.reste), m(r.tropPercu), r.statut, p?.date, p?.mode, p ? m(p.montant) : "", p?.verifie ? "OUI" : "NON", p?.transactionId, p?.justificatifId, r.factureId, r.apprenantId, [...r.motifs, p?.motif ?? ""].join(" · "), r.clientFacture].map(c).join(";")))].join("\r\n");
}