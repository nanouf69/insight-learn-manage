import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Camera, CheckCircle2, FileUp, Loader2, RefreshCw, Smartphone, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CarteCapture, CLE_CAPTURES } from "@/components/comptabilite/capture/CarteCapture";
import {
  COMPTES_BANCAIRES, enregistrerCapture, lireCapture, listerCaptures, refusFichier, relancerRapprochements,
} from "@/lib/comptabilite/captureJustificatifs";

type Envoi = {
  cle: string; fichier: File; nom: string;
  etape: "enregistrement" | "lecture" | "termine" | "erreur";
  message?: string; captureId?: string;
};

const TOUS = "__tous__";

/** Rend l'écran installable sur le téléphone, sans rien changer pour les autres pages (espace élèves compris). */
function useInstallationJustificatifs() {
  useEffect(() => {
    const ajouts: HTMLElement[] = [];
    const ajouter = (balise: "link" | "meta", attributs: Record<string, string>) => {
      const e = document.createElement(balise);
      Object.entries(attributs).forEach(([k, v]) => e.setAttribute(k, v));
      document.head.appendChild(e);
      ajouts.push(e);
    };
    ajouter("link", { rel: "manifest", href: "/justificatifs.webmanifest" });
    ajouter("link", { rel: "apple-touch-icon", href: "/icones/justificatifs-180.png" });
    ajouter("meta", { name: "theme-color", content: "#0f2a4a" });
    ajouter("meta", { name: "apple-mobile-web-app-capable", content: "yes" });
    ajouter("meta", { name: "mobile-web-app-capable", content: "yes" });
    ajouter("meta", { name: "apple-mobile-web-app-title", content: "Justificatifs" });
    const titre = document.title;
    document.title = "Justificatifs — FTRANSPORT";
    return () => { ajouts.forEach((e) => e.remove()); document.title = titre; };
  }, []);
}

