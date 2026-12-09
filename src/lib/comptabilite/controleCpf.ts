import Papa from "papaparse";
import { perimetreClientCpf } from "./clientFactureCpf";

export const SIRET_CRM = "82346156100016";
export const COLONNES_CPF = ["NUMERO_DOSSIER", "NUMERO_FACTURE", "TYPE FACTURE", "DATE_EMISSION_FACTURE", "MONTANT_REGLEMENT", "STATUT_REGLEMENT", "DATE_REGLEMENT", "DOSSIER EN CONTROLE O/N"];
export interface LigneReglementCpf {
  dossier: string; numero: string; type: "FACTURE" | "AVANCE" | "AVOIR"; date: string;
  montantReglement: number; statut: string; dateReglement: string | null; controle: string;
  montantFacture?: number;
}
export interface ArchiveCpf {
  id: string; societe: string; siret: string; periode_debut: string; periode_fin: string;
  nom_fichier: string; csv_original: string; created_at?: string;
}
export interface FactureControleCpf {
  id: string; numero: string; date_emission: string | null; montant_ttc: number;
  type_financement: string | null; statut?: string | null; apprenant_id?: string | null;
  client_nom?: string | null; client_siret?: string | null;
  // Exclusivement une référence explicitement identifiée comme CPF. Jamais CMA/convention par supposition.
  dossierCpf?: string | null;
  siretEmetteur?: string | null;
  nom?: string | null; prenom?: string | null;
  montantRegle?: number | null;
  dateReglementCrm?: string | null;
  // Paiements enregistrés dans le CRM ; undefined = non lus (jamais « aucun paiement »).
  paiementsCrm?: { montant: number; date: string; moyen?: string | null }[];
}
export interface IdentiteDossierCpf { dossier: string; apprenantId: string; nom: string; prenom: string; siret: string }
export interface EcartCpf {
  numero: string; dossier: string; date: string; montantFacture: number | null; montantReglement: number | null;
  statut: string; identite: string; apprenantId: string | null; factureId: string | null; motif: string;
  controle: string; dateReglement: string | null;
  numeroCrm: string; numeroCpf: string; destinataire: string | null; nomApprenant: string; prenomApprenant: string; apprenantCrmId: string | null;
}
export const normaliserNumeroCpf = (s: string) => s.normalize("NFKC").trim().toUpperCase().replace(/\s+/g, "");

