/**
 * Mise en page professionnelle des convocations de formation (e-mail).
 * N'invente aucune information : chaque champ vient de la session, de la fiche élève
 * ou du modèle existant ; une donnée absente est signalée « à confirmer ».
 * Les consignes sont conservées hors paragraphes redondants ou réservés au parcours initial en FC.
 */
import type { ResultatAcces } from "./accesCoursFenetre";

export const TEXTE_ACCUEIL_CONVOCATION_8H45 = "Accueil : 8h45";

/** Les convocations annoncent 8h45 ; les feuilles d’émargement conservent leurs horaires enregistrés. */
export function texteAccueilConvocation(horaires?: string | null): string | null {
  const h = (horaires ?? "").trim().toLowerCase().replace(/\s+/g, "");
  return /^(?:de)?(?:0?9h(?:00)?|09:00|0?8h45|08:45)/.test(h) ? TEXTE_ACCUEIL_CONVOCATION_8H45 : null;
}

/** Projection d’affichage uniquement : le début enregistré à 9h devient 8h45 dans la convocation. */
export function horairesConvocation8h45(horaires?: string | null): string | null {
  if (!horaires) return horaires ?? null;
  return horaires.replace(/^(\s*(?:de\s*)?)(?:0?9h(?:00)?|09:00)/i, (_m, prefixe) => `${prefixe}8h45`);
}

/** Les anciens modèles affichent parfois 9h : leur projection de convocation doit afficher 8h45. */
function normaliserHorairesConvocation(corpsBrut: string): string {
  // Journée complète citée hors du bloc « Horaires » (ex. journée d'entraînement pratique « de 9h à 12h puis de 13h à 16h »).
  const corps = corpsBrut.replace(/(?<![\dh])(?:0?9h(?:00)?|09:00)(?=\s*(?:à|a|-|–)\s*12h(?:00)?\s*(?:\/|et|puis)\s*(?:de\s*)?13h)/gi, "8h45");
  const doc = new DOMParser().parseFromString(corps, "text/html");
  let remplace = false;
  for (const bloc of Array.from(doc.body.querySelectorAll("p, li"))) {
    if (!/horaires/i.test(bloc.textContent ?? "")) continue;
    const walker = doc.createTreeWalker(bloc, 4);
    const noeuds: Text[] = [];
    while (walker.nextNode()) noeuds.push(walker.currentNode as Text);
    for (const noeud of noeuds) {
      const avant = noeud.nodeValue ?? "";
      const apres = avant.replace(/0?9h(?:00)?|09:00/gi, "8h45");
      if (apres !== avant) { noeud.nodeValue = apres; remplace = true; }
    }
  }
  if (remplace) return doc.body.innerHTML;
  // Certains modèles historiques sont du texte avec de simples <br>, sans <p>.
  return corps.replace(/(Horaires[^<]*?)(?:0?9h(?:00)?|09:00)/i, (_m, avant) => `${avant}8h45`);
}

