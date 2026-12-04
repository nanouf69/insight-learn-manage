import { cleLigneCpf, normaliserNumeroCpf, preparerArchiveCpf, type ArchiveCpf, type FactureControleCpf, type LigneReglementCpf } from "./controleCpf";
import { perimetreClientCpf } from "./clientFactureCpf";

export type BaseEcartCpf = "FACTURATION" | "REGLEMENTS";
export interface DetailFacturationCpf {
  destinataire: string | null; nomApprenant: string; prenomApprenant: string; apprenantCrmId: string | null;
  nom: string; prenom: string; apprenantId: string | null; factureId: string | null;
  dossierCrm: string; dossierCpf: string; numeroCrm: string; numeroCpf: string;
  dateCrm: string; dateCpf: string; dateReglementCpf: string; dateReglementCrm: string; type: string;
  factureCrm: number | null; factureCpf: number | null; reglementCrm: number | null; reglementCpf: number | null;
  statutReglement: string; motifs: string[]; statut: "À vérifier"; comparaisons: { base: BaseEcartCpf; signe: number; absolu: number }[];
}
export const centimesCpf = (v: number) => Math.sign(v) * Math.round((Math.abs(v) + Number.EPSILON) * 100);
const montant = (v: number | null | undefined) => v == null || !Number.isFinite(v) ? null : centimesCpf(v) / 100;

