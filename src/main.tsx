import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { installErrorMonitoring } from "@/lib/monitoring/errorLogger";
import { installAnswerPersistence, setAnswerSaveAuthToken } from "@/lib/answerPersistence";
import { preparerPlaceConnexion } from "@/lib/reserveConnexion";
import { installerSurveillanceQuota } from "@/lib/surveillanceQuotaInstallation";
import { installerCompactageReponses } from "@/lib/compactageReponsesPlanification";
import { initQuizResultPersistence } from "@/lib/quizResultPersistence";
import { supabase } from "@/integrations/supabase/client";
import { installDomPatch } from "@/lib/domPatch";
import { installModulePagesPersistence } from "@/lib/modulePagesPersistence";
import { installChunkVersionGuard } from "@/lib/chunkVersionGuard";
import { installDeployedVersionWatch } from "@/lib/deployedVersionWatch";
import { CanonicalOriginNotice } from "@/components/CanonicalOriginNotice";

// Avant toute connexion : place garantie pour enregistrer une session (réserve sans donnée).
preparerPlaceConnexion();
installErrorMonitoring();
// Ancien onglet après mise en ligne : notification + rechargement manuel sûr.
installChunkVersionGuard();
// Onglet resté ouvert après une mise en ligne : même notification, élèves compris.
installDeployedVersionWatch();

// Persistance fiable des réponses apprenants (file durable + renvoi automatique).
installAnswerPersistence();
// Copies locales déjà prouvées sur le serveur : retirées une à une, jamais de vidage global.
installerCompactageReponses();
// Mesure du stockage, alerte avant saturation, réserve de connexion entretenue.
installerSurveillanceQuota();
installModulePagesPersistence();
// Persistance fiable des notes de matière (renvoi automatique jusqu'à confirmation).
initQuizResultPersistence();
supabase.auth.getSession().then(({ data }) =>
  setAnswerSaveAuthToken(data.session?.access_token ?? null, data.session?.user?.id ?? null),
);
supabase.auth.onAuthStateChange((_e, session) =>
  setAnswerSaveAuthToken(session?.access_token ?? null, session?.user?.id ?? null),
);

// Protection contre les modifications du DOM hors React (traduction, extensions).
installDomPatch();

const root = document.getElementById("root");
if (root) createRoot(root).render(
  <React.StrictMode>
    <CanonicalOriginNotice />
    <App />
  </React.StrictMode>
);