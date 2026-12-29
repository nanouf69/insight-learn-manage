import { aImageSignatureEmargement } from '@/lib/preuveSignatureEmargement';
import { useState, useRef } from "react";
import { FileText, Download, CheckCircle2, Mail, ClipboardList, Upload, Eye, CalendarDays, BarChart3, Send, PenTool } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { generateAttestationInscription } from "@/lib/pdf/attestation-inscription";
import { generateAttestationFinFormation } from "@/lib/pdf/attestation-fin-formation";
import { fetchPratiqueSlotDetails } from "@/lib/pratiqueSlots";
import { datesStageFranceTravail, estElearning, remplirFormulaireFranceTravail } from "@/lib/pdf/remplirFormulaireFranceTravail";
import { generateBienvenueFtransport } from "@/lib/pdf/bienvenue-ftransport";
import { generateEmargementPDF } from "@/components/sessions/EmargementGenerator";
import { generateEmargementIndividuelPDF } from "@/components/sessions/EmargementIndividuelGenerator";
import { buildSessionAgendaDays } from "@/lib/buildSessionAgendaDays";
import { generateFicheProgressionGuenichi } from "@/lib/pdf/fiche-progression";
import { generateAttestationFCVTC } from "@/lib/pdf/attestation-fc-vtc";
import { controlerAttestationFC, messageRefusAttestationFC } from "@/lib/attestationFcVerrou";
import { generateFactureFC } from "@/lib/pdf/facture-fc";
import { destinataireFactureFige } from '@/lib/comptabilite/adresseFacture';
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { saveEmargementToCRM } from "@/lib/saveEmargementToCRM";
import { toast } from "sonner";
import EmargementsSignesViewer from "@/components/cours-en-ligne/EmargementsSignesViewer";
import { ContratFormationSection } from './ContratFormationSection';


interface DocumentsFormationProps {
  apprenant: any;
  premiereActivite?: string | null;
  derniereActivite?: string | null;
  heuresPrevues?: number | null;
}

type DocType = 'inscription' | 'fin-formation' | 'france-travail' | 'bienvenue' | 'emargement' | 'progression' | 'attestation-fc';

