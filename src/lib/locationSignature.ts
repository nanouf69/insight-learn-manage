/** Activation de l'envoi par mail du contrat de location : une seule source, partagée avec le serveur. */
export { LOCATION_SIGNATURE_ACTIVE } from '../../supabase/functions/_shared/locationSignatureFlag';
export { blocagesEnvoiLocation as locationMailBlockers } from '../../supabase/functions/_shared/contratLocationEnvoi';
