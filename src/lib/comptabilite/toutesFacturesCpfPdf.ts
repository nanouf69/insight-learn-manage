import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { ecartFactureCrmReglementCpf, texteNomApprenant, PAS_DE_FACTURE_CRM, type FactureCpfControlee } from "./toutesFacturesCpf";
import { recapitulatifTotauxCpf, totauxFacturesCpf, type AnnexesToutesFacturesCpf } from "./toutesFacturesCpfAnnexes";
import { compterTableauCpfCrm, tableauToutesFacturesCpfCrm } from "./rapprochementCpfCrmProbable";
import { texteDateBanque, texteVersementBancaire } from "./versementsBancairesCpf";

export interface FiltresToutesFacturesCpfPdf {
  constat: string;
  statut: string;
  debut: string;
  fin: string;
}

export const ENTETES_TOUTES_FACTURES_CPF_PDF = [
  "Destinataire",
  "Nom/prénom apprenant",
  "Numéro dossier CPF / CRM",
  "Numéro original facture CPF",
  "Numéro original facture CRM",
  "Date facture CRM",
  "Montant facturé CRM",
  "Montant règlement CPF",
  "Écart (facturé CRM - réglé CPF)",
  "Dates de règlement CPF / CRM",
  "Constat / motifs",
];
export const COLONNE_ECART_PDF = 8;
export const COLONNES_FACTURE_CRM_PDF = [4, 5];

/** Même constat que le tableau : une ambiguïté n'est jamais une absence prouvée. */
export function facturesCpfNonRetrouveesPdf(lignes: FactureCpfControlee[]) {
  return lignes.filter((l) => l.constat === "Facture CRM manquante")
    .slice().sort((a, b) => a.dateCpf.localeCompare(b.dateCpf) || a.numeroCpf.localeCompare(b.numeroCpf));
}

const euroPdf = (valeur: number | null) => valeur === null
  ? "Non disponible"
  : `${valeur.toFixed(2).replace(".", ",")} EUR`;

export const ecartPdf = (valeur: number | null) => valeur === null
  ? "Non calculable"
  : `${valeur > 0 ? "+" : valeur < 0 ? "-" : ""}${euroPdf(Math.abs(valeur))}`;

const MOIS_FRANCAIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
/** Mois (en toutes lettres) des dates AAAA-MM-JJ ou JJ/MM/AAAA d'une ligne ; "" si aucune date. Affichage seul. */
export function moisDesDates(ligne: string): string {
  const mois = [...ligne.matchAll(/\b(?:\d{4}-(\d{2})-\d{2}|\d{2}\/(\d{2})\/\d{4})\b/g)]
    .map((d) => MOIS_FRANCAIS[Number(d[1] ?? d[2]) - 1]).filter(Boolean);
  return [...new Set(mois)].join(" / ");
}
/** Ajoute, au-dessus de chaque ligne contenant une date, une ligne portant le mois. */
export const avecMoisAuDessus = (texte: string) => texte.split("\n").flatMap((l) => { const m = moisDesDates(l); return m ? [m, l] : [l]; }).join("\n");
export const COLONNES_DATES_PDF = [5, 7, 9];
const LIGNE_MOIS = new RegExp(`^(?:${MOIS_FRANCAIS.join("|")})(?: / (?:${MOIS_FRANCAIS.join("|")}))*$`);

/** Projection d'affichage uniquement : les valeurs et identifiants sources restent inchangés. */
export function lignesTableauToutesFacturesCpfPdf(lignes: FactureCpfControlee[]): string[][] {
  return lignes.map((l) => [
    l.destinataire || "Non renseigné",
    texteNomApprenant(l),
    `CPF : ${l.dossierCpf}\nCRM : ${l.dossierCrm || "Non renseigné"}`,
    l.numeroCpf,
    l.numeroCrm || PAS_DE_FACTURE_CRM,
    l.dateCrm || (l.numeroCrm ? "Non renseigné" : PAS_DE_FACTURE_CRM),
    euroPdf(l.factureCrm),
    `${euroPdf(l.reglementCpf)}\n${texteVersementBancaire(l.versementsBanque ?? null, l.reglementCpf)}`,
    ecartPdf(ecartFactureCrmReglementCpf(l)),
    `CPF : ${l.dateReglementCpf || "Non disponible"}\nCRM : ${l.dateReglementCrm || "Non disponible / multiple"}\n${texteDateBanque(l.versementsBanque ?? null)}`,
    `${l.constat}\n${l.motifs.map((m) => `• ${m}`).join("\n")}`,
  ]);
}

