import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { DEFAULT_MODULES_BY_TYPE } from "@/components/cours-en-ligne/modules-config";
import {
  STATUTS_CPF_IMPORTABLES,
  chercherFicheExistante,
  lignesCpfDepuisTableau,
  normTexte,
  nouvelleFicheCpf,
  parcoursDepuisIntitule,
  sessionPourParcours,
  type FicheExistante,
  type LigneCpf,
  type SessionCandidate,
} from "@/lib/importExportCpf";

type Etat = "creee" | "existante" | "ignoree" | "a_verifier" | "erreur";

interface Resultat {
  ligne: LigneCpf;
  etat: Etat;
  detail: string;
}

const LIBELLES: Record<Etat, { texte: string; classe: string }> = {
  creee: { texte: "Fiche créée", classe: "bg-red-600 text-white" },
  existante: { texte: "Déjà dans le CRM", classe: "bg-muted text-foreground" },
  ignoree: { texte: "Ignoré", classe: "bg-muted text-muted-foreground" },
  a_verifier: { texte: "À vérifier", classe: "bg-amber-100 text-amber-900" },
  erreur: { texte: "Erreur", classe: "bg-destructive text-destructive-foreground" },
};

async function chargerFiches(): Promise<FicheExistante[]> {
  const toutes: FicheExistante[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("apprenants")
      .select("id,nom,prenom,email,telephone,notes,deleted_at")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    toutes.push(...((data ?? []) as FicheExistante[]));
    if (!data || data.length < 1000) return toutes;
  }
}