export default function CaptureJustificatifs() {
  useInstallationJustificatifs();
  const client = useQueryClient();
  const photo = useRef<HTMLInputElement>(null);
  const importFichier = useRef<HTMLInputElement>(null);
  const [envois, setEnvois] = useState<Envoi[]>([]);
  const [compte, setCompte] = useState(TOUS);
  const [recherche, setRecherche] = useState(false);

  const captures = useQuery({
    queryKey: CLE_CAPTURES,
    queryFn: listerCaptures,
    // Tant qu'une lecture est en cours côté serveur, l'état est relu régulièrement.
    refetchInterval: (q) => (q.state.data?.some((c) => c.analyse_statut === "en_cours") ? 5000 : false),
  });
  const rafraichir = () => client.invalidateQueries({ queryKey: CLE_CAPTURES });
  const maj = (cle: string, changement: Partial<Envoi>) => setEnvois((liste) => liste.map((e) => (e.cle === cle ? { ...e, ...changement } : e)));

  // Un envoi : enregistrement durable d'abord, lecture ensuite. Un échec de lecture ne perd jamais le ticket.
  const traiter = async (envoi: Envoi) => {
    let captureId = envoi.captureId;
    try {
      if (!captureId) {
        maj(envoi.cle, { etape: "enregistrement", message: undefined });
        const r = await enregistrerCapture(envoi.fichier, envoi.cle, compte === TOUS ? null : compte);
        captureId = r.captureId;
        maj(envoi.cle, { captureId });
        rafraichir();
        if (r.doublon) {
          maj(envoi.cle, { etape: "termine", message: "Ce justificatif était déjà enregistré : aucun doublon créé." });
          return;
        }
      }
      maj(envoi.cle, { etape: "lecture" });
      const lecture = await lireCapture(captureId);
      maj(envoi.cle, {
        etape: "termine",
        message: lecture.lecture === "echouee" ? `Enregistré. ${lecture.message ?? "Lecture échouée."}`
          : lecture.lecture === "non_lancee" ? "Enregistré. Lecture déjà faite ou en cours."
          : lecture.rapprochement?.resultat === "associe" ? "Enregistré, lu et associé à sa transaction."
          : lecture.rapprochement?.resultat === "manuel" ? "Enregistré et lu. Transaction à valider."
          : "Enregistré et lu. En attente de la transaction bancaire.",
      });
    } catch (e) {
      maj(envoi.cle, {
        etape: captureId ? "termine" : "erreur",
        message: captureId ? `Enregistré. ${e instanceof Error ? e.message : ""}` : e instanceof Error ? e.message : "Envoi impossible.",
      });
    } finally {
      rafraichir();
    }
  };

  const recevoir = (fichiers: FileList | null) => {
    const nouveaux: Envoi[] = [];
    Array.from(fichiers ?? []).forEach((fichier) => {
      const refus = refusFichier(fichier);
      if (refus) { toast.error(`${fichier.name} : ${refus}`); return; }
      nouveaux.push({ cle: crypto.randomUUID(), fichier, nom: fichier.name || "Photo", etape: "enregistrement" });
    });
    if (!nouveaux.length) return;
    setEnvois((liste) => [...nouveaux, ...liste].slice(0, 30));
    nouveaux.forEach((e) => void traiter(e));
  };

  const rechercher = async (silencieux = false) => {
    setRecherche(true);
    try {
      const r = await relancerRapprochements();
      if (r.associes > 0) toast.success(`${r.associes} justificatif${r.associes > 1 ? "s" : ""} associé${r.associes > 1 ? "s" : ""} à une transaction.`);
      else if (!silencieux) toast.info("Aucune nouvelle correspondance sûre.");
      rafraichir();
    } catch (e) {
      if (!silencieux) toast.error(e instanceof Error ? e.message : "Recherche impossible.");
    } finally {
      setRecherche(false);
    }
  };
  // À l'ouverture : les tickets en attente sont recherchés dans les transactions arrivées depuis.
  useEffect(() => { void rechercher(true); /* une seule fois */ }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const enCours = envois.filter((e) => e.etape === "enregistrement" || e.etape === "lecture").length;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur px-4 py-3 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold leading-tight">Justificatifs</h1>
          <p className="text-xs text-muted-foreground">Rapprochement bancaire</p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/?section=comptabilite"><ArrowLeft className="h-4 w-4 mr-1" /> Comptabilité</Link>
        </Button>
      </header>

      <main className="mx-auto max-w-xl p-4 space-y-4 pb-24">
        <input ref={photo} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Prendre une photo"
          onChange={(e) => { recevoir(e.target.files); e.target.value = ""; }} />
        <input ref={importFichier} type="file" accept="image/*,application/pdf" multiple className="hidden" aria-label="Importer une photo ou un PDF"
          onChange={(e) => { recevoir(e.target.files); e.target.value = ""; }} />

        <div className="grid grid-cols-1 gap-3">
          <Button size="lg" className="h-20 text-lg" onClick={() => photo.current?.click()}>
            <Camera className="h-6 w-6 mr-2" /> Prendre une photo
          </Button>
          <Button size="lg" variant="outline" className="h-14" onClick={() => importFichier.current?.click()}>
            <FileUp className="h-5 w-5 mr-2" /> Importer une photo ou un PDF
          </Button>
        </div>

        <div className="space-y-1">
          <Label>Compte bancaire utilisé (facultatif)</Label>
          <Select value={compte} onValueChange={setCompte}>
            <SelectTrigger aria-label="Compte bancaire utilisé"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TOUS}>Tous les comptes</SelectItem>
              {COMPTES_BANCAIRES.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {envois.length > 0 && (
          <section aria-label="Envois de cette séance" className="space-y-2">
            <h2 className="text-sm font-semibold">
              Cette séance {enCours > 0 ? `— ${enCours} en cours, vous pouvez continuer à photographier` : ""}
            </h2>
            {envois.map((e) => (
              <div key={e.cle} className="flex items-start gap-2 rounded-md border p-2 text-sm" data-testid="envoi">
                {e.etape === "termine" ? <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                  : e.etape === "erreur" ? <TriangleAlert className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
                  : <Loader2 className="h-4 w-4 mt-0.5 shrink-0 animate-spin" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.nom}</p>
                  <p className="text-muted-foreground">
                    {e.etape === "enregistrement" ? "Enregistrement…" : e.etape === "lecture" ? "Enregistré. Lecture en cours…"
                      : e.etape === "erreur" ? `Non enregistré : ${e.message}` : e.message}
                  </p>
                </div>
                {e.etape === "erreur" && <Button size="sm" variant="outline" onClick={() => void traiter(e)}>Réessayer</Button>}
              </div>
            ))}
          </section>
        )}

        <section aria-label="Justificatifs enregistrés" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Justificatifs enregistrés</h2>
            <Button variant="outline" size="sm" onClick={() => void rechercher()} disabled={recherche}>
              <RefreshCw className={`h-4 w-4 mr-1 ${recherche ? "animate-spin" : ""}`} /> Rechercher les transactions
            </Button>
          </div>
          {captures.isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
          {captures.isError && (
            <Card><CardContent className="p-4 text-sm text-destructive">
              La liste n'a pas pu être lue : {captures.error instanceof Error ? captures.error.message : "erreur"}.
              Les justificatifs déjà envoyés ne sont pas perdus.
              <Button variant="outline" size="sm" className="ml-2" onClick={() => captures.refetch()}>Réessayer</Button>
            </CardContent></Card>
          )}
          {captures.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucun justificatif pour l'instant. Prenez une première photo.</p>}
          {captures.data?.map((c) => <CarteCapture key={c.id} capture={c} />)}
        </section>

        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium flex items-center gap-2"><Smartphone className="h-4 w-4" /> Installer sur le téléphone</summary>
          <div className="mt-2 space-y-2 text-muted-foreground">
            <p><strong className="text-foreground">iPhone (Safari)</strong> : bouton Partager, puis « Sur l'écran d'accueil ».</p>
            <p><strong className="text-foreground">Android (Chrome)</strong> : menu ⋮, puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».</p>
            <p>L'icône ouvre directement cet écran. Une connexion Internet est nécessaire.</p>
          </div>
        </details>
      </main>
    </div>
  );
}
