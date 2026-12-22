import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { MESSAGE_SESSION_EXPIREE } from "@/lib/comptabilite/sessionRequise";

/**
 * Sans connexion active, toutes les lectures comptables reviennent vides sans erreur :
 * ce bandeau le dit clairement au-dessus de tous les onglets, pour ne jamais laisser croire que les chiffres sont à zéro.
 */
export default function BandeauConnexionExpiree() {
  const [expiree, setExpiree] = useState(false);

  useEffect(() => {
    let actif = true;
    const verifier = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (actif) setExpiree(Boolean(error) || !data?.session?.access_token);
      } catch {
        if (actif) setExpiree(true);
      }
    };
    void verifier();
    // Lecture différée hors du rappel d'authentification (pas de blocage du SDK).
    const { data } = supabase.auth.onAuthStateChange(() => { setTimeout(() => void verifier(), 0); });
    const auRetour = () => void verifier();
    window.addEventListener("focus", auRetour);
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      actif = false;
      data.subscription.unsubscribe();
      window.removeEventListener("focus", auRetour);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, []);

  if (!expiree) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive bg-destructive/10 px-4 py-3">
      <p className="font-medium text-destructive">
        {MESSAGE_SESSION_EXPIREE} Les tableaux ci-dessous peuvent apparaître vides ou à zéro tant que vous n'êtes pas reconnecté.
      </p>
      <Button variant="destructive" size="sm" onClick={() => window.location.reload()}>Se reconnecter</Button>
    </div>
  );
}