export function dateCpf(s: string): string | null {
  const text = s.trim();
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  const iso = fr ? `${fr[3]}-${fr[2]}-${fr[1]}` : text;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
export function verifierPeriodeCpf(debut: string, fin: string, annee: number) {
  if (!dateCpf(debut) || !dateCpf(fin) || debut > fin || debut.slice(0, 4) !== String(annee) || fin.slice(0, 4) !== String(annee))
    throw new Error("La période doit être ordonnée et comprise dans l’année civile sélectionnée.");
}
export function lireReglementsCpf(csv: string): LigneReglementCpf[] {
  if (new TextEncoder().encode(csv).length > 4 * 1024 * 1024) throw new Error("Le fichier dépasse 4 Mo.");
  if (csv.includes("\uFFFD")) throw new Error("Encodage invalide : exportez le fichier en UTF-8.");
  const parsed = Papa.parse<string[]>(csv.replace(/^\uFEFF/, ""), { delimiter: ";", skipEmptyLines: "greedy" });
  if (parsed.errors.length) throw new Error("CSV illisible : " + parsed.errors[0].message);
  const [entete, ...rows] = parsed.data;
  const header = (entete ?? []).map((h) => h.trim().toUpperCase());
  const missing = COLONNES_CPF.filter((c) => !header.includes(c));
  if (missing.length) throw new Error("Colonnes manquantes : " + missing.join(", "));
  if (new Set(header).size !== header.length) throw new Error("Colonnes dupliquées dans l’export.");
  if (!rows.length) throw new Error("L’export ne contient aucune ligne.");
  return rows.map((r, index) => {
    const fail = (motif: string): never => { throw new Error(`Ligne ${index + 2} : ${motif}`); };
    if (r.length !== header.length) fail("nombre de colonnes incorrect");
    const get = (c: string) => (r[header.indexOf(c)] ?? "").trim();
    const type = get("TYPE FACTURE").toUpperCase();
    if (type !== "FACTURE" && type !== "AVANCE" && type !== "AVOIR") fail("type différent de FACTURE, AVANCE ou AVOIR");
    const date = dateCpf(get("DATE_EMISSION_FACTURE"));
    if (!date) return fail("date d’émission invalide");
    const montant = get("MONTANT_REGLEMENT").replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
    if (!/^-?\d+(\.\d{1,2})?$/.test(montant)) fail("montant de règlement invalide");
    const numero = r[header.indexOf("NUMERO_FACTURE")] ?? "", dossier = r[header.indexOf("NUMERO_DOSSIER")] ?? "";
    if (!numero.trim() || !dossier.trim()) fail("numéro facture ou dossier absent");
    const dr = get("DATE_REGLEMENT");
    const dateReglement = dr ? dateCpf(dr) : null;
    if (dr && !dateReglement) fail("date de règlement invalide");
    const controle = get("DOSSIER EN CONTROLE O/N").toUpperCase();
    if (controle && controle !== "O" && controle !== "N") fail("contrôle attendu O ou N");
    const factureBrute = header.includes("MONTANT_FACTURE") ? get("MONTANT_FACTURE").replace(/[\s\u00a0\u202f]/g, "").replace(",", ".") : "";
    if (factureBrute && !/^-?\d+(\.\d{1,2})?$/.test(factureBrute)) fail("montant facturé invalide");
    return { dossier, numero, type: type as LigneReglementCpf["type"], date, montantReglement: Number(montant),
      statut: get("STATUT_REGLEMENT"), dateReglement, controle,
      ...(factureBrute ? { montantFacture: Number(factureBrute) } : {}) };
  });
}
export function preparerArchiveCpf(csv: string, debut: string, fin: string, annee: number) {
  verifierPeriodeCpf(debut, fin, annee);
  const lignes = lireReglementsCpf(csv);
  if (lignes.some((l) => l.date < debut || l.date > fin))
    throw new Error("Des dates d’émission sont hors de la période déclarée : corrigez la période avant de conserver cet export.");
  return lignes;
}
export const cleLigneCpf = (l: LigneReglementCpf) => JSON.stringify([normaliserNumeroCpf(l.numero), normaliserNumeroCpf(l.dossier), l.type, l.date, l.montantReglement, l.statut, l.dateReglement, l.controle, l.montantFacture ?? null]);

export function comparerCpf(factures: FactureControleCpf[], archives: ArchiveCpf[], annee: number, siret: string,
  identites: IdentiteDossierCpf[] = []) {
  const retenues = archives.filter((a) => a.siret === siret && a.periode_debut.slice(0, 4) === String(annee));
  const occurrences = new Map<string, LigneReglementCpf[]>();
  let doublons = 0;
  for (const a of retenues) {
    const dansExport = new Map<string, LigneReglementCpf[]>();
    for (const l of preparerArchiveCpf(a.csv_original, a.periode_debut, a.periode_fin, annee)) {
      const k = cleLigneCpf(l); dansExport.set(k, [...(dansExport.get(k) ?? []), l]);
    }
    for (const [k, ls] of dansExport) {
      const precedentes = occurrences.get(k) ?? [];
      doublons += Math.min(precedentes.length, ls.length);
      if (ls.length > precedentes.length) occurrences.set(k, ls);
    }
  }
  const lignes = [...occurrences.values()].flat();
  const couvert = (date: string | null) => !!date && retenues.some((a) => date >= a.periode_debut && date <= a.periode_fin);
  const crm = factures.filter((f) => perimetreClientCpf(f) === "cdc" && f.siretEmetteur === siret &&
    !f.id.startsWith("draft-") && f.statut !== "brouillon" && f.statut !== "annulee" && Number(f.montant_ttc) > 0);
  const parNumero = new Map<string, FactureControleCpf[]>();
  crm.forEach((f) => { const k = normaliserNumeroCpf(f.numero); if (k) parNumero.set(k, [...(parNumero.get(k) ?? []), f]); });
  const cpfParNumero = new Map<string, LigneReglementCpf[]>();
  lignes.filter((l) => l.type === "FACTURE").forEach((l) => {
    const k = normaliserNumeroCpf(l.numero); cpfParNumero.set(k, [...(cpfParNumero.get(k) ?? []), l]);
  });
  const identite = (dossier: string) => {
    const candidats = identites.filter((i) => i.siret === siret && normaliserNumeroCpf(i.dossier) === normaliserNumeroCpf(dossier));
    const distincts = new Map(candidats.map((i) => [i.apprenantId, i]));
    const i = distincts.size === 1 ? [...distincts.values()][0] : null;
    return { identite: i ? `${i.prenom} ${i.nom}`.trim() : "Non identifié", apprenantId: i?.apprenantId ?? null };
  };
  const row = (f: FactureControleCpf | null, l: LigneReglementCpf | null, motif: string): EcartCpf => ({
    numeroCrm: f?.numero ?? "", numeroCpf: l?.numero ?? "", destinataire: f?.client_nom || null,
    nomApprenant: f?.apprenant_id ? f.nom ?? "" : "", prenomApprenant: f?.apprenant_id ? f.prenom ?? "" : "", apprenantCrmId: f?.apprenant_id && (f.nom || f.prenom) ? f.apprenant_id : null,
    numero: l?.numero ?? f?.numero ?? "", dossier: l?.dossier ?? f?.dossierCpf ?? "", date: l?.date ?? f?.date_emission ?? "",
    montantFacture: f ? Number(f.montant_ttc) : null, montantReglement: l?.montantReglement ?? null,
    statut: l?.statut ?? f?.statut ?? "", ...identite(l?.dossier ?? f?.dossierCpf ?? ""), factureId: f?.id ?? null, motif,
    controle: l?.controle ?? "", dateReglement: l?.dateReglement ?? null,
  });
  const crmAbsentes: EcartCpf[] = [], cpfAbsentes: EcartCpf[] = [], anomalies: EcartCpf[] = [], concordantes: EcartCpf[] = [];
  for (const f of crm.filter((f) => couvert(f.date_emission))) {
    if (!normaliserNumeroCpf(f.numero)) { anomalies.push(row(f, null, "Numéro facture CRM absent")); continue; }
    if (!cpfParNumero.has(normaliserNumeroCpf(f.numero))) {
      if ((parNumero.get(normaliserNumeroCpf(f.numero))?.length ?? 0) > 1) anomalies.push(row(f, null, "Plusieurs factures CRM avec le même numéro : absence non quantifiée"));
      else crmAbsentes.push(row(f, null, "Numéro facture absent des FACTURE CPF de la période couverte"));
    }
  }
  for (const [numero, ls] of cpfParNumero) {
    const fs = parNumero.get(numero) ?? [];
    if (ls.length > 1) { ls.forEach((l) => anomalies.push(row(null, l, `Ambiguïté : ${fs.length} factures CRM / ${ls.length} lignes CPF ; règlements multiples ou versions non distinguables, aucun cumul supposé`))); continue; }
    if (!fs.length) { ls.forEach((l) => cpfAbsentes.push(row(null, l, "Numéro facture absent du CRM CPF de cette société"))); continue; }
    if (fs.length !== 1 || ls.length !== 1) {
      ls.forEach((l) => anomalies.push(row(null, l, `Ambiguïté : ${fs.length} factures CRM / ${ls.length} lignes CPF distinctes ; aucun cumul supposé`))); continue;
    }
    const f = fs[0], l = ls[0];
    const motifs: string[] = [];
    if (f.numero !== l.numero) motifs.push("Format du numéro différent : égalité après normalisation casse/espaces uniquement ; originaux conservés");
    if (f.date_emission !== l.date) motifs.push("Dates d’émission différentes");
    if (!f.dossierCpf) motifs.push("Dossier CPF CRM non renseigné : identité non vérifiable");
    else if (normaliserNumeroCpf(f.dossierCpf) !== normaliserNumeroCpf(l.dossier)) motifs.push("Numéros de dossier CPF différents");
    const i = identite(l.dossier);
    if (i.apprenantId && f.apprenant_id !== i.apprenantId) motifs.push("Identité CRM différente du dossier CPF");
    if (!i.apprenantId) motifs.push("Identité du dossier non identifiée");
    if (Math.abs(Number(f.montant_ttc) - l.montantReglement) >= .005)
      motifs.push("Montant réglé différent du TTC CRM (règlement ≠ montant facturé ; solde non déduit)");
    const resultat = row(f, l, motifs.length ? [...new Set(motifs)].join(" · ") : "Numéro, dossier, identité et date concordants ; règlement présenté séparément");
    (motifs.length ? anomalies : concordantes).push(resultat);
  }
  const avances = lignes.filter((l) => l.type === "AVANCE").map((l) => row(null, l, "AVANCE : hors comparaison des factures ; aucun paiement CRM créé"));
  return { crmAbsentes, cpfAbsentes, anomalies, concordantes, avances, doublons, nbLignes: lignes.length,
    periodes: retenues.map((a) => ({ debut: a.periode_debut, fin: a.periode_fin })),
    horsPeriode: crm.filter((f) => !couvert(f.date_emission)).length,
    totalCrmAbsent: crmAbsentes.reduce((s, l) => s + (l.montantFacture ?? 0), 0),
    totalCpfAbsent: cpfAbsentes.reduce((s, l) => s + (l.montantReglement ?? 0), 0),
    totalAvances: avances.reduce((s, l) => s + (l.montantReglement ?? 0), 0),
  };
}
export function identifierFacturesCpfAbsentes(factures: FactureControleCpf[], archives: ArchiveCpf[], siret = SIRET_CRM): Set<string> {
  const annees = [...new Set(archives
    .filter((a) => a.siret === siret && /^\d{4}-\d{2}-\d{2}$/.test(a.periode_debut))
    .map((a) => Number(a.periode_debut.slice(0, 4))))];
  const absentes = new Set<string>();
  const avecEmetteur = factures.map((f) => ({ ...f, siretEmetteur: siret }));
  for (const annee of annees) {
    const resultat = comparerCpf(avecEmetteur, archives, annee, siret);
    for (const ligne of resultat.crmAbsentes) if (ligne.factureId) absentes.add(ligne.factureId);
  }
  return absentes;
}

export function exporterEcartsCpf(listes: { categorie: string; lignes: EcartCpf[] }[]): string {
  const e = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  // Neutralise les formules tableur, sans convertir les numéros en nombres ni supprimer les zéros.
  const texte = (s: string) => /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return "\uFEFF" + [
    ["CATEGORIE", "NUMERO_FACTURE_CRM", "NUMERO_FACTURE_CPF", "NUMERO_DOSSIER_CPF", "DESTINATAIRE", "NOM_APPRENANT_CRM", "PRENOM_APPRENANT_CRM", "DATE_EMISSION", "MONTANT_FACTURE_CRM", "MONTANT_REGLEMENT_CPF", "STATUT", "DATE_REGLEMENT", "CONTROLE", "IDENTITE", "FICHE_CRM", "MOTIF"].map(e).join(";"),
    ...listes.flatMap(({ categorie, lignes }) => lignes.map((l) => [categorie, texte(l.numeroCrm || "Non renseigné"), texte(l.numeroCpf || "Non renseigné"), texte(l.dossier || "Non renseigné"), texte(l.destinataire || "Non renseigné"), texte(l.nomApprenant || "Non renseigné"), texte(l.prenomApprenant || "Non renseigné"), l.date,
      l.montantFacture?.toFixed(2), l.montantReglement?.toFixed(2), texte(l.statut), l.dateReglement, l.controle, texte(l.identite), l.apprenantId ?? "", texte(l.motif)].map(e).join(";"))),
  ].join("\r\n");
}