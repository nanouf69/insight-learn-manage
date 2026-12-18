/** Accès serveur du circuit « contrat de location envoyé pour signature » (administrateur uniquement). */
import { supabase } from "@/integrations/supabase/client";

export interface ContratLocationLigne {
  id: string; reference: string | null; destinataire_email: string | null; statut: string; envoi_etat: string | null;
  envoye_le: string | null; signed_at: string | null; file_path: string; signed_pdf_path: string | null; created_at: string;
}
export interface LocationApi {
  lister(apprenantId: string): Promise<ContratLocationLigne[]>;
  televerser(path: string, pdf: Blob): Promise<void>;
  appeler(body: Record<string, unknown>): Promise<Record<string, unknown>>;
  lien(path: string): Promise<string>;
}
const BUCKET = "documents-a-signer";
// Projection élargie en string : évite les types JSON récursifs générés ; le tracé de signature n'est jamais chargé.
const COLS: string = "id,statut,envoi_etat,destinataire_email,envoye_le,signed_at,file_path,created_at,reference:identite_figee->>reference,signed_pdf_path:reponses->>signed_pdf_path";

export const locationApi: LocationApi = {
  async lister(apprenantId) {
    const { data, error } = await supabase.from("documents_a_signer").select(COLS)
      .eq("modele_code", "contrat_location").eq("apprenant_id", apprenantId).order("created_at", { ascending: false }).order("id").limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as ContratLocationLigne[];
  },
  async televerser(path, pdf) {
    const { error } = await supabase.storage.from(BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (error) throw new Error(error.message);
  },
  async appeler(body) {
    const { data, error } = await supabase.functions.invoke("contrat-location", { body });
    if (error) throw new Error(error.message);
    return (data ?? {}) as Record<string, unknown>;
  },
  async lien(path) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
    if (error || !data?.signedUrl) throw new Error(error?.message ?? "Lien indisponible");
    return data.signedUrl;
  },
};
