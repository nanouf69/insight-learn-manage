// Numérotation définitive des factures : règle unique partagée par la création manuelle et la
// validation des brouillons importés. Un numéro n'est réservé qu'au moment de la validation.
import { supabase } from "@/integrations/supabase/client";

// Compteur séquentiel persistant - démarre à 20260423037
const FACTURE_COUNTER_KEY = "facture_numero_interne_counter";
const FACTURE_COUNTER_START = 20260423037;
// Réserve un numéro définitif uniquement au moment de la comptabilisation,
// en se basant sur le max réel présent en base + 1 (numéros purement numériques),
// avec vérification d'unicité pour ne jamais réutiliser un numéro déjà enregistré.
const prochainNumeroLibre = async (): Promise<number> => {
  let baseLocal = FACTURE_COUNTER_START;
  try {
    const stored = localStorage.getItem(FACTURE_COUNTER_KEY);
    const current = stored ? parseInt(stored, 10) : FACTURE_COUNTER_START;
    if (!isNaN(current) && current >= FACTURE_COUNTER_START) baseLocal = current;
  } catch {}

  let maxDb = NaN;
  try {
    // On ignore les brouillons (BR-...) qui sortent en tête d'un tri texte
    const { data: rows } = await supabase
      .from("factures")
      .select("numero")
      .not("numero", "like", "BR-%")
      .order("numero", { ascending: false })
      .limit(50);
    const numeros = (rows || [])
      .map((r: any) => String(r.numero || ""))
      .filter((n) => /^\d+$/.test(n))
      .map((n) => parseInt(n, 10))
      .filter((n) => !isNaN(n));
    if (numeros.length > 0) maxDb = Math.max(...numeros);
  } catch {}

  let next = Math.max(
    baseLocal,
    !isNaN(maxDb) && maxDb >= FACTURE_COUNTER_START ? maxDb + 1 : FACTURE_COUNTER_START
  );

  // Sécurité : si le numéro existe déjà en base, on incrémente jusqu'à en trouver un libre
  for (let i = 0; i < 50; i++) {
    try {
      const { data: existing } = await supabase
        .from("factures")
        .select("id")
        .eq("numero", String(next))
        .limit(1);
      if (!existing || existing.length === 0) break;
    } catch {
      break;
    }
    next += 1;
  }
  return next;
};

export const reserveNumeroFacture = async (): Promise<string> => {
  const next = await prochainNumeroLibre();
  try { localStorage.setItem(FACTURE_COUNTER_KEY, String(next + 1)); } catch {}
  return String(next);
};

/**
 * Lecture seule : prochain numéro que la validation attribuerait maintenant, à la suite des
 * factures existantes. Ne réserve rien et n'avance aucun compteur.
 */
export const lireProchainNumeroFacture = async (): Promise<string> => String(await prochainNumeroLibre());

/**
 * Numéros prévisionnels dans l'ordre de validation (une facture = le numéro suivant).
 * Affichage seul : le numéro définitif reste celui réservé au moment de la validation.
 */
export function numerosPrevisionnels(prochain: string | null | undefined, ids: string[]): Record<string, string> {
  const depart = /^\d+$/.test(prochain ?? "") ? parseInt(prochain as string, 10) : NaN;
  if (isNaN(depart)) return {};
  return Object.fromEntries(ids.map((id, i) => [id, String(depart + i)]));
}

const collision = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "23505" || /duplicate key|unique constraint/i.test(e.message || ""));

export interface BrouillonValide { id: string; numero: string }

/**
 * Valide UN brouillon importé : numéro définitif réservé maintenant, statut « en attente ».
 * La mise à jour est conditionnelle (toujours brouillon, même version) : un double clic ou un
 * brouillon modifié entre-temps ne produit ni seconde facture ni second numéro.
 */
export async function validerBrouillonImporte(f: { id: string; numero: string; updated_at?: string | null }): Promise<BrouillonValide> {
  let derniere: { code?: string; message?: string } | null = null;
  for (let essai = 0; essai < 4; essai++) {
    const numero = f.numero.startsWith("BR-") ? await reserveNumeroFacture() : f.numero;
    let q = supabase.from("factures").update({ statut: "en_attente", numero })
      .eq("id", f.id).eq("statut", "brouillon").not("numero_dossier_cpf", "is", null);
    if (f.updated_at) q = q.eq("updated_at", f.updated_at);
    const { data, error } = await q.select("id, numero, statut");
    if (collision(error)) { derniere = error; continue; }
    if (error) throw new Error(error.message);
    if (!data || data.length !== 1 || data[0].statut !== "en_attente") {
      throw new Error("Ce brouillon a changé ou a déjà été validé. Actualisez la liste avant de réessayer.");
    }
    return { id: data[0].id, numero: data[0].numero };
  }
  throw new Error(derniere?.message ?? "Numéro de facture indisponible.");
}
