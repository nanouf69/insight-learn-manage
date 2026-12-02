import { supabase } from "@/integrations/supabase/client";
import { signatureDocumentValide, MESSAGE_SIGNATURE_OBLIGATOIRE } from '@/lib/signatureDocumentObligatoire';
import { toast } from 'sonner';

interface SavePublicFormParams {
  apprenantId: string;
  typeDocument: string;
  titre: string;
  donnees: Record<string, any>;
  financeur?: Record<string, any>;
  mode?: "creation" | "modification";
}

export async function savePublicFormDocument({
  apprenantId,
  typeDocument,
  titre,
  donnees,
  financeur,
  mode,
}: SavePublicFormParams): Promise<boolean> {
  if (!await signatureDocumentValide(typeDocument, donnees, !donnees._status || donnees._status === 'completed')) { toast.error(MESSAGE_SIGNATURE_OBLIGATOIRE); return false; }
  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!baseUrl || !apikey) {
    console.error("Missing backend configuration for save-public-form");
    return false;
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();

    const headers: Record<string, string> = {
      apikey,
      "Content-Type": "application/json",
    };

    const accessToken = sessionData?.session?.access_token;
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const response = await fetch(`${baseUrl}/functions/v1/save-public-form`, {
      method: "POST",
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        apprenantId,
        typeDocument,
        titre,
        donnees,
        financeur,
        mode,
      }),
    }).finally(() => clearTimeout(timer));

    if (!response.ok) {
      await response.text();
      console.error("save-public-form failed:", { status: response.status });
      return false;
    }

    const receipt = await response.json().catch(() => null);
    return receipt?.success === true;
  } catch (error) {
    console.error("save-public-form exception:", error);
    return false;
  }
}
