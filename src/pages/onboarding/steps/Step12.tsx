import { useState, useEffect, useRef } from "react";
import { uploadInscriptionDocument } from "@/lib/documentUpload";
import { filterFutureExamValues } from "@/lib/filterPastDates";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Phone, CheckCircle, Clock, AlertTriangle, User, FileText, Calendar, GraduationCap, Shield, Edit2, Send, Download, PenTool, KeyRound } from "lucide-react";
import { SignaturePad } from "@/components/onboarding/SignaturePad";
import { OnboardingLayout } from "../OnboardingLayout";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { savePublicFormDocument } from "@/lib/savePublicFormDocument";
import { sendAdminNotification } from "@/lib/sendAdminNotification";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { generateRecapitulatifPDF } from "@/lib/pdf/recapitulatif-inscription";
import { supabase } from "@/integrations/supabase/client";
import { construireInstantaneBienvenue, type InstantaneBienvenue } from "@/lib/bienvenueInstantane";
import { lignesEngagementsBienvenue } from "@/lib/bienvenueElearning";
import { ENGAGEMENTS_RESULTATS_TEXTES, engagementsResultatsOk, figerEngagementsResultats } from "@/lib/bienvenueEngagementsResultats";
import parcoursChauffeurImg from "@/assets/parcours-chauffeur-vtc-taxi.png.asset.json";
import type { Database } from "@/integrations/supabase/types";

const EMAIL_CONTACT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
import { callOnboardingInvitation } from '@/lib/onboardingInvitation';
import { EngagementsElearning } from '@/components/onboarding/EngagementsElearning';
import { ObligationModulesElearning } from '@/components/onboarding/ObligationModulesElearning';
import { figerObligationElearning, obligationElearningOk, concerneClauseModules } from '@/lib/bienvenueObligationElearning';
import { ReglesBienvenueSupplementaires, type EtatReglesBienvenue } from '@/components/onboarding/ReglesBienvenueSupplementaires';
import type { ReglesConfirmees } from '@/lib/bienvenueRegles';
import { CLE_ENGAGEMENTS, estBienvenueElearning, engagementsBienvenue, peutConfirmerBienvenue, restaurerEngagements, type AccesBienvenue } from '@/lib/bienvenueElearning';

// Dates centralisées
import { ALL_DATES_EXAMEN_THEORIQUE_VALUES, getProchaineDateExamenTheorique } from '@/lib/examDatesConfig';
const datesExamenTheorique = filterFutureExamValues(ALL_DATES_EXAMEN_THEORIQUE_VALUES);
// Nouvelle inscription : date d'examen la plus proche par défaut
const getDateExamenParDefaut = () =>
  getProchaineDateExamenTheorique()?.date || datesExamenTheorique[0]?.value || '';

// Types d'examens disponibles
const typesExamen = [
  { value: "vtc_complet", label: "VTC examen complet" },
  { value: "vtc_mobilite", label: "VTC mobilité" },
  { value: "taxi_complet", label: "Taxi examen complet" },
  { value: "taxi_mobilite", label: "Taxi mobilité" },
];

