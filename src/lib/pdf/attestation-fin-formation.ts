import jsPDF from 'jspdf';
import { format, differenceInMinutes } from 'date-fns';
import { fr } from 'date-fns/locale';

import { isPratiqueType } from '@/lib/sessionTypes';
import { chargerCalculJalons } from '@/lib/jalonsPedagogiques';
import { chargerEtatGel } from '@/lib/releveJalonsGel';
import { tableauAffichageJalons } from '@/lib/affichageJalons';
import { attestationEstElearning, datesAttestationPresentiel, formatDateLongueFrancaise, formatPctAttestation, lignesJalonsAttestation } from '@/lib/pdf/attestation-fin-formation-contenu';
import { chargerElementAdmin } from '@/lib/documentAdminElements';
import { heuresTheorieInscrites, BORNE_PASSERELLE_TA } from '@/lib/sessionHeures';
import logoImage from '@/assets/logo-ftransport.png';

const COMPANY_INFO = {
  name: 'Ftransport',
  address: '86 Route de Genas 69003 Lyon',
  siret: '82346156100016',
  naf: '8559A',
  declaration: '11770762377',
};

// Fonction pour obtenir le nom de formation lisible selon le type d'apprenant
function getFormationName(typeApprenant: string | null): string {
  const type = (typeApprenant || '').toLowerCase();
  
  if (type.includes('ta')) {
    return 'Formation TAXI pour chauffeurs VTC';
  }
  if (type.includes('va')) {
    return 'Formation VTC pour chauffeurs TAXI';
  }
  if (type.includes('taxi')) {
    return 'Formation TAXI';
  }
  if (type.includes('vtc')) {
    return 'Formation VTC';
  }
  
  return 'Formation VTC'; // Défaut
}

interface SessionInfo {
  type_session: string;
  heure_debut?: string | null;
  heure_fin?: string | null;
  date_debut: string;
  date_fin: string;
}

interface PratiqueDurationInfo {
  minutes?: number | null;
  date?: string | null;
}

interface ConnexionInfo {
  started_at: string;
  ended_at?: string | null;
  last_seen_at?: string | null;
}

function parseTime(t: string): { h: number; m: number } {
  const [h, m] = t.split(':').map(Number);
  return { h: h || 0, m: m || 0 };
}

function countWorkingDays(dateDebut: string, dateFin: string): number {
  const d1 = new Date(dateDebut);
  const d2 = new Date(dateFin);
  let count = 0;
  const cur = new Date(d1);
  while (cur <= d2) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return Math.max(count, 1);
}

export function calculateSessionHours(sessions: SessionInfo[], type: string, pratiqueDurations: PratiqueDurationInfo[] = [], dedoublonnerPratiqueTa = false): number {
  if (type === 'pratique' && pratiqueDurations.length > 0) {
    const minutes = pratiqueDurations.reduce((sum, item) => sum + Math.max(0, Number(item.minutes) || 0), 0);
    return Math.round(minutes / 6) / 10;
  }
  let totalMinutes = 0;
  // TA depuis le 01/09/2026 : une journée pratique enregistrée sous deux fiches de session ne compte qu'une fois.
  const joursPratiqueVus = new Set<string>();
  for (const s of sessions) {
    const matchesType = type === 'pratique' ? isPratiqueType(s.type_session) : s.type_session?.toLowerCase() === type;
    if (!matchesType) continue;
    if (type === 'pratique' && dedoublonnerPratiqueTa) {
      const jour = String(s.date_debut ?? '').slice(0, 10);
      if (jour >= BORNE_PASSERELLE_TA) { if (joursPratiqueVus.has(jour)) continue; joursPratiqueVus.add(jour); }
    }
    const nbDays = countWorkingDays(s.date_debut, s.date_fin);
    if (s.heure_debut && s.heure_fin) {
      const start = parseTime(s.heure_debut);
      const end = parseTime(s.heure_fin);
      let dailyMins = (end.h * 60 + end.m) - (start.h * 60 + start.m);
      // Déduire 1h de pause déjeuner si la session couvre midi
      if (dailyMins > 0 && start.h < 13 && end.h >= 13) {
        dailyMins -= 60;
      }
      if (dailyMins > 0) totalMinutes += dailyMins * nbDays;
    } else {
      // Sans horaire exploitable, compter un seul créneau standard de 3h.
      totalMinutes += 3 * 60 * nbDays;
    }
  }
  return Math.round(totalMinutes / 60 * 10) / 10;
}

