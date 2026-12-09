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