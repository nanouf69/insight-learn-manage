// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { adapterEmailPourSms, mobileSmsFrancais, reduireEmailSms, texteEmailPourSms } from '@/lib/emailVersSms';

describe('Mail vers SMS', () => {
  it('reprend le texte et le lien complet sans le HTML actif', () => {
    expect(texteEmailPourSms('<p>Bonjour</p><a href="https://gestion.ftransport.fr/bienvenue">Dossier</a><script>bad()</script>', 'Rappel')).toBe('Rappel : Bonjour Dossier https://gestion.ftransport.fr/bienvenue');
  });
  it('limite à 480 sans tronquer le lien', () => {
    const link = 'https://gestion.ftransport.fr/bienvenue?dossier=123';
    const result = reduireEmailSms('Consigne importante. '.repeat(50) + link);
    expect(result.length).toBeLessThanOrEqual(480);
    expect(result.endsWith(link)).toBe(true);
    expect(result).toContain('...');
  });
  it('ne change pas un message court', () => {
    expect(reduireEmailSms('Rendez-vous le 2 décembre à 9h.')).toBe('Rendez-vous le 2 décembre à 9h.');
  });
  it('refuse de casser un lien dépassant seul la limite', () => {
    const text = 'https://example.fr/' + 'a'.repeat(490);
    expect(reduireEmailSms(text)).toBe(text);
  });
  it('adapte automatiquement le mail de bienvenue sans couper le lien', () => {
    const lien = 'https://insight-learn-manage.lovable.app/bienvenue';
    const html = `<p>Bonjour Randa BELHADI,</p><p>Nous avons le plaisir de vous confirmer votre inscription à la formation VTC.</p><p>🚨 <strong>IMPORTANT : Afin de valider définitivement votre inscription à l'examen, merci de cliquer sur le lien ci-dessous et de suivre les étapes. Sans cela, vous ne serez pas inscrit à l'examen.</strong></p><p>👉 <a href="${lien}">CLIQUEZ ICI POUR COMPLÉTER VOTRE DOSSIER D'INSCRIPTION</a></p><p>⚠️ <strong>Ce dossier est OBLIGATOIRE. Sans celui-ci complété, vous ne pourrez pas effectuer votre formation.</strong></p><p>Pour toute question :<br>📞 04 28 29 60 91</p><p>Cordialement,<br><strong>L'équipe Ftransport</strong><br>86 Route de Genas, 69003 Lyon</p>`;
    const result = adapterEmailPourSms(html, 'Bienvenue chez Ftransport - Randa BELHADI');
    expect(result.length).toBeLessThanOrEqual(480);
    expect(result).toContain(lien);
    expect(result).toContain("Complétez votre dossier pour valider votre inscription à l'examen.");
    expect(result).not.toContain('Cordialement');
    expect(result).not.toContain('Bienvenue chez Ftransport');
  });
  it('adapte automatiquement un mail très long à la limite SMS', () => {
    const lien = 'https://gestion.ftransport.fr/bienvenue?dossier=123';
    const result = adapterEmailPourSms(`<p>${'Consigne importante. '.repeat(50)}<a href="${lien}">Dossier</a></p>`, 'Rappel');
    expect(result.length).toBeLessThanOrEqual(480);
    expect(result.endsWith(lien)).toBe(true);
  });
  it('normalise uniquement les mobiles acceptés par le transport existant', () => {
    expect(mobileSmsFrancais('06 12 34 56 78')).toBe('+33612345678');
    expect(mobileSmsFrancais('0033 7 12 34 56 78')).toBe('+33712345678');
    expect(mobileSmsFrancais('04 12 34 56 78')).toBeNull();
  });
});