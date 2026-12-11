import { cleLigneCpf, normaliserNumeroCpf, preparerArchiveCpf, type ArchiveCpf, type FactureControleCpf, type LigneReglementCpf } from "./controleCpf";
import { centimesCpf, type BaseEcartCpf } from "./ecartsFacturationCpf";
import { perimetreClientCpf } from "./clientFactureCpf";

export const CONSTATS_CPF = ["Facture CRM retrouvée", "Facture CRM manquante", "Rapprochement ambigu", "Écart à vérifier", "Conforme"] as const;
export type ConstatCpf = typeof CONSTATS_CPF[number];
export interface FactureCpfControlee {
  cle: string; numeroCpf: string; numeroCrm: string; dossierCpf: string; dossierCrm: string;
  destinataire: string | null; nom: string; prenom: string; apprenantId: string | null; factureId: string | null;
  /** Affichage seul : apprenant de la fiche liée à la facture CRM, même si le dossier CPF n'est pas rapproché ; n'entre dans aucun constat. */
  nomFiche?: string; prenomFiche?: string;
  /** Affichage seul : titulaire du dossier CPF lu dans le registre cpf_dossiers_eleves (export des dossiers) ; n'entre dans aucun constat. */
  nomRegistre?: string; prenomRegistre?: string;
  dateCpf: string; datesCpf: string[]; dateCrm: string; dateReglementCpf: string; dateReglementCrm: string;
  reglementCpf: number | null; factureCpf: number | null; factureCrm: number | null; reglementCrm: number | null;
  statutReglement: string; statutsReglement: string[]; controle: string; constat: ConstatCpf; motifs: string[];
  observations: number; repetitions: number; comparaisons: { base: BaseEcartCpf; signe: number; absolu: number }[];
  /** Affichage seul, lu dans le rapprochement bancaire. undefined/null = non lu. */
  versementsBanque?: { date: string; montant: number }[] | null;
}
const valeur = (v: number | null | undefined) => v == null || !Number.isFinite(Number(v)) ? null : centimesCpf(Number(v)) / 100;
const uniques = (ss: string[]) => [...new Set(ss)];

