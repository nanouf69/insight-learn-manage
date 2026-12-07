import { datesVtcAVenir, datesTaxiAVenir, sessionsAVenir, SESSIONS_VTC, SESSIONS_TAXI } from "@/lib/sessionsCatalogue";
import { planDestinatairesDevis, envoyerDevisAuxDestinataires, emailValide, type JournalDevis, type Destinataire, type ResultatDestinataire } from "@/lib/devisDestinataires";
import { useState, useRef, useEffect } from "react";
import { FileText, Download, Plus, Trash2, Eye, CheckCircle2, XCircle, Clock, Receipt, PenLine, RotateCcw, Send, FileDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { organisationsDepuisFinanceurs, type OrganisationDevis } from "@/lib/devisOrganisationsApprenants";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ContratLocationSection } from "./ContratLocationSection";
import { ContratFormationSection } from "./ContratFormationSection";
import { appliquerChampsVides, champsSourcesFcTaxi } from "@/lib/contratFormation/prefillFcTaxi";
import { joursSessionsFc, type JourSessionFc, type SessionFcRow } from "@/lib/devisSessionsFc";
import { toast } from "sonner";
import { format, parseISO, isValid, parse } from "date-fns";
import { fr } from "date-fns/locale";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon } from "lucide-react";
import jsPDF from "jspdf";
import { buildCanonicalDevisPDF } from "@/lib/pdf/devis-canonical";
import { buildDevisFcTaxiPdf, manquesDevisFcTaxi, MEDIATEUR_FC_TAXI, modeleFcTaxiPdf, mailDevisFcTaxi, chargerFontesUnicode, ecartPrixFcTaxi, type ModeSignatureFcTaxi } from "@/lib/pdf/devis-fc-taxi";
import { saveAs } from "file-saver";
import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import { devisPratiqueDates, type DevisPratiquePlanning } from "@/lib/devisPratiqueDates";
import { devisDatesSignature, formatDevisDate } from "@/lib/devisDatesSignature";
import { SERVICES_CATALOGUE_DEVIS, appliquerPrestationDevis } from "@/lib/devisServicesCatalogue";
import { PreuveConsentementFc } from "@/components/devis/PreuveConsentementFc";
import { dureeDevisElearning, formationDevisAvecDuree } from "@/lib/devisDureesElearning";
import type { TrainingContract } from "@/lib/contratFormation/model";
import { emptyPratique, validateContract, pratiqueRecap } from "@/lib/contratFormation/model";
import { newTrainingContract } from "@/lib/contratFormation/prefill";
import { buildDevisContratSnapshot, devisValantContrat, draftFromSnapshot, parseDevisContratSnapshot } from "@/lib/contratFormation/devisContrat";

export const DEVIS_VALANT_CONTRAT_ACTIF = false;
import { renderContractInto } from "@/lib/contratFormation/pdf";
import { pagesContratDansDevis } from "@/lib/devisContratRoutage";
import { pdfPriveDepuisUrlSignee } from "@/lib/ouvrirPdfPrive";

async function getSignedDevisUrl(fichierUrl: string | null, download = false): Promise<string | null> {
  if (!fichierUrl) return null;
  // Extract storage path after "/devis/"
  const match = fichierUrl.match(/\/devis\/(.+)$/);
  const path = match ? decodeURIComponent(match[1]) : fichierUrl;
  const { data, error } = await supabase.storage
    .from("devis")
    .createSignedUrl(path, 3600, download ? { download: true } : undefined);
  if (error || !data?.signedUrl) {
    console.error("Signed URL error:", error);
    return null;
  }
  return data.signedUrl;
}

function devisStoragePath(fichierUrl: string | null): string | null {
  if (!fichierUrl) return null;
  const match = fichierUrl.match(/\/devis\/(.+)$/);
  return match ? decodeURIComponent(match[1]) : fichierUrl;
}

async function devisFileExists(fichierUrl: string | null): Promise<boolean> {
  const path = devisStoragePath(fichierUrl);
  if (!path) return false;
  const { data, error } = await supabase.storage.from("devis").createSignedUrl(path, 60);
  return !error && !!data?.signedUrl;
}