export function DocumentsFormation({ apprenant, premiereActivite, derniereActivite, heuresPrevues }: DocumentsFormationProps) {
  const ftInputRef = useRef<HTMLInputElement | null>(null);
  const remplirFT = async (file: File) => {
    setGeneratingDoc('france-travail');
    try {
      const aujourdhui = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
      const { data: resa, error } = await supabase.from('reservations_pratique').select('date_choisie').eq('apprenant_id', apprenant.id);
      if (error) throw new Error("Lecture des journées d'entraînement impossible");
      const dates = datesStageFranceTravail({ apprenant, premiereActivite, derniereActivite, datesPratique: (resa ?? []).map((r: any) => r.date_choisie), aujourdhui });
      const filiere = `${apprenant.type_apprenant || ''}`.toLowerCase();
      const heures = estElearning(apprenant)
        ? (filiere.startsWith('taxi-pour') || filiere.startsWith('passerelle') || filiere.startsWith('ta-') ? 36 : filiere.startsWith('taxi') ? 96 : filiere.startsWith('vtc') ? 66 : null)
        : (heuresPrevues ?? null);
      const bytes = await remplirFormulaireFranceTravail(await file.arrayBuffer(), { ...dates, heures, aujourdhui });
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a'); a.href = url; a.download = `France_Travail_${apprenant.nom || ''}_${apprenant.prenom || ''}.pdf`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success(`Formulaire rempli${dates.debut ? '' : ' (date de début inconnue, laissée vide)'}`);
    } catch (e: any) {
      toast.error(e?.message || 'Remplissage impossible');
    } finally { setGeneratingDoc(null); }
  };
  const [generatingDoc, setGeneratingDoc] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('__all__');
  const [showEmargementSigner, setShowEmargementSigner] = useState(false);
  const [showTrainingContract, setShowTrainingContract] = useState(false);
  const queryClient = useQueryClient();
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Récupérer les sessions de l'apprenant pour l'émargement
  const { data: sessionData } = useQuery({
    queryKey: ['apprenant-sessions', apprenant.id],
    queryFn: async () => {
      const { data: sessionApprenants } = await supabase
        .from('session_apprenants')
        .select(`
          session_id,
          sessions (
            id, nom, date_debut, date_fin, lieu, type_session,
            session_formateurs (
              formateurs ( nom, prenom )
            ),
            session_apprenants (
              apprenants ( id, nom, prenom )
            )
          )
        `)
        .eq('apprenant_id', apprenant.id);
      return sessionApprenants;
    },
  });

  // Sessions : à venir triées du plus proche au plus loin, puis passées du plus récent au plus ancien
  const now = new Date();
  const upcomingSessions = (sessionData || [])
    .filter(sa => {
      const s = sa.sessions as any;
      return s && new Date(s.date_fin) >= now;
    })
    .sort((a, b) => {
      const sA = a.sessions as any;
      const sB = b.sessions as any;
      return new Date(sA.date_debut).getTime() - new Date(sB.date_debut).getTime();
    });

  const pastSessions = (sessionData || [])
    .filter(sa => {
      const s = sa.sessions as any;
      return s && new Date(s.date_fin) < now;
    })
    .sort((a, b) => {
      const sA = a.sessions as any;
      const sB = b.sessions as any;
      return new Date(sB.date_fin).getTime() - new Date(sA.date_fin).getTime();
    });

  const sortedSessions = [...upcomingSessions, ...pastSessions];

  // Session sélectionnée (ou toutes si '__all__')
  const selectedSession = selectedSessionId === '__all__'
    ? null
    : sortedSessions.find(s => (s.sessions as any)?.id === selectedSessionId);

  const handleGenerateAttestation = async (type: DocType) => {
    setGeneratingDoc(type);
    try {
      if (type === 'inscription') {
        await generateAttestationInscription(apprenant);
        toast.success("Attestation d'inscription générée");
      } else if (type === 'fin-formation') {
        await genererAttestationFin();
        toast.success("Attestation de fin de formation générée");
      } else if (type === 'france-travail') {
        ftInputRef.current?.click();
        return;
      } else if (type === 'attestation-fc') {
        const ctrl = await controlerAttestationFC(apprenant.id);
        if (!ctrl.autorise) { toast.error(messageRefusAttestationFC(ctrl)); return; }
        const typeApp = `${apprenant.type_apprenant || ''} ${apprenant.formation_choisie || ''}`.toUpperCase();
        const formation: 'VTC' | 'TAXI' = typeApp.includes('TAXI') ? 'TAXI' : 'VTC';
        const dateFin = apprenant.date_fin_formation || apprenant.date_debut_formation || new Date().toISOString().split('T')[0];
        await generateAttestationFCVTC({
          apprenantId: apprenant.id,
          nom: apprenant.nom,
          prenom: apprenant.prenom,
          dateFin,
          dateDebut: apprenant.date_debut_formation,
          adresse: apprenant.adresse || apprenant.financeur_adresse,
          codePostal: apprenant.code_postal || apprenant.financeur_code_postal,
          ville: apprenant.ville || apprenant.financeur_ville,
          telephone: apprenant.telephone,
          email: apprenant.email,
          dateNaissance: apprenant.date_naissance,
          formation,
        });
        toast.success(`Attestation Formation Continue ${formation} générée`);
      } else if (type === 'progression') {
        generateFicheProgressionGuenichi();
        toast.success("Fiche de progression generee");
      } else if (type === 'bienvenue') {
        await generateBienvenueFtransport(apprenant);
        toast.success("Document de bienvenue généré");
      } else if (type === 'emargement') {
        // Utiliser la session sélectionnée, ou toutes si '__all__'
        const sessionsToUse = selectedSession
          ? [selectedSession]
          : (sortedSessions.length > 0 ? sortedSessions : []);

        if (sessionsToUse.length > 0) {
          let generated = 0;
          for (const sa of sessionsToUse) {
            const session = sa.sessions as any;
            if (!session) continue;

            const formateurs = session.session_formateurs?.map((sf: any) =>
              sf.formateurs ? `${sf.formateurs.nom} ${sf.formateurs.prenom}` : ''
            ).filter(Boolean);
            const formateursFinaux = formateurs?.length > 0 ? formateurs : ['Naoufal GUENICHI'];

            // Construire la liste des jours d'émargement à partir de l'agenda réel
            // (détection auto journée/soir + horaires réels)
            const agendaDays = await buildSessionAgendaDays({
              dateDebut: session.date_debut,
              dateFin: session.date_fin,
              inscription: sa,
              title: session.nom,
              type_session: session.type_session,
              typeApprenant: apprenant.type_apprenant,
              heuresPresentielRequis: apprenant.heures_presentiel ?? null,
            });


            if (agendaDays.length === 0) continue;

            // Libellé formation cohérent avec le type d'apprenant
            const t = (apprenant.type_apprenant || '').toLowerCase();
            const isTaxi = t.includes('taxi');
            const isVTC = !isTaxi && (t.includes('vtc') || t === 'va' || t === 'va-e');
            const formationLabel = session.nom
              || (isTaxi ? 'Formation TAXI' : isVTC ? 'Formation VTC' : 'Formation');

            const res = generateEmargementIndividuelPDF(
              {
                formation: formationLabel,
                dateDebut: session.date_debut,
                dateFin: session.date_fin,
                lieu: session.lieu || '86 route de genas 69003 Lyon',
                formateurs: formateursFinaux,
              },
              {
                nom: apprenant.nom,
                prenom: apprenant.prenom,
                type_apprenant: apprenant.type_apprenant || '',
                telephone: apprenant.telephone || '',
              },
              agendaDays,
            );
            if (res?.blob) {
              await saveEmargementToCRM({
                apprenantId: apprenant.id,
                fileName: res.fileName,
                blob: res.blob,
                titre: `Feuille d'émargement — ${formationLabel}`,
                dateRef: session.date_debut,
              });
            }
            generated++;
            // Petit délai entre téléchargements pour éviter blocage navigateur
            if (sessionsToUse.length > 1) await new Promise(r => setTimeout(r, 400));
          }
          if (generated === 0) {
            toast.error("Aucun jour d'émargement trouvé pour cette/ces session(s).");
            return;
          }
        } else {
          // Pas de session : générer depuis les dates de l'apprenant (fallback FC)
          const dateDebut = apprenant.date_debut_formation || new Date().toISOString().split('T')[0];
          const dateFin = apprenant.date_fin_formation || dateDebut;
          const formation = apprenant.type_apprenant
            ? apprenant.type_apprenant.toUpperCase().includes('TAXI') ? 'FORMATION CONTINUE TAXI' : 'FORMATION CONTINUE VTC'
            : 'FORMATION CONTINUE';

          const res = generateEmargementPDF(
            {
              title: formation,
              formation,
              dateDebut,
              dateFin,
              lieu: '86 route de genas 69003 Lyon',
              formateurs: ['Naoufal GUENICHI'],
            },
            [{ id: 0, nom: apprenant.nom, prenom: apprenant.prenom }]
          );
          if (res?.blob) {
            await saveEmargementToCRM({
              apprenantId: apprenant.id,
              fileName: res.fileName,
              blob: res.blob,
              titre: `Feuille d'émargement — ${formation}`,
              dateRef: dateDebut,
            });
          }
        }
        toast.success("Feuille d'émargement générée");
      }
    } catch (error) {
      console.error('Erreur génération PDF:', error);
      toast.error((error as any)?.name === 'AttestationJalonsIndisponibles' ? (error as Error).message : "Erreur lors de la génération du document");
    } finally {
      setGeneratingDoc(null);
    }
  };

  // Attestation de fin : dates = première/dernière signature d'émargement enregistrée (feuilles masquées exclues).
  const genererAttestationFin = async (returnBlob = false) => {
    const { data: saRows, error: sessionsError } = await supabase
      .from('session_apprenants')
      .select('session_id, liste_attente, emargements_exclus, date_debut, date_fin, date_fin_personnalisee, sessions(id, nom, types_apprenant, heures_total, statut, type_session, heure_debut, heure_fin, date_debut, date_fin)')
      .eq('apprenant_id', apprenant.id);
    if (sessionsError) throw sessionsError;
    const inscriptions = (saRows || []).filter((r: any) => r.liste_attente !== true && r.emargements_exclus !== true && r.sessions && !/annul/i.test(r.sessions.statut || ''));
    const sessions = inscriptions.map((r: any) => ({ ...r.sessions,
      date_debut: [r.sessions.date_debut, r.date_debut].filter(Boolean).sort().at(-1),
      date_fin: [r.sessions.date_fin, r.date_fin_personnalisee || r.date_fin].filter(Boolean).sort()[0],
    }));
    const { data: em, error: emError } = await supabase
      .from('emargements_fc')
      .select('date_emargement, signature_data_url, absent, masque')
      .eq('apprenant_id', apprenant.id)
      .eq('masque', false);
    if (emError) throw emError; // erreur de lecture : aucune date inventée
    const dates = (em || []).filter((e: any) => aImageSignatureEmargement(e) && e.absent !== true).map((e: any) => String(e.date_emargement).slice(0, 10)).sort();
    const datesSignatures = dates.length ? { debut: dates[0], fin: dates[dates.length - 1] } : null;
    const pratiqueDurations = await fetchPratiqueSlotDetails(apprenant.id);
    return generateAttestationFinFormation(apprenant, sessions, [], pratiqueDurations, { datesSignatures, returnBlob });
  };

  const handleSendAttestationFinByEmail = async () => {
    if (!apprenant.email) { toast.error("Cet apprenant n'a pas d'adresse email"); return; }
    if (!window.confirm(`Envoyer l'attestation de fin de formation à ${apprenant.email} ?`)) return;
    setSendingEmail('fin-formation');
    try {
      const result = (await genererAttestationFin(true)) as { blob: Blob; fileName: string } | void as any;
      if (!(result as any)?.blob) throw new Error("Impossible de générer le PDF");
      const bytes = new Uint8Array(await result.blob.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
      const htmlBody = `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;"><p>Bonjour ${apprenant.prenom} ${apprenant.nom},</p><p>Veuillez trouver ci-joint votre <strong>attestation de fin de formation</strong>.</p><p>Cordialement,<br/>L'équipe FTRANSPORT</p><p style="font-size:13px;color:#6b7280">FTRANSPORT – 86 Route de Genas, 69003 Lyon – 04 28 29 60 91 – contact@ftransport.fr</p></div>`;
      const { error } = await supabase.functions.invoke('send-document-email', {
        body: { apprenantId: apprenant.id, recipientEmail: apprenant.email, recipientName: `${apprenant.prenom} ${apprenant.nom}`,
          subject: 'Votre attestation de fin de formation', htmlBody, attachmentName: result.fileName,
          attachmentBase64: btoa(binary), attachmentContentType: 'application/pdf' },
      });
      if (error) throw error;
      toast.success(`Attestation envoyée par email à ${apprenant.email}`);
    } catch (error: any) {
      toast.error(`Erreur lors de l'envoi : ${error?.message || 'inconnue'}`);
    } finally { setSendingEmail(null); }
  };

  const handleSendAttestationFCByEmail = async () => {
    if (!apprenant.email) {
      toast.error("Cet apprenant n'a pas d'adresse email");
      return;
    }
    setSendingEmail('attestation-fc');
    try {
      const ctrl = await controlerAttestationFC(apprenant.id);
      if (!ctrl.autorise) { toast.error(messageRefusAttestationFC(ctrl)); return; }
      const typeApp = `${apprenant.type_apprenant || ''} ${apprenant.formation_choisie || ''}`.toUpperCase();
      const formation: 'VTC' | 'TAXI' = typeApp.includes('TAXI') ? 'TAXI' : 'VTC';
      const dateFin = apprenant.date_fin_formation || apprenant.date_debut_formation || new Date().toISOString().split('T')[0];

      const result = await generateAttestationFCVTC({
        apprenantId: apprenant.id,
        nom: apprenant.nom,
        prenom: apprenant.prenom,
        dateFin,
        dateDebut: apprenant.date_debut_formation,
        adresse: apprenant.adresse || apprenant.financeur_adresse,
        codePostal: apprenant.code_postal || apprenant.financeur_code_postal,
        ville: apprenant.ville || apprenant.financeur_ville,
        telephone: apprenant.telephone,
        email: apprenant.email,
        dateNaissance: apprenant.date_naissance,
        formation,
      }, { returnBlob: true });

      if (!result?.blob) throw new Error("Impossible de générer le PDF");

      const arrayBuffer = await result.blob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
      }
      const base64 = btoa(binary);

      const subject = `Votre attestation de formation continue ${formation}`;
      const htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #1a1a2e; padding: 20px; text-align: center;">
            <h1 style="color: #ffffff; margin: 0;">FTRANSPORT</h1>
            <p style="color: #e0e0e0; margin: 5px 0 0;">Centre de formation VTC & TAXI</p>
          </div>
          <div style="padding: 30px; background-color: #ffffff;">
            <p>Bonjour ${apprenant.prenom} ${apprenant.nom},</p>
            <p>Veuillez trouver ci-joint votre <strong>attestation de formation continue ${formation}</strong> (valable 5 ans).</p>
            <p>Conservez précieusement ce document, il pourra vous être demandé lors d'un contrôle.</p>
            <p>Cordialement,<br/>L'équipe FTRANSPORT</p>
          </div>
          <div style="background-color: #f3f4f6; padding: 20px; text-align: center; font-size: 13px; color: #6b7280;">
            <p><strong>FTRANSPORT</strong> – 86 Route de Genas, 69003 Lyon</p>
            <p>📞 04 28 29 60 91 | 📧 contact@ftransport.fr</p>
          </div>
        </div>
      `;

      const { error } = await supabase.functions.invoke('send-document-email', {
        body: {
          apprenantId: apprenant.id,
          recipientEmail: apprenant.email,
          recipientName: `${apprenant.prenom} ${apprenant.nom}`,
          subject,
          htmlBody,
          attachmentName: result.fileName,
          attachmentBase64: base64,
          attachmentContentType: 'application/pdf',
        },
      });
      if (error) throw error;
      toast.success(`Attestation envoyée par email à ${apprenant.email}`);
    } catch (error: any) {
      console.error('Erreur envoi email:', error);
      toast.error(`Erreur lors de l'envoi : ${error?.message || 'inconnue'}`);
    } finally {
      setSendingEmail(null);
    }
  };

  const handleSendFactureByEmail = async (facture: any) => {
    if (!apprenant.email) {
      toast.error("Aucun email renseigné pour cet apprenant");
      return;
    }
    setSendingEmail(`facture-${facture.id}`);
    try {
      const t = `${apprenant.type_apprenant || ''} ${apprenant.formation_choisie || ''}`.toUpperCase();
      const formation: 'VTC' | 'TAXI' = t.includes('TAXI') ? 'TAXI' : 'VTC';
      const montantTTC = Number(facture.montant_ttc || 0);
      const tvaTaux = Number(facture.tva_taux || 0);
      const montantHT = Number(facture.montant_ht || (tvaTaux > 0 ? montantTTC / (1 + tvaTaux / 100) : montantTTC));

      const result = await generateFactureFC({
        numero: facture.numero,
        dateEmission: facture.date_emission,
        dateEcheance: facture.date_echeance,
        apprenant: {
          nom: apprenant.nom,
          prenom: apprenant.prenom,
          adresse: apprenant.adresse,
          code_postal: apprenant.code_postal,
          ville: apprenant.ville,
          email: apprenant.email,
          telephone: apprenant.telephone,
        },
        financeur: null,
        destinataireEnregistre: destinataireFactureFige(facture),
        formation,
        designation: `Formation continue ${formation}`,
        montantHT,
        tvaTaux,
        acquittee: facture.statut === 'paye',
        dateAcquittement: facture.date_paiement,
      }, { returnBlob: true });

      if (!result?.blob) throw new Error("Impossible de générer le PDF");

      const arrayBuffer = await result.blob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
      }
      const base64 = btoa(binary);

      const subject = `Votre facture N° ${facture.numero}`;
      const htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #1a1a2e; padding: 20px; text-align: center;">
            <h1 style="color: #ffffff; margin: 0;">FTRANSPORT</h1>
            <p style="color: #e0e0e0; margin: 5px 0 0;">Centre de formation VTC & TAXI</p>
          </div>
          <div style="padding: 30px; background-color: #ffffff;">
            <p>Bonjour ${apprenant.prenom} ${apprenant.nom},</p>
            <p>Veuillez trouver ci-joint votre facture <strong>N° ${facture.numero}</strong> d'un montant de <strong>${montantTTC.toFixed(2).replace('.', ',')} € TTC</strong>.</p>
            <p>Cordialement,<br/>L'équipe FTRANSPORT</p>
          </div>
          <div style="background-color: #f3f4f6; padding: 20px; text-align: center; font-size: 13px; color: #6b7280;">
            <p><strong>FTRANSPORT</strong> – 86 Route de Genas, 69003 Lyon</p>
            <p>📞 04 28 29 60 91 | 📧 contact@ftransport.fr</p>
          </div>
        </div>
      `;

      const { error } = await supabase.functions.invoke('send-document-email', {
        body: {
          apprenantId: apprenant.id,
          recipientEmail: apprenant.email,
          recipientName: `${apprenant.prenom} ${apprenant.nom}`,
          subject,
          htmlBody,
          attachmentName: result.fileName || `Facture_${facture.numero}.pdf`,
          attachmentBase64: base64,
          attachmentContentType: 'application/pdf',
        },
      });
      if (error) throw error;
      toast.success(`Facture envoyée à ${apprenant.email}`);
    } catch (error: any) {
      console.error('Erreur envoi facture:', error);
      toast.error(`Erreur lors de l'envoi : ${error?.message || 'inconnue'}`);
    } finally {
      setSendingEmail(null);
    }
  };

  const { data: uploadedDocs, refetch: refetchDocs } = useQuery({
    queryKey: ['formation-docs-uploaded', apprenant.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('documents_inscription')
        .select('*')
        .eq('apprenant_id', apprenant.id)
        .in('type_document', ['emargement', 'attestation-fin-formation', 'facture-fc'])
        .order('created_at', { ascending: false });
      return data || [];
    },
  });

  const facturesArchivees = (uploadedDocs || []).filter((d: any) => d.type_document === 'facture-fc');

  // Factures émises depuis le module Factures (table factures)
  const { data: facturesEmises } = useQuery({
    queryKey: ['apprenant-factures-emises', apprenant.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('factures')
        .select('id, numero, date_emission, montant_ttc, statut, client_nom, created_at, client_adresse, client_siret')
        .eq('apprenant_id', apprenant.id)
        .order('date_emission', { ascending: false });
      return data || [];
    },
  });

  const handleUploadFile = async (docId: string, file: File) => {
    setUploadingDoc(docId);
    try {
      const ext = file.name.split('.').pop();
      const filePath = `${apprenant.id}/${docId}-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('documents-inscription')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('documents-inscription')
        .getPublicUrl(filePath);

      const titlesMap: Record<string, string> = {
        'emargement': "Feuille d'émargement",
        'attestation-fin-formation': "Attestation de fin de formation",
      };

      await supabase.from('documents_inscription').insert({
        apprenant_id: apprenant.id,
        titre: titlesMap[docId] || docId,
        nom_fichier: file.name,
        type_document: docId,
        url: publicUrl,
        statut: 'valide',
      });

      toast.success("Document uploadé avec succès");
      refetchDocs();
      queryClient.invalidateQueries({ queryKey: ['formation-docs-uploaded', apprenant.id] });
    } catch (error) {
      console.error('Erreur upload:', error);
      toast.error("Erreur lors de l'upload du document");
    } finally {
      setUploadingDoc(null);
    }
  };

  const getUploadedDoc = (docId: string) =>
    uploadedDocs?.find(d => d.type_document === docId);

  const documents = [
    {
      id: 'bienvenue',
      title: "Document de Bienvenue",
      description: "Guide d'inscription avec le lien vers les étapes à suivre",
      status: 'disponible',
      type: 'bienvenue' as const,
      icon: Mail,
    },
    {
      id: 'inscription',
      title: "Attestation d'inscription",
      description: "Confirme l'inscription de l'apprenant à la formation",
      status: 'disponible',
      type: 'inscription' as const,
      icon: FileText,
    },
    {
      id: 'fin-formation',
      title: "Attestation de fin de formation",
      description: "Délivrée à la fin du parcours de formation",
      // Le PDF lit les sessions inscrites / dates e-learning enregistrées : il
      // reste disponible dès qu'une de ces sources existe (aucune date inventée).
      status: (apprenant.date_fin_formation || apprenant.date_examen_pratique || apprenant.date_fin_cours_en_ligne || sortedSessions.length > 0) ? 'disponible' : 'en_attente',
      type: 'fin-formation' as const,
      icon: FileText,
    },
    {
      id: 'emargement',
      title: "Feuille d'émargement",
      description: "Feuille de présence de la session de formation",
      status: 'disponible',
      type: 'emargement' as const,
      icon: ClipboardList,
    },
    {
      id: 'france-travail',
      title: "Attestation France Travail",
      description: "Choisir le formulaire reçu de France Travail : dates de stage, heures, date du jour et cachet remplis",
      status: 'disponible',
      type: 'france-travail' as const,
      icon: FileText,
    },
    {
      id: 'progression',
      title: "Fiche de progression e-learning",
      description: "Suivi detaille module par module avec quiz, dates, durees et scores",
      status: 'disponible',
      type: 'progression' as const,
      icon: BarChart3,
    },
    {
      id: 'attestation-fc',
      title: (() => {
        const t = `${apprenant.type_apprenant || ''} ${apprenant.formation_choisie || ''}`.toUpperCase();
        const f = t.includes('TAXI') ? 'TAXI' : 'VTC';
        return `Attestation Formation Continue ${f}`;
      })(),
      description: "Attestation officielle de formation continue obligatoire (valable 5 ans)",
      status: 'disponible',
      type: 'attestation-fc' as const,
      icon: FileText,
    },
  ];

  return (
    <>
    <input type="file" accept="application/pdf,.pdf" className="hidden" ref={ftInputRef}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void remplirFT(f); }} />
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="w-5 h-5" />
          Documents de Formation
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="mb-4 space-y-4">
          <Button variant="outline" onClick={() => setShowTrainingContract(v => !v)}><FileText className="h-4 w-4 mr-2" />Contrat de formation</Button>
          {showTrainingContract && <ContratFormationSection key={apprenant.id} apprenant={apprenant} />}
        </div>
        <div className="space-y-4">
          {documents.map((doc) => {
            const canUpload = doc.id === 'emargement' || doc.id === 'attestation-fin-formation' || doc.id === 'fin-formation';
            const uploadedDoc = canUpload ? getUploadedDoc(doc.id === 'fin-formation' ? 'attestation-fin-formation' : doc.id) : null;
            const uploadKey = doc.id === 'fin-formation' ? 'attestation-fin-formation' : doc.id;

            return (
              <div
                key={doc.id}
                className="border rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <doc.icon className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <h4 className="font-medium">{doc.title}</h4>
                      <p className="text-sm text-muted-foreground">{doc.description}</p>
                      {/* Sélecteur de session pour l'émargement */}
                      {doc.id === 'emargement' && sortedSessions.length > 0 && (
                        <div className="flex items-center gap-2 mt-2">
                          <CalendarDays className="w-3.5 h-3.5 text-muted-foreground" />
                          <Select value={selectedSessionId} onValueChange={setSelectedSessionId}>
                            <SelectTrigger className="h-7 text-xs w-56">
                              <SelectValue placeholder="Choisir une session" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__all__">Toutes les sessions</SelectItem>
                              {upcomingSessions.length > 0 && (
                                <SelectGroup>
                                  <SelectLabel className="text-xs text-primary">📅 À venir</SelectLabel>
                                  {upcomingSessions.map((sa, i) => {
                                    const s = sa.sessions as any;
                                    if (!s) return null;
                                    const label = s.nom || s.type_session || `Session ${i + 1}`;
                                    const dateLabel = s.date_debut ? ` · ${s.date_debut}` : '';
                                    return (
                                      <SelectItem key={s.id} value={s.id}>
                                        {i === 0 ? '⭐ ' : ''}{label}{dateLabel}
                                      </SelectItem>
                                    );
                                  })}
                                </SelectGroup>
                              )}
                              {upcomingSessions.length > 0 && pastSessions.length > 0 && (
                                <SelectSeparator />
                              )}
                              {pastSessions.length > 0 && (
                                <SelectGroup>
                                  <SelectLabel className="text-xs text-muted-foreground">🕐 Passées</SelectLabel>
                                  {pastSessions.map((sa, i) => {
                                    const s = sa.sessions as any;
                                    if (!s) return null;
                                    const label = s.nom || s.type_session || `Session ${i + 1}`;
                                    const dateLabel = s.date_debut ? ` · ${s.date_debut}` : '';
                                    return (
                                      <SelectItem key={s.id} value={s.id} className="text-muted-foreground">
                                        {label}{dateLabel}
                                      </SelectItem>
                                    );
                                  })}
                                </SelectGroup>
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      {uploadedDoc && (
                        <p className="text-xs text-primary mt-0.5">✓ Fichier importé : {uploadedDoc.nom_fichier}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.status === 'disponible' && (
                      <>
                        <Badge variant="outline" className="text-primary border-primary">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Disponible
                        </Badge>
                        {doc.id === 'emargement' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setShowEmargementSigner((v) => !v)}
                          >
                            <PenTool className="w-4 h-4 mr-2" />
                            {showEmargementSigner ? 'Masquer signatures' : 'Voir les signatures'}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          onClick={() => handleGenerateAttestation(doc.type)}
                          disabled={generatingDoc === doc.type}
                        >
                          <Download className="w-4 h-4 mr-2" />
                          {generatingDoc === doc.type ? 'Génération...' : 'Générer'}
                        </Button>
                        {doc.type === 'fin-formation' && (
                          <Button size="sm" variant="outline" onClick={handleSendAttestationFinByEmail}
                            disabled={sendingEmail === 'fin-formation' || !apprenant.email}
                            title={!apprenant.email ? "Aucune adresse email" : `Envoyer à ${apprenant.email}`}>
                            <Send className="w-4 h-4 mr-2" />
                            {sendingEmail === 'fin-formation' ? 'Envoi...' : 'Envoyer par email'}
                          </Button>
                        )}
                        {doc.id === 'attestation-fc' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={handleSendAttestationFCByEmail}
                            disabled={sendingEmail === 'attestation-fc' || !apprenant.email}
                            title={!apprenant.email ? "Aucune adresse email" : `Envoyer à ${apprenant.email}`}
                          >
                            <Send className="w-4 h-4 mr-2" />
                            {sendingEmail === 'attestation-fc' ? 'Envoi...' : 'Envoyer par email'}
                          </Button>
                        )}
                      </>
                    )}
                    {doc.status === 'en_attente' && (
                      <Badge variant="secondary">En attente</Badge>
                    )}
                    {doc.status === 'non_applicable' && (
                      <Badge variant="outline" className="text-muted-foreground">Non applicable</Badge>
                    )}

                    {/* Bouton upload pour les docs qu'on peut importer depuis l'ordinateur */}
                    {canUpload && (
                      <>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                          className="hidden"
                          ref={(el) => { fileInputRefs.current[uploadKey] = el; }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUploadFile(uploadKey, file);
                            e.target.value = '';
                          }}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => fileInputRefs.current[uploadKey]?.click()}
                          disabled={uploadingDoc === uploadKey}
                        >
                          <Upload className="w-4 h-4 mr-2" />
                          {uploadingDoc === uploadKey ? 'Import...' : 'Importer'}
                        </Button>
                        {uploadedDoc && (
                          <Button
                            size="sm"
                            variant="ghost"
                            asChild
                          >
                            <a href={uploadedDoc.url} target="_blank" rel="noopener noreferrer">
                              <Eye className="w-4 h-4 mr-1" />
                              Voir
                            </a>
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
                {doc.id === 'emargement' && showEmargementSigner && (
                  <div className="border-t bg-background p-4">
                    <EmargementsSignesViewer readOnly apprenantId={apprenant.id} completed={true} onComplete={() => {}} />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {facturesArchivees.length > 0 && (
          <div className="mt-6">
            <h4 className="font-medium mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Factures Formation Continue ({facturesArchivees.length})
            </h4>
            <div className="space-y-2">
              {facturesArchivees.map((f: any) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                      <FileText className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">{f.titre}</p>
                      <p className="text-xs text-muted-foreground">{f.nom_fichier}</p>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" asChild>
                    <a href={f.url} target="_blank" rel="noopener noreferrer">
                      <Eye className="w-4 h-4 mr-1" />
                      Voir
                    </a>
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {facturesEmises && facturesEmises.length > 0 && (
          <div className="mt-6">
            <h4 className="font-medium mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Factures émises ({facturesEmises.length})
            </h4>
            <div className="space-y-2">
              {facturesEmises.map((f: any) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                      <FileText className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">Facture N° {f.numero}</p>
                      <p className="text-xs text-muted-foreground">
                        {f.client_nom} · {f.date_emission ? new Date(f.date_emission).toLocaleDateString('fr-FR') : ''} · {Number(f.montant_ttc || 0).toFixed(2)} € TTC
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={f.statut === 'paye' ? 'default' : 'secondary'}>
                      {f.statut === 'paye' ? 'Payée' : f.statut === 'en_attente' ? 'En attente' : f.statut}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleSendFactureByEmail(f)}
                      disabled={sendingEmail === `facture-${f.id}` || !apprenant.email}
                      title={!apprenant.email ? "Aucune adresse email" : `Envoyer à ${apprenant.email}`}
                    >
                      <Send className="w-4 h-4 mr-2" />
                      {sendingEmail === `facture-${f.id}` ? 'Envoi...' : 'Envoyer par email'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
    </>
  );
}

