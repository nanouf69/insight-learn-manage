export interface ReponseEnregistrementDevisPersonnel {
  success?: boolean;
  apprenantId?: string | null;
  devisId?: string | null;
  fichierUrl?: string | null;
  pdfSigneBase64?: string | null;
  error?: string;
}

/**
 * Une génération de PDF n'est une inscription enregistrée que si le serveur
 * confirme séparément la fiche, le devis et son fichier.
 */
export async function enregistrerDevisPersonnel(
  baseUrl: string,
  apikey: string,
  payload: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<ReponseEnregistrementDevisPersonnel> {
  const response = await fetchImpl(`${baseUrl}/functions/v1/submit-devis-personnel`, {
    method: "POST",
    headers: { apikey, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  let result: ReponseEnregistrementDevisPersonnel = {};
  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Réponse d'enregistrement illisible (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    throw new Error(result.error || `Enregistrement refusé (HTTP ${response.status}).`);
  }
  if (result.success !== true || !result.apprenantId || !result.devisId || !result.fichierUrl) {
    throw new Error("Le serveur n'a pas confirmé la fiche apprenant, le devis et son PDF.");
  }
  return result;
}