/** Exact invoice keys only. Multiple rows are observations, never inferred settlement sums. */
export function detaillerFacturationCpf(factures: FactureControleCpf[], archives: ArchiveCpf[], annee: number, siret: string) {
  const exports = archives.filter((a) => a.siret === siret && a.periode_debut.slice(0, 4) === String(annee));
  const couvert = (d: string | null) => !!d && exports.some((a) => d >= a.periode_debut && d <= a.periode_fin);
  const observations = new Map<string, LigneReglementCpf[]>();
  for (const a of exports) {
    const internes = new Map<string, LigneReglementCpf[]>();
    for (const l of preparerArchiveCpf(a.csv_original, a.periode_debut, a.periode_fin, annee)) {
      const k = cleLigneCpf(l); internes.set(k, [...(internes.get(k) ?? []), l]);
    }
    for (const [k, ls] of internes) if (ls.length > (observations.get(k)?.length ?? 0)) observations.set(k, ls);
  }
  const lignes = [...observations.values()].flat();
  const crm = factures.filter((f) => f.siretEmetteur === siret && perimetreClientCpf(f) === "cdc" &&
    !f.id.startsWith("draft-") && !["brouillon", "annulee"].includes(f.statut ?? ""));
  const parCrm = new Map<string, FactureControleCpf[]>(), parCpf = new Map<string, LigneReglementCpf[]>();
  for (const f of crm) { const k = normaliserNumeroCpf(f.numero); parCrm.set(k, [...(parCrm.get(k) ?? []), f]); }
  for (const l of lignes) { const k = normaliserNumeroCpf(l.numero); parCpf.set(k, [...(parCpf.get(k) ?? []), l]); }
  const details: DetailFacturationCpf[] = [];
  const ajouter = (f: FactureControleCpf | null, l: LigneReglementCpf | null, ambigu: boolean, motifInitial?: string) => {
    const identiteProuvee = !ambigu && !!f?.apprenant_id && !!f.dossierCpf && (!l || normaliserNumeroCpf(f.dossierCpf) === normaliserNumeroCpf(l.dossier));
    const d: DetailFacturationCpf = {
      destinataire: f?.client_nom || null, nomApprenant: f?.apprenant_id ? f.nom ?? "" : "", prenomApprenant: f?.apprenant_id ? f.prenom ?? "" : "", apprenantCrmId: f?.apprenant_id && (f.nom || f.prenom) ? f.apprenant_id : null,
      nom: identiteProuvee ? f?.nom ?? "" : "", prenom: identiteProuvee ? f?.prenom ?? "" : "", apprenantId: identiteProuvee ? f?.apprenant_id ?? null : null, factureId: f?.id ?? null,
      dossierCrm: f?.dossierCpf ?? "", dossierCpf: l?.dossier ?? "", numeroCrm: f?.numero ?? "", numeroCpf: l?.numero ?? "",
      dateCrm: f?.date_emission ?? "", dateCpf: l?.date ?? "", dateReglementCpf: l?.dateReglement ?? "", dateReglementCrm: f?.dateReglementCrm ?? "",
      type: l?.type ?? (Number(f?.montant_ttc) < 0 ? "AVOIR CRM" : "FACTURE CRM"),
      factureCrm: montant(f?.montant_ttc), factureCpf: montant(l?.montantFacture),
      reglementCrm: montant(f?.montantRegle), reglementCpf: montant(l?.montantReglement),
      statutReglement: l?.statut ?? "", motifs: motifInitial ? [motifInitial] : [], statut: "À vérifier", comparaisons: [],
    };
    if (ambigu) d.motifs.push("Doublon ou rapprochement ambigu : aucun écart financier calculé, aucun cumul de règlements supposé");
    if (l?.type === "AVANCE") d.motifs.push("Avance distincte de la facture : affectation non prouvée");
    if (l?.type === "AVOIR" || (d.factureCrm ?? 0) < 0 || (d.reglementCpf ?? 0) < 0) d.motifs.push("Avoir ou règlement négatif : nature et affectation à vérifier séparément");
    if (l?.dateReglement && l.dateReglement < l.date) d.motifs.push("Date de règlement CPF antérieure à la date d’émission");
    if (!d.nom && !d.prenom) d.motifs.push("Identité non identifiée : aucun nom déduit du numéro ou du montant");
    if (f && l) {
      if (f.numero !== l.numero) d.motifs.push("Format du numéro différent : égalité après normalisation casse/espaces uniquement ; originaux conservés");
      if (f.date_emission !== l.date) d.motifs.push("Dates d’émission CRM / CPF différentes");
      if (!f.dossierCpf) d.motifs.push("Numéro dossier CPF CRM absent : correspondance dossier non vérifiable");
      else if (normaliserNumeroCpf(f.dossierCpf) !== normaliserNumeroCpf(l.dossier)) d.motifs.push("Numéros dossier CRM / CPF différents");
      const dossierCertain = !!f.dossierCpf && normaliserNumeroCpf(f.dossierCpf) === normaliserNumeroCpf(l.dossier);
      const comparable = !ambigu && dossierCertain && l.type === "FACTURE" && (d.factureCrm ?? -1) >= 0 && (d.reglementCpf ?? -1) >= 0;
      if (comparable) for (const [base, a, b] of [["FACTURATION", d.factureCrm, d.factureCpf], ["REGLEMENTS", d.reglementCrm, d.reglementCpf]] as const) {
        const paiementComparable = base !== "REGLEMENTS" || (!!f.dateReglementCrm && f.dateReglementCrm === l.dateReglement && l.statut.trim().toLowerCase() === "versé");
        if (a !== null && b !== null && a >= 0 && b >= 0 && paiementComparable) {
          const signe = (centimesCpf(a) - centimesCpf(b)) / 100;
          d.comparaisons.push({ base, signe, absolu: Math.abs(signe) });
          if (signe !== 0) d.motifs.push(`${base === "FACTURATION" ? "Montants facturés" : "Règlements enregistrés"} différents (CRM moins CPF) : à vérifier, aucune erreur automatiquement qualifiée`);
        }
      }
      if (d.reglementCrm !== null && !d.comparaisons.some((c) => c.base === "REGLEMENTS"))
        d.motifs.push("Périmètre des règlements non comparable : paiement unique de même date et statut CPF Versé non prouvé ; règlements multiples ou partiels possibles");
    }
    if (d.factureCpf === null) d.motifs.push("Montant facturé CPF non fourni ; MONTANT_REGLEMENT n’est pas un montant facturé");
    if (d.reglementCrm === null) d.motifs.push("Montant réglé CRM non disponible : ni statut payé ni absence de ligne ne prouvent un montant");
    if (d.factureCrm !== null && d.reglementCpf !== null && d.factureCrm !== d.reglementCpf)
      d.motifs.push("Facture CRM et règlement CPF de montants différents : bases non comparables, paiement partiel ou autre affectation possible, pas une erreur de facturation démontrée");
    if (!d.motifs.length) d.motifs.push("Valeurs disponibles concordantes ; contrôle documentaire restant à vérifier");
    details.push(d);
  };
  for (const [k, ls] of parCpf) {
    const fs = parCrm.get(k) ?? [];
    if (fs.length === 1 && ls.length === 1) ajouter(fs[0], ls[0], false);
    else if (!fs.length) ls.forEach((l) => ajouter(null, l, ls.length > 1, "Numéro facture CPF sans correspondance CRM exacte"));
    else {
      fs.forEach((f) => ajouter(f, null, true, `${fs.length} factures CRM / ${ls.length} lignes CPF pour ce numéro`));
      ls.forEach((l) => ajouter(null, l, true, `${fs.length} factures CRM / ${ls.length} lignes CPF pour ce numéro ; règlements multiples ou versions possibles`));
    }
  }
  for (const [k, fs] of parCrm) if (!parCpf.has(k)) fs.filter((f) => couvert(f.date_emission)).forEach((f) => ajouter(f, null, fs.length > 1, k ? "Numéro facture CRM sans correspondance CPF exacte" : "Numéro facture CRM absent"));
  const totaux = (["FACTURATION", "REGLEMENTS"] as const).map((base) => {
    const valeurs = details.flatMap((d) => d.comparaisons.filter((c) => c.base === base)).map((c) => centimesCpf(c.signe));
    return { base, nombre: valeurs.length, positifs: valeurs.filter((v) => v > 0).reduce((s, v) => s + v, 0) / 100,
      negatifs: valeurs.filter((v) => v < 0).reduce((s, v) => s + v, 0) / 100, net: valeurs.reduce((s, v) => s + v, 0) / 100,
      absolus: valeurs.reduce((s, v) => s + Math.abs(v), 0) / 100 };
  });
  return { details, totaux, nonComparables: details.filter((d) => !d.comparaisons.length).length };
}