export function telechargerToutesFacturesCpfPdf(lignes: FactureCpfControlee[], filtres: FiltresToutesFacturesCpfPdf, annexes: AnnexesToutesFacturesCpf | null = null) {
  const doc = new jsPDF({ orientation: "landscape", format: "a3", compress: true });
  // Palette documentaire ; toutes les largeurs restent dans la zone imprimable.
  const palette = {
    encre: [13, 37, 64] as [number, number, number],
    bleu: [25, 91, 151] as [number, number, number],
    texte: [45, 55, 65] as [number, number, number],
    discret: [96, 109, 121] as [number, number, number],
    papier: [255, 255, 255] as [number, number, number],
    alternance: [245, 248, 251] as [number, number, number],
    bordure: [220, 228, 235] as [number, number, number],
    total: [229, 240, 249] as [number, number, number],
    alerte: [180, 36, 36] as [number, number, number],
    mois: [21, 128, 61] as [number, number, number],
  };
  const marge = 14;
  const largeur = doc.internal.pageSize.getWidth() - marge * 2;
  const hauteur = doc.internal.pageSize.getHeight();
  let rubrique = "01 / Factures CPF — contrôle détaillé";
  doc.setProperties({ title: "FTRANSPORT — Contrôle des factures CPF", subject: "Rapprochement CPF / CRM et annexes de paiements", author: "FTRANSPORT" });
  const periode = filtres.debut || filtres.fin
    ? `${filtres.debut || "sans début"} au ${filtres.fin || "sans fin"}`
    : "toutes les dates couvertes";
  const filtresTexte = `Constat : ${filtres.constat || "Tous les constats"} ; statut règlement : ${filtres.statut || "Tous les statuts"} ; émission CPF : ${periode}.`;
  const titre = "FTRANSPORT — Contrôle de toutes les factures CPF";
  const sousTitre = `${lignes.length} facture${lignes.length > 1 ? "s" : ""} CPF distincte${lignes.length > 1 ? "s" : ""} affichée${lignes.length > 1 ? "s" : ""} — FACTURE uniquement.`;
  const note = "Classement par date de facture CRM. Écart = montant facturé CRM moins règlement CPF (affichage seul). Un numéro retrouvé ne suffit pas à conclure « Conforme ».";

  const entete = () => {
    doc.setFillColor(...palette.encre); doc.rect(0, 0, doc.internal.pageSize.getWidth(), 20, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(...palette.papier);
    doc.text(titre, marge, 12);
    doc.setFontSize(8); doc.text("RAPPROCHEMENT CPF / CRM", doc.internal.pageSize.getWidth() - marge, 12, { align: "right" });
    doc.setFillColor(...palette.bleu); doc.rect(0, 20, doc.internal.pageSize.getWidth(), 1, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...palette.bleu);
    doc.text(rubrique, marge, 28);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...palette.discret);
    doc.text(sousTitre, doc.internal.pageSize.getWidth() - marge, 28, { align: "right" });
    doc.setDrawColor(...palette.bordure); doc.setLineWidth(0.2); doc.line(marge, 32, marge + largeur, 32);
  };
  entete();
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...palette.texte);
  const lignesFiltres = doc.splitTextToSize(filtresTexte, largeur);
  doc.text(lignesFiltres, marge, 39);
  const noteY = 39 + lignesFiltres.length * 4.1;
  doc.setFontSize(8); doc.setTextColor(...palette.discret);
  const lignesNote = doc.splitTextToSize(note, largeur);
  doc.text(lignesNote, marge, noteY);
  autoTable(doc, {
    head: [ENTETES_TOUTES_FACTURES_CPF_PDF],
    body: lignesTableauToutesFacturesCpfPdf(lignes).map((ligne) => ligne.map((c, i) => COLONNES_DATES_PDF.includes(i) ? avecMoisAuDessus(c) : c)),
    startY: noteY + lignesNote.length * 4 + 4,
    theme: "grid",
    styles: { fontSize: 7.5, cellPadding: 2, overflow: "linebreak", valign: "top", textColor: palette.texte, lineColor: palette.bordure, lineWidth: 0.15 },
    headStyles: { fillColor: palette.encre, textColor: palette.papier, fontStyle: "bold", fontSize: 8, cellPadding: 2.5 },
    alternateRowStyles: { fillColor: palette.alternance },
    columnStyles: {
      0: { cellWidth: 27 }, 1: { cellWidth: 30 }, 2: { cellWidth: 32 }, 3: { cellWidth: 26 },
      4: { cellWidth: 26 }, 5: { cellWidth: 25 }, 6: { cellWidth: 29, halign: "right" },
      7: { cellWidth: 36, halign: "right" }, 8: { cellWidth: 28, halign: "right" }, 9: { cellWidth: 37 },
      10: { cellWidth: largeur - 296 },
    },
    didParseCell: (data) => {
      const texte = String(data.cell.raw ?? "");
      if (data.section === "body" && data.column.index === COLONNE_ECART_PDF && texte !== "Non calculable") {
        data.cell.styles.textColor = palette.alerte; data.cell.styles.fontStyle = "bold";
      }
      if (data.section === "body" && COLONNES_FACTURE_CRM_PDF.includes(data.column.index) && texte === PAS_DE_FACTURE_CRM) {
        data.cell.styles.textColor = palette.alerte; data.cell.styles.fontStyle = "bold";
      }
    },
    // Mois en vert au-dessus des dates : la ligne du mois est retirée du texte noir puis redessinée en vert.
    willDrawCell: (data) => {
      if (data.section !== "body" || !COLONNES_DATES_PDF.includes(data.column.index)) return;
      const mois: Record<number, string> = {};
      data.cell.text = data.cell.text.map((t, i) => { if (LIGNE_MOIS.test(t.trim())) { mois[i] = t.trim(); return ""; } return t; });
      (data.cell as unknown as { _mois?: Record<number, string> })._mois = mois;
    },
    didDrawCell: (data) => {
      const mois = (data.cell as unknown as { _mois?: Record<number, string> })._mois;
      if (!mois || Object.keys(mois).length === 0) return;
      const pos = data.cell.getTextPos();
      const taille = data.cell.styles.fontSize;
      const interligne = (taille / doc.internal.scaleFactor) * 1.15;
      doc.setFont("helvetica", "bold"); doc.setFontSize(taille); doc.setTextColor(...palette.mois);
      for (const [i, m] of Object.entries(mois)) doc.text(m, pos.x, pos.y + Number(i) * interligne, { baseline: "top", align: data.cell.styles.halign === "right" ? "right" : "left" });
    },
    rowPageBreak: "avoid",
    margin: { left: marge, right: marge, top: 38, bottom: 18 },
    didDrawPage: entete,
  });

  // ——— Bas du PDF : totaux et annexes (lecture seule, aucun constat modifié) ———
  const eurosCentimes = (c: number) => euroPdf(c / 100);
  const finY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 38;
  let numeroSection = 1;
  const section = (titreSection: string, sousTitreSection: string, head: string[], body: string[][], foot: string[], largeurs: number[], colonnesDroite: number[]) => {
    const estTotal = titreSection === "Montants totaux des factures affichées";
    let y = finY() + 12;
    if (!estTotal) {
      numeroSection += 1;
      rubrique = `${String(numeroSection).padStart(2, "0")} / ${titreSection}`;
    }
    // Chaque annexe commence sur une page propre ; le récapitulatif suit le tableau si possible.
    if (!estTotal || y > hauteur - 70) { doc.addPage(); entete(); y = 41; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...palette.encre);
    doc.text(titreSection, marge, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...palette.discret);
    const description = doc.splitTextToSize(sousTitreSection, largeur);
    doc.text(description, marge, y + 6);
    const largeurDemandee = largeurs.reduce((s, w) => s + w, 0);
    autoTable(doc, {
      head: [head], body, foot: [foot], showFoot: foot.some(Boolean) ? "lastPage" : "never", startY: y + 6 + description.length * 4.5 + 5, theme: "grid",
      styles: { fontSize: estTotal ? 11 : 9, cellPadding: estTotal ? 4 : 2.5, overflow: "linebreak", valign: "top", textColor: palette.texte, lineColor: palette.bordure, lineWidth: 0.15 },
      headStyles: { fillColor: palette.encre, textColor: palette.papier, fontStyle: "bold", cellPadding: 3 },
      footStyles: { fillColor: palette.total, textColor: palette.encre, fontStyle: "bold", fontSize: 10, cellPadding: 3.5 },
      alternateRowStyles: { fillColor: palette.alternance },
      columnStyles: Object.fromEntries(largeurs.map((w, i) => [i, { cellWidth: w * largeur / largeurDemandee, halign: colonnesDroite.includes(i) ? "right" : "left" }])),
      didParseCell: (data) => { if (data.section !== "body" && colonnesDroite.includes(data.column.index)) data.cell.styles.halign = "right"; },
      rowPageBreak: "avoid", margin: { left: marge, right: marge, top: 38, bottom: 18 }, didDrawPage: entete,
    });
  };
  const t = totauxFacturesCpf(lignes);
  section("Montants totaux des factures affichées", "Somme des seules lignes ci-dessus dont le montant est disponible ; un montant « Non disponible » n’est pas compté.",
    ["Total", "Nombre de lignes comptées", "Montant"],
    [["Montant facturé CRM", `${t.nbFactureCrm} / ${t.nbLignes}`, eurosCentimes(t.factureCrmCentimes)],
     ["Montant règlement CPF", `${t.nbReglementCpf} / ${t.nbLignes}`, eurosCentimes(t.reglementCpfCentimes)]],
    ["", "", ""], [200, 96, 100], [2]);
  if (annexes) {
    const periodes = [...new Set(annexes.periodes.map((p) => `${p.debut} au ${p.fin}`))].join(" ; ");
    const hors = annexes.paiementsHorsCpf;
    section("Paiements hors CPF enregistrés dans le CRM",
      hors ? `Uniquement les paiements enregistrés sur une facture du CRM dont le client n’est pas la Caisse des Dépôts, datés dans les périodes couvertes (${periodes}). Les virements sans facture rattachée figurent dans la dernière section.`
        : "Paiements CRM non lus : lecture incomplète. Aucun paiement n’est supposé.",
      ["Financeur / client facturé", "Financement", "Élève", "N° facture", "Date facture", "Montant facture TTC", "Date de paiement", "Montant payé", "Moyen"],
      (hors?.lignes ?? []).map((l) => [l.aVerifier ? `${l.financeur}\n(client à vérifier)` : l.financeur, l.financement, l.eleve, l.numeroFacture, l.dateFacture, eurosCentimes(l.factureCentimes), l.datePaiement, eurosCentimes(l.paiementCentimes), l.moyen]),
      [hors ? `TOTAL — ${hors.lignes.length} paiement${hors.lignes.length > 1 ? "s" : ""}` : "TOTAL non calculable", "", "", "", "", "", "", hors ? eurosCentimes(hors.totalCentimes) : "—", ""],
      [70, 38, 60, 38, 30, 38, 34, 38, 50], [5, 7]);
    const abs = annexes.cdcAbsentes;
    section("Factures Caisse des Dépôts non retrouvées dans l’export CPF",
      `Même liste que l’onglet « Factures CRM absentes du CPF » : numéro de facture CRM absent des FACTURE CPF des périodes couvertes (${periodes}). Indépendant des filtres ci-dessus.`,
      ["N° facture CRM", "Date facture", "Élève", "Client facturé", "Montant facturé TTC", "Paiements enregistrés dans le CRM", "Total réglé CRM"],
      abs.lignes.map((l) => [l.numeroFacture, l.dateFacture, l.eleve, l.destinataire, eurosCentimes(l.factureCentimes), l.paiementsCrm, l.regleCrmCentimes === null ? "Non lu" : eurosCentimes(l.regleCrmCentimes)]),
      [`TOTAL — ${abs.lignes.length} facture${abs.lignes.length > 1 ? "s" : ""}`, "", "", "", eurosCentimes(abs.totalCentimes), "", abs.totalRegleCentimes === null ? "Non lu" : eurosCentimes(abs.totalRegleCentimes)],
      [44, 30, 64, 70, 42, 104, 42], [4, 6]);
    const virements = annexes.virementsNonRattaches;
    section("Virements reçus non rattachés aux factures du CRM",
      virements ? `Crédits bancaires des périodes couvertes (${periodes}) sans justificatif explicitement rattaché à une facture CRM. Copies d’un même import fusionnées par référence bancaire ou, sans référence, par banque/date/montant/libellé. Un libellé seul ne prouve aucun rattachement ; cette liste ne signifie pas que les factures sont impayées.`
        : "Virements ou liens avec les justificatifs non lus : aucune absence de rattachement n’est supposée.",
      ["Date de réception", "Banque", "Libellé du virement", "Référence bancaire", "Montant reçu", "Rattachement CRM constaté"],
      (virements?.lignes ?? []).map((l) => [l.date, l.banque, l.libelle, l.reference, eurosCentimes(l.montantCentimes), l.rattachement]),
      [virements ? `TOTAL — ${virements.lignes.length}` : "TOTAL non calculable", "", "", "", virements ? eurosCentimes(virements.totalCentimes) : "—", ""],
      [30, 42, 118, 72, 38, 96], [4]);
  }
  const manquantes = facturesCpfNonRetrouveesPdf(lignes);
  const totalManquantes = totauxFacturesCpf(manquantes);
  section("Factures CPF non retrouvées dans le CRM",
    "Liste extraite des factures affichées du tableau 01, avec les mêmes filtres. Numéro non retrouvé à l’identique dans le périmètre CRM Caisse des Dépôts : une facture peut exister sous un autre numéro. Les rapprochements ambigus sont exclus. Les montants ci-dessous sont les règlements indiqués dans l’export CPF, pas des montants facturés ni une preuve de réception bancaire ou de manque d’argent. Élève : titulaire du dossier CPF lu dans l’export des dossiers Mon Compte Formation enregistré dans le CRM ; « Non identifié » si le numéro de dossier n’y figure pas.",
    ["N° original facture CPF", "N° dossier CPF", "Élève", "Date d’émission CPF", "Montant règlement CPF", "Statut règlement CPF", "Date règlement CPF", "Motif"],
    manquantes.length ? manquantes.map((l) => [l.numeroCpf, l.dossierCpf, texteNomApprenant(l), l.dateCpf, euroPdf(l.reglementCpf), l.statutReglement || "Non renseigné", l.dateReglementCpf || "Non disponible", "Numéro de facture non retrouvé à l’identique dans le CRM Caisse des Dépôts."])
      : [["Aucune facture CPF non retrouvée dans les lignes affichées", "", "", "", "", "", "", ""]],
    [`TOTAL — ${manquantes.length} facture${manquantes.length > 1 ? "s" : ""}`, "", "", `${totalManquantes.nbReglementCpf} / ${manquantes.length} montants disponibles`, eurosCentimes(totalManquantes.reglementCpfCentimes), "", "", ""],
    [46, 42, 66, 34, 40, 36, 34, 98], [4]);
  const referenceManquantes = String(numeroSection).padStart(2, "0");
  // Toutes les factures côte à côte ; liens par date et montant = indices d'affichage, aucun constat modifié.
  const tableauLiens = annexes ? tableauToutesFacturesCpfCrm(lignes, annexes.cdcAbsentes.lignes) : null;
  const nbLiens = tableauLiens ? compterTableauCpfCrm(tableauLiens) : null;
  section("Toutes les factures CPF et CRM — celles qui vont ensemble",
    tableauLiens ? `Toutes les factures CPF affichées au tableau 01 et toutes les factures Caisse des Dépôts du CRM non retrouvées dans l’export CPF, avec le nom et prénom de l’élève, la date et le destinataire. Certain : même numéro de facture des deux côtés. Les autres liens reposent sur la date et le montant uniquement — Probable : une seule facture de chaque côté à cette date et ce montant ; Possible : plusieurs factures identiques le même jour, le groupe va ensemble sans savoir laquelle avec laquelle ; À vérifier : même montant, dates différentes (10 jours d’écart au plus). Ce sont des indices, pas des preuves, et aucun constat ni montant du document n’est modifié. L’élève vient de la facture CRM quand il y en a une ; l’export CPF seul ne nomme pas l’élève. Résultat : ${nbLiens!["Certain"]} certain(s), ${nbLiens!["Probable"]} probable(s), ${nbLiens!["Possible"]} possible(s), ${nbLiens!["À vérifier"]} à vérifier, ${nbLiens!["Sans correspondance"]} sans correspondance.`
      : "Factures CRM non lues : aucun rapprochement n’est tenté.",
    ["Lien", "Pourquoi", "Nom / prénom élève", "Destinataire", "CRM — N° facture", "CRM — Date facture", "CRM — Montant TTC", "CPF — N° facture", "CPF — N° dossier", "CPF — Date d’émission", "CPF — Montant règlement"],
    tableauLiens?.length ? tableauLiens.map((l) => [l.niveau, l.raison, l.eleve, l.destinataire, l.crmNumero, l.crmDate, l.crmCentimes === null ? (l.crmNumero === "—" ? "—" : "Non disponible") : eurosCentimes(l.crmCentimes),
      l.cpfNumero, l.cpfDossier, l.cpfDate, l.aCpf ? euroPdf(l.cpfReglement) : "—"])
      : [[tableauLiens ? "Aucune facture à afficher" : "Non lu", "", "", "", "", "", "", "", "", "", ""]],
    ["", "", "", "", "", "", "", "", "", "", ""],
    [36, 74, 46, 48, 34, 26, 30, 36, 34, 26, 30], [6, 10]);
  const recap = [...recapitulatifTotauxCpf(lignes, annexes), {
    libelle: `${referenceManquantes} · Factures CPF non retrouvées dans le CRM — Règlement CPF`,
    nombre: `${manquantes.length} factures ; ${totalManquantes.nbReglementCpf} montants disponibles`,
    montantCentimes: totalManquantes.reglementCpfCentimes,
    explication: "Sous-ensemble du total règlement CPF du tableau 01, déjà compris dans celui-ci : ne pas l’ajouter. Numéros non retrouvés à l’identique, pas une preuve de factures oubliées ni de manque d’argent.",
  }];
  section("Récapitulatif de tous les totaux",
    "Synthèse de tous les totaux du document avec leur signification exacte. Ces montants relèvent de natures différentes (facturation, règlements CPF, paiements CRM, virements non rattachés) et ne s’additionnent pas entre eux.",
    ["Total / section", "Nombre", "Montant", "Ce que représente ce total"],
    recap.map((r) => [r.libelle, r.nombre, r.montantCentimes === null ? (r.montantIndisponible ?? "Non calculable") : eurosCentimes(r.montantCentimes), r.explication]),
    ["", "", "", ""],
    [108, 36, 44, 208], [2]);

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...palette.discret);
    doc.setDrawColor(...palette.bordure); doc.setLineWidth(0.2); doc.line(marge, hauteur - 13, marge + largeur, hauteur - 13);
    doc.text("FTRANSPORT · Contrôle CPF / CRM · Données de contrôle, sans modification des factures", marge, hauteur - 8);
    doc.text(`Page ${page} / ${pages}`, marge + largeur, hauteur - 8, { align: "right" });
  }
  doc.save("controle-toutes-factures-CPF.pdf");
}
