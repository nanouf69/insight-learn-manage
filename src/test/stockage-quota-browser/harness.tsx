/**
 * Banc d'essai (test uniquement, compte fictif) : la vraie file de réponses, le
 * vrai compactage, la vraie surveillance et la vraie alerte, dans un vrai
 * navigateur. Playwright simule tout le serveur ; rien n'est écrit en base.
 */
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import "@/index.css";
import {
  enqueueAnswerSave, installAnswerPersistence, setAnswerSaveAuthToken, setAnswerSaveOwnership,
  subscribeAnswerSaveState, onAnswerStorageSaturation,
} from "@/lib/answerPersistence";
import { installerCompactageReponses, lancerCompactageReponses } from "@/lib/compactageReponsesPlanification";
import { installerSurveillanceQuota, surveillerStockageMaintenant } from "@/lib/surveillanceQuotaInstallation";
import { AlerteStockageNavigateur } from "@/components/cours-en-ligne/AlerteStockageNavigateur";

const params = new URLSearchParams(location.search);
const ELEVE = params.get("eleve") ?? "aaaaaaaa-0000-4000-8000-000000000001";
const COMPTE = params.get("compte") ?? "bbbbbbbb-0000-4000-8000-000000000001";
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const JETON = `${b64({ alg: "HS256" })}.${b64({ sub: COMPTE, exp: Math.floor(Date.now() / 1000) + 3600 })}.fictif`;

installAnswerPersistence();
setAnswerSaveAuthToken(JETON, COMPTE);
setAnswerSaveOwnership({ apprenantId: ELEVE });
installerCompactageReponses();
installerSurveillanceQuota();

const api = {
  repondre: (exercice: string, question: string, valeur: unknown) => enqueueAnswerSave({
    apprenant_id: ELEVE, user_id: COMPTE, module_id: 7, exercice_id: exercice, exercice_type: "quiz",
    reponses: { [question]: valeur }, events: [{ question_id: question, valeur, tentative: 1 }],
  }),
  compacter: () => lancerCompactageReponses(true),
  surveiller: () => surveillerStockageMaintenant(),
};
(window as unknown as { banc: typeof api }).banc = api;

function Banc() {
  const [etat, setEtat] = useState("idle");
  const [attente, setAttente] = useState(0);
  const [sature, setSature] = useState(false);
  useEffect(() => subscribeAnswerSaveState((s, p) => { setEtat(s); setAttente(p); }), []);
  useEffect(() => onAnswerStorageSaturation((s) => setSature(s)), []);
  return (
    <main className="p-4 text-sm">
      <h1 className="text-lg font-semibold">Banc stockage (fictif)</h1>
      <p data-testid="etat">{etat}</p>
      <p data-testid="attente">{attente}</p>
      <p data-testid="sature">{sature ? "oui" : "non"}</p>
      <AlerteStockageNavigateur />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Banc />);
