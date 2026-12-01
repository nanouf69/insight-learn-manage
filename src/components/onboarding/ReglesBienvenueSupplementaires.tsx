import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  cocherRegle, figerRegles, lireEtatApprenant, lireVersionCourante, reglesActives, toutesReglesCochees,
  type ReglesConfirmees, type VersionRegles,
} from "@/lib/bienvenueRegles";

export interface EtatReglesBienvenue {
  /** true seulement si la version affichée est la version courante et toutes ses règles actives sont cochées. */
  pret: boolean;
  /** Message expliquant pourquoi l'envoi est bloqué. */
  blocage: string | null;
  figer: () => ReglesConfirmees | undefined;
  /** Relit le serveur juste avant l'envoi ; renvoie false si la liste a changé ou si la lecture échoue. */
  verifierAvantEnvoi: () => Promise<boolean>;
}

const cleLocale = (apprenantId: string, versionId: string) => `onboarding_regles_${apprenantId}_${versionId}`;

export function ReglesBienvenueSupplementaires({ onChange }: { onChange: (e: EtatReglesBienvenue) => void }) {
  const apprenantId = localStorage.getItem("onboarding_apprenant_id") || "";
  const token = localStorage.getItem("onboarding_session_token") || "";
  const [version, setVersion] = useState<VersionRegles | null>(null);
  const [coches, setCoches] = useState<Record<string, boolean>>({});
  const [lecture, setLecture] = useState<"chargement" | "ok" | "erreur">("chargement");
  const [nouvelle, setNouvelle] = useState<VersionRegles | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreurCase, setErreurCase] = useState<string | null>(null);
  const versionRef = useRef<VersionRegles | null>(null);
  versionRef.current = version;

  const appliquer = useCallback((v: VersionRegles | null, c: Record<string, boolean>) => {
    setVersion(v); setCoches(c); setNouvelle(null); setLecture("ok");
  }, []);

  const charger = useCallback(async () => {
    try {
      const publique = await lireVersionCourante();
      if (!publique || reglesActives(publique).length === 0) { appliquer(publique, {}); return; }
      if (token && apprenantId) {
        const etat = await lireEtatApprenant(apprenantId, token);
        appliquer(etat.version, etat.coches);
      } else {
        const v = publique;
        let c: Record<string, boolean> = {};
        if (v && apprenantId) { try { c = JSON.parse(localStorage.getItem(cleLocale(apprenantId, v.id)) || "{}"); } catch { c = {}; } }
        appliquer(v, c);
      }
    } catch { setLecture("erreur"); }
  }, [apprenantId, token, appliquer]);

  // Vérifie s'il existe une version plus récente que celle affichée.
  const detecter = useCallback(async () => {
    try {
      const v = await lireVersionCourante();
      const affichee = versionRef.current;
      if ((v?.id ?? null) !== (affichee?.id ?? null)) {
        if (!affichee) { void charger(); return; }
        setNouvelle(v);
      }
    } catch { /* lecture ponctuelle : l'envoi revérifie de toute façon */ }
  }, [charger]);

  useEffect(() => { void charger(); }, [charger]);

  useEffect(() => {
    const channel = supabase
      .channel(`bienvenue-regles-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "bienvenue_regles_versions" }, () => { void detecter(); })
      .subscribe((status) => { if (status === "SUBSCRIBED") void detecter(); });
    const onFocus = () => { if (document.visibilityState === "visible") void detecter(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [detecter]);

  const basculer = async (regleId: string, valeur: boolean) => {
    if (!version || enCours) return;
    setErreurCase(null);
    if (token && apprenantId) {
      setEnCours(regleId);
      try {
        const etat = await cocherRegle(apprenantId, token, version.id, regleId, valeur);
        if (etat.version?.id !== version.id) { setNouvelle(etat.version); }
        else setCoches(etat.coches);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Enregistrement impossible";
        setErreurCase(msg);
        void detecter();
      } finally { setEnCours(null); }
    } else {
      const c = { ...coches, [regleId]: valeur };
      setCoches(c);
      if (apprenantId) localStorage.setItem(cleLocale(apprenantId, version.id), JSON.stringify(c));
    }
  };

  const actives = reglesActives(version);
  const pret = lecture === "ok" && !nouvelle && toutesReglesCochees(version, coches);
  const blocage = lecture === "erreur" ? "Les règles du dossier n’ont pas pu être chargées. Réessayez."
    : lecture === "chargement" ? "Chargement des règles en cours."
    : nouvelle ? "Les règles ont été modifiées : veuillez lire et confirmer les nouvelles règles."
    : !pret ? "Veuillez cocher toutes les règles obligatoires." : null;

  useEffect(() => {
    onChange({
      pret, blocage,
      figer: () => figerRegles(version, coches),
      verifierAvantEnvoi: async () => {
        try {
          const v = await lireVersionCourante();
          if ((v?.id ?? null) !== (version?.id ?? null)) { setNouvelle(v); return false; }
          if (token && apprenantId && version && reglesActives(version).length > 0) {
            const etat = await lireEtatApprenant(apprenantId, token);
            if (etat.version?.id !== version.id || !toutesReglesCochees(version, etat.coches)) { setCoches(etat.coches); return false; }
          }
          return true;
        } catch { return false; }
      },
    });
  }, [pret, blocage, version, coches, token, apprenantId, onChange]);

  if (lecture === "ok" && actives.length === 0 && !nouvelle) return null;

  return (
    <div className="space-y-4" data-testid="regles-bienvenue">
      <h3 className="text-lg font-semibold text-gray-900">Règles à accepter</h3>
      {lecture === "chargement" && <p className="text-sm text-gray-600 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Chargement des règles…</p>}
      {lecture === "erreur" && (
        <div className="rounded-xl border-2 border-red-400 bg-red-50 p-4 text-red-800 text-sm flex items-center justify-between gap-3">
          <span>Les règles n’ont pas pu être chargées. L’envoi reste bloqué.</span>
          <button type="button" onClick={() => { setLecture("chargement"); void charger(); }} className="inline-flex items-center gap-1 underline font-medium"><RefreshCw className="w-4 h-4" /> Réessayer</button>
        </div>
      )}
      {nouvelle && (
        <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-amber-900 flex flex-col gap-3" role="alert">
          <div className="flex items-start gap-2"><AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p className="font-semibold">Les règles du dossier de bienvenue viennent d’être modifiées par le centre. Vous devez lire et confirmer la nouvelle liste avant d’envoyer votre dossier.</p></div>
          <button type="button" onClick={() => { setLecture("chargement"); void charger(); }} className="self-start bg-amber-600 hover:bg-amber-700 text-white font-medium px-4 py-2 rounded-lg">Afficher les nouvelles règles</button>
        </div>
      )}
      {lecture === "ok" && actives.map((r) => (
        <div key={r.id} className={`rounded-xl p-5 border-2 ${coches[r.id] ? "border-green-400 bg-green-50" : "border-red-300 bg-red-50"} ${nouvelle ? "opacity-60" : ""}`}>
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={coches[r.id] === true} disabled={!!nouvelle || enCours !== null}
              onChange={(e) => void basculer(r.id, e.target.checked)}
              className="mt-1 w-6 h-6 accent-red-600 cursor-pointer flex-shrink-0" />
            <span className="text-gray-900 font-medium text-base leading-snug whitespace-pre-line">{r.texte} <span className="text-red-600">*</span></span>
            {enCours === r.id && <Loader2 className="w-4 h-4 animate-spin flex-shrink-0 mt-1" />}
          </label>
        </div>
      ))}
      {erreurCase && <p className="text-sm text-red-700 font-medium">{erreurCase}</p>}
      {lecture === "ok" && !token && actives.length > 0 && (
        <p className="text-xs text-gray-500">Vos cases sont conservées sur cet appareil jusqu’à l’envoi du dossier.</p>
      )}
    </div>
  );
}
