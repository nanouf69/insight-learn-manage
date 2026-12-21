import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KeyRound, Loader2, CheckCircle, Eye, EyeOff } from "lucide-react";
import { passwordResetErrorFrench } from "@/lib/passwordResetError";
import { useToast } from "@/hooks/use-toast";

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [resetError, setResetError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  // Lien refusé par le serveur (déjà utilisé, expiré, etc.) : erreur dans l'adresse.
  const [lienExpire] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    return (
      params.has("error") || params.has("error_code") || params.has("error_description") ||
      hash.has("error") || hash.has("error_code") || hash.has("error_description")
    );
  });
  const [delaiDepasse, setDelaiDepasse] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (lienExpire) {
      // Lien trop ancien : on ne garde pas la session ouverte par ce lien.
      supabase.auth.signOut({ scope: "local" });
      return;
    }
    // Supabase auto-signs-in the user from the recovery link hash
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setSessionReady(true);
      }
    });
    // Also check if already signed in
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setSessionReady(true);
    });
    // Aucune session au bout de 10 s : lien considéré comme refusé (jamais de chargement infini).
    const minuterie = window.setTimeout(() => setDelaiDepasse(true), 10_000);
    return () => {
      window.clearTimeout(minuterie);
      subscription.unsubscribe();
    };
  }, []);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError("");
    if (password.length < 6) {
      setResetError("Ce mot de passe est trop court : il doit contenir au moins 6 caractères.");
      return;
    }
    if (password !== confirmPassword) {
      setResetError("Les mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSuccess(true);
      toast({ title: "✅ Mot de passe modifié", description: "Vous pouvez maintenant vous connecter" });
      // Sign out so user logs in fresh
      await supabase.auth.signOut({ scope: "local" });
    } catch (error: unknown) {
      setResetError(passwordResetErrorFrench(error));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-3 p-3 rounded-full bg-green-100 w-fit">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <CardTitle className="text-2xl">Mot de passe modifié !</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
            <Button className="w-full" onClick={() => navigate("/cours")}>
              Retour à la connexion
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (lienExpire || (delaiDepasse && !sessionReady)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <CardTitle className="text-2xl">Lien expiré ou déjà utilisé</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">Ce lien n'est plus valable. Si vous avez reçu plusieurs e-mails, seul le bouton du dernier e-mail reçu fonctionne. Sinon, allez sur la page de connexion et cliquez sur « Mot de passe oublié » pour en recevoir un nouveau.</p>
            <Button className="w-full" onClick={() => navigate("/cours")}>
              Aller à la page de connexion
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!sessionReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md text-center">
          <CardContent className="py-8">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-primary" />
            <p className="text-muted-foreground">Vérification du lien en cours...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 p-3 rounded-full bg-primary/10 w-fit">
            <KeyRound className="w-8 h-8 text-primary" />
          </div>
          <CardTitle className="text-2xl">Nouveau mot de passe</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">Choisissez votre nouveau mot de passe</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleReset} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-pw">Nouveau mot de passe</Label>
              <div className="relative">
                <Input id="new-pw" type={showPassword ? "text" : "password"} className="pr-12" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Min. 6 caractères" aria-invalid={!!resetError} aria-describedby={resetError ? "reset-error" : undefined} />
                <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0" aria-label={showPassword ? "Masquer le nouveau mot de passe" : "Afficher le nouveau mot de passe"} title={showPassword ? "Masquer le nouveau mot de passe" : "Afficher le nouveau mot de passe"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-pw">Confirmer le mot de passe</Label>
              <div className="relative">
                <Input id="confirm-pw" type={showConfirmation ? "text" : "password"} className="pr-12" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0" aria-label={showConfirmation ? "Masquer la confirmation du mot de passe" : "Afficher la confirmation du mot de passe"} title={showConfirmation ? "Masquer la confirmation du mot de passe" : "Afficher la confirmation du mot de passe"} aria-pressed={showConfirmation} onClick={() => setShowConfirmation(!showConfirmation)}>
                  {showConfirmation ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            {resetError && <p id="reset-error" role="alert" className="text-sm text-destructive">{resetError}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
              Enregistrer
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