/** Pour le composer CRM, qui n'utilise pas le récapitulatif professionnel. */
export function corpsConvocationAvecAccueil(corps: string): string {
  // Nettoie aussi une éventuelle phrase ajoutée par la présentation précédente, sans réécrire le modèle stocké.
  const sansAnciennePrecision = corps.replace(/\s*—\s*début de la formation à 9h00\.\s*Les heures sont comptabilisées à partir de 9h00\./gi, "");
  const texteSource = (new DOMParser().parseFromString(sansAnciennePrecision, "text/html").body.textContent ?? "").replace(/\s+/g, " ").trim();
  const normalise = normaliserHorairesConvocation(sansAnciennePrecision);
  const doc = new DOMParser().parseFromString(normalise, "text/html");
  const texte = (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
  const commenceA9h = /horaires/i.test(texteSource) && (
    /8h45|8\s*h\s*45|08h45|08:45/i.test(texteSource) ||
    /Horaires[^:]{0,180}:\s*(?:de\s*)?(?:0?9h(?:00)?|09:00)/i.test(texteSource)
  );
  if (!commenceA9h || /Accueil\s*:\s*8h45/i.test(texte)) return normalise;
  return `<p><strong>⏰ ${TEXTE_ACCUEIL_CONVOCATION_8H45}</strong></p>${normalise}`;
}

/** Horaires écrits dans le modèle de convocation (« Horaires : 8h45 - 12h / 13h - 16h ») ; null si absents. */
export function horairesDuModele(corps: string): string | null {
  const doc = new DOMParser().parseFromString(corps, "text/html");
  for (const bloc of Array.from(doc.body.querySelectorAll("p, li"))) {
    const texte = (bloc.textContent ?? "").replace(/\s+/g, " ").trim();
    const h = texte.match(/^[^\p{L}\d]*Horaires[^:]*:\s*((?:de\s*)?\d{1,2}\s*(?:h|:)[^.]*)/iu)?.[1]?.trim();
    if (h) return h;
  }
  return null;
}

/** Horaires annoncés : session d'abord, puis modèle, puis horaires habituels du centre (journée ou soir). */
export function horairesAnnonces(horairesSession: string | null | undefined, corpsModele: string, soir = false): string {
  return horairesSession?.trim() || horairesDuModele(corpsModele) || (soir ? "17h – 21h" : "8h45 – 12h / 13h – 16h");
}

/** Projection du mail uniquement : ne modifie ni modèle enregistré ni droits. */
export function presentationConvocation(formationContinue: boolean, horaires?: string | null) {
  return {
    horaires: formationContinue ? "8h45–12h / 13h–17h" : horairesConvocation8h45(horaires),
    afficherAccesCours: !formationContinue,
  };
}

export function informationsPratiquesConvocation(corps: string, formationContinue: boolean, identite = ""): string {
  const doc = new DOMParser().parseFromString(normaliserHorairesConvocation(corps), "text/html");
  // Les modèles sont composés de paragraphes : ne jamais enlever un conteneur
  // entier contenant aussi des consignes indépendantes.
  for (const bloc of Array.from(doc.body.querySelectorAll("p, li"))) {
    const texte = (bloc.textContent ?? "").replace(/\s+/g, " ").trim();
    const recap = /^(?:Objet\s*:|Nous avons le plaisir de vous confirmer votre inscription|[📅\s]*Votre formation théorique se déroulera)/i.test(texte);
    const horairesSimples = /^[🕐🕒⏰\s]*Horaires\s*:/u.test(texte);
    const initialSeulement = formationContinue && /examen|entrainement|entraînement|formation pratique|cours en ligne|modules? en ligne|accès aux cours|compte.*créé/i.test(texte);
    const identiteRepetee = !!identite && (texte.replace(/[,\s]+$/, "") === identite || (texte.startsWith(identite) && /\d{5}/.test(texte)));
    const dateRepetee = /^📍\s*Lyon, le /u.test(texte);
    const ancienneSignature = /^(?:Ftransport|Services pro Ftransport)\s*📍/i.test(texte) && /SIRET/i.test(texte);
    if (recap || horairesSimples || initialSeulement || identiteRepetee || dateRepetee || ancienneSignature || (formationContinue && /horaires/i.test(texte))) bloc.remove();
  }
  return doc.body.innerHTML;
}

export const FTRANSPORT = {
  nom: "FTRANSPORT",
  raisonSociale: "SERVICES PRO FTRANSPORT",
  adresse: "86 Route de Genas, 69003 Lyon",
  telephone: "04 28 29 60 91",
  email: "contact@ftransport.fr",
  siret: "82346156100016",
  nda: "84 69 15114 69",
  logoUrl: "https://gestion.ftransport.fr/logo-ftransport-email.png",
};

export const TEXTE_STATIONNEMENT = "Vous venez en voiture ? Merci de vous garer avenue des Acacias, à Lyon.";

const esc = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const fmt = (d: Date | null) =>
  d ? d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";

/** Site lyonnais FTRANSPORT (86 route de Genas, 69003). Aucun autre centre. */
export function estSiteLyonGenas(lieu?: string | null): boolean {
  const l = (lieu || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /route\s+de\s+genas/.test(l) && /(69003|lyon)/.test(l);
}

export function texteAccesCours(acces: ResultatAcces): string {
  if (acces.statut === "manquant" || !acces.debut || !acces.fin)
    return "Votre période d'accès aux cours n'est pas encore définie : l'accès vous sera communiqué par l'administration. Aucun accès n'est ouvert avant cette confirmation.";
  const d = fmt(acces.debut), f = fmt(acces.fin);
  if (acces.statut === "avant") return `Vos cours seront accessibles à partir du ${d} et jusqu'au ${f}.`;
  if (acces.statut === "pendant") return `Vos cours sont accessibles depuis le ${d} et jusqu'au ${f}.`;
  return `Votre période d'accès aux cours (du ${d} au ${f}) est terminée. Contactez-nous si besoin.`;
}

export interface ConvocationParams {
  civilite?: string | null;
  prenom?: string | null;
  nom?: string | null;
  referenceDossier?: string | null;
  intituleFormation: string;
  presentiel: boolean;
  formationContinue?: boolean;
  dateDebut?: string | null; // déjà formatée
  dateFin?: string | null;
  horaires?: string | null;
  soir?: boolean; // session du soir : horaires habituels 17h – 21h si rien n'est saisi
  lieu?: string | null;
  acces: ResultatAcces;
  corpsModele: string; // contenu du modèle existant, déjà personnalisé
  dateEmission?: Date;
}

export function construireConvocationHtml(p: ConvocationParams): string {
  const presentation = presentationConvocation(p.formationContinue === true, horairesAnnonces(p.horaires, p.corpsModele, p.soir));
  const accueil = p.presentiel ? texteAccueilConvocation(presentation.horaires) : null;
  const aConfirmer = '<em style="color:#b45309">à confirmer par l\'administration</em>';
  const v = (x?: string | null) => (x && x.trim() ? esc(x) : aConfirmer);
  const identite = [p.civilite, p.prenom, p.nom].filter(Boolean).join(" ");
  const corps = informationsPratiquesConvocation(p.corpsModele, p.formationContinue === true, identite);
  const modalite = p.presentiel ? "Présentiel" : "E-learning (à distance)";
  const dates = p.dateDebut && p.dateFin ? `du ${esc(p.dateDebut)} au ${esc(p.dateFin)}` : aConfirmer;
  const lieu = p.presentiel ? v(p.lieu) : "À distance — plateforme de cours en ligne FTRANSPORT";
  const parking = p.presentiel && estSiteLyonGenas(p.lieu);
  const ligne = (k: string, val: string) =>
    `<tr><td style="padding:6px 10px;color:#475569;font-size:13px;width:150px;vertical-align:top">${k}</td><td style="padding:6px 10px;font-size:14px;color:#0f172a;font-weight:600">${val}</td></tr>`;

  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:680px;margin:0 auto;color:#0f172a;background:#ffffff">
<table role="presentation" width="100%" style="border-bottom:3px solid #1e3a8a;margin-bottom:18px"><tr>
<td style="padding:8px 0"><img src="${FTRANSPORT.logoUrl}" alt="FTRANSPORT" width="160" style="display:block;max-width:160px;height:auto" /></td>
<td style="padding:8px 0;text-align:right;font-size:12px;color:#475569;line-height:1.5"><strong style="color:#0f172a">${FTRANSPORT.raisonSociale}</strong><br>${FTRANSPORT.adresse}<br>${FTRANSPORT.telephone} · ${FTRANSPORT.email}</td>
</tr></table>
<h1 style="font-size:20px;letter-spacing:1px;color:#1e3a8a;margin:0 0 14px">CONVOCATION À LA FORMATION</h1>
<table role="presentation" width="100%" style="font-size:13px;color:#334155;margin-bottom:16px">
<tr><td><strong>Participant :</strong> ${esc(identite)}</td><td style="text-align:right"><strong>Émise le :</strong> ${esc(fmt(p.dateEmission ?? new Date()))}</td></tr>
<tr><td><strong>Référence dossier :</strong> ${p.referenceDossier ? esc(p.referenceDossier) : aConfirmer}</td><td style="text-align:right"><strong>Contact administratif :</strong> ${FTRANSPORT.telephone}</td></tr>
</table>
<p style="font-size:14px;line-height:1.6">${esc(identite) || "Madame, Monsieur"},<br>Nous avons le plaisir de vous accueillir prochainement au sein de FTRANSPORT. Vous trouverez ci-dessous le récapitulatif de votre formation.</p>
<div style="border:2px solid #1e3a8a;border-radius:8px;background:#f1f5ff;padding:10px;margin:16px 0">
<div style="font-size:13px;font-weight:bold;color:#1e3a8a;text-transform:uppercase;padding:4px 10px">Récapitulatif de votre formation</div>
<table role="presentation" width="100%">
${ligne("Formation", v(p.intituleFormation))}
${ligne("Modalité", modalite)}
${ligne("Dates", dates)}
${accueil ? ligne("Accueil", esc(accueil.replace(/^Accueil\s*:\s*/i, ""))) : ""}
${ligne("Horaires", p.presentiel ? v(presentation.horaires) : "Libres, pendant votre période d'accès")}
${ligne("Lieu", lieu)}
</table></div>
${presentation.afficherAccesCours ? `<div style="border-left:4px solid #0f766e;background:#f0fdfa;padding:10px 14px;margin:16px 0;font-size:14px"><strong>Accès aux cours en ligne :</strong> ${esc(texteAccesCours(p.acces))}<br><span style="font-size:12px;color:#475569">Votre compte peut être créé avant cette période ; le contenu des cours n'est accessible qu'aux dates indiquées.</span></div>` : ""}
${parking ? `<div style="border:2px solid #d97706;background:#fffbeb;border-radius:8px;padding:10px 14px;margin:16px 0;font-size:14px">🚗 <strong>${esc(TEXTE_STATIONNEMENT)}</strong></div>` : ""}
<h2 style="font-size:15px;color:#1e3a8a;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin-top:22px">Informations pratiques</h2>
<div style="font-size:14px;line-height:1.6">${corps}</div>
${!p.formationContinue ? `<section data-assistance-formation="2026-11-20" style="border:1px solid #e2e8f0;border-radius:6px;padding:10px 14px;margin:18px 0;font-size:14px;line-height:1.6"><h2 style="font-size:15px;margin:0 0 6px">Assistance pédagogique et technique</h2><p style="margin:0">Pendant votre formation, en cas de difficulté pour vous connecter, accéder aux cours, réaliser les exercices ou comprendre une notion, contactez notre équipe directement depuis la messagerie de la plateforme de formation ou par email à contact@ftransport.fr. Nous assurons le suivi de votre demande et vous répondons dans les meilleurs délais.</p></section>` : ""}
<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 14px;margin:18px 0;font-size:13px">♿ <strong>Besoin d'un aménagement (situation de handicap) ?</strong> Contactez-nous avant le début de la formation : ${FTRANSPORT.telephone} · ${FTRANSPORT.email}.</div>
<p style="font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:8px;margin-top:20px">${FTRANSPORT.raisonSociale} · ${FTRANSPORT.adresse} · SIRET ${FTRANSPORT.siret} · N° de déclaration d'activité ${FTRANSPORT.nda}</p>
</div>`;
}