export function ImportExportCpfPanel({
  tableau,
  fileName,
  onRunning,
  onDone,
}: {
  tableau: string[][];
  fileName: string;
  onRunning: (v: boolean) => void;
  onDone?: () => void;
}) {
  const [resultats, setResultats] = useState<Resultat[]>([]);
  const [total, setTotal] = useState(0);
  const [enCours, setEnCours] = useState(true);
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const lance = useRef(false);

  useEffect(() => {
    if (lance.current) return;
    lance.current = true;
    (async () => {
      onRunning(true);
      const out: Resultat[] = [];
      const pousser = (r: Resultat) => {
        out.push(r);
        setResultats([...out]);
      };
      try {
        const lignes = lignesCpfDepuisTableau(tableau);
        setTotal(lignes.length);
        const fiches = await chargerFiches();
        const dates = Array.from(new Set(lignes.map((l) => l.dateDebut).filter(Boolean))) as string[];
        let sessions: SessionCandidate[] = [];
        if (dates.length) {
          const { data, error } = await supabase
            .from("sessions")
            .select("id,nom,date_debut,types_apprenant,creneaux,type_session")
            .in("date_debut", dates);
          if (error) throw error;
          sessions = (data ?? []) as SessionCandidate[];
        }
        const aujourdhui = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
        const vus = new Set<string>();

        for (const l of lignes) {
          if (vus.has(l.numeroDossier)) {
            pousser({ ligne: l, etat: "ignoree", detail: "Dossier en double dans le fichier" });
            continue;
          }
          vus.add(l.numeroDossier);
          if (!STATUTS_CPF_IMPORTABLES.includes(normTexte(l.statut))) {
            pousser({ ligne: l, etat: "ignoree", detail: `Statut CPF « ${l.statut} »` });
            continue;
          }
          const corr = chercherFicheExistante(l, fiches);
          if (corr.type === "existante") {
            pousser({
              ligne: l,
              etat: corr.corbeille ? "a_verifier" : "existante",
              detail: `${corr.fiche.prenom ?? ""} ${corr.fiche.nom ?? ""} — retrouvé par ${corr.raison}${
                corr.corbeille ? " (fiche dans la corbeille, rien créé)" : ""
              }`,
            });
            continue;
          }
          const parcours = parcoursDepuisIntitule(l.intitule);
          if (!parcours) {
            pousser({ ligne: l, etat: "a_verifier", detail: `Formation non reconnue : « ${l.intitule} » — rien créé` });
            continue;
          }
          try {
            const modules = DEFAULT_MODULES_BY_TYPE[parcours.type_apprenant] ?? [];
            const fiche = nouvelleFicheCpf(l, parcours, modules, aujourdhui);
            const { data: cree, error } = await supabase
              .from("apprenants")
              .insert(fiche as never)
              .select("id,nom,prenom,email,telephone,notes,deleted_at")
              .single();
            if (error || !cree) throw error ?? new Error("Fiche non confirmée par le serveur");
            fiches.push(cree as FicheExistante);

            let detailSession = "formation en ligne, aucune session";
            const session = sessionPourParcours(parcours, l.dateDebut, sessions);
            if (session) {
              const { data: ins, error: errIns } = await supabase
                .from("session_apprenants")
                .insert({ session_id: session.id, apprenant_id: (cree as FicheExistante).id } as never)
                .select("id")
                .single();
              detailSession = errIns || !ins
                ? `inscription à « ${session.nom} » refusée : ${errIns?.message ?? "non confirmée"}`
                : `inscrit à « ${session.nom} »`;
            } else if (parcours.creneau_horaire !== "en-ligne") {
              detailSession = "aucune session unique trouvée à cette date : à inscrire à la main";
            }
            pousser({ ligne: l, etat: "creee", detail: `${parcours.formation_choisie} · ${detailSession}` });
          } catch (e) {
            pousser({ ligne: l, etat: "erreur", detail: e instanceof Error ? e.message : String(e) });
          }
        }
      } catch (e) {
        setErreurGlobale(e instanceof Error ? e.message : String(e));
      } finally {
        setEnCours(false);
        onRunning(false);
        onDone?.();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compte = (e: Etat) => resultats.filter((r) => r.etat === e).length;

  return (
    <div className="space-y-3">
      <p className="text-sm">
        Export CPF reconnu : <strong>{fileName}</strong>. Enregistrement automatique des dossiers absents du CRM —
        aucune fiche existante modifiée, <strong>aucun e-mail ni accès envoyé</strong>, aucune date de formation saisie.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {enCours && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>
          {resultats.length}/{total} traité(s)
        </span>
        <Badge className={LIBELLES.creee.classe}>{compte("creee")} créée(s)</Badge>
        <Badge variant="secondary">{compte("existante")} déjà présente(s)</Badge>
        <Badge className={LIBELLES.a_verifier.classe}>{compte("a_verifier")} à vérifier</Badge>
        <Badge variant="outline">{compte("ignoree")} ignorée(s)</Badge>
        {compte("erreur") > 0 && <Badge variant="destructive">{compte("erreur")} erreur(s)</Badge>}
      </div>
      {erreurGlobale && (
        <p className="text-sm font-semibold text-destructive">Import interrompu : {erreurGlobale}</p>
      )}
      <div className="max-h-[50vh] overflow-auto rounded-lg border divide-y">
        {[...resultats]
          .sort((a, b) => ["creee", "a_verifier", "erreur", "existante", "ignoree"].indexOf(a.etat) - ["creee", "a_verifier", "erreur", "existante", "ignoree"].indexOf(b.etat))
          .map((r) => (
            <div key={r.ligne.numeroDossier} className="flex flex-col gap-1 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium">
                  {r.ligne.nom.toUpperCase()} {r.ligne.prenom}{" "}
                  <span className="text-xs text-muted-foreground">· dossier {r.ligne.numeroDossier}</span>
                </p>
                <p className="text-xs text-muted-foreground break-words">{r.detail}</p>
              </div>
              <Badge className={`shrink-0 ${LIBELLES[r.etat].classe}`}>{LIBELLES[r.etat].texte}</Badge>
            </div>
          ))}
      </div>
    </div>
  );
}
