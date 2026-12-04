// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ call: vi.fn(), save: vi.fn(), pdf: vi.fn(), upload: vi.fn(), update: vi.fn(), notify: vi.fn() }));
vi.mock('@/lib/onboardingInvitation', () => ({ callOnboardingInvitation: m.call }));
vi.mock('@/lib/savePublicFormDocument', () => ({ savePublicFormDocument: m.save }));
vi.mock('@/lib/sendAdminNotification', () => ({ sendAdminNotification: m.notify }));
vi.mock('@/lib/documentUpload', () => ({ uploadInscriptionDocument: m.upload }));
vi.mock('@/lib/pdf/recapitulatif-inscription', () => ({ generateRecapitulatifPDF: m.pdf }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ update: (v: unknown) => { m.update(v); return { eq: async () => ({ error: null }) }; } }) } }));
vi.mock('@/pages/onboarding/OnboardingLayout', () => ({ OnboardingLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock('@/components/onboarding/SignaturePad', () => ({ SignaturePad: ({ onChange, disabled }: any) => <button disabled={disabled} onClick={() => onChange('signature-fictive')}>Signer fictivement</button> }));
vi.mock('@/components/onboarding/ReglesBienvenueSupplementaires', async () => {
  const { useEffect } = await import('react');
  return { ReglesBienvenueSupplementaires: ({ onChange }: any) => { useEffect(() => { onChange({ pret: true, figer: () => undefined, verifierAvantEnvoi: async () => true }); }, [onChange]); return null; } };
});
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn(), Link: ({ children }: any) => <span>{children}</span> }));
import Step12 from '@/pages/onboarding/steps/Step12';
const dossier = { id: 'fictif', type_apprenant: 'taxi-e', date_debut_cours_en_ligne: '2026-11-03', date_fin_cours_en_ligne: '2027-03-31' };
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear();
  for (const [k, v] of Object.entries({ apprenant_id: 'fictif', session_token: 'jeton-fictif', identifiant_cma: 'fictif', mot_de_passe_cma: 'fictif', email: 'fictif@example.invalid', responsable_contact_centre: 'true', contact_si_deplace_ack: 'true' })) localStorage.setItem(`onboarding_${k}`, v);
  m.call.mockResolvedValue({ dossier }); m.pdf.mockReturnValue(new Blob(['fictif'])); m.upload.mockResolvedValue({ success: true }); m.save.mockResolvedValue(true);
});
afterEach(cleanup);
it('finalise seulement après tous les engagements et conserve la preuve dans dossier et PDF', async () => {
  render(<Step12 />);
  await waitFor(() => expect(m.call).toHaveBeenCalledWith({ action: 'access_dates', apprenant_id: 'fictif', session_token: 'jeton-fictif' }));
  await screen.findByRole('checkbox', { name: /Si vous n’avez pas reçu/ });
  fireEvent.click(screen.getByRole('checkbox', { name: /parcours pour devenir/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /casier judiciaire/ }));
  const envoyer = screen.getByRole('button', { name: 'Confirmer et envoyer mon dossier' });
  expect(envoyer).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Si vous n’avez pas reçu/ })); expect(envoyer).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Je m’engage à être présent/ })); expect(envoyer).toBeDisabled();
  for (const checkbox of screen.getAllByRole('checkbox')) {
    if (checkbox.getAttribute('aria-checked') !== 'true' && checkbox.id !== 'obligation-modules-elearning') fireEvent.click(checkbox);
  }
  expect(envoyer).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Signer fictivement' })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /J’atteste avoir pris connaissance de mon obligation de terminer/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Signer fictivement' }));
  expect(envoyer).toBeEnabled();
  fireEvent.click(envoyer);
  await waitFor(() => expect(m.save).toHaveBeenCalled());
  const preuve = m.save.mock.calls[0][0].donnees.engagements_elearning;
  expect(preuve).toMatchObject({ apprenant_id: 'fictif', date_debut_acces: '2026-11-03', date_fin_acces: '2027-03-31', consigne_acces_confirmee: true, engagement_pratique_confirme: true });
  expect(m.pdf.mock.calls[0][0].engagementsElearning).toEqual(preuve);
  expect(m.save.mock.calls[0][0].donnees.instantane_validation.cases.filter((c: any) => c.cle === 'obligation_modules_elearning')).toHaveLength(1);
  expect(m.pdf.mock.calls[0][0].instantane).toEqual(m.save.mock.calls[0][0].donnees.instantane_validation);
  expect(m.pdf.mock.calls[0][0].signature).toBe('signature-fictive');
  expect(m.update.mock.calls[0][0]).not.toHaveProperty('date_debut_cours_en_ligne');
});
it('une lecture échouée bloque la finalisation sans présenter une fausse date', async () => {
  m.call.mockRejectedValue(new Error('Lecture indisponible')); render(<Step12 />);
  await screen.findByRole('alert');
  expect(screen.getByRole('button', { name: 'Confirmer et envoyer mon dossier' })).toBeDisabled();
  expect(m.save).not.toHaveBeenCalled(); expect(m.pdf).not.toHaveBeenCalled();
});
it('dossier fictif TAXI + formation E-learning : cadre distinct entre résultats théoriques et casier judiciaire, une seule fois', async () => {
  m.call.mockResolvedValue({ dossier: { id: 'fictif', type_apprenant: 'TAXI', formation_choisie: "Formation TAXI E-learning avec frais d'examen", date_debut_cours_en_ligne: '2026-11-03', date_fin_cours_en_ligne: '2027-03-31' } });
  render(<Step12 />);
  const cadre = await screen.findByTestId('cadre-obligation-elearning');
  expect(screen.getAllByTestId('cadre-obligation-elearning')).toHaveLength(1);
  const avant = screen.getByText(/Après les résultats de l'examen théorique/);
  const apres = screen.getByText('Confirmation casier judiciaire');
  expect(avant.compareDocumentPosition(cadre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(cadre.compareDocumentPosition(apres) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
it('lecture échouée : clause conditionnelle visible entre résultats théoriques et casier, envoi toujours bloqué', async () => {
  m.call.mockRejectedValue(new Error('Session d’inscription expirée.')); render(<Step12 />);
  await screen.findByRole('alert');
  const cadre = screen.getByTestId('cadre-obligation-elearning-conditionnel');
  expect(screen.getAllByTestId('cadre-obligation-elearning-conditionnel')).toHaveLength(1);
  expect(screen.queryByTestId('cadre-obligation-elearning')).toBeNull();
  expect(cadre.textContent).toMatch(/Si je suis inscrit en formation e-learning/);
  const avant = screen.getByText(/Après les résultats de l'examen théorique/);
  const apres = screen.getByText('Confirmation casier judiciaire');
  expect(avant.compareDocumentPosition(cadre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(cadre.compareDocumentPosition(apres) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Confirmer et envoyer mon dossier' })).toBeDisabled();
  expect(m.save).not.toHaveBeenCalled();
});
it('non concerné (FC) : seule la clause conditionnelle, obligatoire, jamais la clause définitive', async () => {
  m.call.mockResolvedValue({ dossier: { id: 'fictif', type_apprenant: 'continue-vtc', formation_choisie: 'FC VTC', date_debut_cours_en_ligne: null, date_fin_cours_en_ligne: null } });
  render(<Step12 />);
  await waitFor(() => expect(m.call).toHaveBeenCalled());
  const cadre = await screen.findByTestId('cadre-obligation-elearning-conditionnel');
  expect(cadre.textContent).toMatch(/Si je suis inscrit en formation e-learning/);
  expect(screen.queryByTestId('cadre-obligation-elearning')).toBeNull();
  expect(screen.getByRole('button', { name: 'Signer fictivement' })).toBeDisabled();
});
it('engagements de l’étape 11 absents : alerte et envoi bloqué', async () => {
  localStorage.removeItem('onboarding_contact_si_deplace_ack');
  render(<Step12 />);
  await screen.findByTestId('etape11-manquante');
  expect(screen.getByRole('button', { name: 'Confirmer et envoyer mon dossier' })).toBeDisabled();
});
