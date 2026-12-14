import type JSZip from 'jszip';
import { chargerSignaturesRassemblees } from '@/lib/signaturesRassemblees';
import { chargerSeparationFormations, repartirSignaturesParFormation } from '@/lib/signaturesParFormation';
import { generateSignaturesRassembleesPdf } from '@/lib/pdf/signatures-rassemblees';

export function inclureSignaturesPresentiel(apprenant: { type_apprenant?: string | null; formation_choisie?: string | null }): boolean {
  const type = String(apprenant.type_apprenant || apprenant.formation_choisie || '').trim().toLowerCase();
  if (!type) return false;
  return /presentiel/.test(type) || !/(^|-)e($|-)|elearning|e-learning/.test(type);
}

/** Same read-only planning-scoped PDF as the learner form export. */
export async function ajouterSignaturesPresentielAuZip(zip: JSZip, apprenant: { id: string; nom?: string; prenom?: string; type_apprenant?: string | null; formation_choisie?: string | null }) {
  if (!inclureSignaturesPresentiel(apprenant)) return;
  let rows: Awaited<ReturnType<typeof chargerSignaturesRassemblees>>; let separation: Awaited<ReturnType<typeof chargerSeparationFormations>>;
  try {
    [rows, separation] = await Promise.all([chargerSignaturesRassemblees(apprenant.id, true), chargerSeparationFormations(apprenant.id)]);
  } catch {
    throw new Error('Signatures session + pratique indisponibles : dossier ZIP interrompu, aucune signature modifiée.');
  }
  if (!rows.length) {
    zip.file('signatures-session-pratique/aucune-signature.txt', 'Aucune signature enregistrée aux dates du planning de session et de pratique. Aucun justificatif de présence ne peut être produit.');
    return;
  }
  // Deux formations sur le même dossier : un PDF par formation, jamais mélangés.
  for (const groupe of repartirSignaturesParFormation(rows, separation)) {
    const pdf = groupe.libelle ? generateSignaturesRassembleesPdf(apprenant, groupe.rows, groupe) : generateSignaturesRassembleesPdf(apprenant, groupe.rows);
    zip.file(`signatures-session-pratique/${pdf.fileName}`, pdf.blob);
  }
}