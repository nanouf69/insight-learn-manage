import { useState } from "react";
import { CheckCircle2, Circle, FileSignature, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import CompetencesChecklist from "./CompetencesChecklist";
import AnalyseBesoinForm from "./AnalyseBesoinForm";
import ProjetProfessionnelForm from "./ProjetProfessionnelForm";
import CGVReglementForm from "./CGVReglementForm";
import MonDossierFormation from "./MonDossierFormation";
import { getCompetencesForFormation } from "./competences-checklist-data";
import { LIBELLES_PREREQUIS, signatureSeulePossible, signerDocumentPrerequis, type EtatPrerequis, type TypePrerequis } from "@/lib/prerequisAdministratifs";
import { SignaturePad } from "@/components/onboarding/SignaturePad";
import { toast } from "sonner";

interface Props {
  etat: EtatPrerequis | undefined;
  erreur: boolean;
  chargement: boolean;
  onRafraichir: () => void;
  apprenantId: string;
  apprenantType: string | null;
  apprenantInfo: any;
  /** Retour aux cours : toujours possible, les documents ne bloquent jamais l'accès. */
  onFermer: () => void;
}

/** Écran des documents à compléter : signalement seul, les cours restent toujours accessibles (bouton de retour permanent). */
export default function PrerequisAdministratifs({ etat, erreur, chargement, onRafraichir, apprenantId, apprenantType, apprenantInfo, onFermer }: Props) {
  const [ouvert, setOuvert] = useState<TypePrerequis | null>(null);
  const [aSigner, setASigner] = useState<TypePrerequis | null>(null);
  const [signature, setSignature] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const signer = async () => {
    if (!aSigner || !signature) { toast.error("Dessinez votre signature avant de valider."); return; }
    setEnvoi(true);
    try { await signerDocumentPrerequis(aSigner, signature); toast.success("Signature enregistrée."); setASigner(null); setSignature(""); onRafraichir(); }
    catch (e) { toast.error((e as Error).message); }
    finally { setEnvoi(false); }
  };
  const fin = () => { setOuvert(null); onRafraichir(); };
  const i = apprenantInfo || {};
  const formulaire = (t: TypePrerequis) => {
    if (t === "test-competences") return <CompetencesChecklist data={getCompetencesForFormation(apprenantType)} apprenantId={apprenantId} completed={false} onComplete={fin} />;
    if (t === "analyse-besoin") return <AnalyseBesoinForm apprenantNom={i.nom} apprenantPrenom={i.prenom} apprenantEmail={i.email} apprenantTelephone={i.telephone} apprenantAdresse={i.adresse} apprenantCodePostal={i.code_postal} apprenantVille={i.ville} apprenantType={apprenantType || ""} apprenantId={apprenantId} completed={false} onComplete={fin} />;
    if (t === "projet-professionnel") return <ProjetProfessionnelForm apprenantNom={i.nom} apprenantPrenom={i.prenom} apprenantEmail={i.email} apprenantTelephone={i.telephone} apprenantAdresse={i.adresse} apprenantDateNaissance={i.date_naissance || ""} apprenantType={apprenantType || ""} apprenantId={apprenantId} isAdmin={false} completed={false} onComplete={fin} />;
    if (t === "cgv-ri-acceptation") return <CGVReglementForm apprenantId={apprenantId} apprenantNom={i.nom} apprenantPrenom={i.prenom} apprenantAdresse={i.adresse} apprenantType={apprenantType} completed={false} onComplete={fin} />;
    return <MonDossierFormation apprenantId={apprenantId} onOpenIntro={() => undefined} />;
  };
  if (ouvert) {
    return (
      <div className="mx-auto w-full max-w-4xl p-4">
        <Button variant="ghost" className="mb-4" onClick={() => { setOuvert(null); onRafraichir(); }}>← Retour aux documents à compléter</Button>
        <h2 className="mb-4 text-xl font-bold">{LIBELLES_PREREQUIS[ouvert]}</h2>
        {formulaire(ouvert)}
      </div>
    );
  }
  return (
    <div className="mx-auto w-full max-w-3xl p-4" data-testid="prerequis-administratifs">
      <Button variant="ghost" className="mb-4" onClick={onFermer}>← Retour à mes cours</Button>
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex items-start gap-3">
            <FileSignature className="mt-1 h-6 w-6 shrink-0 text-primary" />
            <div>
              <h1 className="text-xl font-bold">Documents à compléter et à signer</h1>
              <p className="text-sm text-muted-foreground">Merci de compléter et signer les documents ci-dessous. Ils ne bloquent pas l’accès à vos cours, bilans et examens. Les documents déjà faits (y compris par e-mail) sont reconnus.</p>
            </div>
          </div>
          {chargement && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Vérification de vos documents…</p>}
          {erreur && <p role="alert" className="text-sm text-destructive">Impossible de vérifier vos documents pour le moment. <button className="underline" onClick={onRafraichir}>Réessayer</button></p>}
          <ul className="space-y-2">
            {(etat?.documents ?? []).map((d) => (
              <li key={d.type} className={`flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between ${d.complet ? "border-green-300 bg-green-50" : "border-red-300 bg-red-50"}`}>
                <span className="flex min-w-0 items-center gap-2 font-medium">
                  {d.complet ? <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" /> : <Circle className="h-5 w-5 shrink-0 text-destructive" />}
                  <span className="break-words">{LIBELLES_PREREQUIS[d.type]}</span>
                </span>
                {d.complet ? <span className="text-sm text-green-700">Reçu et signé</span>
                  : signatureSeulePossible(d) ? <Button size="sm" className="w-full sm:w-auto" onClick={() => { setASigner(d.type); setSignature(""); }}>Signer</Button>
                  : <Button size="sm" className="w-full sm:w-auto" onClick={() => setOuvert(d.type)}>{d.a_signer ? "Compléter et signer" : "Compléter"}</Button>}
                {!d.complet && d.a_signer && <span className="text-sm text-destructive sm:basis-full" data-testid={`a-signer-${d.type}`}>Document déjà rempli : il manque seulement votre signature.</span>}
                {aSigner === d.type && (
                  <div className="w-full space-y-2 sm:basis-full" data-testid="signature-seule">
                    <p className="text-sm">Signez ci-dessous « {LIBELLES_PREREQUIS[d.type]} » (aucune ressaisie).</p>
                    <SignaturePad value={signature} onChange={setSignature} />
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button className="w-full sm:w-auto" disabled={envoi || !signature} onClick={signer}>{envoi ? "Enregistrement…" : "Valider ma signature"}</Button>
                      <Button variant="outline" className="w-full sm:w-auto" onClick={() => setASigner(null)}>Annuler</Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
