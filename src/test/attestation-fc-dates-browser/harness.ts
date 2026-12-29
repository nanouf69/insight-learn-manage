// Fixture only: the browser check stubs every hosted request, no account or email.
import { generateAttestationFCVTC } from '@/lib/pdf/attestation-fc-vtc';
document.getElementById('generer')!.addEventListener('click', async () => {
  try {
    await generateAttestationFCVTC({ apprenantId: '00000000-0000-0000-0000-000000000001', sessionId: '00000000-0000-0000-0000-000000000002', nom: 'EXEMPLE', prenom: 'Camille', dateFin: '2027-01-31', dateDebut: '2026-09-01', adresse: 'Adresse fictive', codePostal: '69003', ville: 'Lyon', formation: 'VTC' });
    document.getElementById('etat')!.textContent = 'Attestation fictive téléchargée';
  } catch (error) {
    document.getElementById('etat')!.textContent = (error as Error).message;
  }
});