export function exporterDetailsFacturationCpf(details: DetailFacturationCpf[]) {
  const cellule = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) && !/^-?\d+\.\d{2}$/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const euros = (v: number | null | undefined) => v == null ? "" : v.toFixed(2);
  return "\uFEFF" + [
    ["NOM_CRM", "PRENOM_CRM", "DOSSIER_CRM", "DOSSIER_CPF", "FACTURE_CRM", "FACTURE_CPF", "DATE_CRM", "DATE_CPF", "TYPE", "FACTURE_MONTANT_CRM", "FACTURE_MONTANT_CPF", "REGLEMENT_CRM", "REGLEMENT_CPF", "DATE_REGLEMENT_CPF", "DATE_REGLEMENT_CRM", "STATUT_REGLEMENT", "BASE_COMPARABLE", "ECART_CRM_MOINS_CPF", "ECART_ABSOLU", "MOTIF", "STATUT_CONTROLE", "FICHE_CRM", "ID_FACTURE_CRM", "DESTINATAIRE", "NOM_APPRENANT_CRM", "PRENOM_APPRENANT_CRM", "ID_APPRENANT_LIE_CRM"].map(cellule).join(";"),
    ...details.flatMap((d) => (d.comparaisons.length ? d.comparaisons : [null]).map((c) => [d.nom, d.prenom, d.dossierCrm, d.dossierCpf, d.numeroCrm || "Non renseigné", d.numeroCpf || "Non renseigné", d.dateCrm, d.dateCpf, d.type,
      euros(d.factureCrm), euros(d.factureCpf), euros(d.reglementCrm), euros(d.reglementCpf), d.dateReglementCpf, d.dateReglementCrm, d.statutReglement,
      c?.base ?? "NON_COMPARABLE", euros(c?.signe), euros(c?.absolu), d.motifs.join(" · "), d.statut, d.apprenantId, d.factureId, d.destinataire || "Non renseigné", d.nomApprenant || "Non renseigné", d.prenomApprenant || "Non renseigné", d.apprenantCrmId].map(cellule).join(";"))),
  ].join("\r\n");
}