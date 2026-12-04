import type { EngagementsResultats } from '@/lib/bienvenueEngagementsResultats';
import type { ReglesConfirmees } from '@/lib/bienvenueRegles';
import jsPDF from 'jspdf';
import { lignesInstantaneBienvenue, type InstantaneBienvenue } from '@/lib/bienvenueInstantane';
import { ALL_DATES_EXAMEN_THEORIQUE } from '@/lib/examDatesConfig';
import { parseFrenchDate } from '@/lib/filterPastDates';
import { lignesEngagementsBienvenue, type EngagementsBienvenue } from '@/lib/bienvenueElearning';

function getNextUpcomingExamTheorique(today: Date = new Date()): { date: string; lieu: string; horaire: string } | null {
  const t = new Date(today); t.setHours(0, 0, 0, 0);
  const upcoming = ALL_DATES_EXAMEN_THEORIQUE
    .map(d => ({ ...d, parsed: parseFrenchDate(d.date) }))
    .filter(d => d.parsed && d.parsed >= t)
    .sort((a, b) => a.parsed!.getTime() - b.parsed!.getTime());
  return upcoming.length > 0 ? upcoming[0] : null;
}

interface RecapitulatifData {
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  numeroDossier: string;
  typeExamen: string;
  dateExamen: string;
  lieuExamen?: string;
  b2Vierge: boolean;
  motDePasseCma?: string;
  identifiantCma?: string;
  responsableContactCentre?: boolean;
  isTaxi?: boolean;
  mobiliteTaxiAck?: boolean;
  contactSiDeplaceAck?: boolean;
  engagementsElearning?: EngagementsBienvenue;
  reglesSupplementaires?: ReglesConfirmees;
  engagementsResultats?: EngagementsResultats;
  instantane?: InstantaneBienvenue;
  signature?: string;
}


