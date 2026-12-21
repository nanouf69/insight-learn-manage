import { supabase } from '@/integrations/supabase/client';

export async function lireStatutCompte(authUserId: string) {
  const { data, error } = await supabase.functions.invoke('apprenant-auth-status', {
    body: { auth_user_id: authUserId },
  });
  if (error || data?.error || typeof data?.found !== 'boolean') {
    throw new Error(data?.error || error?.message || 'Statut du compte non vérifiable');
  }
  return data as { found: boolean; banned?: boolean };
}

export async function desactiverCompte(apprenantId: string, authUserId: string) {
  const avant = await lireStatutCompte(authUserId);
  if (!avant.found) throw new Error('Compte introuvable');
  if (avant.banned) return;
  const { data, error } = await supabase.functions.invoke('delete-apprenant-account', {
    body: { apprenant_id: apprenantId },
  });
  if (error || data?.error || data?.success !== true) {
    throw new Error(data?.error || error?.message || 'Désactivation non confirmée');
  }
  const apres = await lireStatutCompte(authUserId);
  if (!apres.found || apres.banned !== true) {
    throw new Error('Désactivation demandée, mais statut non confirmé. Vérifiez le compte avant de réessayer.');
  }
}

/** Réactive un compte désactivé à la main ; le serveur refuse un compte fermé après l'attestation. Aucun e-mail. */
export async function reactiverCompte(apprenantId: string, authUserId: string) {
  const { data, error } = await supabase.functions.invoke('delete-apprenant-account', {
    body: { apprenant_id: apprenantId, action: 'reactiver' },
  });
  if (error || data?.error || data?.success !== true) {
    let message = data?.error || error?.message || 'Réactivation non confirmée';
    try { const corps = await (error as any)?.context?.json?.(); if (corps?.error) message = corps.error; } catch { /* message générique conservé */ }
    throw new Error(message);
  }
  const apres = await lireStatutCompte(authUserId);
  if (!apres.found || apres.banned === true) {
    throw new Error('Réactivation demandée, mais le compte est encore bloqué. Vérifiez avant de réessayer.');
  }
}


/** Après « Configurer l'accès » : rouvre le compte s'il était désactivé à la main. Renvoie un message à afficher. */
export async function reouvrirApresConfiguration(apprenantId: string, authUserId: string): Promise<{ ok: boolean; message: string }> {
  try {
    const statut = await lireStatutCompte(authUserId);
    if (!statut.found || !statut.banned) return { ok: true, message: 'Accès cours mis à jour' };
    await reactiverCompte(apprenantId, authUserId);
    return { ok: true, message: 'Accès cours mis à jour et compte réactivé (aucun e-mail envoyé)' };
  } catch (error) {
    return { ok: false, message: `Accès cours mis à jour, mais le compte reste bloqué : ${error instanceof Error ? error.message : 'réactivation non confirmée'}` };
  }
}
