// Envoi automatique de l'enquête de satisfaction après réussite pratique.
// La réservation (et le contrôle d'éligibilité) est atomique côté SQL ;
// ici : un seul envoi par réservation, jamais marqué « envoyé » si le transport échoue.

export interface Reservation { destinataire: string; prenom: string | null; nom: string | null; formation: string | null }
export interface Modele { subject_template: string; body_template: string }

export interface Deps {
  reclamer(id: string): Promise<Reservation | null>;
  modele(): Promise<Modele | null>;
  envoyer(to: string, subject: string, html: string): Promise<string | null>;
  historiser(id: string, to: string, subject: string, html: string, texte: string): Promise<void>;
  conclure(id: string, statut: "envoye" | "echec" | "indetermine" | "exclu", detail: string | null, accuse: string | null, to: string | null): Promise<void>;
}

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function composer(m: Modele, r: Reservation) {
  const vals: Record<string, string> = { formation: r.formation || "VTC", prenom: r.prenom || "", nom: r.nom || "" };
  const subject = m.subject_template.replace(/\{\{(formation|prenom|nom)\}\}/g, (_, k) => vals[k]);
  const texte = m.body_template.replace(/\{\{(formation|prenom|nom)\}\}/g, (_, k) => vals[k]);
  const html = echapper(texte).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>");
  return { subject, html, texte };
}

export type Issue = "envoye" | "echec" | "indetermine" | "exclu" | "ignore";

export async function traiter(deps: Deps, id: string): Promise<Issue> {
  const r = await deps.reclamer(id);
  if (!r) return "ignore"; // déjà traité, exclu ou à vérifier (journalisé en SQL)
  const m = await deps.modele();
  if (!m) { await deps.conclure(id, "echec", "modele_introuvable", null, r.destinataire); return "echec"; }
  const { subject, html, texte } = composer(m, r);
  let accuse: string | null;
  try {
    accuse = await deps.envoyer(r.destinataire, subject, html);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 300);
    if (msg.startsWith("ADRESSE_INVALIDE")) { await deps.conclure(id, "exclu", "adresse_invalide", null, r.destinataire); return "exclu"; }
    // Refus explicite du fournisseur ou service non configuré : aucun message parti.
    if (/^Échec envoi email \(\d+\)|non configuré/.test(msg)) { await deps.conclure(id, "echec", msg, null, r.destinataire); return "echec"; }
    // Coupure réseau : issue inconnue, jamais rejouée automatiquement.
    await deps.conclure(id, "indetermine", msg, null, r.destinataire); return "indetermine";
  }
  await deps.conclure(id, "envoye", null, accuse, r.destinataire);
  try { await deps.historiser(id, r.destinataire, subject, html, texte); } catch (e) { console.warn("[enquete-satisfaction] historique non écrit", e); }
  return "envoye";
}
