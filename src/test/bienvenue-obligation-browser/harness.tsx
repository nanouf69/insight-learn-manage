import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import Step12 from '@/pages/onboarding/steps/Step12';
import '@/index.css';
for (const [k, v] of Object.entries({ apprenant_id: '00000000-0000-4000-8000-000000000001', session_token: 'jeton-fictif', identifiant_cma: 'fictif', email: 'fictif@example.invalid' })) localStorage.setItem(`onboarding_${k}`, v);
createRoot(document.getElementById('root')!).render(<MemoryRouter><Step12 /></MemoryRouter>);