/** One invoice number per selected scope, never a summed or arbitrarily chosen settlement. */
export function controlerToutesFacturesCpf(factures: FactureControleCpf[], archives: ArchiveCpf[], annee: number, siret: string): FactureCpfControlee[] {
  const observations = new Map<string, { ligne: LigneReglementCpf; occurrences: number; numeros: Set<string>; dossiers: Set<string> }>();
  for (const a of archives.filter((a) => a.siret === siret && a.periode_debut.slice(0, 4) === String(annee))) {
    const locales = new Map<string, LigneReglementCpf[]>();
    for (const l of preparerArchiveCpf(a.csv_original, a.periode_debut, a.periode_fin, annee).filter((l) => l.type === "FACTURE")) {
      const cle = cleLigneCpf(l); locales.set(cle, [...(locales.get(cle) ?? []), l]);
    }
    for (const [cle, ls] of locales) {
      const precedent = observations.get(cle);
      const numeros = new Set([...(precedent?.numeros ?? []), ...ls.map((l) => l.numero)]);
      const dossiers = new Set([...(precedent?.dossiers ?? []), ...ls.map((l) => l.dossier)]);
      observations.set(cle, { ligne: precedent?.ligne ?? ls[0], occurrences: Math.max(precedent?.occurrences ?? 0, ls.length), numeros, dossiers });
    }
  }
  const groupes = new Map<string, typeof observations extends Map<string, infer V> ? V[] : never>();
  for (const o of observations.values()) {
    const cle = normaliserNumeroCpf(o.ligne.numero); groupes.set(cle, [...(groupes.get(cle) ?? []), o]);
  }
  const crm = new Map<string, FactureControleCpf[]>();
  for (const f of factures.filter((f) => f.siretEmetteur === siret && perimetreClientCpf(f) === "cdc" && !f.id.startsWith("draft-") && !["brouillon", "annulee"].includes(f.statut ?? ""))) {
    const cle = normaliserNumeroCpf(f.numero); if (cle) crm.set(cle, [...(crm.get(cle) ?? []), f]);
  }
  return [...groupes].map(([cle, os]) => {
    const ls = os.map((o) => o.ligne), l = ls[0], fs = crm.get(cle) ?? [], f = fs.length === 1 ? fs[0] : null;
    const repetitions = os.reduce((n, o) => n + o.occurrences - 1, 0);
    const ambigu = fs.length > 1 || os.length > 1 || repetitions > 0;
    const dossierCertain = !!f?.dossierCpf && os.length === 1 && normaliserNumeroCpf(f.dossierCpf) === normaliserNumeroCpf(l.dossier);
    const identite = dossierCertain && !!f?.apprenant_id && !!(f.nom || f.prenom);
    const d: FactureCpfControlee = {
      cle, numeroCpf: uniques(os.flatMap((o) => [...o.numeros])).join(" / "), numeroCrm: uniques(fs.map((f) => f.numero)).join(" / "),
      dossierCpf: uniques(os.flatMap((o) => [...o.dossiers])).join(" / "), dossierCrm: f?.dossierCpf ?? "",
      destinataire: f?.client_nom || null, nom: identite ? f?.nom ?? "" : "", prenom: identite ? f?.prenom ?? "" : "", apprenantId: identite ? f?.apprenant_id ?? null : null,
      nomFiche: f?.apprenant_id ? f.nom ?? "" : "", prenomFiche: f?.apprenant_id ? f.prenom ?? "" : "",
      factureId: f?.id ?? null, dateCpf: uniques(ls.map((l) => l.date)).join(" / "), datesCpf: uniques(ls.map((l) => l.date)), dateCrm: f?.date_emission ?? "",
      dateReglementCpf: uniques(ls.map((l) => l.dateReglement ?? "")).join(" / "), dateReglementCrm: f?.dateReglementCrm ?? "",
      reglementCpf: os.length === 1 ? valeur(l.montantReglement) : null, factureCpf: os.length === 1 ? valeur(l.montantFacture) : null,
      factureCrm: valeur(f?.montant_ttc), reglementCrm: valeur(f?.montantRegle), statutReglement: uniques(ls.map((l) => l.statut)).join(" / "), statutsReglement: uniques(ls.map((l) => l.statut)),
      controle: uniques(ls.map((l) => l.controle)).join(" / "), constat: "Facture CRM retrouvée", motifs: [], observations: os.length, repetitions, comparaisons: [],
    };
    const anomalies: string[] = [];
    if (ambigu) d.motifs.push(`${fs.length} facture(s) CRM, ${os.length} observation(s) FACTURE, ${repetitions} répétition(s) interne(s) : aucun cumul ni comparaison financière supposés.`);
    if (!f && fs.length === 0) d.motifs.push("Aucun numéro de facture CRM exact dans le périmètre Caisse des Dépôts de cette société.");
    if (f) {
      if (os.some((o) => [...o.numeros].some((n) => n !== f.numero))) anomalies.push("Formats des numéros différents ; seule la casse et les espaces sont normalisés, originaux conservés.");
      if (ls.some((l) => l.date !== f.date_emission)) anomalies.push("Dates d’émission CRM / CPF différentes.");
      if (f.dossierCpf && !dossierCertain) anomalies.push("Dossiers CPF différents ou multiples : identité non vérifiable.");
      if (!f.dossierCpf) d.motifs.push("Dossier CPF CRM non renseigné : rapprochement du dossier non prouvé.");
      if (!ambigu && dossierCertain && (d.factureCrm ?? -1) >= 0 && (d.reglementCpf ?? -1) >= 0) {
        for (const [base, a, b] of [["FACTURATION", d.factureCrm, d.factureCpf], ["REGLEMENTS", d.reglementCrm, d.reglementCpf]] as const) {
          const paiementComparable = base !== "REGLEMENTS" || (!!f.dateReglementCrm && f.dateReglementCrm === l.dateReglement && l.statut.trim().toLowerCase() === "versé");
          if (a !== null && b !== null && a >= 0 && b >= 0 && paiementComparable) {
            const signe = (centimesCpf(a) - centimesCpf(b)) / 100; d.comparaisons.push({ base, signe, absolu: Math.abs(signe) });
            if (signe !== 0) anomalies.push(`${base === "FACTURATION" ? "Montants facturés" : "Règlements enregistrés"} différents (CRM − CPF) : écart à vérifier, pas une erreur automatiquement qualifiée.`);
          }
        }
      }
    }
    if (ls.some((l) => l.dateReglement && l.dateReglement < l.date)) anomalies.push("Date de règlement CPF antérieure à l’émission.");
    if (ls.some((l) => l.montantReglement < 0) || (d.factureCrm ?? 0) < 0 || (d.reglementCrm ?? 0) < 0) anomalies.push("Montant négatif / avoir : nature et affectation à vérifier, sans solde déduit.");
    if (ls.some((l) => l.controle === "O")) anomalies.push("Dossier signalé en contrôle dans l’export CPF.");
    if (!identite) d.motifs.push("Apprenant non identifié : lien facture / dossier CPF / fiche CRM insuffisant, aucun nom deviné.");
    if (d.factureCpf === null) d.motifs.push("Montant facturé CPF non disponible ; MONTANT_REGLEMENT reste un règlement, jamais un montant facturé.");
    if (d.reglementCrm === null) d.motifs.push("Montant réglé CRM non disponible : le statut payé ne prouve pas un montant.");
    if (!d.comparaisons.some((c) => c.base === "REGLEMENTS")) d.motifs.push("Règlements non comparables : paiement unique de même date et statut Versé non prouvé ; paiements partiels ou multiples possibles.");
    d.motifs.push(...anomalies);
    const conforme = !!f && identite && !ambigu && !anomalies.length && d.comparaisons.length === 2 && d.comparaisons.every((c) => c.signe === 0) && l.controle === "N";
    d.constat = ambigu ? "Rapprochement ambigu" : !f ? "Facture CRM manquante" : anomalies.length ? "Écart à vérifier" : conforme ? "Conforme" : "Facture CRM retrouvée";
    d.motifs.push(conforme ? "Numéro, dossier, identité, dates et montants de chaque base comparable concordants ; conformité limitée aux données comparées, pas certification du paiement." : "Contrôle restant à vérifier : aucune conformité globale déduite du seul numéro retrouvé.");
    return d;
  });
}

