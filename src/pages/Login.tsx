import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Loader2, ArrowLeft, KeyRound } from 'lucide-react';
import { estErreurStockagePlein } from "@/lib/diagnosticStockageLocal";
import { reessayerConnexionStockagePlein } from "@/lib/recuperationConnexionStockagePlein";
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import logoFtransport from '@/assets/logo-ftransport.png';

const withTimeout = async <T,>(operation: PromiseLike<T> | T, ms: number, message: string): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), ms);
  });

  try {
    return await Promise.race<T>([Promise.resolve(operation), timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

const getErrorMessage = (error: unknown, fallback: string) => {
  return error instanceof Error ? error.message : fallback;
};

// Saisie gardée en mémoire (jamais stockée) : un échec de connexion ne vide pas les champs.
const saisieMemoire = { email: '', password: '' };

export default function Login() {
  const [email, setEmailState] = useState(saisieMemoire.email);
  const [password, setPasswordState] = useState(saisieMemoire.password);
  const setEmail = (v: string) => { saisieMemoire.email = v; setEmailState(v); };
  const setPassword = (v: string) => { saisieMemoire.password = v; setPasswordState(v); };
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [forgotEmail, setForgotEmail] = useState('');
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  // Revenir sur la page demandée initialement (section, onglet, session…), sinon l'accueil.
  const redirectAfterLogin = useCallback(() => {
    const from = (location.state as { from?: string } | null)?.from;
    const cible =
      from && from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/login')
        ? from
        : '/';
    navigate(cible, { replace: true });
  }, [navigate, location.state]);

  useEffect(() => {
    let isActive = true;

    const redirectFromSession = (hasSession: boolean) => {
      if (!isActive || !hasSession) return;
      redirectAfterLogin();
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      redirectFromSession(!!session?.user?.id);
    });

    withTimeout(
      supabase.auth.getSession(),
      8000,
      'Session temporairement indisponible',
    ).then(async ({ data: { session } }) => {
      redirectFromSession(!!session?.user?.id);
    }).catch(() => {
      // On laisse l'utilisateur se connecter manuellement si la session tarde à répondre
    });

    return () => {
      isActive = false;
      subscription.unsubscribe();
    };
  }, [redirectAfterLogin]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data, error } = await withTimeout(
        supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        }),
        15000,
        'La connexion prend trop de temps. Vérifiez internet puis réessayez.',
      );
      if (error) throw error;

      const userId = data.user?.id;
      if (!userId) throw new Error('Session utilisateur introuvable');
      saisieMemoire.password = '';

      redirectAfterLogin();
    } catch (error: unknown) {
      const { data: { session } } = await withTimeout(
        supabase.auth.getSession(),
        3000,
        'Session temporairement indisponible',
      ).catch(() => ({ data: { session: null } }));

      if (session?.user?.id) {
        redirectAfterLogin();
        return;
      }

      // Navigateur plein : la connexion a pu être acceptée sans pouvoir être
      // enregistrée. Seules les copies locales de réponses de CE compte prouvées
      // une à une par le serveur sont retirées, puis un seul nouvel essai.
      const stockagePlein = estErreurStockagePlein(error);
      if (stockagePlein) {
        try {
          const reessai = await reessayerConnexionStockagePlein({
            email: email.trim(),
            password,
            connecter: async () => {
              const { data: second, error: secondeErreur } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
              if (secondeErreur) throw secondeErreur;
              if (!second.user?.id) throw new Error('Session utilisateur introuvable');
            },
          });
          if (reessai.connecte) {
            saisieMemoire.password = '';
            redirectAfterLogin();
            return;
          }
        } catch { /* message ci-dessous */ }
      }

      setLoading(false);
      toast({
        title: stockagePlein ? 'Connexion impossible sur ce navigateur' : 'Erreur de connexion',
        description: stockagePlein
          ? "Vos identifiants sont corrects, mais ce navigateur n'a plus de place pour enregistrer la connexion. Ouvrez une fenêtre de navigation privée ou un autre navigateur, puis reconnectez-vous. N'effacez pas les données de ce navigateur."
          : getErrorMessage(error, 'Email ou mot de passe incorrect'),
        variant: 'destructive',
        duration: stockagePlein ? 60000 : undefined,
      });
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast({ title: "📧 Email envoyé", description: "Vérifiez votre boîte mail pour réinitialiser votre mot de passe" });
      setMode('login');
    } catch (error: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(error, "Impossible d'envoyer l'email"), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'forgot') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center space-y-4">
            <div className="flex justify-center">
              <img src={logoFtransport} alt="FTransport" className="h-16 object-contain" />
            </div>
            <div className="mx-auto p-3 rounded-full bg-primary/10 w-fit">
              <KeyRound className="w-8 h-8 text-primary" />
            </div>
            <CardTitle className="text-2xl font-bold">Mot de passe oublié</CardTitle>
            <CardDescription>
              Entrez votre email, vous recevrez un lien pour réinitialiser votre mot de passe
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="forgot-email">Email</Label>
                <Input id="forgot-email" type="email" placeholder="votre@email.com" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                Envoyer le lien
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => setMode('login')}>
                <ArrowLeft className="w-4 h-4 mr-2" /> Retour à la connexion
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <img src={logoFtransport} alt="FTransport" className="h-16 object-contain" />
          </div>
          <CardTitle className="text-2xl font-bold">Connexion</CardTitle>
          <CardDescription>Connectez-vous pour accéder à la plateforme de gestion</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAuth} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="votre@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Mot de passe</Label>
              <div className="relative">
                <Input id="password" type={showPassword ? 'text' : 'password'} placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete="current-password" className="pr-10" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Chargement...' : 'Se connecter'}
            </Button>
            <button type="button" className="w-full text-sm text-primary hover:underline transition-colors font-medium" onClick={() => setMode('forgot')}>
              Mot de passe oublié ?
            </button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