interface EditDialogProps {
  title: string;
  children: React.ReactNode;
  onSave: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function EditDialog({ title, children, onSave, open, onOpenChange }: EditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          {children}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={() => { onSave(); onOpenChange(false); }}>Enregistrer</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function Step12() {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  
  // Data from localStorage
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [numeroDossier, setNumeroDossier] = useState('');
  const [dateExamen, setDateExamen] = useState(getDateExamenParDefaut);
  const [typeExamen, setTypeExamen] = useState('');
  const [motDePasseCma, setMotDePasseCma] = useState('');
  const [identifiantCma, setIdentifiantCma] = useState(() => localStorage.getItem('onboarding_identifiant_cma') || '');
  const [b2Vierge, setB2Vierge] = useState(false);
  const [parcoursAck, setParcoursAck] = useState(false);
  const instantaneEngagementsRef = useRef<ReturnType<typeof figerEngagementsResultats> | null>(null);
  const [resultatsAck, setResultatsAck] = useState<boolean[]>(() => ENGAGEMENTS_RESULTATS_TEXTES.map(() => false));
  const resultatsOk = engagementsResultatsOk(resultatsAck);
  const [signature, setSignature] = useState('');
  const [obligationModulesAck, setObligationModulesAck] = useState(false);
  const recapValideRef = useRef<ReturnType<typeof buildRecapData> | null>(null);
  const recapDepotRef = useRef<{ file: File; operationId: string; confirmed: boolean } | null>(null);
  const [emailEdition, setEmailEdition] = useState(false);
  const [emailBrouillon, setEmailBrouillon] = useState('');
  const [emailConfirme, setEmailConfirme] = useState(false);
  const emailValide = EMAIL_CONTACT_REGEX.test(email.trim());
  // Toute modification de l'adresse annule la confirmation explicite.
  useEffect(() => { setEmailConfirme(false); }, [email]);
  const [dossierAcces, setDossierAcces] = useState<AccesBienvenue | null>(null);
  const [lectureAcces, setLectureAcces] = useState<'chargement' | 'ok' | 'erreur'>('chargement');
  const [accesAck, setAccesAck] = useState(false);
  const [pratiqueAck, setPratiqueAck] = useState(false);
  const [reglesEtat, setReglesEtat] = useState<EtatReglesBienvenue | null>(null);
  const reglesFigeesRef = useRef<ReglesConfirmees | undefined>(undefined);
  const reglesOk = reglesEtat?.pret === true;
  const engagementsOk = lectureAcces === 'ok' && peutConfirmerBienvenue(dossierAcces, accesAck, pratiqueAck);
  const concerneElearning = !!dossierAcces && concerneClauseModules(dossierAcces);
  const obligationModulesOk = lectureAcces === 'ok' && obligationElearningOk(concerneElearning, obligationModulesAck);
  // Engagements de l'étape 11 (lus là où ils ont été cochés) : obligatoires avant signature.
  const lsVrai = (k: string) => localStorage.getItem(k) === 'true';
  const etape11Ok = lsVrai('onboarding_responsable_contact_centre') && lsVrai('onboarding_contact_si_deplace_ack') && (!typeExamen.startsWith('taxi') || lsVrai('onboarding_mobilite_taxi_ack'));

  const [essaiLectureAcces, setEssaiLectureAcces] = useState(0);
  useEffect(() => {
    let alive = true;
    setLectureAcces('chargement');
    const id = localStorage.getItem('onboarding_apprenant_id');
    const token = localStorage.getItem('onboarding_session_token');
    (async () => {
      try {
        if (!id) throw new Error('Dossier manquant');
        let dossier: AccesBienvenue;
        if (token) {
          const res = await callOnboardingInvitation({ action: 'access_dates', apprenant_id: id, session_token: token });
          dossier = res.dossier;
        } else {
          const { data, error } = await supabase.from('apprenants')
            .select('id, type_apprenant, formation_choisie, date_debut_cours_en_ligne, date_fin_cours_en_ligne, date_debut_formation')
            .eq('id', id).maybeSingle();
          if (error || !data) throw new Error('Lecture indisponible');
          dossier = data;
        }
        if (!dossier || dossier.id !== id) throw new Error('Dossier différent');
        if (!alive) return;
        setDossierAcces(dossier);
        // Une case cochée sur le texte conditionnel ne vaut jamais acceptation du texte définitif.
        setObligationModulesAck(false);
        setLectureAcces('ok');
        const restore = () => {
          const [acces, pratique] = restaurerEngagements(dossier, localStorage.getItem(CLE_ENGAGEMENTS));
          setAccesAck(acces); setPratiqueAck(pratique);
        };
        restore();
      } catch (e) {
        // Diagnostic sans donnée personnelle : sans jeton de session, la lecture directe est refusée aux visiteurs non connectés.
        console.warn('[bienvenue] lecture formation/dates indisponible', { jeton: !!token, dossier: !!id, cause: e instanceof Error ? e.message : 'inconnue' });
        if (alive) setLectureAcces('erreur');
      }
    })();
    return () => { alive = false; };
  }, [essaiLectureAcces]);

  useEffect(() => {
    const restore = () => {
      if (!dossierAcces) return;
      const [acces, pratique] = restaurerEngagements(dossierAcces, localStorage.getItem(CLE_ENGAGEMENTS));
      setAccesAck(acces); setPratiqueAck(pratique);
    };
    window.addEventListener('onboarding:restored', restore);
    return () => window.removeEventListener('onboarding:restored', restore);
  }, [dossierAcces]);

  const changeEngagements = (acces: boolean, pratique: boolean) => {
    if (!dossierAcces) return;
    setAccesAck(acces); setPratiqueAck(pratique);
    localStorage.setItem(CLE_ENGAGEMENTS, JSON.stringify(engagementsBienvenue(dossierAcces, acces, pratique)));
  };
  
  // Edit dialogs state
  const [editCoordonneesOpen, setEditCoordonneesOpen] = useState(false);
  const [editDossierOpen, setEditDossierOpen] = useState(false);
  const [editExamenOpen, setEditExamenOpen] = useState(false);
  const [editDateOpen, setEditDateOpen] = useState(false);
  const [editMotDePasseCmaOpen, setEditMotDePasseCmaOpen] = useState(false);
  
  // Temp edit values
  const [tempNom, setTempNom] = useState('');
  const [tempPrenom, setTempPrenom] = useState('');
  const [tempEmail, setTempEmail] = useState('');
  const [tempTelephone, setTempTelephone] = useState('');
  const [tempNumeroDossier, setTempNumeroDossier] = useState('');
  const [tempTypeExamen, setTempTypeExamen] = useState('');
  const [tempDateExamen, setTempDateExamen] = useState('');
  const [tempMotDePasseCma, setTempMotDePasseCma] = useState('');

  // Load saved values on mount
  useEffect(() => {
    // Read individual keys saved by Step 1
    const savedNom = localStorage.getItem('onboarding_nom');
    const savedPrenom = localStorage.getItem('onboarding_prenom');
    const savedEmail = localStorage.getItem('onboarding_email');
    const savedTelephone = localStorage.getItem('onboarding_telephone');
    
    if (savedNom) setNom(savedNom);
    if (savedPrenom) setPrenom(savedPrenom);
    if (savedEmail) setEmail(savedEmail);
    if (savedTelephone) setTelephone(savedTelephone);
    
    // Fallback: try onboarding_profile JSON format
    if (!savedNom && !savedPrenom) {
      const profile = localStorage.getItem('onboarding_profile');
      if (profile) {
        try {
          const parsed = JSON.parse(profile);
          setNom(parsed.nom || '');
          setPrenom(parsed.prenom || '');
          setEmail(parsed.email || '');
          setTelephone(parsed.telephone || '');
        } catch (e) {
          console.error('Error parsing profile:', e);
        }
      }
    }
    
    const savedNumeroDossier = localStorage.getItem('onboarding_numero_dossier');
    const savedDateExamen = localStorage.getItem('onboarding_date_examen');
    const savedTypeExamen = localStorage.getItem('onboarding_type_examen');
    
    if (savedNumeroDossier) setNumeroDossier(savedNumeroDossier);
    // On ne restaure la date enregistrée que si elle est encore proposée (sinon : la plus proche)
    if (savedDateExamen && datesExamenTheorique.some(d => d.value === savedDateExamen)) {
      setDateExamen(savedDateExamen);
    }
    if (savedTypeExamen) setTypeExamen(savedTypeExamen);

    const savedMdpCma = localStorage.getItem('onboarding_mot_de_passe_cma');
    if (savedMdpCma) setMotDePasseCma(savedMdpCma);
  }, []);

  const getTypeExamenLabel = (value: string) => {
    const type = typesExamen.find(t => t.value === value);
    return type ? type.label : value;
  };

  const buildRecapData = (emailFinal: string = email, instantane?: InstantaneBienvenue) => {
    const selectedExam = datesExamenTheorique.find(e => e.value === dateExamen);
    const responsableContactCentre = localStorage.getItem('onboarding_responsable_contact_centre') === 'true';
    const mobiliteTaxiAck = localStorage.getItem('onboarding_mobilite_taxi_ack') === 'true';
    const contactSiDeplaceAck = localStorage.getItem('onboarding_contact_si_deplace_ack') === 'true';

    return {
      nom,
      prenom,
      email: emailFinal,
      telephone,
      numeroDossier,
      typeExamen: getTypeExamenLabel(typeExamen),
      dateExamen,
      lieuExamen: selectedExam?.lieu,
      b2Vierge,
      motDePasseCma,
      identifiantCma: identifiantCma.trim(),
      responsableContactCentre,
      isTaxi: typeExamen.startsWith('taxi'),
      mobiliteTaxiAck,
      contactSiDeplaceAck,
      engagementsElearning: dossierAcces && estBienvenueElearning(dossierAcces)
        ? engagementsBienvenue(dossierAcces, accesAck, pratiqueAck) : undefined,
      reglesSupplementaires: reglesFigeesRef.current,
      engagementsResultats: instantaneEngagementsRef.current ?? figerEngagementsResultats(resultatsAck),
      instantane,
      signature,
    };
  };


  const persistRecapDocument = async (
    apprenantId: string,
    pdfData: ReturnType<typeof buildRecapData>
  ) => {
    if (recapDepotRef.current?.confirmed) return;
    console.log('[persistRecapDocument] Début - apprenantId:', apprenantId);
    
    const blob = generateRecapitulatifPDF(pdfData, { returnBlob: true });

    if (!(blob instanceof Blob)) {
      console.error('[persistRecapDocument] Échec génération PDF - blob:', typeof blob);
      throw new Error("Impossible de générer le PDF de récapitulatif");
    }

    console.log('[persistRecapDocument] PDF généré - taille:', blob.size, 'bytes');

    const fileName = `recapitulatif_inscription_${Date.now()}.pdf`;
    if (!recapDepotRef.current) recapDepotRef.current = { file: new File([blob], fileName, { type: "application/pdf" }), operationId: crypto.randomUUID(), confirmed: false };
    const depot = recapDepotRef.current;
    const file = depot.file;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('apprenant_id', apprenantId);
    formData.append('titre', "Document de bienvenue - Récapitulatif d'inscription");
    formData.append('type_document', 'recapitulatif_inscription');

    console.log('[persistRecapDocument] Appel edge function upload-document-inscription...');
    const data = await uploadInscriptionDocument(formData, depot.operationId);
    const error = null;

    console.log('[persistRecapDocument] Réponse - data:', JSON.stringify(data), 'error:', error);

    if (error) {
      console.error('[persistRecapDocument] Erreur fonction:', error);
      throw error;
    }

    // supabase.functions.invoke peut retourner data comme string
    const parsed = typeof data === 'string' ? JSON.parse(data) : data;

    if (!parsed?.success) {
      console.error('[persistRecapDocument] Échec:', parsed);
      throw new Error(parsed?.error || "Échec de sauvegarde du récapitulatif");
    }
    depot.confirmed = true;

    console.log('[persistRecapDocument] Succès:', parsed.message);
  };

  const handleSubmit = async () => {
    if (isSubmitted || isSubmitting) return;
    if (!etape11Ok) {
      toast.error("Les engagements de l'étape 11 (contact du centre) ne sont pas cochés sur cet appareil : revenez à l'étape 11 pour les cocher.");
      return;
    }
    if (!obligationModulesOk) {
      toast.error('Veuillez accepter votre engagement de terminer tous les modules e-learning obligatoires avant de signer.');
      return;
    }
    if (!reglesEtat || !reglesOk) {
      toast.error(reglesEtat?.blocage || 'Veuillez cocher toutes les règles obligatoires.');
      return;
    }
    if (!engagementsOk) {
      toast.error('Veuillez vérifier vos dates d’accès et confirmer les deux engagements e-learning avant de finaliser.');
      return;
    }
      if (!resultatsOk) {
      toast.error("Veuillez cocher les deux cases concernant les résultats de l'examen théorique avant de signer.");
      return;
    }
      if (!parcoursAck) {
      toast.error("Veuillez confirmer avoir pris en compte le parcours pour devenir chauffeur Taxi ou VTC");
      return;
    }

    if (!b2Vierge) {
      toast.error("Veuillez confirmer que votre B2 est vierge");
      return;
    }

    if (!identifiantCma.trim()) {
      toast.error("L'identifiant CMA est obligatoire pour finaliser votre dossier");
      setIsSubmitting(false);
      return;
    }
    if (!motDePasseCma.trim()) {
      toast.error("Le mot de passe CMA est obligatoire pour finaliser votre dossier");
      return;
    }

    if (!signature) {
      toast.error("Veuillez dessiner votre signature avant d'envoyer le dossier");
      return;
    }
    if (emailEdition || !emailValide) {
      toast.error("Veuillez saisir une adresse e-mail valide puis la valider.");
      return;
    }
    if (!emailConfirme) {
      toast.error("Veuillez confirmer votre adresse e-mail avant d'envoyer le dossier.");
      return;
    }

    setIsSubmitting(true);

    if (!(await reglesEtat.verifierAvantEnvoi())) {
      toast.error('Les règles ont changé ou n’ont pas pu être vérifiées : relisez-les et confirmez-les avant l’envoi.');
      setIsSubmitting(false);
      return;
    }
    reglesFigeesRef.current = reglesEtat.figer();

    try {
      // Get the apprenant ID from localStorage
      const apprenantId = localStorage.getItem('onboarding_apprenant_id');

      if (!apprenantId) {
        toast.error("Erreur: Impossible de trouver votre dossier. Veuillez recommencer depuis le début.");
        setIsSubmitting(false);
        return;
      }

      // Adresse de contact confirmée : synchronisée côté serveur avec CETTE fiche (identifiant + jeton).
      let emailFinal = email.trim().toLowerCase();
      let emailAncienne = '';
      try {
        const res = await callOnboardingInvitation({
          action: 'confirmer_email_contact',
          apprenant_id: apprenantId,
          session_token: localStorage.getItem('onboarding_session_token') || '',
          email: emailFinal,
        });
        emailFinal = String(res?.email || emailFinal);
        emailAncienne = String(res?.ancienne_adresse || '');
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Impossible d'enregistrer votre adresse e-mail.");
        setIsSubmitting(false);
        return;
      }
      // Un seul instant réel de validation pour tout le dossier (cases, signature, e-mail).
      const valideLe = new Date();
      const emailConfirmation = { adresse: emailFinal, ancienne_adresse: emailAncienne || null, confirmee_le: valideLe.toISOString() };
      const engagementsResultatsFiges = figerEngagementsResultats(resultatsAck, valideLe);
      instantaneEngagementsRef.current = engagementsResultatsFiges;
      const lsBool = (k: string) => { const v = localStorage.getItem(k); return v === null ? undefined : v === 'true'; };
      const etapesConfirmees = {
        etape_3_departement: localStorage.getItem('onboarding_step3_confirmed') === 'true',
        etape_4_type_epreuve: localStorage.getItem('onboarding_step4_confirmed') === 'true',
        etape_5_date_examen: localStorage.getItem('onboarding_step5_confirmed') === 'true',
        etape_6_formulaire: localStorage.getItem('onboarding_step6_confirmed') === 'true',
        etape_7_mot_de_passe: localStorage.getItem('onboarding_step7_confirmed') === 'true',
        etape_8_email_validation: localStorage.getItem('onboarding_step8_confirmed') === 'true',
        etape_9_activation_compte: localStorage.getItem('onboarding_step9_confirmed') === 'true',
        etape_10_documents: localStorage.getItem('onboarding_step10_confirmed') === 'true',
      };
      const engagementsElearningFiges = buildRecapData(emailFinal).engagementsElearning;
      const instantane = construireInstantaneBienvenue({
        valideLe: valideLe.toISOString(),
        isTaxi: typeExamen.startsWith('taxi'),
        responsableContactCentre: lsBool('onboarding_responsable_contact_centre'),
        contactSiDeplaceAck: lsBool('onboarding_contact_si_deplace_ack'),
        mobiliteTaxiAck: lsBool('onboarding_mobilite_taxi_ack'),
        etapes: etapesConfirmees,
        parcoursAck,
        b2Vierge,
        engagementsResultats: engagementsResultatsFiges,
        reglesSupplementaires: reglesFigeesRef.current ?? null,
        engagementsElearningLignes: engagementsElearningFiges ? lignesEngagementsBienvenue(engagementsElearningFiges) : undefined,
        obligationElearning: figerObligationElearning(obligationModulesAck, valideLe.toISOString(), !concerneElearning),
        signaturePresente: !!signature,
        email: emailConfirmation,
      });

      // Get the lieu from the selected exam date
      const selectedExam = datesExamenTheorique.find(e => e.value === dateExamen);
      const lieuExamen = selectedExam?.lieu || '';

      // Update the apprenant in the database
      const updateData: Database['public']['Tables']['apprenants']['Update'] = {
        numero_dossier_cma: numeroDossier,
        mot_de_passe_cma: motDePasseCma.trim(),
        identifiant_cma: identifiantCma.trim() || null,
        date_examen_theorique: dateExamen,
        type_examen: typeExamen || null,
        lieu_examen: lieuExamen || null,
        b2_vierge: b2Vierge,
        documents_complets: true,
      };
      if (telephone) updateData.telephone = telephone;

      const { error } = await supabase
        .from('apprenants')
        .update(updateData)
        .eq('id', apprenantId);

      if (error) {
        console.error('Error updating apprenant:', error);
        toast.error("Erreur lors de l'enregistrement. Veuillez réessayer.");
        setIsSubmitting(false);
        return;
      }

      // Force save all onboarding data as a document in apprenant_documents_completes
      // so it appears in the CRM "Formulaires" tab
      const motDePasseCmaFinal = motDePasseCma.trim();
      const selectedExamFinal = datesExamenTheorique.find(e => e.value === dateExamen);
      
      try {
        const dossierSaved = await savePublicFormDocument({
          apprenantId,
          typeDocument: "dossier-bienvenue",
          titre: "Dossier de bienvenue - Inscription CMA",
          donnees: {
            nom,
            prenom,
            email: emailFinal,
            email_contact_confirme: emailConfirmation,
            telephone,
            numero_dossier_cma: numeroDossier,
            identifiant_cma: identifiantCma.trim(),
            mot_de_passe_cma: motDePasseCmaFinal,
            type_examen: getTypeExamenLabel(typeExamen),
            date_examen_theorique: dateExamen,
            lieu_examen: selectedExamFinal?.lieu || '',
            b2_vierge: b2Vierge,
            parcours_chauffeur_ack: parcoursAck,
            engagements_resultats: engagementsResultatsFiges,
            ...(reglesFigeesRef.current ? { regles_supplementaires: reglesFigeesRef.current } : {}),
            ...(engagementsElearningFiges ? { engagements_elearning: engagementsElearningFiges } : {}),
            etapes_confirmees: etapesConfirmees,
            responsable_contact_centre: instantane.cases.find((c) => c.cle === 'responsable_contact_centre')?.coche === true,
            contact_si_deplace_ack: instantane.cases.find((c) => c.cle === 'contact_si_deplace')?.coche === true,
            ...(typeExamen.startsWith('taxi') ? { mobilite_taxi_ack: instantane.cases.find((c) => c.cle === 'mobilite_taxi')?.coche === true } : {}),
            instantane_validation: instantane,
            date_completion: valideLe.toISOString(),
            signature,
          },
        });
        if (!dossierSaved) throw new Error('Archivage du dossier de bienvenue non confirmé. Aucun envoi annoncé.');
        console.log("Dossier bienvenue sauvegardé dans apprenant_documents_completes");
      } catch (docErr) {
        console.error("Erreur sauvegarde dossier bienvenue:", docErr);
        toast.error('Votre dossier n’a pas pu être archivé. Contactez le centre avant de recommencer.');
        setIsSubmitting(false);
        return;
      }

      recapValideRef.current = buildRecapData(emailFinal, instantane);
      let recapSaved = true;
      try {
        await persistRecapDocument(apprenantId, recapValideRef.current);
      } catch (recapError) {
        recapSaved = false;
        console.error('Erreur sauvegarde auto du récapitulatif:', recapError);
      }

      // Fire-and-forget admin notification email
      const selectedExamNotif = datesExamenTheorique.find(e => e.value === dateExamen);
      sendAdminNotification({
        type_document: "dossier-bienvenue",
        nom,
        prenom,
        email: emailFinal,
        telephone,
        numero_dossier_cma: numeroDossier,
        identifiant_cma: identifiantCma.trim(),
        mot_de_passe_cma: motDePasseCma.trim(),
        type_examen: getTypeExamenLabel(typeExamen),
        date_examen: dateExamen,
        lieu_examen: selectedExamNotif?.lieu || '',
        b2_vierge: b2Vierge,
      });

      setIsSubmitting(false);
      setIsSubmitted(true);

      if (recapSaved) {
        toast.success("Votre dossier a été envoyé et le document de bienvenue est sauvegardé dans le CRM.");
      } else {
        toast.warning("Dossier envoyé, mais sauvegarde auto du document échouée. Cliquez sur « Télécharger le récapitulatif ».");
      }
    } catch (err) {
      console.error('Unexpected error:', err);
      toast.error("Une erreur inattendue s'est produite.");
      setIsSubmitting(false);
    }
  };

  const openEditCoordonnees = () => {
    setTempNom(nom);
    setTempPrenom(prenom);
    setTempEmail(email);
    setTempTelephone(telephone);
    setEditCoordonneesOpen(true);
  };

  const saveCoordonnees = () => {
    setNom(tempNom);
    setPrenom(tempPrenom);
    setEmail(tempEmail);
    setTelephone(tempTelephone);
    
    // Update localStorage
    const profile = JSON.parse(localStorage.getItem('onboarding_profile') || '{}');
    profile.nom = tempNom;
    profile.prenom = tempPrenom;
    profile.email = tempEmail;
    profile.telephone = tempTelephone;
    localStorage.setItem('onboarding_profile', JSON.stringify(profile));
    
    toast.success("Coordonnées mises à jour");
  };

  const openEditDossier = () => {
    setTempNumeroDossier(numeroDossier);
    setEditDossierOpen(true);
  };

  const saveDossier = () => {
    setNumeroDossier(tempNumeroDossier);
    localStorage.setItem('onboarding_numero_dossier', tempNumeroDossier);
    toast.success("Numéro de dossier mis à jour");
  };

  const openEditExamen = () => {
    setTempTypeExamen(typeExamen);
    setEditExamenOpen(true);
  };

  const saveExamen = () => {
    setTypeExamen(tempTypeExamen);
    localStorage.setItem('onboarding_type_examen', tempTypeExamen);
    toast.success("Type d'examen mis à jour");
  };

  const openEditDate = () => {
    setTempDateExamen(dateExamen);
    setEditDateOpen(true);
  };

  const saveDate = () => {
    setDateExamen(tempDateExamen);
    localStorage.setItem('onboarding_date_examen', tempDateExamen);
    toast.success("Date d'examen mise à jour");
  };

  const openEditMotDePasseCma = () => {
    setTempMotDePasseCma(motDePasseCma);
    setEditMotDePasseCmaOpen(true);
  };

  const saveMotDePasseCma = async () => {
    const value = tempMotDePasseCma.trim();
    if (!value) {
      toast.error("Le mot de passe CMA est obligatoire");
      return;
    }
    setMotDePasseCma(value);
    localStorage.setItem('onboarding_mot_de_passe_cma', value);
    const apprenantId = localStorage.getItem('onboarding_apprenant_id');
    if (apprenantId) {
      const { error } = await supabase
        .from('apprenants')
        .update({ mot_de_passe_cma: value })
        .eq('id', apprenantId);
      if (error) console.error("Erreur MAJ mot_de_passe_cma:", error);
    }
    toast.success("Mot de passe CMA mis à jour");
  };


  const handleDownloadRecap = async () => {
    if (!engagementsOk) {
      toast.error('Veuillez confirmer vos engagements e-learning avant de générer le PDF.');
      return;
    }
    if (!motDePasseCma.trim()) {
      toast.error("Impossible de télécharger le dossier : le mot de passe CMA est obligatoire.");
      return;
    }
    const pdfData = recapValideRef.current;
    if (!pdfData) {
      toast.error('Aucun dossier signé confirmé disponible : aucun PDF reconstitué.');
      return;
    }
    generateRecapitulatifPDF(pdfData);

    const apprenantId = localStorage.getItem('onboarding_apprenant_id');
    if (!apprenantId) {
      toast.success("Récapitulatif téléchargé.");
      return;
    }

    try {
      await persistRecapDocument(apprenantId, pdfData);
      toast.success("Récapitulatif téléchargé et sauvegardé dans le CRM.");
    } catch (err) {
      console.error('Erreur sauvegarde du récapitulatif après téléchargement:', err);
      toast.warning("Récapitulatif téléchargé, mais la sauvegarde CRM a échoué.");
    }
  };

  return (
    <OnboardingLayout currentStep={12} totalSteps={12} title="Confirmation de votre dossier">
      <div className="space-y-8">
        <div className="bg-white border border-gray-200 rounded-2xl p-6 lg:p-8">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6 flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
            <p className="text-blue-700">
              <strong>Dernière étape !</strong> Vérifiez les informations ci-dessous et confirmez pour finaliser votre dossier.
            </p>
          </div>

          {/* Récapitulatif des coordonnées */}
          <div className="border border-gray-200 rounded-xl p-5 mb-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <User className="w-5 h-5 text-gray-500" />
                <h3 className="font-semibold text-gray-900">Vos coordonnées</h3>
              </div>
              <button
                onClick={openEditCoordonnees}
                disabled={isSubmitted}
                className="flex items-center gap-1 text-blue-600 hover:text-blue-700 text-sm font-medium disabled:opacity-50"
              >
                <Edit2 className="w-4 h-4" />
                Modifier
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-gray-500">Nom :</span>
                <span className="ml-2 font-medium text-gray-900">{nom || '-'}</span>
              </div>
              <div>
                <span className="text-gray-500">Prénom :</span>
                <span className="ml-2 font-medium text-gray-900">{prenom || '-'}</span>
              </div>
              <div>
                <span className="text-gray-500">Email :</span>
                <span className="ml-2 font-medium text-gray-900">{email || '-'}</span>
              </div>
              <div>
                <span className="text-gray-500">Téléphone :</span>
                <span className="ml-2 font-medium text-gray-900">{telephone || '-'}</span>
              </div>
            </div>
          </div>

          {/* Numéro de dossier */}
          <div className="border border-gray-200 rounded-xl p-5 mb-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-gray-500" />
                <h3 className="font-semibold text-gray-900">Numéro de dossier CMA</h3>
              </div>
              <button
                onClick={openEditDossier}
                disabled={isSubmitted}
                className="flex items-center gap-1 text-blue-600 hover:text-blue-700 text-sm font-medium disabled:opacity-50"
              >
                <Edit2 className="w-4 h-4" />
                Modifier
              </button>
            </div>
            <p className="text-lg font-mono font-semibold text-gray-900">{numeroDossier || '-'}</p>
          </div>

          {/* Type d'examen */}
          <div className="border border-gray-200 rounded-xl p-5 mb-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <GraduationCap className="w-5 h-5 text-gray-500" />
                <h3 className="font-semibold text-gray-900">Type d'examen</h3>
              </div>
              <button
                onClick={openEditExamen}
                disabled={isSubmitted}
                className="flex items-center gap-1 text-blue-600 hover:text-blue-700 text-sm font-medium disabled:opacity-50"
              >
                <Edit2 className="w-4 h-4" />
                Modifier
              </button>
            </div>
            <p className="text-lg font-semibold text-gray-900">{getTypeExamenLabel(typeExamen) || '-'}</p>
          </div>

          {/* Date d'examen */}
          <div className="border border-gray-200 rounded-xl p-5 mb-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5 text-gray-500" />
                <h3 className="font-semibold text-gray-900">Date d'examen théorique</h3>
              </div>
              <button
                onClick={openEditDate}
                disabled={isSubmitted}
                className="flex items-center gap-1 text-blue-600 hover:text-blue-700 text-sm font-medium disabled:opacity-50"
              >
                <Edit2 className="w-4 h-4" />
                Modifier
              </button>
            </div>
            <p className="text-lg font-semibold text-gray-900">{dateExamen || '-'}</p>
          </div>

          {/* Identifiant CMA */}
          <div className={`border rounded-xl p-5 mb-4 ${identifiantCma.trim() ? 'border-gray-200' : 'border-red-300 bg-red-50'}`}>
            <div className="flex items-center gap-3 mb-3">
              <KeyRound className="w-5 h-5 text-gray-500" />
              <h3 className="font-semibold text-gray-900">
                Identifiant CMA (nom d'utilisateur) <span className="text-red-500">*</span>
              </h3>
            </div>
            <Input
              value={identifiantCma}
              disabled={isSubmitted}
              onChange={(e) => {
                setIdentifiantCma(e.target.value);
                localStorage.setItem('onboarding_identifiant_cma', e.target.value.trim());
              }}
              placeholder="Votre identifiant CMA"
            />
          </div>

          {/* Mot de passe CMA */}
          <div className={`border rounded-xl p-5 mb-4 ${motDePasseCma.trim() ? 'border-gray-200' : 'border-red-300 bg-red-50'}`}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <KeyRound className="w-5 h-5 text-gray-500" />
                <h3 className="font-semibold text-gray-900">
                  Mot de passe CMA <span className="text-red-500">*</span>
                </h3>
              </div>
              <button
                onClick={openEditMotDePasseCma}
                disabled={isSubmitted}
                className="flex items-center gap-1 text-blue-600 hover:text-blue-700 text-sm font-medium disabled:opacity-50"
              >
                <Edit2 className="w-4 h-4" />
                Modifier
              </button>
            </div>
            {motDePasseCma.trim() ? (
              <p className="text-lg font-mono font-semibold text-gray-900">{motDePasseCma}</p>
            ) : (
              <p className="text-sm text-red-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Obligatoire pour finaliser et télécharger votre dossier de bienvenue.
              </p>
            )}
          </div>


          {/* Parcours pour devenir chauffeur VTC ou Taxi */}
          <div className={`border rounded-xl p-5 mb-6 ${parcoursAck ? 'border-green-200 bg-green-50' : 'border-blue-200 bg-blue-50'}`}>
            <div className="flex items-center gap-3 mb-4">
              <GraduationCap className="w-5 h-5 text-blue-500" />
              <h3 className="font-semibold text-gray-900">
                Parcours pour devenir chauffeur VTC ou Taxi <span className="text-red-500">*</span>
              </h3>
            </div>
            <img
              src={parcoursChauffeurImg.url}
              alt="Infographie du parcours pour devenir chauffeur VTC ou Taxi : formation, examen théorique, entraînement et examen pratique, carte professionnelle, création d'entreprise, véhicule, inscription au registre"
              loading="lazy"
              className="w-full rounded-lg border border-gray-200 bg-white mb-4"
            />
            <div className="flex items-start gap-3">
              <Checkbox
                id="parcours-ack"
                checked={parcoursAck}
                onCheckedChange={(checked) => setParcoursAck(checked === true)}
                disabled={isSubmitted}
                className="mt-0.5"
              />
              <Label htmlFor="parcours-ack" className="text-gray-700 cursor-pointer leading-relaxed">
                J'ai bien pris en compte le parcours pour devenir chauffeur Taxi ou VTC.
              </Label>
            </div>
          </div>

          {/* Engagements après l'examen théorique */}
          <div className={`border rounded-xl p-5 mb-6 ${resultatsOk ? 'border-green-200 bg-green-50' : 'border-blue-200 bg-blue-50'}`}>
            <div className="flex items-center gap-3 mb-4">
              <Clock className="w-5 h-5 text-blue-500" />
              <h3 className="font-semibold text-gray-900">
                Après les résultats de l'examen théorique <span className="text-red-500">*</span>
              </h3>
            </div>
            <p className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-600">
              Attention : la Chambre des Métiers et de l'Artisanat gère les examens et peut publier les résultats avant la date convenue. Vérifiez régulièrement vos mails.
            </p>
            <div className="space-y-4">
              {ENGAGEMENTS_RESULTATS_TEXTES.map((texte, i) => (
                <div key={i} className="flex items-start gap-3">
                  <Checkbox
                    id={`resultats-ack-${i}`}
                    checked={resultatsAck[i]}
                    onCheckedChange={(checked) => setResultatsAck((prev) => prev.map((v, j) => (j === i ? checked === true : v)))}
                    disabled={isSubmitted}
                    className="mt-0.5"
                  />
                  <Label htmlFor={`resultats-ack-${i}`} className="text-gray-700 cursor-pointer leading-relaxed">{texte}</Label>
                </div>
              ))}
            </div>
          </div>

          {/* Obligation e-learning : cadre distinct entre résultats théoriques et casier judiciaire */}
          {concerneElearning && <ObligationModulesElearning checked={obligationModulesAck} disabled={isSubmitted || isSubmitting} onChange={(checked) => { setObligationModulesAck(checked); setSignature(''); }} />}
          {!concerneElearning && !isSubmitted && <ObligationModulesElearning conditionnelle checked={obligationModulesAck} disabled={isSubmitting} onChange={(checked) => { setObligationModulesAck(checked); setSignature(''); }} />}

          {/* Confirmation B2 vierge */}
          <div className={`border rounded-xl p-5 mb-6 ${!b2Vierge && isSubmitted === false ? 'border-gray-200 bg-amber-50' : b2Vierge ? 'border-green-200 bg-green-50' : 'border-gray-200'}`}>
            <div className="flex items-center gap-3 mb-4">
              <Shield className="w-5 h-5 text-amber-500" />
              <h3 className="font-semibold text-gray-900">Confirmation casier judiciaire</h3>
            </div>
            <div className="flex items-start gap-3">
              <Checkbox
                id="b2-vierge"
                checked={b2Vierge}
                onCheckedChange={(checked) => setB2Vierge(checked === true)}
                disabled={isSubmitted}
                className="mt-0.5"
              />
              <Label htmlFor="b2-vierge" className="text-gray-700 cursor-pointer leading-relaxed">
                Je confirme que mon casier judiciaire (B2) est <strong>vierge</strong> et ne comporte aucune condamnation incompatible avec l'exercice de la profession de conducteur VTC/Taxi.
              </Label>
            </div>
          </div>


          {!etape11Ok && !isSubmitted && <p role="alert" data-testid="etape11-manquante" className="mb-6 text-destructive">Les engagements de l'étape 11 (contacter le centre{typeExamen.startsWith('taxi') ? ', mobilité TAXI' : ''}) ne sont pas cochés sur cet appareil : revenez à l'étape 11 pour les cocher avant de signer.</p>}
          {lectureAcces === 'chargement' && <p role="status" className="mb-6 text-muted-foreground">Lecture de votre formation et de vos dates d’accès…</p>}
          {lectureAcces === 'erreur' && <p role="alert" className="mb-6 text-destructive">Impossible de vérifier votre formation et vos dates d’accès. Merci de recharger la page ou de contacter le centre ; aucune date n’a été inventée. <button type="button" className="ml-1 underline font-medium" onClick={() => setEssaiLectureAcces((n) => n + 1)}>Réessayer</button></p>}
          {dossierAcces && estBienvenueElearning(dossierAcces) && <EngagementsElearning dossier={dossierAcces} acces={accesAck} pratique={pratiqueAck} disabled={isSubmitted || isSubmitting} onChange={changeEngagements} />}
          {!isSubmitted && <ReglesBienvenueSupplementaires onChange={setReglesEtat} />}

          {/* Signature du stagiaire */}
          <div className={`border rounded-xl p-5 mb-6 ${signature ? 'border-green-200 bg-green-50' : 'border-blue-200 bg-blue-50'}`}>
            <div className="flex items-center gap-3 mb-4">
              <PenTool className="w-5 h-5 text-blue-500" />
              <h3 className="font-semibold text-gray-900">
                Votre signature <span className="text-red-500">*</span>
              </h3>
            </div>
            <SignaturePad
              value={signature}
              onChange={setSignature}
              disabled={isSubmitted || !obligationModulesOk}
            />
          </div>

          {/* Adresse e-mail de contact à confirmer */}
          <div className={`border rounded-xl p-5 mb-6 ${emailConfirme && emailValide && !emailEdition ? 'border-green-200 bg-green-50' : 'border-blue-200 bg-blue-50'}`}>
            <div className="flex items-center justify-between mb-3 gap-3">
              <h3 className="font-semibold text-gray-900">
                Votre adresse e-mail <span className="text-red-500">*</span>
              </h3>
              {!emailEdition && (
                <button
                  type="button"
                  onClick={() => { setEmailBrouillon(email); setEmailEdition(true); }}
                  disabled={isSubmitted || isSubmitting}
                  className="flex items-center gap-1 text-blue-600 hover:text-blue-700 text-sm font-medium disabled:opacity-50"
                >
                  <Edit2 className="w-4 h-4" />
                  Modifier
                </button>
              )}
            </div>
            <p className="text-sm text-gray-700 mb-3">
              Veuillez vérifier votre adresse e-mail. Celle-ci sera utilisée pour recevoir vos convocations, vos dates d'entraînement pratique et les communications du centre de formation.
            </p>
            {emailEdition ? (
              <div className="space-y-2">
                <Label htmlFor="email-contact">Adresse e-mail</Label>
                <Input id="email-contact" type="email" value={emailBrouillon} onChange={(e) => setEmailBrouillon(e.target.value)} maxLength={254} />
                {emailBrouillon.trim() && !EMAIL_CONTACT_REGEX.test(emailBrouillon.trim()) && (
                  <p role="alert" className="text-sm text-red-700">Format d'adresse e-mail invalide.</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const v = emailBrouillon.trim().toLowerCase();
                      if (!EMAIL_CONTACT_REGEX.test(v)) { toast.error("Format d'adresse e-mail invalide."); return; }
                      setEmail(v);
                      localStorage.setItem('onboarding_email', v);
                      setEmailConfirme(false);
                      setEmailEdition(false);
                    }}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium"
                  >
                    Valider cette adresse
                  </button>
                  <button type="button" onClick={() => setEmailEdition(false)} className="px-4 py-2 rounded-lg border text-sm">
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-lg font-semibold text-gray-900 break-all mb-3">{email || '—'}</p>
                {!emailValide && <p role="alert" className="text-sm text-red-700 mb-3">Adresse absente ou invalide : cliquez sur « Modifier ».</p>}
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="email-confirme"
                    checked={emailConfirme}
                    onCheckedChange={(checked) => setEmailConfirme(checked === true)}
                    disabled={isSubmitted || isSubmitting || !emailValide}
                    className="mt-0.5"
                  />
                  <Label htmlFor="email-confirme" className="text-gray-700 cursor-pointer leading-relaxed">
                    Je confirme que cette adresse e-mail est correcte.
                  </Label>
                </div>
              </>
            )}
          </div>

          {/* Boutons d'action */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-6">
            <button
              onClick={handleSubmit}
              disabled={isSubmitting || isSubmitted || !etape11Ok || !engagementsOk || !obligationModulesOk || !reglesOk || !resultatsOk || !b2Vierge || !parcoursAck || !signature || !emailConfirme || !emailValide || emailEdition || !motDePasseCma.trim() || !identifiantCma.trim()}
              className={`inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl font-medium text-lg transition-colors ${
                isSubmitted 
                  ? "bg-green-500 text-white cursor-default" 
                  : (engagementsOk && obligationModulesOk && resultatsOk && b2Vierge && parcoursAck && signature && emailConfirme && emailValide && !emailEdition && motDePasseCma.trim() && identifiantCma.trim())
                    ? "bg-blue-600 hover:bg-blue-700 text-white"
                    : "bg-gray-300 text-gray-500 cursor-not-allowed"
              }`}
            >
              {isSubmitted ? (
                <>
                  <CheckCircle className="w-5 h-5" />
                  Dossier envoyé avec succès
                </>
              ) : isSubmitting ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Envoi en cours...
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  Confirmer et envoyer mon dossier
                </>
              )}
            </button>
            
            <button
              onClick={handleDownloadRecap}
              disabled={!isSubmitted || !engagementsOk}
              className={`inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl font-medium text-base transition-colors ${
                isSubmitted
                  ? "bg-gray-100 hover:bg-gray-200 text-gray-700"
                  : "bg-gray-200 text-gray-400 cursor-not-allowed"
              }`}
            >
              <Download className="w-5 h-5" />
              Télécharger le récapitulatif
            </button>
          </div>

          <div className="space-y-4">
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex items-start gap-3">
              <Clock className="w-5 h-5 text-gray-500 flex-shrink-0 mt-0.5" />
              <p className="text-gray-600 text-sm">
                Si dans les 2 mois qui suivent ce mail nous n'avons pas reçu les documents demandés, 
                le centre se réserve le droit de ne plus payer les frais d'examens si vous y aviez droit.
              </p>
            </div>
          </div>
        </div>

        {/* Contact */}
        <div className="bg-gradient-to-r from-blue-50 to-blue-100 border border-blue-200 rounded-2xl p-6 lg:p-8 text-center">
          <h3 className="text-2xl font-bold text-gray-900 mb-4">Nous reprendrons contact très prochainement</h3>
          <p className="text-gray-600 mb-6">Cordialement, l'équipe FTRANSPORT</p>
          
          <div className="flex items-center justify-center gap-3 text-xl">
            <Phone className="w-6 h-6 text-blue-500" />
            <a href="tel:0428296091" className="font-semibold text-gray-900 hover:text-blue-600 transition-colors">
              04.28.29.60.91
            </a>
          </div>
          <p className="text-gray-500 text-sm mt-2">
            86 Route de Genas, 69003 Lyon • De 9h à 17h sur rendez-vous
          </p>
        </div>

        {/* Navigation */}
        <div className="flex justify-between pt-4">
          <Link
            to="/bienvenue/etape-11"
            className="inline-flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium px-6 py-3 rounded-xl transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Précédent
          </Link>
          {isSubmitted && (
            <Link
              to="/bienvenue"
              className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-medium px-6 py-3 rounded-xl transition-colors"
            >
              <CheckCircle className="w-4 h-4" />
              Terminé
            </Link>
          )}
        </div>
      </div>

      {/* Edit Dialogs */}
      <EditDialog
        title="Modifier vos coordonnées"
        open={editCoordonneesOpen}
        onOpenChange={setEditCoordonneesOpen}
        onSave={saveCoordonnees}
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="edit-nom">Nom</Label>
            <Input id="edit-nom" value={tempNom} onChange={(e) => setTempNom(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="edit-prenom">Prénom</Label>
            <Input id="edit-prenom" value={tempPrenom} onChange={(e) => setTempPrenom(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="edit-email">Email</Label>
            <Input id="edit-email" type="email" value={tempEmail} onChange={(e) => setTempEmail(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="edit-telephone">Téléphone</Label>
            <Input id="edit-telephone" value={tempTelephone} onChange={(e) => setTempTelephone(e.target.value)} />
          </div>
        </div>
      </EditDialog>

      <EditDialog
        title="Modifier le numéro de dossier"
        open={editDossierOpen}
        onOpenChange={setEditDossierOpen}
        onSave={saveDossier}
      >
        <div>
          <Label htmlFor="edit-dossier">Numéro de dossier CMA</Label>
          <Input id="edit-dossier" value={tempNumeroDossier} onChange={(e) => setTempNumeroDossier(e.target.value)} className="font-mono" />
        </div>
      </EditDialog>

      <EditDialog
        title="Modifier le type d'examen"
        open={editExamenOpen}
        onOpenChange={setEditExamenOpen}
        onSave={saveExamen}
      >
        <div>
          <Label>Type d'examen</Label>
          <Select value={tempTypeExamen} onValueChange={setTempTypeExamen}>
            <SelectTrigger className="w-full mt-2">
              <SelectValue placeholder="Sélectionnez le type d'examen..." />
            </SelectTrigger>
            <SelectContent>
              {typesExamen.map((type) => (
                <SelectItem key={type.value} value={type.value}>
                  {type.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </EditDialog>

      <EditDialog
        title="Modifier la date d'examen"
        open={editDateOpen}
        onOpenChange={setEditDateOpen}
        onSave={saveDate}
      >
        <div>
          <Label>Date d'examen théorique</Label>
          <Select value={tempDateExamen} onValueChange={setTempDateExamen}>
            <SelectTrigger className="w-full mt-2">
              <SelectValue placeholder="Sélectionnez une date..." />
            </SelectTrigger>
            <SelectContent>
              {datesExamenTheorique.map((exam) => (
                <SelectItem key={exam.value} value={exam.value}>
                  {exam.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </EditDialog>

      <EditDialog
        title="Renseigner votre mot de passe CMA"
        open={editMotDePasseCmaOpen}
        onOpenChange={setEditMotDePasseCmaOpen}
        onSave={saveMotDePasseCma}
      >
        <div>
          <Label htmlFor="edit-mdp-cma">Mot de passe CMA <span className="text-red-500">*</span></Label>
          <Input
            id="edit-mdp-cma"
            value={tempMotDePasseCma}
            onChange={(e) => setTempMotDePasseCma(e.target.value)}
            placeholder="Le mot de passe que vous avez créé lors de votre inscription CMA"
            className="font-mono mt-2"
          />
          <p className="text-xs text-gray-500 mt-2">
            Ce mot de passe est indispensable pour finaliser votre dossier de bienvenue.
          </p>
        </div>
      </EditDialog>
    </OnboardingLayout>

  );
}