/** Affichage seul : identité prouvée par le dossier CPF, sinon apprenant de la fiche liée à la facture CRM (signalé comme tel). */
export function nomApprenantAffiche(l: Pick<FactureCpfControlee, "nom" | "prenom" | "nomFiche" | "prenomFiche" | "nomRegistre" | "prenomRegistre">): { texte: string; source: "dossier" | "fiche" | "export" | null } {
  const prouve = `${l.prenom} ${l.nom}`.trim(); if (prouve) return { texte: prouve, source: "dossier" };
  const fiche = `${l.prenomFiche ?? ""} ${l.nomFiche ?? ""}`.trim();
  if (fiche) return { texte: fiche, source: "fiche" };
  const registre = `${l.prenomRegistre ?? ""} ${l.nomRegistre ?? ""}`.trim();
  return registre ? { texte: registre, source: "export" } : { texte: "Non identifié", source: null };
}
export const MENTION_FICHE_FACTURE = "Fiche liée à la facture CRM";
export const MENTION_EXPORT_DOSSIERS = "Titulaire du dossier CPF, export des dossiers";
/** Nom affiché suivi, entre parenthèses, de sa provenance quand elle n'est pas prouvée par le dossier CRM. */
export function texteNomApprenant(l: Parameters<typeof nomApprenantAffiche>[0]): string {
  const n = nomApprenantAffiche(l);
  return n.source === "fiche" ? `${n.texte}\n(${MENTION_FICHE_FACTURE})` : n.source === "export" ? `${n.texte}\n(${MENTION_EXPORT_DOSSIERS})` : n.texte;
}

export interface DossierEleveCpf { numero_dossier: string; nom: string; prenom: string }
/** Affichage seul : ajoute le titulaire du dossier CPF quand la ligne porte un seul dossier et que le registre
 * ne connaît qu'une identité pour ce numéro. Registre non lu (null) ou identités contradictoires : aucun nom. */
export function attacherElevesDossiersCpf<T extends FactureCpfControlee>(lignes: T[], registre: DossierEleveCpf[] | null): T[] {
  if (!registre?.length) return lignes;
  const index = new Map<string, Map<string, DossierEleveCpf>>();
  for (const d of registre) {
    const cle = normaliserNumeroCpf(d.numero_dossier), nom = (d.nom ?? "").trim(), prenom = (d.prenom ?? "").trim();
    if (!cle || !nom) continue;
    if (!index.has(cle)) index.set(cle, new Map());
    index.get(cle)!.set(`${nom}|${prenom}`.toLowerCase(), { numero_dossier: d.numero_dossier, nom, prenom });
  }
  return lignes.map((l) => {
    const identites = l.dossierCpf.includes(" / ") ? undefined : index.get(normaliserNumeroCpf(l.dossierCpf));
    if (identites?.size !== 1) return l;
    const [d] = [...identites.values()];
    return { ...l, nomRegistre: d.nom, prenomRegistre: d.prenom };
  });
}
export const PAS_DE_FACTURE_CRM = "Pas de facture";

