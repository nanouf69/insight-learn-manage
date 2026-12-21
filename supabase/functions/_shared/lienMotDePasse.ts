// Lien « Définir mon mot de passe » valable 48 h (demande du 09/12 et du 21/12/2026).
// Le serveur d'authentification limite ses propres liens à 24 h au plus : le mail porte donc un jeton
// de l'application (48 h, usage unique, seule son empreinte est conservée) ; le lien d'authentification
// réel n'est fabriqué qu'au moment du clic. Un nouveau mail n'annule plus les liens des mails précédents.

export const DUREE_LIEN_MOT_DE_PASSE_MINUTES = 48 * 60;
export const PAGE_MOT_DE_PASSE = "https://insight-learn-manage.lovable.app/reset-password";

export interface LigneLien { id: string; user_id: string; expire_le: string; utilise_le: string | null }

export interface DepotLiens {
  inserer(l: { jeton_hash: string; user_id: string; email: string; expire_le: string }): Promise<void>;
  parEmpreinte(jeton_hash: string): Promise<LigneLien | null>;
  /** Marque utilisé seulement si encore libre et non expiré ; true si cette demande l'a obtenu. */
  reserver(id: string, maintenantIso: string): Promise<boolean>;
  /** Rend le lien utilisable après un échec technique (jamais après un succès). */
  liberer(id: string): Promise<void>;
}

export async function empreinteJeton(jeton: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jeton));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function nouveauJeton(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export const jetonValide = (j: unknown): j is string => typeof j === "string" && /^[0-9a-f]{64}$/.test(j);

/** Enregistre un lien de 48 h pour ce compte et renvoie l'adresse à mettre dans le mail. */
export async function creerLien(
  depot: DepotLiens, base: string, userId: string, email: string, maintenant: Date = new Date(),
): Promise<string> {
  const jeton = nouveauJeton();
  await depot.inserer({
    jeton_hash: await empreinteJeton(jeton),
    user_id: userId,
    email: email.trim().toLowerCase(),
    expire_le: new Date(maintenant.getTime() + DUREE_LIEN_MOT_DE_PASSE_MINUTES * 60_000).toISOString(),
  });
  return `${base.replace(/\/$/, "")}/functions/v1/lien-mot-de-passe?token=${jeton}`;
}

export type Ouverture =
  | { ok: true; url: string }
  | { ok: false; motif: "invalide" | "expire" | "deja_utilise" | "erreur" };

/**
 * Ouvre un lien du mail : une seule fois, dans les 48 h. `fabriquer` crée le lien d'authentification
 * réel pour le compte (adresse relue au moment du clic) ; s'il échoue, le lien du mail reste utilisable.
 */
export async function ouvrirLien(
  depot: DepotLiens, jeton: unknown, fabriquer: (userId: string) => Promise<string>, maintenant: Date = new Date(),
): Promise<Ouverture> {
  if (!jetonValide(jeton)) return { ok: false, motif: "invalide" };
  const ligne = await depot.parEmpreinte(await empreinteJeton(jeton));
  if (!ligne) return { ok: false, motif: "invalide" };
  if (ligne.utilise_le) return { ok: false, motif: "deja_utilise" };
  if (Date.parse(ligne.expire_le) <= maintenant.getTime()) return { ok: false, motif: "expire" };
  if (!(await depot.reserver(ligne.id, maintenant.toISOString()))) return { ok: false, motif: "deja_utilise" };
  try {
    return { ok: true, url: await fabriquer(ligne.user_id) };
  } catch {
    await depot.liberer(ligne.id);
    return { ok: false, motif: "erreur" };
  }
}

/** Adresse de la page « Lien expiré ou déjà utilisé » déjà gérée par l'écran de mot de passe. */
export function pageRefus(motif: string): string {
  const code = motif === "erreur" ? "server_error" : "otp_expired";
  return `${PAGE_MOT_DE_PASSE}#error=access_denied&error_code=${code}&error_description=${encodeURIComponent("Lien expiré ou déjà utilisé")}`;
}

/** Dépôt branché sur la table liens_mot_de_passe (client serveur). */
export function depotLiens(admin: any): DepotLiens {
  const t = () => admin.from("liens_mot_de_passe");
  return {
    async inserer(l) {
      const { error } = await t().insert(l);
      if (error) throw new Error(error.message);
    },
    async parEmpreinte(h) {
      const { data, error } = await t().select("id, user_id, expire_le, utilise_le").eq("jeton_hash", h).maybeSingle();
      if (error) throw new Error(error.message);
      return data ?? null;
    },
    async reserver(id, iso) {
      const { data, error } = await t().update({ utilise_le: iso }).eq("id", id).is("utilise_le", null).gt("expire_le", iso).select("id");
      if (error) throw new Error(error.message);
      return (data ?? []).length === 1;
    },
    async liberer(id) {
      await t().update({ utilise_le: null }).eq("id", id);
    },
  };
}