function DevisHistorique({ apprenantId, apprenant }: { apprenantId: string; apprenant?: any }) {
  const [sendingId, setSendingId] = useState<string | null>(null);

  const envoyerParMail = async (d: any) => {
    if (!apprenant?.email) {
      toast.error("L'apprenant n'a pas d'email");
      return;
    }
    setSendingId(d.id);
    try {
      const url = await getSignedDevisUrl(d.fichier_url);
      if (!url) throw new Error("Fichier introuvable");
      const blob = await pdfPriveDepuisUrlSignee(url);
      const buf = await blob.arrayBuffer();
      let bin = "";
      const b = new Uint8Array(buf);
      for (let i = 0; i < b.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + 0x8000)) as any);
      }
      const b64 = btoa(bin);
      const signLink = d.token ? `${window.location.origin}/devis?token=${d.token}` : null;
      const subject = `Votre devis FTRANSPORT — ${d.modele}`;
      const htmlBody = `<p>Bonjour ${apprenant.prenom || ''} ${apprenant.nom || ''},</p>
<p>Veuillez trouver ci-joint votre devis${d.montant ? ` d'un montant de <strong>${d.montant}</strong>` : ''}.</p>
${d.dates_formation ? `<p>Dates de formation : <strong>${d.dates_formation}</strong></p>` : ''}
${d.date_validite ? `<p>Valide jusqu'au ${format(new Date(d.date_validite), "dd/MM/yyyy", { locale: fr })}.</p>` : ''}
${signLink ? `<p>Pour signer votre devis en ligne : <a href="${signLink}">${signLink}</a></p>` : ''}
<p>Pour toute question : 04.28.29.60.91 — contact@ftransport.fr</p>
<p>Cordialement,<br/>FTRANSPORT</p>`;
      for (const to of [apprenant.email, "contact@ftransport.fr"]) {
        await supabase.functions.invoke("send-document-email", {
          body: {
            recipientEmail: to,
            recipientName: `${apprenant.prenom || ''} ${apprenant.nom || ''}`.trim(),
            subject,
            htmlBody,
            attachmentName: `devis-${d.modele}-${d.id}.pdf`,
            attachmentBase64: b64,
            attachmentContentType: "application/pdf",
          },
        });
      }
      toast.success(`Devis envoyé à ${apprenant.email}`);
    } catch (e: any) {
      console.error(e);
      toast.error("Envoi impossible: " + (e?.message || e));
    } finally {
      setSendingId(null);
    }
  };

  const [devisEnvoyes, setDevisEnvoyes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fileStatus, setFileStatus] = useState<Record<string, { fichier: boolean; signe: boolean }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const uploadInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const checkFiles = async (rows: any[]) => {
    const entries = await Promise.all(
      rows.map(async (d) => [
        d.id,
        {
          fichier: await devisFileExists(d.fichier_url),
          signe: d.devis_signe_url ? await devisFileExists(d.devis_signe_url) : false,
        },
      ] as const)
    );
    setFileStatus(Object.fromEntries(entries));
  };

  const loadDevis = async () => {
    const { data } = await supabase
      .from("devis_envois")
      .select("*")
      .eq("apprenant_id", apprenantId)
      .order("created_at", { ascending: false });
    const rows = data || [];
    setDevisEnvoyes(rows);
    setLoading(false);
    checkFiles(rows);
  };

  useEffect(() => {
    loadDevis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apprenantId]);

  // Recharger manuellement le PDF (signé ou non) quand le fichier est introuvable
  const rechargerPdf = async (d: any, file: File, asSigned: boolean) => {
    setBusyId(d.id);
    try {
      const ext = (file.name.split(".").pop() || "pdf").toLowerCase();
      if (asSigned && d.signed_at && d.devis_signe_url && await devisFileExists(d.devis_signe_url)) {
        throw new Error("un PDF signé existe déjà pour ce devis : il n'est jamais remplacé");
      }
      const unique = crypto.randomUUID();
      const path = asSigned ? `signes/${d.id}_${unique}.${ext}` : `devis/${d.id}_${unique}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("devis")
        .upload(path, file, { contentType: file.type || "application/pdf", upsert: false });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from("devis").getPublicUrl(path);
      const publicUrl = pub.publicUrl;

      const update: any = asSigned
        ? { devis_signe_url: publicUrl, statut: "signe", signed_at: d.signed_at || new Date().toISOString() }
        : { fichier_url: publicUrl };
      const { error: updErr } = await supabase.from("devis_envois").update(update).eq("id", d.id);
      if (updErr) throw updErr;

      toast.success(asSigned ? "Devis signé rechargé" : "Devis rechargé");
      await loadDevis();
    } catch (e: any) {
      console.error(e);
      toast.error("Rechargement impossible : " + (e?.message || e));
    } finally {
      setBusyId(null);
    }
  };

  // Remettre le devis en attente de signature et fournir un nouveau lien
  const relancerSignature = async (d: any) => {
    if (d.signed_at || d.devis_signe_url || d.statut === "signe") {
      toast.error("Ce devis est déjà signé : la preuve de signature est conservée. Créez un nouveau devis si nécessaire.");
      return;
    }
    setBusyId(d.id);
    try {
      const token = d.token || crypto.randomUUID().replace(/-/g, "");
      const { error } = await supabase
        .from("devis_envois")
        .update({ token, devis_signe_url: null, signed_at: null, statut: "en_attente" })
        .eq("id", d.id);
      if (error) throw error;
      const link = `${window.location.origin}/devis?token=${token}`;
      await navigator.clipboard.writeText(link).catch(() => {});
      toast.success("Devis remis en attente — lien de signature copié");
      await loadDevis();
      window.open(link, "_blank");
    } catch (e: any) {
      console.error(e);
      toast.error("Impossible de relancer la signature : " + (e?.message || e));
    } finally {
      setBusyId(null);
    }
  };

  if (loading || devisEnvoyes.length === 0) return null;


  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Clock className="w-4 h-4 text-muted-foreground" />
          Devis envoyés ({devisEnvoyes.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {devisEnvoyes.map((d) => (
            <div key={d.id} className="p-2 rounded-lg bg-muted/30 text-sm space-y-2">
              <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-muted-foreground" />
                <div>
                  <p className="font-medium">{d.modele}</p>
                  <p className="text-xs text-muted-foreground">
                    Envoyé le {format(new Date(d.created_at), "dd/MM/yyyy à HH:mm", { locale: fr })}
                    {d.montant && ` — ${d.montant}`}
                  </p>
                  {(d.date_devis || d.date_validite) && (
                    <p className="text-xs text-muted-foreground">
                      {d.date_devis && `Devis du ${format(new Date(d.date_devis), "dd/MM/yyyy", { locale: fr })}`}
                      {d.date_devis && d.date_validite && ' · '}
                      {d.date_validite && `valide jusqu'au ${format(new Date(d.date_validite), "dd/MM/yyyy", { locale: fr })}`}
                    </p>
                  )}
                  {d.dates_formation && (
                    <p className="text-xs text-primary font-medium">📅 {d.dates_formation}</p>
                  )}
                  {fileStatus[d.id] && !fileStatus[d.id].fichier && !fileStatus[d.id].signe && (
                    <p className="text-xs text-destructive font-medium">
                      ⚠️ PDF introuvable — rechargez le document ou relancez la signature
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                {d.statut === "signe" ? (
                  <Badge variant="default" className="bg-green-600 text-xs">Signé</Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs">En attente</Badge>
                )}
                {fileStatus[d.id] && !fileStatus[d.id].fichier && !fileStatus[d.id].signe && (
                  <>
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      className="hidden"
                      ref={(el) => { uploadInputs.current[d.id] = el; }}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) rechargerPdf(d, f, d.statut === "signe" || !!d.signed_at);
                      }}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === d.id}
                      title="Recharger le PDF du devis"
                      className="bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300"
                      onClick={() => uploadInputs.current[d.id]?.click()}
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      {busyId === d.id ? "Envoi..." : "Recharger le PDF"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === d.id}
                      title="Remettre en attente et générer un lien de signature"
                      onClick={() => relancerSignature(d)}
                    >
                      <RotateCcw className="w-3 h-3 mr-1" /> Re-signer
                    </Button>
                  </>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  title="Voir / télécharger le devis"
                  onClick={async () => {
                    const url = await getSignedDevisUrl(d.fichier_url);
                    if (url) window.open(url, "_blank");
                    else toast.error("Impossible d'ouvrir le devis");
                  }}
                >
                  <Eye className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Télécharger"
                  onClick={async () => {
                    const url = await getSignedDevisUrl(d.fichier_url, true);
                    if (url) {
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `devis-${d.modele}-${d.id}.pdf`;
                      a.click();
                    } else toast.error("Téléchargement impossible");
                  }}
                >
                  <Download className="w-3 h-3" />
                </Button>
                {d.statut === "signe" && d.devis_signe_url && (
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Voir devis signé"
                    onClick={async () => {
                      const url = await getSignedDevisUrl(d.devis_signe_url);
                      if (url) window.open(url, "_blank");
                    }}
                  >
                    <FileDown className="w-3 h-3 text-green-600" />
                  </Button>
                )}
                {d.statut !== "signe" && d.token && (
                  <Button
                    variant="outline"
                    size="sm"
                    title="Lien de signature"
                    onClick={() => {
                      const link = `${window.location.origin}/devis?token=${d.token}`;
                      navigator.clipboard.writeText(link);
                      toast.success("Lien de signature copié");
                      window.open(link, "_blank");
                    }}
                  >
                    <PenLine className="w-3 h-3 mr-1" /> Signer
                  </Button>
                )}
                {apprenant?.email && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={sendingId === d.id}
                    title={`Envoyer par mail à ${apprenant.email}`}
                    onClick={() => envoyerParMail(d)}
                    className="bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200"
                  >
                    <Send className="w-3 h-3 mr-1" />
                    {sendingId === d.id ? "Envoi..." : "Envoyer par mail"}
                  </Button>
                )}
              </div>
              </div>
              <PreuveConsentementFc consentements={d.consentements} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

interface DevisSectionProps {
  apprenant: any;
}

interface LigneDevis {
  id: string;
  designation: string;
  quantite: number;
  prixUnitaire: number;
}

// ─── DEVIS TEMPLATES DOCX ───
export const DEVIS_TEMPLATES = [
  { id: "vtc_complet", label: "Formation VTC complète (théorique + pratique)", file: "Devis_VTC_complet.docx", prix: 1499, emailId: "devis-vtc-complet" },
  { id: "vtc_elearning", label: "Formation VTC E-learning", file: "Devis_VTC_elearning.docx", prix: 1099, emailId: "devis-vtc-elearning" },
  { id: "taxi_elearning_examen", label: "Formation TAXI E-learning avec examen", file: "Devis_TAXI_elearning_avec_examen.docx", prix: 1299, emailId: "devis-taxi-elearning" },
  { id: "ta_elearning", label: "Formation TA (passerelle VTC→TAXI) E-learning", file: "Devis_Ta_elearning.docx", prix: 999, emailId: "devis-ta-elearning" },
  { id: "va_elearning", label: "Formation VA (passerelle TAXI→VTC) E-learning", file: "Devis_VTC_pour_chauffeurs_TAXI.docx", prix: 999, emailId: "devis-va-elearning" },
  { id: "taxi_pratique", label: "Formation pratique TAXI", file: "Devis_TAXI_pratique.docx", prix: 349, emailId: "devis-taxi-pratique" },
  { id: "taxi_mobilite", label: "Formation à la mobilité TAXI (14h)", file: "Devis_TAXI_mobilite.docx", prix: 349, emailId: "devis-taxi-mobilite" },
  { id: "fc_vtc", label: "Formation continue VTC", file: "Devis_formation_continue_VTC.docx", prix: 200, emailId: "devis-fc-vtc" },
  { id: "fc_taxi", label: "Formation continue TAXI", file: "Devis_formation_continue_TAXI.docx", prix: 200, emailId: "devis-fc-taxi" },
  { id: "vtc_sans_frais_examen", label: "Formation VTC sans frais d'examen", file: "Devis_VTC_sans_frais_examen.docx", prix: 1099, emailId: "devis-vtc-sans-frais-examen" },
  { id: "vtc_soir_avec_examen", label: "Formation VTC soir avec examen", file: "Devis_VTC_soir_avec_examen.docx", prix: 1499, emailId: "devis-vtc-soir-avec-examen" },
  { id: "vtc_soir_sans_examen", label: "Formation VTC soir sans examen", file: "Devis_VTC_soir_sans_examen.docx", prix: 1099, emailId: "devis-vtc-soir-sans-examen" },
];

// ─── EMAIL BODY TEMPLATES (per devis type) ───
const DEVIS_EMAIL_BODIES: Record<string, { subject: string; body: string }> = {
  "devis-vtc-complet": {
    subject: "Votre devis Formation VTC complète - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Nous avons le plaisir de vous transmettre en pièce jointe votre devis pour la Formation VTC complète (théorique et pratique).

📋 Détails de la formation :
- Intitulé : Formation VTC
- Durée : 66 heures
- Lieu : LYON (69)
- Montant : {{montant}} € TTC (TVA non applicable, art. 261-4-4° a du CGI)

Pour valider votre inscription, merci de :
1. Remplir et signer le devis ci-joint
2. Nous renvoyer la fiche d'inscription complétée
3. Joindre les documents justificatifs demandés (pièce d'identité, justificatif de domicile)

📧 Par mail : contact@ftransport.fr
📍 Ou en vous rendant au 86 route de Genas, 69003 Lyon

N'hésitez pas à nous contacter au 04.28.29.60.91 pour toute question.

Cordialement,
L'équipe Ftransport`,
  },
  "devis-vtc-elearning": {
    subject: "Votre devis Formation VTC E-learning - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Nous avons le plaisir de vous transmettre en pièce jointe votre devis pour la Formation VTC E-learning.

📋 Détails de la formation :
- Intitulé : Formation VTC E-learning
- Durée totale : {{duree}}
- Plateforme : www.gestion.ftransport.fr/cours (accès 3 mois)
- Inclus : Formation pratique VTC 3h solo ou 6h en groupe + Frais d'examen + Mise à disposition du véhicule
- Lieu : LYON (69)
- Montant : {{montant}} € TTC (TVA non applicable, art. 261-4-4° a du CGI)

Pour valider votre inscription, merci de :
1. Remplir et signer le devis ci-joint
2. Nous renvoyer la fiche d'inscription complétée
3. Joindre les documents justificatifs demandés

📧 Par mail : contact@ftransport.fr
📍 Ou sur place : 86 route de Genas, 69003 Lyon

N'hésitez pas à nous contacter au 04.28.29.60.91 pour toute question.

Cordialement,
L'équipe Ftransport`,
  },
  "devis-taxi-elearning": {
    subject: "Votre devis Formation TAXI E-learning - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Nous avons le plaisir de vous transmettre en pièce jointe votre devis pour la Formation TAXI E-learning avec examen.

📋 Détails de la formation :
- Intitulé : Formation TAXI E-learning
- Durée totale : {{duree}}
- Plateforme : www.gestion.ftransport.fr/cours (accès 3 mois)
- Inclus : Frais d'examen CMA + Mise à disposition du véhicule pour l'examen
- Lieu : LYON
- Montant : {{montant}} € TTC (TVA non applicable, art. 261-4-4° a du CGI)

Pour valider votre inscription, merci de nous renvoyer le devis signé avec les justificatifs demandés.

📧 Par mail : contact@ftransport.fr
📍 Sur place : 86 route de Genas, 69003 Lyon
📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
  "devis-ta-elearning": {
    subject: "Votre devis Formation TA (Passerelle VTC→TAXI) - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation TAXI pour chauffeurs VTC (TA) en E-learning.

📋 Détails :
- Intitulé : Formation passerelle TAXI pour chauffeurs VTC
- Durée totale : {{duree}}
- Plateforme E-learning : accès 3 mois
- Inclus : Frais d'examen CMA + Formation pratique TAXI + Mise à disposition du véhicule
- Montant : {{montant}} € TTC

Merci de nous renvoyer le devis signé avec vos justificatifs.

📧 contact@ftransport.fr | 📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
  "devis-va-elearning": {
    subject: "Votre devis Formation VA (Passerelle TAXI→VTC) - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation VTC pour chauffeurs TAXI (VA) en E-learning.

📋 Détails :
- Intitulé : Formation VTC pour chauffeurs TAXI
- Formation théorique et pratique
- Plateforme E-learning : accès 3 mois
- Inclus : Entrainement pratique VTC + Mise à disposition du véhicule
- Montant : {{montant}} € TTC

Merci de nous renvoyer le devis signé avec vos justificatifs.

📧 contact@ftransport.fr | 📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
  "devis-taxi-pratique": {
    subject: "Votre devis Formation pratique TAXI - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation pratique TAXI.

📋 Détails :
- Intitulé : Formation pratique TAXI
- Durée : 6h en groupe ou 3h solo
- Lieu : LYON (69)
- Montant : {{montant}} € TTC

Merci de nous renvoyer le devis signé avec vos justificatifs.

📧 contact@ftransport.fr | 📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
  "devis-taxi-mobilite": {
    subject: "Votre devis Formation à la mobilité TAXI (14h) - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation à la mobilité TAXI (14h), obligatoire pour exercer votre activité de conducteur de taxi dans un département différent de celui où vous avez obtenu votre examen (arrêté du 11 août 2017, articles 2 à 4).

📋 Détails de la formation :
- Intitulé : Formation à la mobilité TAXI
- Durée : 14 heures en présentiel (2 jours)
- Lieu : LYON (69) - 86 route de Genas, 69003 Lyon
- Centre agréé Préfecture n°69-18-001 - Qualiopi
- Montant : {{montant}} € TTC (TVA non applicable, art. 261-4-4° a du CGI)

📚 Programme (référentiel annexe I arrêté du 6 avril 2017) :
• Module A - Connaissance du territoire (7h)
  Géographie, axes routiers, gares, aéroports, hôpitaux, administrations, lieux d'intérêt du département.
• Module B - Réglementation locale (7h)
  Arrêtés préfectoraux et municipaux, zones de prise en charge, stationnement, tarifs, obligations professionnelles.

✅ Prérequis :
- Être titulaire de la carte professionnelle de conducteur de taxi depuis au moins 2 ans
- Exercer dans un département différent de celui d'obtention de l'examen

🎓 À l'issue du stage :
- Remise d'une attestation de suivi de la formation à la mobilité (art. 4)
- Transmission par le centre au préfet du département d'origine et au préfet du département de destination
- Délivrance par le préfet de destination d'une autorisation d'exercice

📎 Documents à nous renvoyer avec le devis signé :
1. Devis signé (mention « Lu et approuvé, bon pour acceptation »)
2. Fiche d'inscription complétée
3. Conditions générales de vente signées
4. Copie pièce d'identité (recto/verso)
5. Copie carte professionnelle TAXI
6. Justificatif de domicile de moins de 3 mois
7. Règlement (virement, chèque ou espèces sur place)

📧 contact@ftransport.fr | 📞 04.28.29.60.91
📍 86 route de Genas, 69003 Lyon

Cordialement,
L'équipe Ftransport`,
  },
  "devis-fc-vtc": {
    subject: "Votre devis Formation continue VTC - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation continue obligatoire VTC.

📋 Détails :
- Intitulé : Formation continue VTC
- Durée : 14 heures présentielles
- Lieu : LYON (69)
- Montant : {{montant}} € TTC

Cette formation est obligatoire pour le renouvellement de votre carte professionnelle VTC (tous les 5 ans).

Merci de nous renvoyer le devis signé avec vos justificatifs.

📧 contact@ftransport.fr | 📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
  "devis-fc-taxi": {
    subject: "Votre devis Formation continue TAXI - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation continue obligatoire TAXI.

📋 Détails :
- Intitulé : Formation continue TAXI
- Durée : 14 heures présentielles
- Lieu : LYON (69)
- Montant : {{montant}} € TTC

Cette formation est obligatoire pour le renouvellement de votre carte professionnelle TAXI (tous les 5 ans).

Merci de nous renvoyer le devis signé avec vos justificatifs.

📧 contact@ftransport.fr | 📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
  "devis-vtc-sans-frais-examen": {
    subject: "Votre devis Formation VTC sans frais d'examen - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation VTC E-learning (sans frais d'examen).

📋 Détails :
- Intitulé : Formation VTC E-learning
- Plateforme : www.gestion.ftransport.fr/cours (accès 3 mois)
- Inclus : Formation pratique VTC + Mise à disposition du véhicule
- Frais d'examen NON inclus (à votre charge auprès de la CMA)
- Lieu : LYON (69)
- Montant : {{montant}} € TTC (TVA non applicable, art. 261-4-4° a du CGI)

Merci de nous renvoyer le devis signé avec vos justificatifs.

📧 contact@ftransport.fr | 📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
  "devis-vtc-soir-avec-examen": {
    subject: "Votre devis Formation VTC soir avec examen - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation VTC en cours du soir (avec frais d'examen inclus).

📋 Détails :
- Intitulé : Formation VTC cours du soir
- Plateforme : www.gestion.ftransport.fr/cours
- Inclus : Formation pratique VTC + Frais d'examen CMA + Mise à disposition du véhicule
- Horaires : Cours du soir
- Lieu : LYON (69)
- Montant : {{montant}} € TTC (TVA non applicable, art. 261-4-4° a du CGI)

Merci de nous renvoyer le devis signé avec vos justificatifs.

📧 contact@ftransport.fr | 📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
  "devis-vtc-soir-sans-examen": {
    subject: "Votre devis Formation VTC soir sans examen - {{prenom}} {{nom}}",
    body: `Bonjour {{prenom}} {{nom}},

Veuillez trouver en pièce jointe votre devis pour la Formation VTC en cours du soir (sans frais d'examen).

📋 Détails :
- Intitulé : Formation VTC cours du soir
- Plateforme : www.gestion.ftransport.fr/cours
- Inclus : Formation pratique VTC + Mise à disposition du véhicule
- Frais d'examen NON inclus (à votre charge auprès de la CMA)
- Horaires : Cours du soir
- Lieu : LYON (69)
- Montant : {{montant}} € TTC (TVA non applicable, art. 261-4-4° a du CGI)

Merci de nous renvoyer le devis signé avec vos justificatifs.

📧 contact@ftransport.fr | 📞 04.28.29.60.91

Cordialement,
L'équipe Ftransport`,
  },
};

const FORMATIONS_CATALOGUE = [
  { label: "Formation initiale VTC (sans examen) - 1 099 €", prix: 1099, designation: "Formation initiale VTC - Préparation à la carte professionnelle chauffeur VTC (sans frais d'examen)" },
  { label: "Formation initiale VTC avec frais d'examen - 1 499 €", prix: 1499, designation: "Formation initiale VTC avec frais d'examen - Préparation complète à la carte professionnelle chauffeur VTC" },
  { label: "Formation initiale TAXI (sans examen) - 1 299 €", prix: 1299, designation: "Formation initiale TAXI - Préparation à la carte professionnelle chauffeur de taxi (sans frais d'examen)" },
  { label: "Formation initiale TAXI avec frais d'examen - 1 799 €", prix: 1799, designation: "Formation initiale TAXI avec frais d'examen - Préparation complète à la carte professionnelle chauffeur de taxi" },
  { label: "Formation passerelle TAXI pour chauffeur VTC (TA) - 999 €", prix: 999, designation: "Formation passerelle TAXI pour chauffeur VTC (TA) - Accès à la carte professionnelle taxi pour titulaires d'une carte VTC" },
  { label: "Formation continue obligatoire VTC - 200 €", prix: 200, designation: "Formation continue obligatoire VTC - Prévention des discriminations et des violences sexuelles et sexistes (14h)" },
  { label: "Formation continue obligatoire TAXI - 200 €", prix: 200, designation: "Formation continue obligatoire TAXI (14h)" },
  { label: "Formation VTC E-learning - 1 099 €", prix: 1099, designation: "Formation initiale VTC en E-learning - Préparation à la carte professionnelle chauffeur VTC" },
  { label: "Formation VTC E-learning avec examen - 1 499 €", prix: 1499, designation: "Formation initiale VTC en E-learning avec frais d'examen" },
  { label: "Formation TAXI E-learning - 1 299 €", prix: 1299, designation: "Formation initiale TAXI en E-learning" },
  { label: "Formation TA E-learning - 999 €", prix: 999, designation: "Formation passerelle TAXI pour chauffeur VTC en E-learning (TA)" },
  { label: "Formation VA E-learning - 499 €", prix: 499, designation: "Formation passerelle VTC pour chauffeur TAXI en E-learning (VA)" },
  { label: "Formation pratique TAXI - 349 €", prix: 349, designation: "Formation pratique TAXI - Préparation pratique à l'examen taxi" },
  { label: "Formation mobilité TAXI 14h - 349 €", prix: 349, designation: "Formation mobilité TAXI (14h) - Formation obligatoire de mobilité pour exercer dans un autre département" },
  ...SERVICES_CATALOGUE_DEVIS,
];

/* ─── DATES DE FORMATION CATALOGUE (présentiel) ─── */
const DATES_VTC = sessionsAVenir(SESSIONS_VTC);
const DATES_TAXI = sessionsAVenir(SESSIONS_TAXI);

const CGV_TEXT = `CONDITIONS GENERALES DE VENTE - FTRANSPORT

FTRANSPORT est un organisme de formation professionnelle specialise dans le secteur du transport.
Siege social : 86 route de Genas, 69003 Lyon
Numero SIRET : 82346156100016
Numero de declaration d'activite : 84 69 15114 69
(Cet enregistrement ne vaut pas agrement de l'Etat)
TVA non applicable - formation professionnelle exoneree (article 261-4-4° a du CGI)
Contact : 04.28.29.60.91 | contact@ftransport.fr

DEFINITIONS
CLIENT : toute personne physique ou morale qui s'inscrit ou passe commande d'une formation aupres de FTRANSPORT
STAGIAIRE : la personne physique ou morale qui participe a une formation
CGV : les conditions generales de vente, detaillees ci-dessous.
OPCO : les organismes paritaires collecteurs agrees charges de collecter et gerer l'effort de formation des entreprises.

ARTICLE 1 - OBJET
Les presentes conditions generales de vente s'appliquent a l'ensemble des prestations de formation engagees par FTRANSPORT pour le compte d'un Client. Le fait de s'inscrire ou de passer commande implique l'adhesion entiere et sans reserve du Client aux presentes conditions generales de vente.

ARTICLE 2 - DELAI DE RETRACTATION
Le Client personne physique qui finance lui-meme sa formation dispose d'un delai de retractation de 10 jours a compter de la signature du contrat (art. L6353-5 du Code du travail), porte a 14 jours lorsque le contrat est conclu a distance, notamment signe en ligne (art. L221-18 du Code de la consommation) ; le delai le plus long s'applique.
Le Client peut exercer son droit de retractation par lettre recommandee avec avis de reception adressee a FTRANSPORT a l'adresse suivante : 86 route de Genas, 69003 Lyon, ou par e-mail a : contact@ftransport.fr
Aucun paiement ne sera exige du Client avant l'expiration de ce delai de retractation.

ARTICLE 3 - CONDITIONS FINANCIERES, REGLEMENTS ET MODALITES DE PAIEMENT
Tous les prix sont indiques en euros, nets de taxe (TVA non applicable, art. 261-4-4° a du CGI).

3.1 - Modalites de paiement pour les particuliers
Conformement a l'article L6353-6 du Code du travail, lorsque le Client est une personne physique qui finance elle-meme sa formation :
- Aucune somme ne peut etre exigee avant l'expiration du delai de retractation applicable (10 ou 14 jours).
- A l'expiration de ce delai, un premier versement ne pourra exceder 30% du prix total de la formation.
- Le solde sera echelonne au fur et a mesure du deroulement de la formation, selon un echeancier qui sera communique au Client.
Toutefois, le Client reste libre de regler l'integralite du montant de la formation en avance s'il le souhaite, apres l'expiration du delai de retractation applicable (10 ou 14 jours). Ce paiement anticipe ne peut en aucun cas etre impose ou exige par FTRANSPORT.
Moyens de paiement acceptes : especes, virement bancaire, cheque.

3.2 - Modalites de paiement pour les entreprises et organismes financeurs
Lorsque la formation est financee par une entreprise, un OPCO, France Travail (anciennement Pole Emploi) ou tout autre organisme financeur, le paiement integral peut etre demande avant le debut de la formation, conformement aux accords conclus avec ces organismes.

3.3 - Retard de paiement
Pour les clients professionnels uniquement : toute somme non payee a echeance entraine de plein droit et sans mise en demeure prealable, l'application de penalites d'un montant egal a une fois et demie le taux d'interet legal, ainsi qu'une indemnite forfaitaire pour frais de recouvrement de 40 euros.
Pour les particuliers, seuls les interets au taux legal sont dus apres mise en demeure.

ARTICLE 4 - INSCRIPTION ET EFFECTIF
L'effectif de chaque formation est limite. Les inscriptions sont prises en compte dans leur ordre d'arrivee.
L'inscription devient definitive apres signature du contrat de formation et expiration du delai de retractation applicable (10 ou 14 jours), conformement aux articles L6353-3 et suivants du Code du travail.
Seuls les contrats dument renseignes, dates, signes et revetus de la mention "Bon pour accord" ont valeur contractuelle.

ARTICLE 5 - CONTRAT DE FORMATION POUR LES PARTICULIERS
Conformement aux articles L6353-3 et L6353-4 du Code du travail, lorsqu'une personne physique finance elle-meme sa formation, un contrat de formation professionnelle est conclu entre FTRANSPORT et le stagiaire AVANT l'inscription definitive et tout reglement de frais.

ARTICLE 6 - DEDIT ET REMPLACEMENT D'UN PARTICIPANT
En cas de dedit signifie par le Client a FTRANSPORT au moins 7 jours avant le demarrage de la formation, FTRANSPORT offre au Client la possibilite de repousser l'inscription du Stagiaire a une formation ulterieure ou de le remplacer par un autre participant.

ARTICLE 7 - ANNULATION, ABSENCE OU INTERRUPTION D'UNE FORMATION
7.1 - Abandon par le Client : en cas d'abandon ou d'interruption de la formation par le Client, seules les heures de formation effectivement realisees sont dues, au prorata du prix (article L6353-7 du Code du travail). Si l'abandon n'est pas du a un cas de force majeure dument justifie, FTRANSPORT peut en outre facturer un dedit de 30 % du prix des heures non realisees. Ce dedit est facture directement au Client et ne peut jamais etre mis a la charge d'un financeur (CPF, OPCO, France Travail).

ARTICLE 8 - ASSIDUITE ET CONTROLE DE PRESENCE
La presence du stagiaire est obligatoire et controlee par une feuille d'emargement signee par demi-journee.

ARTICLE 9 - HORAIRES ET ACCUEIL
Les formations se deroulent de 09h00 a 12h00 et de 13h00 a 17h00 avec une pause en milieu de chaque demi-journee, sauf indication contraire mentionnee sur la convocation.

ARTICLE 10 - REGLEMENT INTERIEUR
Le reglement interieur applicable aux stagiaires est remis a chaque participant avant le debut de la formation.

ARTICLE 11 - OBLIGATIONS ET FORCE MAJEURE
FTRANSPORT est tenue a une obligation de moyens et non de resultat vis-a-vis de ses Clients ou de ses Stagiaires.

ARTICLE 12 - PROPRIETE INTELLECTUELLE
L'ensemble des contenus et supports pedagogiques utilises par FTRANSPORT constituent des oeuvres protegees par le droit d'auteur et sont la propriete exclusive de FTRANSPORT ou de ses partenaires.

ARTICLE 13 - ACCESSIBILITE AUX PERSONNES EN SITUATION DE HANDICAP
FTRANSPORT s'engage a accueillir les personnes en situation de handicap dans les meilleures conditions.

ARTICLE 14 - PROTECTION DES DONNEES PERSONNELLES
Conformement au RGPD et a la loi n 78-17 du 6 janvier 1978, le Stagiaire dispose d'un droit d'acces, de rectification, de limitation, d'opposition, de portabilite et d'effacement des donnees personnelles le concernant.

ARTICLE 15 - RECLAMATIONS ET MEDIATION
Toute reclamation relative a la formation peut etre adressee a FTRANSPORT par e-mail (contact@ftransport.fr) ou par courrier. FTRANSPORT s'engage a accuser reception de la reclamation dans un delai de 48 heures et a y repondre dans un delai de 15 jours.
Conformement aux articles L.612-1 et suivants du Code de la consommation, en cas de litige non resolu apres reclamation ecrite aupres de FTRANSPORT, le Client consommateur peut recourir gratuitement au mediateur de la consommation : CM2C - Centre de la Mediation de la Consommation de Conciliateurs de Justice, 49 rue de Ponthieu, 75008 Paris - www.cm2c.net - secretariat@cm2c.net.

ARTICLE 16 - DROIT APPLICABLE ET REGLEMENT DES LITIGES
Les presentes conditions generales de vente sont regies par le droit francais. En cas de litige, les parties s'engagent a rechercher une solution amiable. A defaut d'accord, le Client consommateur peut saisir, a son choix, la juridiction du lieu ou il demeurait lors de la conclusion du contrat ou de la survenance du fait dommageable, ou celle du siege de FTRANSPORT (art. R. 631-3 du Code de la consommation). Pour les clients professionnels, les tribunaux de Lyon sont seuls competents.

---
Numero de declaration d'activite : 84 69 15114 69 - Cet enregistrement ne vaut pas agrement de l'Etat
TVA non applicable, art. 261-4-4° a du CGI
Services Pro - FTransport - SASU au capital social de 5 000 euros
SIRET : 82346156100016 | 86 route de Genas - 69003 LYON | Tel : 04.28.29.60.91 | contact@ftransport.fr`;

// Formatteur de nombre compatible jsPDF (pas d'espaces insécables)
const formatEUR = (n: number): string => {
  const parts = n.toFixed(2).replace('.', ',').split(',');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${parts[0]},${parts[1]} EUR`;
};

// Détecte le template de devis le plus adapté selon le type d'apprenant
function detectDevisTemplate(apprenant: any): string | null {
  const type = (apprenant.type_apprenant || "").toUpperCase();
  const formation = (apprenant.formation_choisie || "").toLowerCase();

  if (type.includes("PA") && type.includes("VTC")) return "fc_vtc";
  if (type.includes("PA") && type.includes("TAXI")) return "fc_taxi";
  if (formation.includes("continue") && formation.includes("vtc")) return "fc_vtc";
  if (formation.includes("continue") && formation.includes("taxi")) return "fc_taxi";
  if (type === "TA" || type === "TA E") return "ta_elearning";
  if (type === "VA" || type === "VA E") return "va_elearning";
  if (type === "VTC" || type === "VTC E") {
    if (formation.includes("e-learning") || formation.includes("elearning") || type.includes("E")) return "vtc_elearning";
    return "vtc_complet";
  }
  if (type === "TAXI" || type === "TAXI E") {
    if (formation.includes("pratique")) return "taxi_pratique";
    return "taxi_elearning_examen";
  }
  if (type === "RP TAXI") return "taxi_pratique";
  return null;
}

function DateDevisPicker({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const parsed = value ? parseISO(value) : undefined;
  const selected = parsed && isValid(parsed) ? parsed : undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Date du devis</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} variant="outline" className="w-full justify-start gap-2 font-normal">
            <CalendarIcon className="h-4 w-4 shrink-0" />
            {selected ? format(selected, "dd/MM/yyyy", { locale: fr }) : "Choisir une date"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
          <Calendar
            mode="single"
            locale={fr}
            selected={selected}
            defaultMonth={selected}
            onSelect={(date) => {
              if (!date) { setOpen(false); return; }
              onChange(format(date, "yyyy-MM-dd"));
              setOpen(false);
            }}
            initialFocus
            className="p-3 pointer-events-auto"
          />
        </PopoverContent>
      </Popover>
      <Button type="button" variant="outline" className="gap-2" onClick={() => onChange(format(new Date(), "yyyy-MM-dd"))}>
        <RotateCcw className="h-4 w-4" />
        Date du jour
      </Button>
    </div>
  );
}

export function DevisSection({ apprenant }: DevisSectionProps) {
  const today = format(new Date(), 'yyyy-MM-dd');
  const validiteDate = format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd');

  const detectedTemplate = detectDevisTemplate(apprenant);

  const getDesignationInitiale = () => {
    if (!apprenant.formation_choisie) return "Formation professionnelle";
    const found = FORMATIONS_CATALOGUE.find(f =>
      apprenant.formation_choisie === f.label ||
      f.label.toLowerCase().includes((apprenant.formation_choisie || '').toLowerCase())
    );
    return found?.designation || apprenant.formation_choisie;
  };

  const [selectedTemplate, setSelectedTemplate] = useState<string>(detectedTemplate || "");
  const [modeSignatureFc, setModeSignatureFc] = useState<ModeSignatureFcTaxi>("distance");
  const selectedTemplateConfig = DEVIS_TEMPLATES.find(t => t.id === selectedTemplate);
  const dureeElearning = dureeDevisElearning(selectedTemplate);
  const selectedTemplatePrix = selectedTemplateConfig?.prix ?? apprenant.montant_ttc ?? 0;
  const detectedTemplatePrix = DEVIS_TEMPLATES.find(t => t.id === detectedTemplate)?.prix;
  const [lignes, setLignes] = useState<LigneDevis[]>([
    {
      id: crypto.randomUUID(),
      designation: getDesignationInitiale(),
      quantite: 1,
      prixUnitaire: detectedTemplatePrix ?? apprenant.montant_ttc ?? 0,
    }
  ]);
  const [dateDevis, setDateDevis] = useState(today);
  const [dateValidite, setDateValidite] = useState(validiteDate);
  const [notes, setNotes] = useState("");
  const [sessionDate, setSessionDate] = useState<string>("");
  const [formationType, setFormationType] = useState<'vtc' | 'taxi' | null>(null);
  const [practicalPlanning, setPracticalPlanning] = useState<DevisPratiquePlanning[]>([]);
  const [practicalDatesLoading, setPracticalDatesLoading] = useState(true);
  const [practicalDatesError, setPracticalDatesError] = useState(false);
  const isPracticalQuote = /^formation pratique\b/i.test(lignes[0]?.designation?.trim() ?? '');
  const practicalFiliere = /taxi/i.test(lignes[0]?.designation ?? '') ? 'taxi' : /vtc/i.test(lignes[0]?.designation ?? '') ? 'vtc' : formationType;
  const [tvaTaux, setTvaTaux] = useState<number>(0);
  const [generating, setGenerating] = useState(false);
  const [generatingDocx, setGeneratingDocx] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [statutDevis, setStatutDevis] = useState<'en_attente' | 'valide' | 'refuse'>('en_attente');
  const [creatingFacture, setCreatingFacture] = useState(false);
  const [factureCreee, setFactureCreee] = useState<string | null>(null);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingDevisEmail, setSendingDevisEmail] = useState(false);
  const [dernierEnvoiDevis, setDernierEnvoiDevis] = useState<null | {
    devisEnvoiId: string; reference: string; base64: string; fileName: string;
    destinataires: Destinataire[]; sujetStagiaire: string; corpsStagiaire: string;
    sujetFinanceur: string; corpsFinanceur: string; resultats: ResultatDestinataire[];
  }>(null);
  const [financeurMode, setFinanceurMode] = useState<'apprenant' | 'organisation'>('apprenant');
  const [organismes, setOrganismes] = useState<any[]>([]);
  const [organisationsApprenants, setOrganisationsApprenants] = useState<OrganisationDevis[]>([]);
  const [organismeId, setOrganismeId] = useState<string>("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPos = useRef<{ x: number; y: number } | null>(null);
  // Devis valant contrat : un seul brouillon partagé par l'onglet contrat, l'aperçu, le PDF et l'envoi.
  const [contratDraft, setContratDraft] = useState<TrainingContract>(() => ({ ...newTrainingContract(apprenant), pratique: emptyPratique() }));
  const [contratRepris, setContratRepris] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await supabase.from('devis_envois').select('contrat_conditions, created_at')
        .eq('apprenant_id', apprenant.id).not('contrat_conditions', 'is', null)
        .order('created_at', { ascending: false }).limit(1);
      if (!active || error || !data?.[0]) return;
      const snap = parseDevisContratSnapshot(data[0].contrat_conditions);
      const draft = snap && draftFromSnapshot(snap, apprenant.id);
      if (draft) { setContratDraft(draft); setContratRepris(data[0].created_at); }
    })();
    return () => { active = false; };
  }, [apprenant.id]);
  const contratActif = devisValantContrat(contratDraft);
  /** Contrôle commun aux deux envois : renvoie le snapshot à figer, null si aucun contrat, false si bloqué. */
  const contratAEnvoyer = (): Record<string, unknown> | null | false => {
    // Devis valant contrat en préparation : désactivé tant que la page de signature et ses fonctions
    // serveur ne sont pas mises en service ensemble. Devis envoyé comme avant (aucun contrat figé).
    if (!DEVIS_VALANT_CONTRAT_ACTIF) return null;
    if (!contratDraft.funding) { toast.error("Onglet Contrat de formation : choisir le financement avant d'envoyer le devis."); return false; }
    if (!contratActif) return null;
    const v = validateContract(contratDraft, apprenant.id, new Date());
    if (!v.ready) {
      toast.error(`Devis valant contrat incomplet (${v.issues.length} point(s)) : brouillon seulement. ${v.issues.slice(0, 3).join(' ')}`);
      return false;
    }
    return buildDevisContratSnapshot(contratDraft, new Date()) as unknown as Record<string, unknown>;
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows: DevisPratiquePlanning[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase.from('planning_pratique_config')
            .select('day_time_slots, excluded_days').order('id').range(offset, offset + 499);
          if (error) throw error;
          rows.push(...(data ?? []));
          if ((data?.length ?? 0) < 500) break;
        }
        if (active) setPracticalPlanning(rows);
      } catch {
        if (active) setPracticalDatesError(true);
      } finally {
        if (active) setPracticalDatesLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => { setSessionDate(''); }, [isPracticalQuote, practicalFiliere]);

  // Formation continue : dates lues dans les vraies sessions CRM (jamais le calendrier de la formation initiale).
  const isContinueQuote = /formation continue/i.test(lignes[0]?.designation ?? '');
  const [fcJours, setFcJours] = useState<JourSessionFc[]>([]);
  const fcSessionDates = fcJours.map(j => j.jour);
  useEffect(() => {
    if (!isContinueQuote || !practicalFiliere) { setFcJours([]); return; }
    let active = true;
    (async () => {
      // Toutes les sessions FC enregistrées de la filière, passées comprises (devis historiques).
      const rows: SessionFcRow[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from('sessions').select('id, nom, date_debut, date_fin')
          .ilike('nom', '%continu%').order('date_debut').order('id').range(offset, offset + 499);
        if (!active) return;
        if (error) { toast.error("Impossible de lire les sessions de formation continue."); setFcJours([]); return; }
        rows.push(...(data ?? []));
        if ((data?.length ?? 0) < 500) break;
      }
      setFcJours(joursSessionsFc(rows, practicalFiliere === 'taxi' ? 'taxi' : 'vtc', format(new Date(), 'yyyy-MM-dd')));
    })();
    return () => { active = false; };
  }, [isContinueQuote, practicalFiliere]);

  const toggleSessionDay = (label: string) => {
    setSessionDate(prev => {
      const set = prev ? prev.split(' + ').filter(Boolean) : [];
      const next = set.includes(label) ? set.filter(x => x !== label) : [...set, label];
      return next.join(' + ');
    });
  };

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('organismes')
        .select('id, nom, siret, siret_complet, numero_tva, adresse, code_postal, ville, telephone, email')
        .order('nom');
      // Organisations déjà saisies par les apprenants (financeur professionnel), lecture seule.
      const { data: fcRows, error: fcErr } = await supabase
        .from('financeurs_fc')
        .select('id, apprenant_id, type_financeur, raison_sociale, siren, siret, adresse, code_postal, ville, contact_telephone, contact_email, email_facturation')
        .eq('type_financeur', 'professionnel')
        .limit(1000);
      if (fcErr) toast.error("Organisations des apprenants indisponibles.");
      setOrganisationsApprenants(organisationsDepuisFinanceurs(fcRows ?? [], apprenant?.id));
      setOrganismes(data ?? []);
    })();
  }, [apprenant?.id]);

  const organismeSelectionne = organismes.find(o => o.id === organismeId) || organisationsApprenants.find(o => o.id === organismeId) || null;
  const isOrgFinanceur = financeurMode === 'organisation' && !!organismeSelectionne;

  // Coordonnées « client » utilisées dans le devis selon le financeur choisi
  const devisClient = isOrgFinanceur
    ? {
        nomComplet: organismeSelectionne.nom || '',
        adresse: organismeSelectionne.adresse || '',
        codePostal: organismeSelectionne.code_postal || '',
        ville: organismeSelectionne.ville || '',
        telephone: organismeSelectionne.telephone || '',
        email: organismeSelectionne.email || '',
      }
    : {
        nomComplet: `${apprenant.civilite || ''} ${apprenant.prenom || ''} ${apprenant.nom || ''}`.trim(),
        adresse: apprenant.adresse || '',
        codePostal: apprenant.code_postal || '',
        ville: apprenant.ville || '',
        telephone: apprenant.telephone || '',
        email: apprenant.email || '',
      };

  useEffect(() => {
    if (!selectedTemplateConfig) return;
    setLignes(prev => {
      if (prev.length === 0) return prev;
      const [first, ...rest] = prev;
      if ((first.prixUnitaire ?? 0) === selectedTemplateConfig.prix) return prev;
      return [{ ...first, prixUnitaire: selectedTemplateConfig.prix }, ...rest];
    });
  }, [selectedTemplate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const formatDateForDevis = (value?: string | null) => {
    if (!value) return format(new Date(), 'dd/MM/yyyy');
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return format(parsed, 'dd/MM/yyyy');
  };

  const getPos = (e: React.MouseEvent | React.TouchEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ('touches' in e) {
      const touch = e.touches[0];
      return { x: (touch.clientX - rect.left) * scaleX, y: (touch.clientY - rect.top) * scaleY };
    }
    return { x: ((e as React.MouseEvent).clientX - rect.left) * scaleX, y: ((e as React.MouseEvent).clientY - rect.top) * scaleY };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsDrawing(true);
    lastPos.current = getPos(e, canvas);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx || !lastPos.current) return;
    const pos = getPos(e, canvas);
    ctx.beginPath();
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPos.current = pos;
  };

  const stopDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!isDrawing) return;
    setIsDrawing(false);
    lastPos.current = null;
    const canvas = canvasRef.current;
    if (canvas) setSignatureDataUrl(canvas.toDataURL('image/png'));
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setSignatureDataUrl(null);
  };

  const addLigne = () => {
    setLignes(prev => [...prev, {
      id: crypto.randomUUID(),
      designation: "",
      quantite: 1,
      prixUnitaire: 0,
    }]);
  };

  const removeLigne = (id: string) => {
    setLignes(prev => prev.filter(l => l.id !== id));
  };

  const updateLigne = (id: string, field: keyof LigneDevis, value: string | number) => {
    setLignes(prev => prev.map(l => l.id === id ? { ...l, [field]: value } : l));
  };

  const applyFormationCatalogue = (formationLabel: string) => {
    const f = FORMATIONS_CATALOGUE.find(f => f.label === formationLabel);
    if (!f) return;
    setLignes(prev => prev.map((l, i) => i === 0 ? appliquerPrestationDevis(l, f) : l));
    if (f.prix === null) toast.info("Saisissez le prix convenu pour cette prestation avant de générer le devis.");
    const lower = formationLabel.toLowerCase();
    if (lower.includes('taxi')) setFormationType('taxi');
    else if (lower.includes('vtc')) setFormationType('vtc');
    else setFormationType(null);
    setSessionDate("");
  };

  const availableSessionDates = isContinueQuote
    ? fcSessionDates
    : isPracticalQuote
    ? practicalFiliere ? devisPratiqueDates(practicalPlanning, practicalFiliere) : []
    : formationType === 'taxi' ? DATES_TAXI : formationType === 'vtc' ? DATES_VTC : [];

  const totalHT = lignes.reduce((sum, l) => sum + (l.quantite * l.prixUnitaire), 0);
  const montantTVA = totalHT * (tvaTaux / 100);
  const totalTTC = totalHT + montantTVA;

  // ─── FC TAXI : vrai PDF (le DOCX historique reste dans le dépôt pour les anciens devis) ───
  const isFcTaxiPdf = selectedTemplate === 'fc_taxi'
    || (/formation continue/i.test(lignes[0]?.designation ?? '') && /taxi/i.test(lignes[0]?.designation ?? ''));
  const prixDevisFcTaxi = (lignes[0]?.prixUnitaire ?? 0) > 0 ? lignes[0].prixUnitaire : selectedTemplatePrix;
  const ecartPrixFc = isFcTaxiPdf ? ecartPrixFcTaxi(prixDevisFcTaxi) : null;
  // Contrat séparé FC TAXI : complète seulement les champs vides depuis la fiche société et l'offre choisie.
  useEffect(() => {
    if (!isFcTaxiPdf) return;
    const champs = champsSourcesFcTaxi({ prix: prixDevisFcTaxi, selectionDates: sessionDate, mode: modeSignatureFc });
    setContratDraft(d => {
      // Le mode de conclusion suit le mode de signature tant qu'il vient de ce pré-remplissage.
      const auto = ['sur place', 'à distance'];
      const base = auto.includes(d.fields.conclusionMode ?? '') && d.fields.conclusionMode !== champs.conclusionMode
        ? { ...d, fields: { ...d.fields, conclusionMode: '', withdrawalOnline: '' } } : d;
      return appliquerChampsVides(base, champs);
    });
  }, [isFcTaxiPdf, prixDevisFcTaxi, sessionDate, modeSignatureFc]);
  const construireDevisFcTaxi = async () => {
      const fontes = await chargerFontesUnicode();
      const entree = {
        client: devisClient, dates: sessionDate || '', dateDevis: formatDateForDevis(dateDevis),
        dateValidite: dateValidite ? formatDateForDevis(dateValidite) : undefined,
        prix: prixDevisFcTaxi, mode: modeSignatureFc,
      };
      const manques = manquesDevisFcTaxi(entree);
      if (manques.length) { toast.error(`Devis FC TAXI non généré — à renseigner : ${manques.join(" ; ")}`, { duration: 12000 }); return null; }
      return buildDevisFcTaxiPdf(entree, fontes);
  };
  const telechargerDevisFcTaxiPdf = async () => {
    setGeneratingDocx(true);
    try {
      const doc = await construireDevisFcTaxi();
      if (!doc) return;
      doc.save(`Devis_${apprenant.prenom}_${apprenant.nom}_fc_taxi_${format(new Date(), 'ddMMyyyy')}.pdf`);
      toast.success("Devis PDF téléchargé");
    } catch (err: any) {
      toast.error(`Erreur : ${err?.message || "Impossible de générer le PDF"}`);
    } finally {
      setGeneratingDocx(false);
    }
  };

  // ─── DOCX TEMPLATE DOWNLOAD ───
  const generateDocxFromTemplate = async () => {
    // Format de référence (décision 20/11 17:21) : tous les devis = PDF canonique.
    return generateDevisPDF();
    if (!selectedTemplate) {
      toast.error("Veuillez sélectionner un modèle de devis");
      return;
    }
    setGeneratingDocx(true);
    try {
      const tmpl = selectedTemplateConfig;
      if (!tmpl) throw new Error("Template introuvable");

      const response = await fetch(`/devis/${tmpl.file}`);
      if (!response.ok) throw new Error("Impossible de charger le modèle DOCX");
      const arrayBuffer = await response.arrayBuffer();

      const sharedPayload = {
        client_nom: devisClient.nomComplet,
        client_adresse1: devisClient.adresse,
        client_codep: devisClient.codePostal,
        client_ville: devisClient.ville,
        client_tel: devisClient.telephone,
        client_mail: devisClient.email,
        client_email: devisClient.email,
        devis_date: formatDateForDevis(dateDevis),
        devis_ligne_produit_date1: sessionDate || '',
        montant: String(selectedTemplatePrix),
        formation: apprenant.formation_choisie || '',
        devis_duree_totale: dureeElearning || '',
      };

      const zip = new PizZip(arrayBuffer);
      const doc = new Docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true,
        delimiters: { start: "{", end: "}" },
        nullGetter() { return ""; },
      });
      doc.render(sharedPayload);
      const outBuf = doc.getZip().generate({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });

      const fileName = `Devis_${apprenant.prenom}_${apprenant.nom}_${tmpl.id}_${format(new Date(), 'ddMMyyyy')}.docx`;
      saveAs(outBuf, fileName);
      toast.success("Devis DOCX téléchargé avec succès !");
    } catch (err: any) {
      console.error("Erreur génération DOCX:", err);
      toast.error(`Erreur : ${err.message || "Impossible de générer le DOCX"}`);
    } finally {
      setGeneratingDocx(false);
    }
  };

  // ─── EMAIL SEND (via Outlook) ───
  const getEmailContent = () => {
    const tmpl = selectedTemplateConfig;
    if (!tmpl) return null;
    const emailData = DEVIS_EMAIL_BODIES[tmpl.emailId];
    if (!emailData) return null;
    const montant = selectedTemplatePrix;
    const subject = emailData.subject
      .replace(/\{\{prenom\}\}/g, apprenant.prenom || '')
      .replace(/\{\{nom\}\}/g, apprenant.nom || '');
    const body = emailData.body
      .replace(/\{\{prenom\}\}/g, apprenant.prenom || '')
      .replace(/\{\{nom\}\}/g, apprenant.nom || '')
      .replace(/\{\{montant\}\}/g, String(montant))
      .replace(/\{\{duree\}\}/g, dureeElearning || '');
    return { subject, body };
  };

  const validateBeforeSend = (): boolean => {
    if (!formatDevisDate(dateDevis)) {
      toast.error("Veuillez renseigner une date de devis valide");
      return false;
    }
    const intitule = lignes[0]?.designation?.trim();
    if (!intitule) {
      toast.error("Veuillez renseigner l'intitulé de la formation (désignation)");
      return false;
    }
    if (!sessionDate) {
      toast.error("Veuillez choisir les dates de formation avant d'envoyer");
      return false;
    }
    if (!dateValidite) {
      toast.error("Veuillez renseigner la date de fin de validité du devis");
      return false;
    }
    return true;
  };

  const sendDevisEmail = async () => {
    // Format de référence : même PDF canonique et même circuit d'envoi signable pour tous les devis.
    return envoyerDevisParEmail();
    const destinataire = devisClient.email || apprenant.email;
    if (!destinataire) {
      toast.error(isOrgFinanceur ? "Aucun email renseigné pour cette organisation" : "Aucun email renseigné pour cet apprenant");
      return;
    }
    if (!validateBeforeSend()) return;
    const emailContent = getEmailContent();
    if (!emailContent) {
      toast.error("Aucun modèle d'email pour ce type de devis");
      return;
    }

    if (contratAEnvoyer() !== null) {
      if (contratActif) toast.error("Devis valant contrat : utiliser l'envoi PDF (le modèle Word contient d'anciennes CGV incompatibles).");
      return;
    }
    setSendingEmail(true);
    try {
      // 1. Generate the DOCX
      const tmpl = selectedTemplateConfig;
      if (!tmpl) throw new Error("Template introuvable");

      const response = await fetch(`/devis/${tmpl.file}`);
      if (!response.ok) throw new Error("Impossible de charger le modèle DOCX");
      const arrayBuffer = await response.arrayBuffer();

      const sharedPayload = {
        client_nom: devisClient.nomComplet,
        client_adresse1: devisClient.adresse,
        client_codep: devisClient.codePostal,
        client_ville: devisClient.ville,
        client_tel: devisClient.telephone,
        client_mail: devisClient.email,
        client_email: devisClient.email,
        devis_date: formatDateForDevis(dateDevis),
        devis_ligne_produit_date1: sessionDate || '',
        montant: String(selectedTemplatePrix),
        formation: apprenant.formation_choisie || '',
        devis_duree_totale: dureeElearning || '',
      };

      const zip = new PizZip(arrayBuffer);
      const doc = new Docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true,
        delimiters: { start: "{", end: "}" },
        nullGetter() { return ""; },
      });
      doc.render(sharedPayload);
      const outBuf = doc.getZip().generate({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });

      // 2. Upload DOCX to storage
      const fileName = `originaux/${apprenant.id}_${tmpl.id}_${crypto.randomUUID()}.docx`;
      const { error: uploadErr } = await supabase.storage
        .from("devis")
        .upload(fileName, outBuf, { contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", upsert: false });
      if (uploadErr) throw new Error("Erreur upload du devis: " + uploadErr.message);

      const { data: urlData } = supabase.storage.from("devis").getPublicUrl(fileName);

      // 3. Create devis_envois record with unique token
      const { data: devisRecord, error: insertErr } = await supabase
        .from("devis_envois")
        .insert({
          apprenant_id: apprenant.id,
          modele: tmpl.label,
          montant: `${selectedTemplatePrix} €`,
          formation: formationDevisAvecDuree(tmpl.label, tmpl.id),
          fichier_url: urlData.publicUrl,
          statut: "envoye",
          ...devisDatesSignature(dateDevis, dateValidite, sessionDate),
        })
        .select("token")
        .single();
      if (insertErr) throw new Error("Erreur création devis: " + insertErr.message);

      // 4. Build email with link to public page (use published URL, not preview)
      const appUrl = 'https://gestion.ftransport.fr';
      const devisLink = `${appUrl}/devis?token=${devisRecord.token}`;

      const bodyHtml = emailContent.body.replace(/\n/g, '<br/>') +
        `<br/><br/>📝 <strong>Pour compléter et signer votre devis :</strong><br/>` +
        `<a href="${devisLink}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;margin-top:8px;">` +
        `Compléter et signer mon devis</a><br/><br/>` +
        `<em style="font-size:12px;color:#888;">Ce lien vous permet de télécharger votre devis, le compléter, le signer et nous le renvoyer directement.</em>`;

      const { error } = await supabase.functions.invoke('sync-outlook-emails', {
        body: {
          action: 'send',
          userEmail: 'contact@ftransport.fr',
          to: destinataire,
          subject: emailContent.subject,
          body: bodyHtml,
          apprenantId: apprenant.id,
        }
      });
      if (error) throw error;
      toast.success(`Email de devis envoyé à ${destinataire} avec lien de signature`);
      setShowEmailPreview(false);
    } catch (err: any) {
      console.error(err);
      toast.error("Erreur lors de l'envoi de l'email: " + (err.message || ""));
    } finally {
      setSendingEmail(false);
    }
  };

  const creerFacture = async () => {
    setCreatingFacture(true);
    try {
      const { data: lastFacture } = await supabase
        .from('factures')
        .select('numero')
        .not('numero', 'like', 'BR-%')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const year = new Date().getFullYear();
      let nextNum = 1;
      if (lastFacture?.numero) {
        const match = lastFacture.numero.match(/(\d+)$/);
        if (match) nextNum = parseInt(match[1]) + 1;
      }
      const numero = `FAC-${year}-${String(nextNum).padStart(4, '0')}`;

      const designation = lignes.map(l => l.designation).join(' / ');
      const { data, error } = await supabase.from('factures').insert({
        numero,
        apprenant_id: apprenant.id,
        client_nom: devisClient.nomComplet,
        client_adresse: [devisClient.adresse, devisClient.codePostal, devisClient.ville].filter(Boolean).join(', '),
        date_emission: dateDevis,
        date_echeance: dateValidite,
        montant_ht: totalHT,
        montant_tva: montantTVA,
        montant_ttc: totalTTC,
        tva_taux: tvaTaux,
        type_financement: apprenant.mode_financement || 'particulier',
        statut: 'en_attente',
      }).select().single();

      if (error) throw error;
      setFactureCreee(data.numero);
      toast.success(`Facture ${data.numero} créée avec succès !`);
    } catch (err: any) {
      console.error(err);
      toast.error("Erreur lors de la création de la facture");
    } finally {
      setCreatingFacture(false);
    }
  };

  const generateDevisPDF = async (opts?: { returnBase64?: boolean }): Promise<{ base64: string; fileName: string; numDevis: string } | void> => {
    if (isFcTaxiPdf && (sessionDate || '').split(' + ').filter(x => x.trim()).length < 2) {
      toast.error("Devis FC TAXI : choisissez les deux jours de la session (14 h sur 2 jours).");
      return;
    }
    if (!(lignes[0]?.prixUnitaire > 0)) { toast.error("Prix de l'offre CRM manquant : devis non généré."); return; }
    setGenerating(true);
    try {
      const numDevis = `DEV-${format(new Date(), 'yyyyMM')}-${String(Math.floor(Math.random() * 9000) + 1000)}`;

      const isElearning = /e-?learning/i.test(
        (selectedTemplateConfig?.label || apprenant.formation_choisie || '') as string,
      );

      const doc = buildCanonicalDevisPDF({
        numDevis,
        dateDevis: new Date(dateDevis),
        dateValidite: new Date(dateValidite),
        client: {
          civilite: apprenant.civilite,
          prenom: apprenant.prenom,
          nom: apprenant.nom,
          adresse: apprenant.adresse,
          codePostal: apprenant.code_postal,
          ville: apprenant.ville,
          telephone: apprenant.telephone,
          email: apprenant.email,
          dateNaissance: apprenant.date_naissance,
        },
        typeFinancement: isOrgFinanceur || apprenant.financeur_nom ? 'organisme' : 'personnel',
        financeur: isOrgFinanceur ? {
          nom: organismeSelectionne.nom,
          type: 'organisation',
          adresse: organismeSelectionne.adresse,
          codePostal: organismeSelectionne.code_postal,
          ville: organismeSelectionne.ville,
          siret: organismeSelectionne.siret_complet || organismeSelectionne.siret,
          email: organismeSelectionne.email,
          telephone: organismeSelectionne.telephone,
          contactNom: undefined,
        } : apprenant.financeur_nom ? {
          nom: apprenant.financeur_nom,
          type: apprenant.financeur_type,
          adresse: apprenant.financeur_adresse,
          codePostal: apprenant.financeur_code_postal,
          ville: apprenant.financeur_ville,
          siret: apprenant.financeur_siret,
          email: apprenant.financeur_email,
          telephone: apprenant.financeur_telephone,
          contactNom: apprenant.financeur_contact_nom,
        } : undefined,
        formation: {
          designation: lignes[0]?.designation || apprenant.formation_choisie || 'Formation professionnelle',
          duree: isFcTaxiPdf ? '14 heures en presentiel (2 jours, 9h-12h / 13h-17h)' : dureeElearning,
          agrement: undefined,
          type: formationType,
          isElearning: isFcTaxiPdf ? false : isElearning,
        },
        lignes: lignes.map(l => ({
          designation: l.designation,
          quantite: l.quantite,
          prixUnitaire: l.prixUnitaire,
        })),
        tvaTaux,
        sessionDate,
        notes,
        signatureDataUrl,
        // Devis ≠ contrat : pages contrat uniquement si le mode « devis valant contrat » est activé ET le contrat est complet (jamais de brouillon).
        contractPages: pagesContratDansDevis(DEVIS_VALANT_CONTRAT_ACTIF, contratActif, validateContract(contratDraft, apprenant.id, new Date()).ready) ? (pdf) => renderContractInto(pdf, contratDraft, new Date(), validateContract(contratDraft, apprenant.id, new Date()).ready) : undefined,
      });

      const fileName = `Devis_${apprenant.prenom}_${apprenant.nom}_${format(new Date(), 'ddMMyyyy')}.pdf`;
      if (opts?.returnBase64) {
        const dataUri = doc.output('datauristring');
        const base64 = dataUri.split(',')[1] || '';
        return { base64, fileName, numDevis };
      }
      doc.save(fileName);
      toast.success("Devis PDF généré avec succès !");
    } catch (err) {
      console.error(err);
      toast.error("Erreur lors de la génération du devis PDF");
    } finally {
      setGenerating(false);
    }
  };


  const financementTiers = isOrgFinanceur || !!apprenant.financeur_nom;
  const emailFinanceurDevis = isOrgFinanceur ? organismeSelectionne?.email : apprenant.financeur_email;
  const nomFinanceurDevis = isOrgFinanceur ? organismeSelectionne?.nom : apprenant.financeur_nom;

  const executerEnvoisDevis = async (e: NonNullable<typeof dernierEnvoiDevis>) => {
    const journal: JournalDevis = {
      async reserver(d) {
        const { error } = await supabase.from('devis_envoi_destinataires').insert({ devis_envoi_id: e.devisEnvoiId, apprenant_id: apprenant.id, reference: e.reference, role: d.role, email: d.email, statut: 'en_cours' });
        if (!error) return { ok: true };
        if (error.code !== '23505') throw error;
        const { data: relance, error: upErr } = await supabase.from('devis_envoi_destinataires').select('statut, tentatives').eq('devis_envoi_id', e.devisEnvoiId).eq('email', d.email).maybeSingle();
        if (upErr || !relance) throw upErr || new Error('Journal illisible');
        if (relance.statut !== 'echec') return { ok: false, statut: relance.statut as 'envoye' | 'en_cours' };
        const { data: pris, error: casErr } = await supabase.from('devis_envoi_destinataires').update({ statut: 'en_cours', erreur: null, tentatives: (relance.tentatives ?? 1) + 1 }).eq('devis_envoi_id', e.devisEnvoiId).eq('email', d.email).eq('statut', 'echec').select('id');
        if (casErr) throw casErr;
        return pris && pris.length === 1 ? { ok: true } : { ok: false, statut: 'en_cours' };
      },
      async marquer(d, statut, erreur) {
        const { error } = await supabase.from('devis_envoi_destinataires').update({ statut, erreur: erreur ?? null, envoye_le: statut === 'envoye' ? new Date().toISOString() : null }).eq('devis_envoi_id', e.devisEnvoiId).eq('email', d.email).eq('statut', 'en_cours');
        if (error) throw error;
      },
    };
    const resultats = await envoyerDevisAuxDestinataires(e.destinataires, journal, async (d) => {
      const pourFinanceur = d.role === 'financeur';
      const { data, error } = await supabase.functions.invoke('sync-outlook-emails', {
        body: {
          action: 'send', userEmail: 'contact@ftransport.fr', to: d.email,
          subject: pourFinanceur ? e.sujetFinanceur : e.sujetStagiaire,
          body: pourFinanceur ? e.corpsFinanceur : e.corpsStagiaire,
          apprenantId: apprenant.id,
          attachments: [{ name: e.fileName, contentType: 'application/pdf', contentBytes: e.base64 }],
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error(String((data as any).error));
    });
    setDernierEnvoiDevis({ ...e, resultats });
    const ok = resultats.filter(r => r.statut === 'envoye' || r.statut === 'deja_envoye');
    const ko = resultats.filter(r => r.statut === 'echec' || r.statut === 'en_cours_ailleurs');
    if (ok.length) toast.success(`Devis ${e.reference} envoyé à ${ok.map(r => r.email).join(' et ')}`);
    for (const r of ko) toast.error(r.statut === 'echec' ? `Échec d'envoi à ${r.email} : ${r.erreur}` : `Envoi à ${r.email} déjà en cours, non relancé.`);
  };

  const envoyerDevisParEmail = async () => {
    const plan = planDestinatairesDevis({ financementTiers, emailStagiaire: apprenant.email, emailFinanceur: emailFinanceurDevis });
    for (const a of plan.alertes) toast.warning(a);
    if (!plan.destinataires.length) {
      toast.error("Aucune adresse email valide : devis non envoyé.");
      return;
    }
    if (!validateBeforeSend()) return;
    // FC TAXI : devis PDF harmonisé seul, jamais le contrat individuel (document distinct, non figé ici).
    const contratSnapshot = isFcTaxiPdf ? null : contratAEnvoyer();
    if (contratSnapshot === false) return;
    setSendingDevisEmail(true);
    try {
      let result: { base64: string; fileName: string; numDevis: string } | void;
      result = await generateDevisPDF({ returnBase64: true });
      if (!result) throw new Error("Impossible de générer le PDF");
      const { base64, fileName, numDevis } = result;

      // Upload dans storage
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const storagePath = `envois/${apprenant.id}/${Date.now()}_${fileName}`;
      const { error: upErr } = await supabase.storage.from('devis').upload(storagePath, bytes, {
        contentType: 'application/pdf', upsert: true,
      });
      if (upErr) {
        console.error('Upload devis error:', upErr);
        toast.error(`Upload impossible: ${upErr.message}`);
        return;
      }
      const { data: urlData } = supabase.storage.from('devis').getPublicUrl(storagePath);

      // Enregistrer l'envoi
      const { data: devisRecord } = await supabase.from('devis_envois').insert({
        apprenant_id: apprenant.id,
        modele: selectedTemplate || 'devis',
        montant: isFcTaxiPdf ? `${prixDevisFcTaxi.toFixed(2)} €` : `${totalTTC.toFixed(2)} €`,
        formation: isFcTaxiPdf ? 'Formation continue TAXI' : formationDevisAvecDuree(selectedTemplateConfig?.label || apprenant.formation_choisie || '', selectedTemplate || apprenant.formation_choisie || ''),
        fichier_url: urlData.publicUrl,
        statut: 'envoye',
        ...(isFcTaxiPdf ? { client_nom: devisClient.nomComplet, client_email: devisClient.email, client_adresse: devisClient.adresse, client_code_postal: devisClient.codePostal, client_ville: devisClient.ville, client_telephone: devisClient.telephone } : {}),
        dates_formation: sessionDate || null,
        date_devis: dateDevis || null,
        date_validite: dateValidite || null,
        contrat_conditions: (contratSnapshot ?? null) as never,
      }).select('id, token').single();
      if (!devisRecord?.id) throw new Error("Enregistrement du devis non confirmé : aucun mail envoyé");

      const appUrl = 'https://insight-learn-manage.lovable.app';
      const devisLink = devisRecord?.token ? `${appUrl}/devis?token=${devisRecord.token}` : '';
      const em = getEmailContent();
      if (!em) throw new Error("Aucun modèle d'email pour ce type de devis");
      const bodyHtml = em.body.replace(/\n/g, '<br/>') +
        (devisLink ? `<br/><br/>📝 <a href="${devisLink}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Consulter et signer le devis en ligne</a>` : '') +
        `<br/><br/><em style="font-size:12px;color:#888;">Le devis est également joint en PDF à cet email.</em>`;

      const nomStagiaire = `${apprenant.prenom || ''} ${apprenant.nom || ''}`.trim();
      const corpsFinanceur = `Bonjour,<br/><br/>Veuillez trouver ci-joint le devis <strong>${numDevis}</strong> concernant la formation de <strong>${nomStagiaire}</strong>${nomFinanceurDevis ? `, dont le financement est assuré par ${nomFinanceurDevis}` : ''}.<br/><br/>` +
        (devisLink ? `<a href="${devisLink}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Consulter le devis en ligne</a><br/><br/>` : '') +
        `Nous restons à votre disposition pour toute question.<br/><br/>Cordialement,<br/>FTRANSPORT`;
      await executerEnvoisDevis({
        devisEnvoiId: devisRecord.id, reference: numDevis, base64, fileName,
        destinataires: plan.destinataires,
        sujetStagiaire: em.subject, corpsStagiaire: bodyHtml,
        sujetFinanceur: `Devis ${numDevis} – formation de ${nomStagiaire}`, corpsFinanceur,
        resultats: [],
      });
    } catch (err: any) {
      console.error(err);
      toast.error("Erreur envoi devis : " + (err.message || ""));
    } finally {
      setSendingDevisEmail(false);
    }
  };

  const emailContent = getEmailContent();

  return (
    <div className="space-y-6">
      <Tabs defaultValue="devis" className="w-full">
        <TabsList className="flex flex-wrap w-full h-auto">
          <TabsTrigger value="devis">📄 Devis</TabsTrigger>
          <TabsTrigger value="contrat-formation">Contrat de formation</TabsTrigger>
          <TabsTrigger value="location">🚗 Contrat de location</TabsTrigger>
        </TabsList>

        <TabsContent value="devis" className="space-y-6 mt-4">
          {/* ═══ CHOIX DU FINANCEUR ═══ */}
          <Card className="border-primary/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <FileText className="w-5 h-5 text-primary" />
                Choix du financeur
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => { setFinanceurMode('apprenant'); setOrganismeId(""); }}
                  className={`w-full text-left px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all ${financeurMode === 'apprenant' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}
                >
                  L'apprenant lui-même
                  <span className="block text-xs font-normal text-muted-foreground">
                    {`${apprenant.prenom || ''} ${apprenant.nom || ''}`.trim()}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFinanceurMode('organisation')}
                  className={`w-full text-left px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all ${financeurMode === 'organisation' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}
                >
                  Une organisation
                  <span className="block text-xs font-normal text-muted-foreground">
                    Entreprise ou organisme enregistré dans la base
                  </span>
                </button>
              </div>

              {financeurMode === 'organisation' && (
                <div className="space-y-2">
                  <Label>Organisation financeur</Label>
                  <Select value={organismeId} onValueChange={setOrganismeId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner une organisation..." />
                    </SelectTrigger>
                    <SelectContent>
                      {organisationsApprenants.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>Organisations des apprenants</SelectLabel>
                          {organisationsApprenants.map(o => (
                            <SelectItem key={o.id} value={o.id}>
                              {o.nom}{o.apprenantCourant ? " — organisation de l'apprenant" : ''}{o.ville ? ` (${o.ville})` : ''}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )}
                      <SelectGroup>
                        <SelectLabel>Organismes enregistrés</SelectLabel>
                        {organismes.map(o => (
                          <SelectItem key={o.id} value={o.id}>{o.nom}</SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {organismes.length === 0 && organisationsApprenants.length === 0 && (
                    <p className="text-xs text-muted-foreground">Aucune organisation enregistrée pour le moment.</p>
                  )}
                </div>
              )}

              <div className="rounded-lg border bg-muted/30 p-3 text-sm space-y-0.5">
                <p className="font-semibold">{devisClient.nomComplet || '—'}</p>
                <p className="text-muted-foreground">
                  {[devisClient.adresse, devisClient.codePostal, devisClient.ville].filter(Boolean).join(', ') || '—'}
                </p>
                <p className="text-muted-foreground">{[devisClient.telephone, devisClient.email].filter(Boolean).join(' · ') || '—'}</p>
                <p className="text-xs text-muted-foreground pt-1">
                  Ces coordonnées seront utilisées comme client du devis et comme destinataire de l'email.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* ═══ SECTION 1 : DEVIS DOCX TEMPLATES ═══ */}
          <Card className="border-primary/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <FileDown className="w-5 h-5 text-primary" />
                Devis DOCX pré-rempli
              </CardTitle>
            </CardHeader>
        <CardContent className="space-y-4">
          <DateDevisPicker id="date-devis-docx" value={dateDevis} onChange={setDateDevis} />
          <div className="space-y-2">
            <Label>Sélectionner le modèle de devis</Label>
            <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir un modèle de devis..." />
              </SelectTrigger>
              <SelectContent>
                {DEVIS_TEMPLATES.map(t => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.label} {t.prix > 0 ? `- ${t.prix} €` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {detectedTemplate && selectedTemplate === detectedTemplate && (
              <p className="text-xs text-green-600 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Détecté automatiquement selon le type d'apprenant ({apprenant.type_apprenant})
              </p>
            )}
          </div>

          {isFcTaxiPdf && (
            <div className="space-y-2">
              <Label>Mode de signature du contrat</Label>
              <Select value={modeSignatureFc} onValueChange={(v) => setModeSignatureFc(v as ModeSignatureFcTaxi)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="distance">À distance / hors établissement — rétractation 14 jours</SelectItem>
                  <SelectItem value="centre">Au centre (86 route de Genas) — rétractation 10 jours</SelectItem>
                </SelectContent>
              </Select>
              {ecartPrixFc && (
                <p role="alert" className="text-sm font-medium text-destructive">⚠ {ecartPrixFc}. Le prix du devis est conservé.</p>
              )}
            </div>
          )}

          {selectedTemplate && (
            <div className="bg-muted/40 rounded-lg p-4 space-y-2">
              <p className="text-sm font-medium">Données qui seront injectées dans le DOCX :</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                <div><span className="text-muted-foreground">Nom :</span> <strong>{apprenant.prenom} {apprenant.nom}</strong></div>
                <div><span className="text-muted-foreground">Adresse :</span> <strong>{apprenant.adresse || '—'}</strong></div>
                <div><span className="text-muted-foreground">CP :</span> <strong>{apprenant.code_postal || '—'}</strong></div>
                <div><span className="text-muted-foreground">Ville :</span> <strong>{apprenant.ville || '—'}</strong></div>
                <div><span className="text-muted-foreground">Tél :</span> <strong>{apprenant.telephone || '—'}</strong></div>
                <div><span className="text-muted-foreground">Email :</span> <strong>{apprenant.email || '—'}</strong></div>
                <div><span className="text-muted-foreground">Date devis :</span> <strong>{formatDateForDevis(dateDevis)}</strong></div>
                <div><span className="text-muted-foreground">Montant :</span> <strong>{selectedTemplatePrix} €</strong></div>
                <div><span className="text-muted-foreground">Dates formation :</span> <strong>{sessionDate || '—'}</strong></div>
                {dureeElearning && <div><span className="text-muted-foreground">Durée totale :</span> <strong>{dureeElearning}</strong></div>}
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            <Button
              onClick={generateDocxFromTemplate}
              disabled={generatingDocx || !selectedTemplate || !formatDevisDate(dateDevis)}
              className="flex items-center gap-2"
            >
              <FileDown className="w-4 h-4" />
              {generatingDocx ? "Génération..." : "Télécharger le devis PDF"}
            </Button>

            {selectedTemplate && apprenant.email && (
              <Button
                variant="outline"
                onClick={() => setShowEmailPreview(!showEmailPreview)}
                className="flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                {showEmailPreview ? "Masquer" : "Envoyer"} l'email de devis
              </Button>
            )}
          </div>

          {/* Email preview */}
          {showEmailPreview && emailContent && (
            <div className="border rounded-lg p-4 space-y-3 bg-background">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Destinataire</p>
                <p className="text-sm font-medium">{apprenant.email}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Objet</p>
                <p className="text-sm font-medium">{emailContent.subject}</p>
              </div>
              <Separator />
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Corps du message</p>
                <div className="bg-muted/30 rounded p-3 text-sm whitespace-pre-wrap max-h-[300px] overflow-y-auto">
                  {emailContent.body}
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={sendDevisEmail}
                  disabled={sendingEmail || !lignes[0]?.designation?.trim() || !sessionDate || !dateValidite || !formatDevisDate(dateDevis)}
                  size="sm"
                  className="gap-2"
                >
                  <Send className="w-4 h-4" />
                  {sendingEmail ? "Envoi en cours..." : "Envoyer l'email"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowEmailPreview(false)}>
                  Annuler
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                📝 L'apprenant recevra un lien pour télécharger, compléter, signer et renvoyer le devis en ligne.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ═══ SECTION 1b : HISTORIQUE DEVIS ENVOYÉS ═══ */}
      <DevisHistorique apprenantId={apprenant.id} apprenant={apprenant} />

      {/* ═══ SECTION 2 : DEVIS PDF PERSONNALISÉ (existant) ═══ */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="w-5 h-5 text-primary" />
            Devis PDF personnalisé
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Infos devis */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <DateDevisPicker id="date-devis-pdf" value={dateDevis} onChange={setDateDevis} />
            <div className="space-y-2">
              <Label>Valable jusqu'au</Label>
              <Input type="date" value={dateValidite} onChange={(e) => setDateValidite(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Appliquer une formation ou un service du catalogue</Label>
            <Select onValueChange={applyFormationCatalogue}>
              <SelectTrigger>
                <SelectValue placeholder="Sélectionner une formation ou un service..." />
              </SelectTrigger>
              <SelectContent>
                {FORMATIONS_CATALOGUE.map(f => (
                  <SelectItem key={f.label} value={f.label}>{f.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {(availableSessionDates.length > 0 || isPracticalQuote) && (
            <div className="space-y-2">
              <Label>Dates de formation {isPracticalQuote ? 'pratique ' : ''}à choisir ({(isPracticalQuote ? practicalFiliere : formationType) === 'taxi' ? 'TAXI' : 'VTC'})</Label>
              <Select value="" onValueChange={toggleSessionDay} disabled={isPracticalQuote && (practicalDatesLoading || practicalDatesError || availableSessionDates.length === 0)}>
                <SelectTrigger>
                  <SelectValue placeholder="Ajouter une ou plusieurs dates..." />
                </SelectTrigger>
                <SelectContent>
                  {availableSessionDates.map(d => {
                    const j = isContinueQuote ? fcJours.find(x => x.jour === d) : undefined;
                    return <SelectItem key={d} value={d}>{sessionDate.split(" + ").includes(d) ? "✓ " : ""}{d}{j ? ` — ${j.session}${j.passe ? ' (passée)' : ''}` : ''}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
              <Popover>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" className="w-full justify-start gap-2">
                    <CalendarIcon className="h-4 w-4" />
                    {sessionDate ? `Dates choisies : ${sessionDate}` : "Choisir une ou plusieurs dates dans l'agenda"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="multiple"
                    locale={fr}
                    selected={sessionDate ? sessionDate.split(' + ').map(l => parse(l, "d MMMM yyyy", new Date(), { locale: fr })).filter(isValid) : []}
                    onDayClick={(d) => toggleSessionDay(format(d, "d MMMM yyyy", { locale: fr }))}
                    modifiers={{ dispo: (d: Date) => availableSessionDates.includes(format(d, "d MMMM yyyy", { locale: fr })) }}
                    modifiersClassNames={{ dispo: "bg-primary/20 font-bold" }}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
              {isPracticalQuote && practicalDatesLoading && <p className="text-sm text-muted-foreground">Chargement des dates pratiques…</p>}
              {isPracticalQuote && practicalDatesError && <p className="text-sm text-destructive">Impossible de lire le planning pratique. Aucune date théorique proposée à sa place.</p>}
              {isPracticalQuote && !practicalDatesLoading && !practicalDatesError && availableSessionDates.length === 0 && <p className="text-sm text-muted-foreground">Aucune journée pratique enregistrée pour cette filière.</p>}
              {sessionDate && (
                <p className="text-xs text-muted-foreground">
                  ✓ Cette session sera imprimée dans les notes du devis.
                </p>
              )}
            </div>
          )}

          <Separator />

          {/* Lignes du devis */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">Lignes du devis</h3>
              <Button variant="outline" size="sm" onClick={addLigne}>
                <Plus className="w-4 h-4 mr-1" />
                Ajouter une ligne
              </Button>
            </div>
            <div className="hidden md:grid grid-cols-12 gap-2 text-xs font-medium text-muted-foreground px-1">
              <span className="col-span-6">Désignation</span>
              <span className="col-span-1">Qté</span>
              <span className="col-span-2">Prix unit. (€)</span>
              <span className="col-span-2 text-right">Total (€)</span>
              <span className="col-span-1"></span>
            </div>
            {lignes.map((ligne) => (
              <div key={ligne.id} className="grid grid-cols-12 gap-2 items-start">
                <div className="col-span-12 md:col-span-6">
                  <Textarea
                    value={ligne.designation}
                    onChange={(e) => updateLigne(ligne.id, 'designation', e.target.value)}
                    placeholder="Désignation de la prestation..."
                    className="min-h-[60px] text-sm resize-none"
                  />
                </div>
                <div className="col-span-4 md:col-span-1">
                  <Input type="number" min={1} value={ligne.quantite} onChange={(e) => updateLigne(ligne.id, 'quantite', Number(e.target.value))} className="text-center" />
                </div>
                <div className="col-span-4 md:col-span-2">
                  <Input type="number" min={0} step={0.01} value={ligne.prixUnitaire} onChange={(e) => updateLigne(ligne.id, 'prixUnitaire', Number(e.target.value))} className="text-right" />
                </div>
                <div className="col-span-3 md:col-span-2 flex items-center justify-end">
                  <span className="font-semibold text-sm">{(ligne.quantite * ligne.prixUnitaire).toLocaleString('fr-FR')} €</span>
                </div>
                <div className="col-span-1 flex items-center justify-center">
                  <Button variant="ghost" size="icon" onClick={() => removeLigne(ligne.id)} className="text-destructive hover:text-destructive h-8 w-8" disabled={lignes.length === 1}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <Separator />

          {/* TVA + Totaux */}
          <div className="flex justify-end">
            <div className="w-72 space-y-2">
              <div className="flex items-center gap-2 mb-2">
                <Label className="text-sm whitespace-nowrap">TVA :</Label>
                <Select value={String(tvaTaux)} onValueChange={(v) => setTvaTaux(Number(v))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">0% - TVA non applicable (art. 261-4-4° a du CGI)</SelectItem>
                    <SelectItem value="20">20%</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Total HT</span>
                <span>{totalHT.toLocaleString('fr-FR')} €</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">TVA ({tvaTaux}%{tvaTaux === 0 ? ' - non applicable, art. 261-4-4° a du CGI' : ''})</span>
                <span>{montantTVA.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold text-base">
                <span>Total TTC</span>
                <span className="text-primary">{totalTTC.toLocaleString('fr-FR')} €</span>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label>Notes / Modalités particulières</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Conditions particulières, modalités de paiement, informations complémentaires..." className="min-h-[80px]" />
          </div>

          <Separator />

          {/* Signature électronique */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold flex items-center gap-2">
                <PenLine className="w-4 h-4 text-primary" />
                Signature électronique client
              </Label>
              <Button variant="ghost" size="sm" onClick={clearSignature} className="text-muted-foreground hover:text-destructive gap-1 text-xs">
                <RotateCcw className="w-3 h-3" />
                Effacer
              </Button>
            </div>
            <div className="border-2 border-dashed border-border rounded-lg overflow-hidden bg-white relative">
              <canvas
                ref={canvasRef}
                width={800}
                height={200}
                className="w-full h-32 cursor-crosshair touch-none"
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
              />
              {!signatureDataUrl && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="text-muted-foreground text-sm">Signez ici avec votre souris ou votre doigt</span>
                </div>
              )}
            </div>
            {signatureDataUrl && (
              <p className="text-xs text-green-600 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Signature enregistrée — elle sera intégrée dans le PDF
              </p>
            )}
          </div>

          <Separator />

          {/* Statut du devis */}
          <div className="space-y-3">
            <Label className="text-sm font-semibold">Statut du devis</Label>
            <div className="flex items-center gap-3 flex-wrap">
              <button onClick={() => { setStatutDevis('en_attente'); setFactureCreee(null); }} className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 text-sm font-medium transition-all ${statutDevis === 'en_attente' ? 'border-amber-400 bg-amber-50 text-amber-700' : 'border-border bg-background text-muted-foreground hover:border-amber-200'}`}>
                <Clock className="w-4 h-4" /> En attente
              </button>
              <button onClick={() => setStatutDevis('valide')} className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 text-sm font-medium transition-all ${statutDevis === 'valide' ? 'border-green-500 bg-green-50 text-green-700' : 'border-border bg-background text-muted-foreground hover:border-green-200'}`}>
                <CheckCircle2 className="w-4 h-4" /> Validé
              </button>
              <button onClick={() => { setStatutDevis('refuse'); setFactureCreee(null); }} className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 text-sm font-medium transition-all ${statutDevis === 'refuse' ? 'border-red-500 bg-red-50 text-red-700' : 'border-border bg-background text-muted-foreground hover:border-red-200'}`}>
                <XCircle className="w-4 h-4" /> Refusé
              </button>

              {statutDevis === 'en_attente' && <Badge className="bg-amber-100 text-amber-800 border-amber-300">En attente de réponse client</Badge>}
              {statutDevis === 'valide' && <Badge className="bg-green-100 text-green-800 border-green-300">Devis accepté par le client</Badge>}
              {statutDevis === 'refuse' && <Badge className="bg-red-100 text-red-800 border-red-300">Devis refusé par le client</Badge>}
            </div>

            {statutDevis === 'valide' && (
              <div className="mt-3 p-4 rounded-lg border-2 border-green-200 bg-green-50/50 space-y-3">
                <p className="text-sm font-medium text-green-800">Le devis est validé — vous pouvez générer la facture correspondante.</p>
                {factureCreee ? (
                  <div className="flex items-center gap-2 text-green-700 font-medium text-sm">
                    <CheckCircle2 className="w-5 h-5" />
                    Facture <strong>{factureCreee}</strong> créée avec succès dans le module Comptabilité.
                  </div>
                ) : (
                  <Button onClick={creerFacture} disabled={creatingFacture} className="bg-green-600 hover:bg-green-700 text-white flex items-center gap-2">
                    <Receipt className="w-4 h-4" />
                    {creatingFacture ? "Création en cours..." : "Générer la facture"}
                  </Button>
                )}
              </div>
            )}
          </div>

          {isFcTaxiPdf && !MEDIATEUR_FC_TAXI && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              Alerte administrateur : aucun médiateur de la consommation n'est désigné (article L612-1 du Code de la consommation). Le devis FC TAXI reste téléchargeable et signable, mais l'organisme doit désigner un médiateur indépendant ; aucune mention de médiateur n'est imprimée tant qu'il n'est pas renseigné. Le devis signé ne remplace pas le contrat individuel (L6353-3).
            </div>
          )}
          {/* Devis valant contrat (hors FC TAXI : le contrat individuel reste dans son onglet) */}
          {!isFcTaxiPdf && DEVIS_VALANT_CONTRAT_ACTIF && <div role="status" className="rounded-md border p-3 text-sm space-y-1">
            {!contratDraft.funding ? <p className="text-destructive">Financement à choisir dans l'onglet « Contrat de formation » avant tout envoi.</p>
              : contratActif ? (() => { const v = validateContract(contratDraft, apprenant.id, new Date()); return <>
                <p className="font-medium">Devis valant contrat de formation (financement personnel) — {v.ready ? 'complet, signable après envoi' : `brouillon : ${v.issues.length} point(s) bloquant(s)`}</p>
                <p>{pratiqueRecap(contratDraft.pratique)}</p>
                {contratDraft.fields.start && contratDraft.fields.start <= v.today && <p className="text-destructive">Formation déjà commencée : aucune date antérieure ne sera inscrite ; régularisation datée du jour uniquement.</p>}
                {!v.ready && <ul className="list-disc pl-5 text-destructive">{v.issues.slice(0, 8).map((i, k) => <li key={k}>{i}</li>)}{v.issues.length > 8 && <li>… voir l'onglet Contrat de formation</li>}</ul>}
              </>; })()
              : <p>Financement {contratDraft.funding} : régime du financeur distinct, ce devis n'applique pas le contrat individuel.</p>}
          </div>}
          {/* Actions PDF */}
          <div className="flex items-center gap-3 pt-2 flex-wrap">
            <Button onClick={() => generateDevisPDF()} disabled={generating || generatingDocx} className="flex items-center gap-2">
              <Download className="w-4 h-4" />
              {generating ? "Génération..." : "Télécharger le devis PDF"}
            </Button>
            <Button onClick={envoyerDevisParEmail} disabled={sendingDevisEmail || generating || !apprenant.email || !lignes[0]?.designation?.trim() || !sessionDate || !dateValidite} title={!apprenant.email ? "L'apprenant n'a pas d'email" : !lignes[0]?.designation?.trim() ? "Renseignez l'intitulé" : !sessionDate ? "Choisissez les dates de formation" : !dateValidite ? "Renseignez la date de validité" : `Envoi à ${apprenant.email}`} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white">
              <Send className="w-4 h-4" />
              {sendingDevisEmail ? "Envoi en cours..." : `Envoyer par mail ${financementTiers && emailValide(emailFinanceurDevis) ? 'au stagiaire et au financeur' : 'au stagiaire'}`}
            </Button>
            <Button variant="outline" onClick={() => setShowPreview(!showPreview)} className="flex items-center gap-2">
              <Eye className="w-4 h-4" />
              {showPreview ? "Masquer" : "Aperçu"} les CGV
            </Button>
          </div>
          {financementTiers && !emailValide(emailFinanceurDevis) && (
            <p className="text-sm text-destructive">Email financeur {emailFinanceurDevis ? 'invalide' : 'absent'} : le devis sera envoyé au stagiaire uniquement.</p>
          )}
          {dernierEnvoiDevis && dernierEnvoiDevis.resultats.length > 0 && (
            <div className="rounded-lg border p-3 text-sm space-y-1">
              <p className="font-medium">Envoi du devis {dernierEnvoiDevis.reference}</p>
              {dernierEnvoiDevis.resultats.map(r => (
                <p key={r.email} className={r.statut === 'echec' || r.statut === 'en_cours_ailleurs' ? 'text-destructive' : 'text-muted-foreground'}>
                  {r.role === 'financeur' ? 'Financeur' : r.role === 'stagiaire_financeur' ? 'Stagiaire et financeur' : 'Stagiaire'} — {r.email} : {r.statut === 'envoye' || r.statut === 'deja_envoye' ? 'envoyé' : r.statut === 'echec' ? `échec (${r.erreur})` : 'en cours, non confirmé'}
                </p>
              ))}
              {dernierEnvoiDevis.resultats.some(r => r.statut === 'echec') && (
                <Button size="sm" variant="outline" disabled={sendingDevisEmail} onClick={async () => { setSendingDevisEmail(true); try { await executerEnvoisDevis(dernierEnvoiDevis); } finally { setSendingDevisEmail(false); } }}>
                  Relancer les envois en échec
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Récap client */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Récapitulatif client</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Client</p>
              <p className="font-medium">{apprenant.civilite} {apprenant.prenom} {apprenant.nom}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Email</p>
              <p className="font-medium">{apprenant.email || '-'}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Téléphone</p>
              <p className="font-medium">{apprenant.telephone || '-'}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Mode de financement</p>
              <Badge variant="outline">{apprenant.mode_financement || '-'}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Aperçu CGV */}
      {showPreview && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="w-4 h-4" />
              Conditions Générales de Vente — FTRANSPORT
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="bg-muted/30 rounded-lg p-4 max-h-[600px] overflow-y-auto">
              <pre className="text-xs leading-relaxed whitespace-pre-wrap font-sans text-foreground">
                {CGV_TEXT}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}
        </TabsContent>

        <TabsContent value="location" className="mt-4">
          <ContratLocationSection apprenant={apprenant} />
        </TabsContent>
        <TabsContent value="contrat-formation" className="mt-4">
          {contratRepris && <p className="text-sm text-muted-foreground mb-3">Brouillon repris du dernier devis valant contrat ({new Date(contratRepris).toLocaleString('fr-FR')}) — nouvelle référence, à revérifier ; le document envoyé reste figé.</p>}
          <ContratFormationSection key={apprenant.id} apprenant={apprenant} value={contratDraft} onChange={setContratDraft} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