/** Affichage seul : facturé CRM − règlement CPF, en centimes entiers ; n'entre dans aucun constat ni motif. */
export function ecartFactureCrmReglementCpf(l: Pick<FactureCpfControlee, "factureCrm" | "reglementCpf">): number | null {
  return l.factureCrm === null || l.reglementCpf === null ? null : (centimesCpf(l.factureCrm) - centimesCpf(l.reglementCpf)) / 100;
}

/** Ordre chronologique de la date de facture CRM ; sans date CRM : en fin, par date d'émission CPF. */
export function trierFacturesCpfParDateCrm<T extends Pick<FactureCpfControlee, "dateCrm" | "dateCpf">>(lignes: T[]): T[] {
  return lignes.map((l, i) => ({ l, i })).sort((a, b) =>
    (a.l.dateCrm ? 0 : 1) - (b.l.dateCrm ? 0 : 1) || (a.l.dateCrm || a.l.dateCpf).localeCompare(b.l.dateCrm || b.l.dateCpf) || a.i - b.i).map((x) => x.l);
}

export function filtrerToutesFacturesCpf(lignes: FactureCpfControlee[], filtres: { constat: string; statut: string; debut: string; fin: string }) {
  return lignes.filter((l) => (!filtres.constat || l.constat === filtres.constat) && (!filtres.statut || l.statutsReglement.includes(filtres.statut)) && l.datesCpf.some((d) => (!filtres.debut || d >= filtres.debut) && (!filtres.fin || d <= filtres.fin)));
}

export function exporterToutesFacturesCpf(lignes: FactureCpfControlee[]) {
  const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) && !/^-?\d+\.\d{2}$/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const euro = (v: number | null) => v === null ? "Non disponible" : v.toFixed(2);
  const entete = ["DESTINATAIRE", "NOM_APPRENANT", "PRENOM_APPRENANT", "DOSSIER_CPF", "DOSSIER_CRM", "NUMERO_FACTURE_CPF", "NUMERO_FACTURE_CRM", "DATE_EMISSION_CPF", "DATE_EMISSION_CRM", "TYPE", "MONTANT_REGLEMENT_CPF", "MONTANT_FACTURE_CRM", "MONTANT_FACTURE_CPF", "MONTANT_REGLE_CRM", "ECART_FACTURE_CRM_MOINS_REGLEMENT_CPF", "DATE_REGLEMENT_CPF", "DATE_REGLEMENT_CRM", "STATUT_REGLEMENT", "DOSSIER_EN_CONTROLE", "ECART_FACTURATION_CRM_MOINS_CPF", "ECART_REGLEMENTS_CRM_MOINS_CPF", "CONSTAT", "MOTIFS", "ID_FACTURE_CRM", "ID_APPRENANT_CRM", "OBSERVATIONS", "REPETITIONS_INTERNES"];
  return "\uFEFF" + [entete, ...lignes.map((l) => [l.destinataire || "Non renseigné", l.nom || l.nomFiche || l.nomRegistre || "Non identifié", l.nom ? l.prenom : l.nomFiche ? l.prenomFiche ?? "" : l.prenomRegistre ?? "", l.dossierCpf, l.dossierCrm || "Non renseigné", l.numeroCpf, l.numeroCrm || "Non renseigné", l.dateCpf, l.dateCrm, "FACTURE", euro(l.reglementCpf), euro(l.factureCrm), euro(l.factureCpf), euro(l.reglementCrm), (() => { const e = ecartFactureCrmReglementCpf(l); return e === null ? "Non calculable" : e.toFixed(2); })(), l.dateReglementCpf, l.dateReglementCrm, l.statutReglement, l.controle,
    ...(["FACTURATION", "REGLEMENTS"] as const).map((base) => { const c = l.comparaisons.find((c) => c.base === base); return c ? c.signe.toFixed(2) : "Non comparable"; }), l.constat, l.motifs.join(" | "), l.factureId ?? "", l.apprenantId ?? "", l.observations, l.repetitions])].map((r) => r.map(cell).join(";")).join("\r\n");
}