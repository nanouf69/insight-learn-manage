import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { ecartFactureCrmReglementCpf, nomApprenantAffiche, MENTION_FICHE_FACTURE, PAS_DE_FACTURE_CRM, type FactureCpfControlee } from "./toutesFacturesCpf";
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
  "Montant réglé CRM",
  "Dates de règlement CPF / CRM",
  "Constat / motifs",
];
export const COLONNE_ECART_PDF = 8;
export const COLONNES_FACTURE_CRM_PDF = [4, 5];

const euroPdf = (valeur: number | null) => valeur === null
  ? "Non disponible"
  : `${valeur.toFixed(2).replace(".", ",")} EUR`;

export const ecartPdf = (valeur: number | null) => valeur === null
  ? "Non calculable"
  : `${valeur > 0 ? "+" : valeur < 0 ? "-" : ""}${euroPdf(Math.abs(valeur))}`;

/** Projection d'affichage uniquement : les valeurs et identifiants sources restent inchangés. */
export function lignesTableauToutesFacturesCpfPdf(lignes: FactureCpfControlee[]): string[][] {
  return lignes.map((l) => [
    l.destinataire || "Non renseigné",
    (() => { const n = nomApprenantAffiche(l); return n.source === "fiche" ? `${n.texte}\n(${MENTION_FICHE_FACTURE})` : n.texte; })(),
    `CPF : ${l.dossierCpf}\nCRM : ${l.dossierCrm || "Non renseigné"}`,
    l.numeroCpf,
    l.numeroCrm || PAS_DE_FACTURE_CRM,
    l.dateCrm || (l.numeroCrm ? "Non renseigné" : PAS_DE_FACTURE_CRM),
    euroPdf(l.factureCrm),
    `${euroPdf(l.reglementCpf)}\n${texteVersementBancaire(l.versementsBanque ?? null, l.reglementCpf)}`,
    ecartPdf(ecartFactureCrmReglementCpf(l)),
    euroPdf(l.reglementCrm),
    `CPF : ${l.dateReglementCpf || "Non disponible"}\nCRM : ${l.dateReglementCrm || "Non disponible / multiple"}\n${texteDateBanque(l.versementsBanque ?? null)}`,
    `${l.constat}\n${l.motifs.map((m) => `• ${m}`).join("\n")}`,
  ]);
}

export function telechargerToutesFacturesCpfPdf(lignes: FactureCpfControlee[], filtres: FiltresToutesFacturesCpfPdf) {
  const doc = new jsPDF({ orientation: "landscape", format: "a3", compress: true });
  const periode = filtres.debut || filtres.fin
    ? `${filtres.debut || "sans début"} au ${filtres.fin || "sans fin"}`
    : "toutes les dates couvertes";
  const filtresTexte = `Constat : ${filtres.constat || "Tous les constats"} ; statut règlement : ${filtres.statut || "Tous les statuts"} ; émission CPF : ${periode}.`;
  const titre = "FTRANSPORT — Contrôle de toutes les factures CPF";
  const sousTitre = `${lignes.length} facture${lignes.length > 1 ? "s" : ""} CPF distincte${lignes.length > 1 ? "s" : ""} affichée${lignes.length > 1 ? "s" : ""} — FACTURE uniquement.`;
  const note = "Classement par date de facture CRM. Écart = montant facturé CRM moins règlement CPF (affichage seul). Un numéro retrouvé ne suffit pas à conclure « Conforme ».";

  autoTable(doc, {
    head: [ENTETES_TOUTES_FACTURES_CPF_PDF],
    body: lignesTableauToutesFacturesCpfPdf(lignes),
    startY: 38,
    theme: "grid",
    styles: { fontSize: 6, cellPadding: 1.2, overflow: "linebreak", valign: "top" },
    headStyles: { fillColor: [13, 37, 64], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [246, 248, 251] },
    columnStyles: {
      0: { cellWidth: 26 }, 1: { cellWidth: 26 }, 2: { cellWidth: 28 }, 3: { cellWidth: 24 },
      4: { cellWidth: 24 }, 5: { cellWidth: 22 }, 6: { cellWidth: 28 },
      7: { cellWidth: 30 }, 8: { cellWidth: 26 }, 9: { cellWidth: 22 }, 10: { cellWidth: 30 },
      11: { cellWidth: 110 },
    },
    didParseCell: (data) => {
      const texte = String(data.cell.raw ?? "");
      if (data.section === "body" && data.column.index === COLONNE_ECART_PDF && texte !== "Non calculable") {
        data.cell.styles.textColor = [200, 0, 0]; data.cell.styles.fontStyle = "bold";
      }
      if (data.section === "body" && COLONNES_FACTURE_CRM_PDF.includes(data.column.index) && texte === PAS_DE_FACTURE_CRM) {
        data.cell.styles.textColor = [200, 0, 0]; data.cell.styles.fontStyle = "bold";
      }
    },
    rowPageBreak: "avoid",
    margin: { left: 12, right: 12, top: 38, bottom: 14 },
    didDrawPage: () => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(13, 37, 64);
      doc.text(titre, 12, 10);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(45, 55, 65);
      doc.text(sousTitre, 12, 16);
      doc.text(doc.splitTextToSize(filtresTexte, 396), 12, 22);
      doc.setFontSize(7); doc.setTextColor(80, 80, 80);
      doc.text(note, 12, 32);
    },
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page); doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(90, 90, 90);
    doc.text(`Page ${page} / ${pages}`, 408, 291, { align: "right" });
  }
  doc.save("controle-toutes-factures-CPF.pdf");
}