function calculateElearningHours(connexions: ConnexionInfo[]): number {
  let totalMinutes = 0;
  for (const c of connexions) {
    const start = new Date(c.started_at);
    const end = c.ended_at ? new Date(c.ended_at) : (c.last_seen_at ? new Date(c.last_seen_at) : null);
    if (end) {
      const mins = differenceInMinutes(end, start);
      if (mins > 0 && mins <= 420) { // max 7h
        totalMinutes += mins;
      }
    }
  }
  return Math.round(totalMinutes / 60 * 10) / 10;
}

function formatHours(h: number): string {
  const hours = Math.floor(h);
  const mins = Math.round((h - hours) * 60);
  if (mins === 0) return `${hours}h`;
  return `${hours}h${mins.toString().padStart(2, '0')}`;
}

export class AttestationJalonsIndisponibles extends Error {
  constructor() { super("Taux de jalons illisible : attestation non générée, aucun document téléchargé. Réessayez dans un instant."); this.name = 'AttestationJalonsIndisponibles'; }
}

export async function generateAttestationFinFormation(
  apprenant: any,
  sessions: SessionInfo[] = [],
  connexions: ConnexionInfo[] = [],
  pratiqueDurations: PratiqueDurationInfo[] = [],
  options: { datesSignatures?: { debut: string; fin: string } | null; returnBlob?: boolean } = {},
): Promise<{ blob: Blob; fileName: string } | void> {
  // Fail before download if either official private image cannot be read.
  const [signatureImage, tamponImage] = await Promise.all([chargerElementAdmin('signature'), chargerElementAdmin('tampon')]);
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  
  // Logo en haut à gauche
  try {
    doc.addImage(logoImage, 'PNG', 15, 8, 50, 18);
  } catch (e) {
    console.log('Logo non chargé');
  }
  
  // En-tête
  doc.setFillColor(0, 102, 51);
  doc.rect(0, 30, pageWidth, 25, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text("ATTESTATION DE FIN DE FORMATION", pageWidth / 2, 45, { align: 'center' });
  
  // Corps
  doc.setTextColor(0, 0, 0);
  let y = 65;
  
  doc.setFontSize(11);
  doc.text('Je soussigné, Directeur de ' + COMPANY_INFO.name + ',', 20, y);
  y += 10;
  
  doc.text('atteste que :', 20, y);
  y += 15;
  
  // Informations apprenant
  doc.setFont('helvetica', 'bold');
  const fullName = `${apprenant.civilite || ''} ${apprenant.prenom} ${apprenant.nom}`.trim();
  doc.text(fullName, 20, y);
  y += 8;
  
  doc.setFont('helvetica', 'normal');
  if (apprenant.date_naissance) {
    const dateNaissance = format(new Date(apprenant.date_naissance), 'dd MMMM yyyy', { locale: fr });
    doc.text(`Né(e) le : ${dateNaissance}`, 20, y);
    y += 8;
  }
  
  if (apprenant.adresse) {
    doc.text(`Demeurant : ${apprenant.adresse}`, 20, y);
    y += 6;
    doc.text(`${apprenant.code_postal || ''} ${apprenant.ville || ''}`, 20, y);
    y += 12;
  } else {
    y += 8;
  }
  
  doc.text('a suivi avec assiduité et a terminé la formation suivante :', 20, y);
  y += 12;
  
  // Calcul des heures
  const practicalSessions = sessions.filter(s => isPratiqueType(s.type_session));
  const type = String(apprenant.type_apprenant || '').toLowerCase();
  const filiere = /^ta(?:$|-)/.test(type) ? 'ta' : type.includes('taxi') ? 'taxi' : 'vtc';
  const heuresPratique = calculateSessionHours(sessions, 'pratique', pratiqueDurations, filiere === 'ta');
  const heuresTheorie = heuresTheorieInscrites(sessions.map((s) => ({ sessions: s })), filiere);
  const heuresTotal = heuresPratique + heuresTheorie;
  // Dates = première et dernière signature d'émargement réellement enregistrées ; repli sur les dates inscrites.
  const datesPresentiel = options.datesSignatures ?? datesAttestationPresentiel(sessions, pratiqueDurations);

  const formationName = getFormationName(apprenant.type_apprenant);
  const estElearning = attestationEstElearning(apprenant);

  // E-learning : seul le taux total de jalons détaillé est écrit (lecture seule,
  // relevé figé prioritaire ; aucune date ni durée sur l'attestation).
  let lignesJalons: ReturnType<typeof lignesJalonsAttestation> | null = null;
  let tauxJalons: number | null = null;
  if (estElearning && apprenant.id) {
    try {
      const etatGel = await chargerEtatGel(apprenant.id);
      const gel = etatGel?.etat === 'fige' ? etatGel.gel : null;
      const calcul = await chargerCalculJalons({
        apprenantId: apprenant.id,
        typeApprenant: apprenant.type_apprenant,
        formationChoisie: apprenant.formation_choisie,
        gel,
      });
      const tableau = tableauAffichageJalons(calcul);
      tauxJalons = tableau.taux;
      lignesJalons = lignesJalonsAttestation(tableau);
    } catch (lectureError) {
      // Erreur de lecture ≠ zéro : aucun document officiel produit sans taux prouvé.
      console.error('[Attestation] Taux de jalons indisponible', lectureError);
      throw new AttestationJalonsIndisponibles();
    }
  }

  // Formation box — hauteur selon le contenu réellement écrit
  const boxHeight = estElearning
    ? 30 + (lignesJalons ? lignesJalons.length * 6 : 8)
    : 74;
  doc.setFillColor(232, 245, 233);
  doc.roundedRect(15, y - 5, pageWidth - 30, boxHeight, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.text(`Formation : ${formationName}`, 20, y + 5);
  y += 12;

  if (estElearning) {
    doc.setFont('helvetica', 'normal');
    if (tauxJalons == null || !lignesJalons) {
      doc.text('Taux total de jalons : indisponible (lecture impossible, aucun chiffre fabriqué)', 20, y + 5);
      y += 8;
    } else {
      doc.setFont('helvetica', 'bold');
      doc.text(`Taux total de jalons : ${formatPctAttestation(tauxJalons)}`, 20, y + 5);
      y += 8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      for (const ligne of lignesJalons) {
        doc.text(`- ${ligne.libelle} : ${formatPctAttestation(ligne.progression)} (poids ${formatPctAttestation(ligne.poidsAffiche)})`, 22, y + 5);
        y += 6;
      }
      doc.setFontSize(11);
    }
    y += boxHeight - (lignesJalons ? lignesJalons.length * 6 : 8) - 18;
  } else {
    // Présentiel : dates réelles en toutes lettres et durée totale.
    doc.setFont('helvetica', 'normal');
    doc.text(`Date de début de formation : ${formatDateLongueFrancaise(datesPresentiel.debut)}`, 20, y + 5);
    y += 8;
    doc.text(`Date de fin de formation : ${formatDateLongueFrancaise(datesPresentiel.fin)}`, 20, y + 5);
    y += 8;
    doc.text(`Lieu : ${COMPANY_INFO.address}`, 20, y + 5);
    y += 12;

    // Détail des heures
    doc.setFont('helvetica', 'bold');
    doc.text(`Durée de la formation théorique en présentiel : ${formatHours(heuresTheorie)}`, 20, y + 5);
    y += 8;
    doc.text(`Durée de la formation pratique : ${formatHours(heuresPratique)} (${practicalSessions.length} session${practicalSessions.length > 1 ? 's' : ''})`, 20, y + 5);
    y += 10;

    // Total
    doc.setFontSize(12);
    doc.text(`Durée totale de la formation : ${formatHours(heuresTotal)}`, 20, y + 5);
    doc.setFontSize(11);
    y += 8;
  }
  
  // Saut de page si le détail des jalons approche du bas de page.
  if (y > 220) {
    doc.addPage();
    y = 30;
  }

  // Mention
  y += 10;
  doc.setFont('helvetica', 'italic');
  doc.text("Cette attestation est délivrée pour servir et valoir ce que de droit.", 20, y);
  
  // Date et signature
  y += 20;
  doc.setFont('helvetica', 'normal');
  const today = format(new Date(), 'dd MMMM yyyy', { locale: fr });
  doc.text(`Fait à Lyon, le ${today}`, 20, y);
  y += 10;
  
  doc.text('Le Directeur,', pageWidth - 60, y);
  y += 5;
  
  // Signature
  try {
    doc.addImage(signatureImage, 'PNG', 35, y + 5, 60, 10);
  } catch (e) {
    // No substitute signature is fabricated.
  }
  
  // Tampon
  try {
    doc.addImage(tamponImage, 'PNG', pageWidth - 90, y, 65, 22);
  } catch (e) {
    console.log('Tampon non chargé');
  }
  
  // Pied de page
  const footerY = doc.internal.pageSize.getHeight() - 15;
  doc.setFontSize(8);
  doc.setTextColor(128, 128, 128);
  doc.text(`${COMPANY_INFO.name} - ${COMPANY_INFO.address}`, pageWidth / 2, footerY, { align: 'center' });
  doc.text(`SIRET: ${COMPANY_INFO.siret} - NAF: ${COMPANY_INFO.naf} - N° Déclaration: ${COMPANY_INFO.declaration}`, pageWidth / 2, footerY + 5, { align: 'center' });
  
  const fileName = `attestation_fin_formation_${apprenant.nom}_${apprenant.prenom}.pdf`;
  if (options.returnBlob) return { blob: doc.output('blob'), fileName };
  doc.save(fileName);
}
