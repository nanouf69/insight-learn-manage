/** Mirrors SQL parcours_modalite (keep in sync; test parcours-prerequis-mail). Unknown modality never invents a requirement. */
export function modaliteParcours(type?: string | null, formation?: string | null): 'fc' | 'elearning' | 'presentiel' | 'inconnue' {
  const blob = `${type || ''} ${formation || ''}`.toLowerCase();
  const t = String(type || '').toLowerCase().trim();
  if (/(continu|\bfc\b)/.test(blob)) return 'fc';
  if (/(e-learning|elearning)/.test(blob) || /^(vtc|taxi|ta|va)-e$/.test(t)) return 'elearning';
  if (['vtc', 'taxi', 'ta', 'va'].includes(t)) return 'presentiel';
  return 'inconnue';
}

/** Paragraph added to credential e-mails of new-version accounts only; legacy accounts get an empty string (mail unchanged). */
export function blocPrerequisMail(a: { parcours_version?: string | null; type_apprenant?: string | null; formation_choisie?: string | null }): string {
  if (!a?.parcours_version) return '';
  const m = modaliteParcours(a.type_apprenant, a.formation_choisie);
  if (m !== 'elearning' && m !== 'presentiel') return '';
  const docs = ['Test de compétences avant formation', 'Analyse du besoin – Fiche client', 'Questionnaire Projet professionnel', 'CGV et règlement intérieur'];
  if (m === 'elearning') docs.push('Dossier de bienvenue complet et signé (toutes les cases cochées)');
  return `<div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:16px;margin:16px 0;">
  <p style="margin:0 0 8px;font-weight:bold;color:#991b1b;">📋 Avant d'accéder à vos cours</p>
  <p style="margin:0 0 8px;">Dès votre première connexion, complétez et signez ces documents obligatoires :</p>
  <ul style="margin:0 0 8px;padding-left:20px;">${docs.map((d) => `<li>${d}</li>`).join('')}</ul>
  <p style="margin:0;">Les documents déjà remplis (par exemple via un lien reçu par e-mail) sont reconnus automatiquement : seuls les manquants vous seront demandés. Vos cours s'ouvrent dès que tout est reçu.</p>
</div>`;
}
