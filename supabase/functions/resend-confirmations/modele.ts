import { dateEnFrancais, type Eligible } from "./core.ts";

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Corps du mail de confirmation (texte historique inchangé, nom échappé). */
export function corpsConfirmation(e: Eligible): string {
  const typeUpper = e.type.toUpperCase();
  const dateFormatted = dateEnFrancais(e.date);
  const exerciceCode = e.type === "vtc" ? "DNFDZS" : "ZT924H";
  const exerciceLink = `https://app.formative.com/join/${exerciceCode}`;
  return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #1a365d; padding: 20px; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 24px;">FTRANSPORT</h1>
          </div>
          <div style="padding: 30px; background-color: #f8fafc;">
            <p>Bonjour <strong>${echapper(e.nom)}</strong>,</p>
            <p>Nous vous confirmons votre date de formation pratique <strong>${typeUpper}</strong> :</p>
            <div style="background-color: #e2e8f0; border-radius: 10px; padding: 20px; text-align: center; margin: 20px 0;">
              <p style="font-size: 22px; font-weight: bold; color: #1a365d; margin: 0;">📅 ${dateFormatted}</p>
              <p style="color: #64748b; margin: 5px 0 0 0;">de 9h à 17h (pause 12h-13h)</p>
              <p style="color: #1a365d; margin: 8px 0 0 0;"><strong>⏰ Accueil : 8h45</strong> — début de la formation à 9h00. Les heures sont comptabilisées à partir de 9h00.</p>
            </div>
            <div style="background-color: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #1a365d;">📍 Lieu de formation</h3>
              <p style="margin: 5px 0;"><strong>Auto-école Confluences</strong></p>
              <p style="margin: 5px 0;">86 Route de Genas, 69003 Lyon</p>
            </div>
            <div style="background-color: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #1a365d;">📝 Exercices à préparer</h3>
              <p>Avant votre formation, préparez vos exercices sur <strong>Formative</strong> :</p>
              <div style="text-align: center; margin: 15px 0;">
                <a href="${exerciceLink}" style="background-color: #2563eb; color: white; padding: 12px 30px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Accéder aux exercices ${typeUpper}</a>
              </div>
              <p style="text-align: center; color: #64748b; font-size: 14px;">Code d'accès : <strong>${exerciceCode}</strong></p>
            </div>
            <p style="color: #64748b; font-size: 14px; margin-top: 20px;">⚠️ Merci de vous présenter <strong>à l'heure</strong> avec une pièce d'identité valide.</p>
          </div>
        </div>`;
}
