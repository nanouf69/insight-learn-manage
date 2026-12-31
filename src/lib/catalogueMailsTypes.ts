import { MODELES_RESULTATS_PRATIQUE } from './modelesResultatsPratique';
import { EMAIL_TEMPLATES } from './modelesEmailManuels';
import { MODELES_EMAIL_CPF } from './modelesEmailCpf';
import { MODELES_EMAIL_ENTRAINEMENT } from './modelesEmailEntrainement';

export interface MailType {
  id: string;
  label: string;
  icon: string;
  subject_template: string;
  body_template: string;
  updated_at?: string;
}

const champs = ['prenom', 'nom', 'civilite', 'adresse', 'code_postal', 'ville', 'telephone', 'email'];
const exemple = Object.fromEntries(champs.map(c => [c, `{{${c}}}`]));
Object.assign(exemple, {
  id: '{{apprenant_id}}', type_apprenant: '{{formation}}',
  date_debut_formation: '{{date_debut}}', date_fin_formation: '{{date_fin}}',
  date_examen_theorique: '{{date_examen}}', date_jour: '{{date_jour}}', devis_url: '{{devis_url}}',
});

export const MODELES_MANUELS: MailType[] = [...EMAIL_TEMPLATES, ...MODELES_EMAIL_CPF, ...MODELES_EMAIL_ENTRAINEMENT].map(t => ({
  id: t.id, label: t.label, icon: t.icon,
  subject_template: t.getSubject(exemple), body_template: t.getBody(exemple),
}));

/** Une seule entrée par identité ; la version enregistrée est toujours prioritaire. */
export function fusionnerModelesManuels(enregistres: MailType[]): MailType[] {
  const catalogue = new Map([...MODELES_MANUELS, ...MODELES_RESULTATS_PRATIQUE].map(t => [t.id, t]));
  for (const t of enregistres) catalogue.set(t.id, t);
  return [...catalogue.values()].sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}

export function remplirModeleManuel(texte: string, a: Record<string, any>): string {
  const type = String(a.type_apprenant || '').toLowerCase();
  const formation = type.includes('ta-e') || type === 'ta' ? 'TAXI (mobilité VTC vers TAXI)'
    : type.includes('va-e') || type === 'va' ? 'VTC (mobilité TAXI vers VTC)'
    : type.includes('taxi') ? 'TAXI' : type.includes('vtc') ? 'VTC' : 'TAXI / VTC';
  const valeurs: Record<string, string> = {
    ...Object.fromEntries(champs.map(c => [c, a[c] ?? ''])),
    formation, apprenant_id: a.id ?? '',
    date_debut: a.date_debut_formation || '[à compléter]',
    date_fin: a.date_fin_formation || '[à compléter]',
    date_examen: a.date_examen_theorique || '[date à compléter]',
    date_jour: new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' }),
    devis_url: `https://gestion.ftransport.fr/devis-personnel${a.type_apprenant ? `?type=${encodeURIComponent(a.type_apprenant)}` : ''}`,
  };
  return texte.replace(/\{\{(\w+)\}\}/g, (original, champ) => valeurs[champ] === undefined ? original : String(valeurs[champ]));
}