export function generateRecapitulatifPDF(data: RecapitulatifData, options?: { returnBlob?: boolean }): Blob | void {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  let yPos = 20;

  // En-tête
  doc.setFillColor(59, 130, 246); // blue-500
  doc.rect(0, 0, pageWidth, 40, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('FTRANSPORT', margin, 25);
  
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text('Récapitulatif de votre inscription', margin, 35);

  yPos = 55;
  doc.setTextColor(0, 0, 0);

  // Date de génération
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  const dateGeneration = new Date().toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  doc.text(`Document généré le ${dateGeneration}`, margin, yPos);
  yPos += 15;

  // Section Coordonnées
  doc.setTextColor(59, 130, 246);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('VOS COORDONNÉES', margin, yPos);
  yPos += 2;
  doc.setDrawColor(59, 130, 246);
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 10;

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');

  const addField = (label: string, value: string) => {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label} :`, margin, yPos);
    doc.setFont('helvetica', 'normal');
    doc.text(value || '-', margin + 50, yPos);
    yPos += 8;
  };

  addField('Nom', data.nom);
  addField('Prénom', data.prenom);
  addField('Email', data.email);
  addField('Téléphone', data.telephone);

  yPos += 10;

  // Section Dossier CMA
  doc.setTextColor(59, 130, 246);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('DOSSIER CMA', margin, yPos);
  yPos += 2;
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 10;

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(11);
  addField('N° Dossier', data.numeroDossier);
  if (data.identifiantCma) {
    addField('Identifiant CMA', data.identifiantCma);
  }
  if (data.motDePasseCma) {
    addField('Mot de passe CMA', data.motDePasseCma);
  }

  yPos += 10;

  // Section Examen
  doc.setTextColor(59, 130, 246);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('INFORMATIONS EXAMEN', margin, yPos);
  yPos += 2;
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 10;

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(11);
  addField('Type', data.typeExamen);
  addField('Date', data.dateExamen);

  if (data.lieuExamen) {
    doc.setFont('helvetica', 'bold');
    doc.text('Lieu :', margin, yPos);
    doc.setFont('helvetica', 'normal');

    const lieuLines = doc.splitTextToSize(data.lieuExamen, pageWidth - margin - 55);
    doc.text(lieuLines, margin + 50, yPos);
    yPos += lieuLines.length * 6 + 2;
  }

  // Si la date d'examen théorique est passée, indiquer la prochaine session
  const todayExam = new Date(); todayExam.setHours(0, 0, 0, 0);
  const dateExamenParsed = parseFrenchDate(data.dateExamen || '');
  if (dateExamenParsed && dateExamenParsed < todayExam) {
    const next = getNextUpcomingExamTheorique(todayExam);
    if (next) {
      yPos += 4;
      doc.setFillColor(254, 226, 226);
      doc.setDrawColor(220, 38, 38);
      doc.setLineWidth(0.5);
      const boxH = 22;
      doc.roundedRect(margin, yPos, pageWidth - 2 * margin, boxH, 2, 2, 'FD');
      doc.setTextColor(185, 28, 28);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text("Cette date d'examen est passée", margin + 4, yPos + 7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const nextText = `Prochaine session : ${next.date} (${next.horaire}) — ${next.lieu}`;
      const nextLines = doc.splitTextToSize(nextText, pageWidth - 2 * margin - 8);
      doc.text(nextLines, margin + 4, yPos + 14);
      yPos += boxH + 4;
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(11);
    }
  }

  yPos += 10;

  // Section Casier judiciaire
  doc.setTextColor(59, 130, 246);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('CASIER JUDICIAIRE (B2)', margin, yPos);
  yPos += 2;
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 10;

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(11);
  
  if (data.b2Vierge) {
    doc.setFillColor(34, 197, 94); // green-500
    doc.circle(margin + 3, yPos - 2, 3, 'F');
    doc.setTextColor(34, 197, 94);
    doc.setFont('helvetica', 'bold');
    doc.text('[OK] B2 vierge confirme', margin + 10, yPos);
  } else {
    doc.setFillColor(239, 68, 68); // red-500
    doc.circle(margin + 3, yPos - 2, 3, 'F');
    doc.setTextColor(239, 68, 68);
    doc.setFont('helvetica', 'bold');
    doc.text('[X] B2 non confirme', margin + 10, yPos);
  }

  yPos += 20;

  // Encadré ENGAGEMENT - Contact centre (rouge, en gros)
  doc.setFillColor(254, 226, 226); // red-100
  doc.setDrawColor(220, 38, 38); // red-600
  doc.setLineWidth(0.8);
  doc.roundedRect(margin, yPos, pageWidth - 2 * margin, 48, 3, 3, 'FD');
  doc.setLineWidth(0.2);

  yPos += 9;
  doc.setTextColor(185, 28, 28); // red-700
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  const engageTitle = data.responsableContactCentre
    ? "[X] ENGAGEMENT CONFIRME PAR L'APPRENANT"
    : "[ ] ENGAGEMENT NON CONFIRME";
  doc.text(engageTitle, margin + 5, yPos);
  yPos += 7;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  const engageText = "Je reconnais etre responsable de contacter le centre par email a contact@ftransport.fr ou par telephone au 04 28 29 60 91 le premier jour de la publication des resultats de mon examen theorique pour la suite des demarches.";
  const engageLines = doc.splitTextToSize(engageText, pageWidth - 2 * margin - 10);
  doc.text(engageLines, margin + 5, yPos);
  yPos += engageLines.length * 5 + 10;

  // Encadré ENGAGEMENT - Contact en cas de deplacement / annulation d'examen
  const pageH = doc.internal.pageSize.getHeight();
  if (yPos > pageH - 90) { doc.addPage(); yPos = 20; }
  doc.setFillColor(254, 226, 226);
  doc.setDrawColor(220, 38, 38);
  doc.setLineWidth(0.8);
  doc.roundedRect(margin, yPos, pageWidth - 2 * margin, 52, 3, 3, 'FD');
  doc.setLineWidth(0.2);

  yPos += 9;
  doc.setTextColor(185, 28, 28);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  const deplaceTitle = data.contactSiDeplaceAck
    ? "[X] ENGAGEMENT DEPLACEMENT/ANNULATION CONFIRME PAR L'APPRENANT"
    : "[ ] ENGAGEMENT DEPLACEMENT/ANNULATION NON CONFIRME";
  doc.text(deplaceTitle, margin + 5, yPos);
  yPos += 7;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  const deplaceText = "Je m'engage a contacter immediatement le centre par email a contact@ftransport.fr ou par telephone au 04 28 29 60 91 si je deplace ou annule mon examen. Sans cette information, le centre ne peut pas garantir une formation de qualite adaptee a ma nouvelle date.";
  const deplaceLines = doc.splitTextToSize(deplaceText, pageWidth - 2 * margin - 10);
  doc.text(deplaceLines, margin + 5, yPos);
  yPos += deplaceLines.length * 5 + 10;

  // Encadré ENGAGEMENT mobilité TAXI - uniquement formations taxi
  const isTaxi = data.isTaxi || /taxi/i.test(data.typeExamen || '');
  if (isTaxi) {
    if (yPos > pageH - 80) { doc.addPage(); yPos = 20; }
    doc.setFillColor(254, 226, 226);
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(0.8);
    doc.roundedRect(margin, yPos, pageWidth - 2 * margin, 46, 3, 3, 'FD');
    doc.setLineWidth(0.2);

    yPos += 9;
    doc.setTextColor(185, 28, 28);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    const taxiTitle = data.mobiliteTaxiAck
      ? "[X] ENGAGEMENT MOBILITE TAXI CONFIRME PAR L'APPRENANT"
      : "[ ] ENGAGEMENT MOBILITE TAXI NON CONFIRME";
    doc.text(taxiTitle, margin + 5, yPos);
    yPos += 7;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    const taxiText = "ATTENTION : Je reconnais que je pourrai exercer uniquement dans le departement dans lequel j'ai reussi mon examen TAXI. Pour exercer dans un autre departement, une formation de mobilite de 14h sera obligatoire dans le departement ou je souhaite poursuivre mon activite de taxi.";
    const taxiLines = doc.splitTextToSize(taxiText, pageWidth - 2 * margin - 10);
    doc.text(taxiLines, margin + 5, yPos);
    yPos += taxiLines.length * 5 + 8;
  }


  if (yPos > pageH - 60) { doc.addPage(); yPos = 20; }
  doc.setFillColor(254, 243, 199); // amber-100
  doc.setDrawColor(251, 191, 36); // amber-400
  doc.roundedRect(margin, yPos, pageWidth - 2 * margin, 35, 3, 3, 'FD');
  
  yPos += 8;
  doc.setTextColor(146, 64, 14); // amber-800
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('IMPORTANT', margin + 5, yPos);
  yPos += 6;
  doc.setFont('helvetica', 'normal');
  const importantText = "Ne payez pas les frais d'examen si dans votre formule CPF il est écrit \"avec frais d'examen\". En cas de réussite à l'épreuve d'admissibilité, contactez-nous dans les 48h.";
  const importantLines = doc.splitTextToSize(importantText, pageWidth - 2 * margin - 10);
  doc.text(importantLines, margin + 5, yPos);

  if (data.engagementsElearning) {
    doc.addPage();
    yPos = 25;
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('VOTRE FORMATION E-LEARNING', margin, yPos);
    yPos += 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    for (const text of lignesEngagementsBienvenue(data.engagementsElearning)) {
      const lines: string[] = doc.splitTextToSize(text, pageWidth - 2 * margin);
      for (const line of lines) {
        if (yPos > pageH - 35) { doc.addPage(); yPos = 25; }
        doc.text(line, margin, yPos);
        yPos += 6;
      }
      yPos += 6;
    }
  }

  if (data.engagementsResultats && data.engagementsResultats.cases.length > 0) {
    const er = data.engagementsResultats;
    doc.addPage();
    yPos = 25;
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text("APRÈS LES RÉSULTATS DE L'EXAMEN THÉORIQUE", margin, yPos);
    yPos += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    const dateEr = new Date(er.confirme_le).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' });
    doc.text(`Version ${er.version} — confirmé le ${dateEr}`, margin, yPos);
    yPos += 10;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(11);
    for (const c of er.cases) {
      for (const line of doc.splitTextToSize(`${c.coche ? '[X]' : '[ ]'} ${c.texte}`, pageWidth - 2 * margin) as string[]) {
        if (yPos > pageH - 35) { doc.addPage(); yPos = 25; }
        doc.text(line, margin, yPos);
        yPos += 6;
      }
      yPos += 4;
    }
  }

  if (data.reglesSupplementaires && data.reglesSupplementaires.regles.length > 0) {
    const rs = data.reglesSupplementaires;
    doc.addPage();
    yPos = 25;
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('RÈGLES DU DOSSIER DE BIENVENUE', margin, yPos);
    yPos += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    const dateConf = new Date(rs.confirme_le).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' });
    doc.text(`Version de configuration n° ${rs.version} — confirmé le ${dateConf}`, margin, yPos);
    yPos += 10;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(11);
    for (const regle of rs.regles) {
      const lines: string[] = doc.splitTextToSize(`${regle.coche ? '[X]' : '[ ]'} ${regle.texte}`, pageWidth - 2 * margin);
      for (const line of lines) {
        if (yPos > pageH - 35) { doc.addPage(); yPos = 25; }
        doc.text(line, margin, yPos);
        yPos += 6;
      }
      yPos += 4;
    }
  }

  if (data.instantane) {
    doc.addPage();
    yPos = 25;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('RÉCAPITULATIF DE VALIDATION', margin, yPos);
    yPos += 8;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const ph = doc.internal.pageSize.getHeight();
    for (const t of lignesInstantaneBienvenue(data.instantane)) {
      for (const line of doc.splitTextToSize(t, pageWidth - 2 * margin)) {
        if (yPos > ph - 30) { doc.addPage(); yPos = 20; }
        doc.text(line, margin, yPos); yPos += 4.6;
      }
      yPos += 2;
    }
    if (data.instantane.signature.presente && data.signature?.startsWith('data:image/')) {
      if (yPos > ph - 65) { doc.addPage(); yPos = 25; }
      doc.text('Signature de l’apprenant', margin, yPos);
      yPos += 5;
      doc.addImage(data.signature, 'PNG', margin, yPos, 70, 28);
      yPos += 33;
    }
  }

  // Pied de page
  const footerY = doc.internal.pageSize.getHeight() - 20;
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);
  
  doc.setTextColor(100, 100, 100);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('FTRANSPORT - 86 Route de Genas, 69003 Lyon', margin, footerY);
  doc.text('Tél : 04.28.29.60.91 • contact@ftransport.fr', margin, footerY + 5);

  // Téléchargement ou retour du blob
  const fileName = `Recapitulatif_Inscription_${data.nom}_${data.prenom}.pdf`.replace(/\s+/g, '_');
  
  if (options?.returnBlob) {
    return doc.output('blob');
  }
  
  doc.save(fileName);
}