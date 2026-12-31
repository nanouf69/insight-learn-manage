import { useState, useRef, type ChangeEvent } from "react";
import { apercuTexteEmail } from "@/lib/apercuTexteEmail";
import { EmailVersSmsDialog } from './EmailVersSmsDialog';
import { MailsInscriptionAReprendre } from './MailsInscriptionAReprendre';
import { Mail, Send, Inbox, Clock, Plus, Search, RefreshCw, Loader2, FileText, Forward, Paperclip, X, RotateCcw, Download, Phone, Trash2, Copy } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AccuseReceptionBadge, findAccuse, type AccuseReception } from "@/components/emails/AccuseReceptionBadge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { fusionnerModelesManuels, remplirModeleManuel } from "@/lib/catalogueMailsTypes";
import { corpsConvocationAvecAccueil } from "@/lib/convocationFormation";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { resultatEnvoiMail } from "@/lib/envoiMailSession";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

interface EmailsSectionProps {
  apprenant: any;
}

interface EmailRecord {
  id: string;
  outlook_message_id: string | null;
  subject: string;
  body_preview: string | null;
  body_html: string | null;
  sender_email: string | null;
  sender_name: string | null;
  recipients: string[] | null;
  type: 'sent' | 'received';
  is_read: boolean;
  has_attachments: boolean;
  received_at: string | null;
  sent_at: string | null;
  created_at: string;
}

interface AttachmentFile {
  file: File;
  name: string;
  contentType: string;
  contentBytes: string;
}

// Email de l'organisme pour la synchronisation Outlook
const ORGANISME_EMAIL = "contact@ftransport.fr";
const PUBLIC_APP_URL = "https://gestion.ftransport.fr";

export function EmailsSection({ apprenant }: EmailsSectionProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<'all' | 'sent' | 'received' | 'calls'>('all');
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<EmailRecord | null>(null);
  const [newEmailSubject, setNewEmailSubject] = useState("");
  const [newEmailBody, setNewEmailBody] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [forwardTo, setForwardTo] = useState("");
  const [isForwarding, setIsForwarding] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [isCallOpen, setIsCallOpen] = useState(false);
  const [callDate, setCallDate] = useState<string>(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [callSujet, setCallSujet] = useState("");
  const [callNotes, setCallNotes] = useState("");
  const [callDirection, setCallDirection] = useState<'sortant' | 'entrant'>('sortant');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Load DB email templates
  const { data: dbTemplates = [] } = useQuery({
    queryKey: ['email_templates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .order('label');
      if (error) throw error;
      return data || [];
    },
  });

  // Lien sécurisé (jeton unique) pour que l'apprenant transmette ses nouveaux identifiants T3P
  const { data: identifiantsT3P } = useQuery({
    queryKey: ['identifiants-t3p', apprenant.id],
    enabled: !!apprenant.id,
    queryFn: async () => {
      const { data: existing } = await supabase
        .from('apprenant_identifiants_t3p')
        .select('*')
        .eq('apprenant_id', apprenant.id)
        .maybeSingle();
      if (existing) return existing;
      const { data: created, error } = await supabase
        .from('apprenant_identifiants_t3p')
        .insert({ apprenant_id: apprenant.id })
        .select('*')
        .single();
      if (error) throw error;
      return created;
    },
  });

  const identifiantsT3PUrl = identifiantsT3P?.token
    ? `${PUBLIC_APP_URL}/identifiants-t3p?token=${identifiantsT3P.token}`
    : '';

  const boutonIdentifiantsT3P = identifiantsT3PUrl
    ? `<div style="margin:18px 0"><a href="${identifiantsT3PUrl}" style="display:inline-block;background:#dc2626;color:#ffffff;font-weight:bold;font-size:16px;padding:14px 22px;border-radius:8px;text-decoration:none">🔐 Transmettre mes nouveaux identifiants</a><br><span style="font-size:12px;color:#555">Lien personnel et sécurisé : ne le transmettez à personne.</span></div>`
    : '';

  const injectT3PLink = (html: string) =>
    (html || '')
      .replace(/\{\{lien_identifiants_t3p\}\}/g, identifiantsT3PUrl)
      .replace(/\{\{bouton_identifiants_t3p\}\}/g, boutonIdentifiantsT3P);

  // Les textes enregistrés dans Documents priment sur les modèles par défaut.
  const allTemplates = fusionnerModelesManuels(dbTemplates).map(t => ({
    id: t.id,
    label: t.label,
    icon: t.icon,
    getSubject: (a: any) => remplirModeleManuel(t.subject_template, a),
    getBody: (a: any) => {
      const corps = remplirModeleManuel(t.body_template, a);
      return String(t.id).startsWith('convocation-') || t.id === 'confirmation-formation-continue'
        ? corpsConvocationAvecAccueil(corps) : corps;
    },
  }));

  // Fetch emails from database
  const { data: emails = [], isLoading, refetch } = useQuery({
    queryKey: ['emails', apprenant.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('emails')
        .select('*')
        .eq('apprenant_id', apprenant.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []) as EmailRecord[];
    },
    enabled: !!apprenant.id,
  });

  // Accusés de réception (bien remis / ouvert / échec)
  const { data: accuses = [] } = useQuery({
    queryKey: ['email-accuses', apprenant.id, apprenant.email],
    queryFn: async () => {
      let query = supabase.from('email_accuses').select('*').order('sent_at', { ascending: false });
      query = apprenant.email
        ? query.or(`apprenant_id.eq.${apprenant.id},destinataire.ilike.${apprenant.email}`)
        : query.eq('apprenant_id', apprenant.id);
      const { data, error } = await query;
      if (error) throw error;
      const rows = (data || []) as (AccuseReception & { confirmed_at?: string | null })[];
      if (rows.length) {
        const ids = rows.map((r) => r.id);
        const confs: { accuse_id: string; confirmed_at: string | null }[] = [];
        for (let i = 0; i < ids.length; i += 150) {
          const { data: c, error: ce } = await supabase
            .from('email_confirmations_reception')
            .select('accuse_id, confirmed_at')
            .in('accuse_id', ids.slice(i, i + 150));
          if (ce) throw ce;
          confs.push(...(c || []));
        }
        const m = new Map(confs.map((c) => [c.accuse_id, c.confirmed_at]));
        rows.forEach((r) => { r.confirmed_at = m.get(r.id) ?? null; });
      }
      return rows;
    },
    enabled: !!apprenant.id,
    refetchInterval: 60000,
  });

  interface AppelRecord {
    id: string;
    apprenant_id: string;
    date_appel: string;
    sujet: string;
    notes: string | null;
    direction: string;
    created_at: string;
  }

  const { data: appels = [], isLoading: isLoadingAppels } = useQuery({
    queryKey: ['apprenant_appels', apprenant.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('apprenant_appels' as any)
        .select('*')
        .eq('apprenant_id', apprenant.id)
        .order('date_appel', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as AppelRecord[];
    },
    enabled: !!apprenant.id,
  });

  const addAppelMutation = useMutation({
    mutationFn: async () => {
      if (!callSujet.trim()) throw new Error("Sujet de l'appel obligatoire");
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from('apprenant_appels' as any).insert({
        apprenant_id: apprenant.id,
        date_appel: new Date(callDate).toISOString(),
        sujet: callSujet.trim(),
        notes: callNotes.trim() || null,
        direction: callDirection,
        created_by: user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['apprenant_appels', apprenant.id] });
      setIsCallOpen(false);
      setCallSujet("");
      setCallNotes("");
      setCallDirection('sortant');
      toast({ title: "Appel enregistré", description: "La trace de l'appel a été ajoutée." });
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const deleteAppelMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('apprenant_appels' as any).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['apprenant_appels', apprenant.id] });
      toast({ title: "Appel supprimé" });
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });


  // Sync emails mutation
  const syncMutation = useMutation({
    mutationFn: async () => {
      if (!apprenant.email) {
        throw new Error("L'apprenant n'a pas d'adresse email");
      }

      const { data, error } = await supabase.functions.invoke('sync-outlook-emails', {
        body: {
          action: 'sync',
          apprenantId: apprenant.id,
          apprenantEmail: apprenant.email,
          userEmail: ORGANISME_EMAIL,
        },
      });

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['emails', apprenant.id] });
      toast({
        title: "Synchronisation réussie",
        description: `${data.synced} email(s) synchronisé(s)`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erreur de synchronisation",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resetComposeState = () => {
    setSelectedTemplate("");
    setNewEmailSubject("");
    setNewEmailBody("");
    setIsForwarding(false);
    setForwardTo("");
    setAttachments([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const readFileAsBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result.split(',')[1] ?? '' : '';
        resolve(result);
      };
      reader.onerror = () => reject(new Error(`Impossible de lire ${file.name}`));
      reader.readAsDataURL(file);
    });

  const handleAddAttachment = async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files || []);
    if (selectedFiles.length === 0) return;

    const maxSize = 10 * 1024 * 1024;
    const validFiles = selectedFiles.filter((file) => {
      if (file.size > maxSize) {
        toast({
          title: "Fichier trop volumineux",
          description: `${file.name} dépasse 10 Mo.`,
          variant: "destructive",
        });
        return false;
      }
      return true;
    });

    try {
      const nextAttachments = await Promise.all(
        validFiles.map(async (file) => ({
          file,
          name: file.name,
          contentType: file.type || 'application/octet-stream',
          contentBytes: await readFileAsBase64(file),
        })),
      );

      setAttachments((current) => [...current, ...nextAttachments]);
    } catch (error: any) {
      toast({
        title: "Erreur de lecture",
        description: error.message || "Impossible d'ajouter la pièce jointe",
        variant: "destructive",
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((current) => current.filter((_, currentIndex) => currentIndex !== index));
  };

  // Send email mutation
  const sendMutation = useMutation({
    mutationFn: async ({ subject, body, attachments, forcer }: { subject: string; body: string; attachments: AttachmentFile[]; forcer?: boolean }) => {
      if (!apprenant.email) {
        throw new Error("L'apprenant n'a pas d'adresse email");
      }

      const { data, error } = await supabase.functions.invoke('sync-outlook-emails', {
        body: {
          action: 'send',
          apprenantId: apprenant.id,
          userEmail: ORGANISME_EMAIL,
          to: apprenant.email,
          subject,
          body,
          attachments: attachments.map((attachment) => ({
            name: attachment.name,
            contentType: attachment.contentType,
            contentBytes: attachment.contentBytes,
          })),
          ...(forcer ? { forceSend: true } : {}),
        },
      });

      if (error) throw error;
      const resultat = resultatEnvoiMail(data);
      if (resultat === 'echec') throw new Error((data as any)?.error || "L'envoi n'a pas abouti.");
      return { resultat, subject, body, attachments };
    },
    onSuccess: (r) => {
      if (r.resultat === 'doublon') {
        // Rien n'est parti : le même mail a déjà été envoyé depuis moins de 24 h. Le renvoi reste un clic explicite.
        toast({
          title: "Mail non renvoyé",
          description: `Le même mail a déjà été envoyé à ${apprenant.email} il y a moins de 24 h. Rien n'est parti cette fois.`,
          variant: "destructive",
          duration: 120000,
          action: (
            <ToastAction altText="Renvoyer quand même" onClick={() => sendMutation.mutate({ subject: r.subject, body: r.body, attachments: r.attachments, forcer: true })}>
              Renvoyer quand même
            </ToastAction>
          ),
        });
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['emails', apprenant.id] });
      setIsComposeOpen(false);
      resetComposeState();
      toast({
        title: "Email envoyé",
        description: `Email envoyé à ${apprenant.email}`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erreur d'envoi",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Renvoyer un email déjà envoyé à l'adresse actuelle de l'apprenant
  const resendMutation = useMutation({
    mutationFn: async (email: EmailRecord) => {
      if (!apprenant.email) {
        throw new Error("L'apprenant n'a pas d'adresse email — veuillez d'abord la renseigner");
      }

      const body = email.body_html || email.body_preview || '';
      const { data, error } = await supabase.functions.invoke('sync-outlook-emails', {
        body: {
          action: 'send',
          apprenantId: apprenant.id,
          userEmail: ORGANISME_EMAIL,
          to: apprenant.email,
          subject: email.subject,
          body,
          attachments: [],
          // « Renvoyer » est une demande explicite : la protection 24 h ne doit pas l'annuler en silence.
          forceSend: true,
        },
      });

      if (error) throw error;
      if (resultatEnvoiMail(data) !== 'envoye') throw new Error((data as any)?.error || "Le renvoi n'a pas abouti.");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['emails', apprenant.id] });
      setSelectedEmail(null);
      toast({
        title: "Email renvoyé",
        description: `Email renvoyé à ${apprenant.email}`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erreur de renvoi",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Normalise le sujet pour regrouper original + renvois
  const normalizeSubject = (s: string | null | undefined) =>
    (s || '').replace(/^(?:re|fwd|tr|fw)\s*:\s*/gi, '').trim().toLowerCase();

  // Historique des envois par sujet (uniquement type='sent') : liste des timestamps triés ascendants
  const sendHistoryBySubject = new Map<string, number[]>();
  emails.forEach((e) => {
    if (e.type !== 'sent') return;
    const key = normalizeSubject(e.subject);
    if (!key) return;
    const ts = new Date(e.sent_at || e.created_at).getTime();
    const arr = sendHistoryBySubject.get(key) || [];
    arr.push(ts);
    sendHistoryBySubject.set(key, arr);
  });
  sendHistoryBySubject.forEach((arr) => arr.sort((a, b) => a - b));

  const filteredEmails = emails
    .filter(email => {
      if (activeTab === 'sent') return email.type === 'sent';
      if (activeTab === 'received') return email.type === 'received';
      return true;
    })
    .filter(email => {
      if (!searchQuery) return true;
      const query = searchQuery.toLowerCase();
      return (
        email.subject?.toLowerCase().includes(query) ||
        email.body_preview?.toLowerCase().includes(query)
      );
    })
    .sort((a, b) => {
      const dateA = new Date(a.sent_at || a.received_at || a.created_at).getTime();
      const dateB = new Date(b.sent_at || b.received_at || b.created_at).getTime();
      return dateB - dateA;
    });

  const ordinalSend = (n: number) => {
    if (n === 1) return '1er envoi';
    return `${n}e envoi`;
  };

  const sentCount = emails.filter(e => e.type === 'sent').length;
  const receivedCount = emails.filter(e => e.type === 'received').length;

  const handleSendEmail = () => {
    if (!newEmailSubject.trim() || !newEmailBody.trim()) {
      toast({
        title: "Champs requis",
        description: "Veuillez remplir le sujet et le contenu de l'email",
        variant: "destructive",
      });
      return;
    }
    sendMutation.mutate({ subject: newEmailSubject, body: newEmailBody, attachments });
  };

  const fetchPdfAsAttachment = async (url: string, name: string): Promise<AttachmentFile | null> => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const file = new File([blob], name, { type: 'application/pdf' });
      const buf = await blob.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const contentBytes = btoa(binary);
      return { file, name, contentType: 'application/pdf', contentBytes };
    } catch (e) {
      console.error('[fetchPdfAsAttachment] error:', e);
      return null;
    }
  };

  const buildPdfFromHtml = async (html: string, filename: string): Promise<AttachmentFile | null> => {
    try {
      const { default: jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 20;
      const marginY = 20;
      const maxWidth = pageWidth - marginX * 2;
      let y = marginY;

      const normalized = html
        .replace(/<br\s*\/?>(\s*)/gi, '\n')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<p[^>]*>/gi, '');

      const parts: { text: string; bold: boolean }[] = [];
      const re = /<strong[^>]*>(.*?)<\/strong>/gi;
      let lastIdx = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(normalized)) !== null) {
        if (m.index > lastIdx) parts.push({ text: normalized.slice(lastIdx, m.index), bold: false });
        parts.push({ text: m[1], bold: true });
        lastIdx = m.index + m[0].length;
      }
      if (lastIdx < normalized.length) parts.push({ text: normalized.slice(lastIdx), bold: false });

      const clean = (s: string) => s
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"');

      const fullText = parts.map(p => clean(p.text)).join('');
      const boldMap: boolean[] = [];
      parts.forEach(p => {
        const t = clean(p.text);
        for (let i = 0; i < t.length; i++) boldMap.push(p.bold);
      });

      doc.setFontSize(11);
      const lines = fullText.split('\n');
      let charIdx = 0;
      for (const line of lines) {
        if (line.trim() === '') {
          y += 5;
          charIdx += 1;
          if (y > pageHeight - marginY) { doc.addPage(); y = marginY; }
          continue;
        }
        let hasBold = false;
        for (let i = 0; i < line.length; i++) if (boldMap[charIdx + i]) { hasBold = true; break; }
        doc.setFont('helvetica', hasBold ? 'bold' : 'normal');
        const wrapped = doc.splitTextToSize(line, maxWidth);
        for (const w of wrapped) {
          if (y > pageHeight - marginY) { doc.addPage(); y = marginY; }
          doc.text(w, marginX, y);
          y += 6;
        }
        charIdx += line.length + 1;
      }

      const blob = doc.output('blob');
      const buf = await blob.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const contentBytes = btoa(binary);
      const file = new File([blob], filename, { type: 'application/pdf' });
      return { file, name: filename, contentType: 'application/pdf', contentBytes };
    } catch (e) {
      console.error('[buildPdfFromHtml] error:', e);
      return null;
    }
  };

  const handleTemplateSelect = async (templateId: string) => {
    setSelectedTemplate(templateId);
    const template = allTemplates.find(t => t.id === templateId);
    if (template) {
      setNewEmailSubject(template.getSubject(apprenant));
      setNewEmailBody(injectT3PLink(template.getBody(apprenant)));
    }

    // Auto-attache les PDFs pour le template "Modèles devis & facture - Examen VTC"
    if (templateId === 'modeles-devis-facture-examen-vtc') {
      const [devis, facture] = await Promise.all([
        fetchPdfAsAttachment('/templates/Modele_Devis_Examen_VTC.pdf', 'Modele_Devis_Examen_VTC.pdf'),
        fetchPdfAsAttachment('/templates/Modele_Facture_Examen_VTC.pdf', 'Modele_Facture_Examen_VTC.pdf'),
      ]);
      const newOnes = [devis, facture].filter(Boolean) as AttachmentFile[];
      setAttachments((prev) => {
        const existingNames = new Set(prev.map((a) => a.name));
        return [...prev, ...newOnes.filter((a) => !existingNames.has(a.name))];
      });
      if (newOnes.length < 2) {
        toast({ title: 'Pièces jointes', description: 'Certaines pièces jointes n\'ont pas pu être chargées.', variant: 'destructive' });
      }
    }

    // Auto-attache la lettre PDF (même contenu) pour la demande de consultation des copies
    if (templateId === 'consultation-copies' && template) {
      const body = template.getBody(apprenant);
      const safeName = `${apprenant.prenom || ''}_${apprenant.nom || ''}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `Demande_consultation_copies_${safeName}.pdf`;
      const pdf = await buildPdfFromHtml(body, filename);
      if (pdf) {
        setAttachments((prev) => {
          const existingNames = new Set(prev.map((a) => a.name));
          return existingNames.has(pdf.name) ? prev : [...prev, pdf];
        });
      } else {
        toast({ title: 'Pièce jointe', description: "Impossible de générer le PDF de la demande.", variant: 'destructive' });
      }
    }
  };

  const handleForwardEmail = (email: EmailRecord) => {
    setIsForwarding(true);
    setForwardTo("");
    const fwdSubject = email.subject.startsWith('Fwd:') ? email.subject : `Fwd: ${email.subject}`;
    const dateStr = email.sent_at || email.received_at || email.created_at;
    const formattedDate = dateStr ? format(new Date(dateStr), "dd MMMM yyyy 'à' HH:mm", { locale: fr }) : '';
    const originalHeader = `<br><br>---------- Message transféré ----------<br>De : ${email.sender_name || email.sender_email || ORGANISME_EMAIL}<br>Date : ${formattedDate}<br>Objet : ${email.subject}<br>À : ${email.recipients?.join(', ') || apprenant.email}<br><br>`;
    const originalBody = email.body_html || email.body_preview?.replace(/\n/g, '<br>') || '';
    setNewEmailSubject(fwdSubject);
    setNewEmailBody(originalHeader + originalBody);
    setSelectedEmail(null);
    setIsComposeOpen(true);
  };

  const handleSendForward = async () => {
    if (!forwardTo.trim() || !newEmailSubject.trim()) {
      toast({ title: "Champs requis", description: "Veuillez renseigner le destinataire et l'objet", variant: "destructive" });
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke('sync-outlook-emails', {
        body: {
          action: 'send',
          apprenantId: apprenant.id,
          userEmail: ORGANISME_EMAIL,
          to: forwardTo.trim(),
          subject: newEmailSubject,
          body: newEmailBody,
          attachments: attachments.map((attachment) => ({
            name: attachment.name,
            contentType: attachment.contentType,
            contentBytes: attachment.contentBytes,
          })),
        },
      });
      if (error) throw error;
      await supabase.from('emails').insert({
        subject: newEmailSubject,
        body_html: newEmailBody,
        body_preview: newEmailBody.replace(/<[^>]*>/g, '').slice(0, 200),
        sender_email: ORGANISME_EMAIL,
        recipients: [forwardTo.trim()],
        type: 'sent',
        is_read: true,
        has_attachments: attachments.length > 0,
        sent_at: new Date().toISOString(),
        apprenant_id: apprenant.id,
      });
      toast({ title: "Email transféré", description: `Email transféré à ${forwardTo}` });
      setIsComposeOpen(false);
      resetComposeState();
      queryClient.invalidateQueries({ queryKey: ['emails', apprenant.id] });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const getEmailDate = (email: EmailRecord) => {
    const dateStr = email.type === 'sent' ? email.sent_at : email.received_at;
    return dateStr ? new Date(dateStr) : new Date(email.created_at);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pw = doc.internal.pageSize.getWidth();
    const today = format(new Date(), "dd/MM/yyyy", { locale: fr });
    const tabLabel = activeTab === "sent" ? "Envoyés" : activeTab === "received" ? "Reçus" : "Tous";

    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Relevé des emails", pw / 2, 15, { align: "center" });
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`${apprenant.prenom || ""} ${apprenant.nom || ""}${apprenant.email ? " — " + apprenant.email : ""}`, pw / 2, 22, { align: "center" });
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Filtre : ${tabLabel} • ${filteredEmails.length} email(s) • Généré le ${today}`, pw / 2, 28, { align: "center" });
    doc.setTextColor(0);

    const body = filteredEmails.map((e) => {
      const d = e.type === "sent" ? e.sent_at : e.received_at;
      const dateStr = d ? format(new Date(d), "dd/MM/yyyy HH:mm", { locale: fr }) : "";
      const from = e.sender_name || e.sender_email || "";
      const to = (e.recipients || []).join(", ");
      const preview = apercuTexteEmail(e.body_preview || e.body_html, 220);
      return [
        dateStr,
        e.type === "sent" ? "Envoyé" : "Reçu",
        e.subject || "(sans objet)",
        e.type === "sent" ? to : from,
        preview,
      ];
    });

    autoTable(doc, {
      startY: 34,
      head: [["Date", "Type", "Objet", "De / À", "Aperçu"]],
      body,
      styles: { fontSize: 7.5, cellPadding: 1.5, overflow: "linebreak", valign: "top" },
      headStyles: { fillColor: [0, 102, 51], textColor: 255, fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 24 },
        1: { cellWidth: 15 },
        2: { cellWidth: 45 },
        3: { cellWidth: 40 },
        4: { cellWidth: "auto" },
      },
      margin: { left: 10, right: 10 },
    });

    doc.save(`emails_${apprenant.nom || "apprenant"}_${apprenant.prenom || ""}.pdf`);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <Mail className="w-5 h-5" />
            Emails &amp; contacts
          </CardTitle>
          {apprenant.email ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{apprenant.email}</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => {
                  navigator.clipboard.writeText(apprenant.email);
                  toast({ title: "Adresse email copiée" });
                }}
                title="Copier l'adresse email"
              >
                <Copy className="w-3.5 h-3.5" />
              </Button>
            </div>
          ) : (
            <p className="text-sm text-destructive">Aucune adresse email renseignée</p>
          )}
          {apprenant.mot_de_passe_plateforme ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
              <span>Mot de passe :</span>
              <code className="px-2 py-0.5 rounded bg-muted text-foreground font-mono">
                {apprenant.mot_de_passe_plateforme}
              </code>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => {
                  navigator.clipboard.writeText(apprenant.mot_de_passe_plateforme);
                  toast({ title: "Mot de passe copié" });
                }}
                title="Copier le mot de passe"
              >
                <Copy className="w-3.5 h-3.5" />
              </Button>
              {apprenant.email && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 text-xs"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `Email : ${apprenant.email}\nMot de passe : ${apprenant.mot_de_passe_plateforme}`
                    );
                    toast({ title: "Identifiants copiés" });
                  }}
                >
                  <Copy className="w-3 h-3 mr-1" />
                  Copier les identifiants
                </Button>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Mot de passe plateforme non enregistré</p>
          )}

          {/* Nouveaux identifiants Examen T3P transmis par l'apprenant */}
          <div className="rounded-md border bg-muted/30 p-2 space-y-1 mt-2">
            {identifiantsT3P?.recu_at ? (
              <>
                <p className="text-sm font-medium text-green-700">
                  ✅ Nouveaux identifiants reçus le {format(new Date(identifiantsT3P.recu_at), "dd/MM/yyyy 'à' HH:mm", { locale: fr })}
                </p>
                <p className="text-sm">
                  Nouvelle adresse mail : <code className="px-1 rounded bg-muted font-mono">{identifiantsT3P.nouvel_email}</code>
                </p>
                <p className="text-sm">
                  Nouveau mot de passe : <code className="px-1 rounded bg-muted font-mono">{identifiantsT3P.nouveau_mot_de_passe}</code>
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 text-xs"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `Nouvelle adresse mail : ${identifiantsT3P.nouvel_email}\nNouveau mot de passe : ${identifiantsT3P.nouveau_mot_de_passe}`
                    );
                    toast({ title: "Nouveaux identifiants et mot de passe copiés" });
                  }}
                >
                  <Copy className="w-3 h-3 mr-1" />
                  Copier les nouveaux identifiants et le mot de passe
                </Button>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                ⏳ Nouveaux identifiants et mot de passe Examen T3P : en attente de l'apprenant
              </p>
            )}
            {identifiantsT3PUrl && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-xs"
                onClick={() => {
                  navigator.clipboard.writeText(identifiantsT3PUrl);
                  toast({ title: "Lien sécurisé copié" });
                }}
              >
                <Copy className="w-3 h-3 mr-1" />
                Copier le lien du formulaire
              </Button>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPdf}
            disabled={filteredEmails.length === 0}
          >
            <Download className="w-4 h-4 mr-2" />
            Exporter PDF
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending || !apprenant.email}
          >
            {syncMutation.isPending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4 mr-2" />
            )}
            Synchroniser
          </Button>
          <Dialog open={isCallOpen} onOpenChange={setIsCallOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="secondary">
                <Phone className="w-4 h-4 mr-2" />
                Nouvel appel
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[520px]">
              <DialogHeader>
                <DialogTitle>Enregistrer un appel avec {apprenant.prenom} {apprenant.nom}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Date &amp; heure</Label>
                    <Input type="datetime-local" value={callDate} onChange={(e) => setCallDate(e.target.value)} />
                  </div>
                  <div>
                    <Label>Direction</Label>
                    <Select value={callDirection} onValueChange={(v) => setCallDirection(v as 'sortant' | 'entrant')}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sortant">📞 Appel sortant</SelectItem>
                        <SelectItem value="entrant">📲 Appel entrant</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Sujet *</Label>
                  <Input value={callSujet} onChange={(e) => setCallSujet(e.target.value)} placeholder="Objet de l'appel (ex : relance dossier, confirmation examen...)" />
                </div>
                <div>
                  <Label>Notes / compte-rendu</Label>
                  <Textarea value={callNotes} onChange={(e) => setCallNotes(e.target.value)} rows={5} placeholder="Détails de l'échange, prochaines étapes..." />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsCallOpen(false)}>Annuler</Button>
                <Button onClick={() => addAppelMutation.mutate()} disabled={!callSujet.trim() || addAppelMutation.isPending}>
                  {addAppelMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Phone className="w-4 h-4 mr-2" />}
                  Enregistrer l'appel
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={isComposeOpen} onOpenChange={(open) => {
            setIsComposeOpen(open);
            if (!open) {
              resetComposeState();
            }
          }}>
            <DialogTrigger asChild>
              <Button size="sm" disabled={!apprenant.email}>
                <Plus className="w-4 h-4 mr-2" />
                Nouveau mail
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {isForwarding ? 'Transférer un email' : `Nouveau mail à ${apprenant.prenom} ${apprenant.nom}`}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                {/* Template selector - hidden when forwarding */}
                {!isForwarding && (
                  <div>
                    <Label className="flex items-center gap-2 mb-2">
                      <FileText className="w-4 h-4" />
                      Modèle d'email
                    </Label>
                    <Select value={selectedTemplate} onValueChange={handleTemplateSelect}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choisir un modèle d'email..." />
                      </SelectTrigger>
                      <SelectContent>
                        {allTemplates.map((template) => (
                          <SelectItem key={template.id} value={template.id}>
                            {template.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {/* Destinataire */}
                <div>
                  <Label>Destinataire</Label>
                  {isForwarding ? (
                    <Input 
                      value={forwardTo} 
                      onChange={(e) => setForwardTo(e.target.value)}
                      placeholder="Adresse email du destinataire..."
                      type="email"
                    />
                  ) : (
                    <Input value={apprenant.email || "Pas d'email"} disabled />
                  )}
                </div>
                <div>
                  <Label>Sujet</Label>
                  <Input 
                    value={newEmailSubject} 
                    onChange={(e) => setNewEmailSubject(e.target.value)}
                    placeholder="Sujet de l'email..."
                  />
                </div>
                <div>
                  <Label>Message</Label>
                  <div 
                    className="border rounded-md p-3 min-h-[200px] max-h-[400px] overflow-y-auto text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                    contentEditable
                    suppressContentEditableWarning
                    dangerouslySetInnerHTML={{ __html: newEmailBody }}
                    onBlur={(e) => setNewEmailBody(e.currentTarget.innerHTML)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Pièces jointes</Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    onChange={handleAddAttachment}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="gap-2"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip className="w-4 h-4" />
                    Ajouter une pièce jointe
                  </Button>
                  <p className="text-xs text-muted-foreground">Maximum 10 Mo par fichier.</p>
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((attachment, index) => (
                        <div key={`${attachment.name}-${index}`} className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-2 py-1 text-xs">
                          <Paperclip className="w-3 h-3" />
                          <span className="max-w-[220px] truncate">{attachment.name}</span>
                          <span className="text-muted-foreground">({Math.max(1, Math.round(attachment.file.size / 1024))} Ko)</span>
                          <button type="button" onClick={() => handleRemoveAttachment(index)} className="text-muted-foreground transition-colors hover:text-foreground">
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => { setIsComposeOpen(false); resetComposeState(); }}>
                    Annuler
                  </Button>
                  <Button 
                    onClick={isForwarding ? handleSendForward : handleSendEmail} 
                    disabled={sendMutation.isPending}
                  >
                    {sendMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : isForwarding ? (
                      <Forward className="w-4 h-4 mr-2" />
                    ) : (
                      <Send className="w-4 h-4 mr-2" />
                    )}
                    {isForwarding ? 'Transférer' : 'Envoyer'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        <MailsInscriptionAReprendre apprenant={apprenant as any} />
        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <p className="text-2xl font-bold">{emails.length}</p>
            <p className="text-xs text-muted-foreground">Total</p>
          </div>
          <div className="text-center p-3 bg-blue-50 rounded-lg">
            <p className="text-2xl font-bold text-blue-600">{sentCount}</p>
            <p className="text-xs text-muted-foreground">Envoyés</p>
          </div>
          <div className="text-center p-3 bg-green-50 rounded-lg">
            <p className="text-2xl font-bold text-green-600">{receivedCount}</p>
            <p className="text-xs text-muted-foreground">Reçus</p>
          </div>
        </div>

        {/* Search and filters */}
        <div className="flex gap-4 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input 
              placeholder="Rechercher dans les emails..."
              className="pl-10"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
          <TabsList className="mb-4">
            <TabsTrigger value="all">Tous</TabsTrigger>
            <TabsTrigger value="sent" className="gap-2">
              <Send className="w-3 h-3" />
              Envoyés
            </TabsTrigger>
            <TabsTrigger value="received" className="gap-2">
              <Inbox className="w-3 h-3" />
              Reçus
            </TabsTrigger>
            <TabsTrigger value="calls" className="gap-2">
              <Phone className="w-3 h-3" />
              Appels {appels.length > 0 && <span className="text-xs opacity-70">({appels.length})</span>}
            </TabsTrigger>
          </TabsList>

          {activeTab === 'calls' ? (
            <div>
              {isLoadingAppels ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
                </div>
              ) : appels.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Phone className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p>Aucun appel enregistré</p>
                  <Button variant="link" className="mt-2" onClick={() => setIsCallOpen(true)}>
                    Enregistrer un premier appel
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {appels.map((a) => (
                    <div key={a.id} className="flex items-start gap-4 p-4 border rounded-lg hover:bg-muted/50 transition-colors">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${a.direction === 'entrant' ? 'bg-purple-100' : 'bg-orange-100'}`}>
                        <Phone className={`w-4 h-4 ${a.direction === 'entrant' ? 'text-purple-600' : 'text-orange-600'}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h4 className="font-medium truncate">{a.sujet}</h4>
                          <Badge variant="outline" className="text-xs shrink-0">
                            {a.direction === 'entrant' ? 'Entrant' : 'Sortant'}
                          </Badge>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {format(new Date(a.date_appel), "dd MMM yyyy 'à' HH'h'mm", { locale: fr })}
                          </span>
                        </div>
                        {a.notes && (
                          <p className="text-sm text-muted-foreground whitespace-pre-wrap">{a.notes}</p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (confirm("Supprimer cette trace d'appel ?")) deleteAppelMutation.mutate(a.id);
                        }}
                        title="Supprimer"
                      >
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
          <TabsContent value={activeTab}>

            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
              </div>
            ) : filteredEmails.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Mail className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Aucun email trouvé</p>
                {apprenant.email && (
                  <Button 
                    variant="link" 
                    className="mt-2"
                    onClick={() => syncMutation.mutate()}
                  >
                    Synchroniser les emails depuis Outlook
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredEmails.map((email) => (
                  <div 
                    key={email.id}
                    onClick={() => setSelectedEmail(email)}
                    className={`grid grid-cols-[2rem_minmax(0,1fr)] md:flex items-start gap-4 p-4 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer ${
                      !email.is_read ? 'bg-blue-50 border-l-4 border-l-blue-500 border-blue-200 shadow-sm' : ''
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                      email.type === 'sent' ? 'bg-blue-100' : 'bg-green-100'
                    }`}>
                      {email.type === 'sent' ? (
                        <Send className="w-4 h-4 text-blue-600" />
                      ) : (
                        <Inbox className="w-4 h-4 text-green-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className={`truncate ${!email.is_read ? 'font-bold text-foreground' : 'font-medium'}`}>
                          {!email.is_read && <span className="inline-block w-2 h-2 rounded-full bg-blue-500 mr-2 align-middle" />}
                          {email.subject}
                        </h4>
                        <Badge variant="outline" className="text-xs shrink-0">
                          {email.type === 'sent' ? 'Envoyé' : 'Reçu'}
                        </Badge>
                        {email.type === 'sent' && (
                          <AccuseReceptionBadge
                            accuse={findAccuse(accuses, email.subject, email.sent_at || email.created_at)}
                          />
                        )}
                        {email.has_attachments && (
                          <Badge variant="secondary" className="text-xs shrink-0">
                            📎
                          </Badge>
                        )}
                      </div>
                      <p className={`text-sm truncate ${!email.is_read ? 'text-foreground/70 font-medium' : 'text-muted-foreground'}`}>
                        {apercuTexteEmail(email.body_preview) || (email.body_html ? apercuTexteEmail(email.body_html) : '')}
                      </p>
                      {email.type === 'sent' && (() => {
                        const history = sendHistoryBySubject.get(normalizeSubject(email.subject)) || [];
                        if (history.length < 2) return null;
                        const currentTs = new Date(email.sent_at || email.created_at).getTime();
                        const currentIdx = history.findIndex((t) => t === currentTs);
                        return (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <Badge variant="secondary" className="text-[10px] py-0 h-5">
                              🔁 {history.length} envois
                            </Badge>
                            {history.map((t, i) => (
                              <span
                                key={t}
                                className={`px-1.5 py-0.5 rounded border ${
                                  i === currentIdx
                                    ? 'bg-blue-100 border-blue-300 text-blue-800 font-medium'
                                    : 'bg-muted/50 border-border text-muted-foreground'
                                }`}
                              >
                                {ordinalSend(i + 1)} : {format(new Date(t), 'dd/MM/yyyy HH:mm', { locale: fr })}
                              </span>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                    <div className="col-span-2 flex flex-wrap items-center gap-2 shrink-0 md:max-w-[45%]" onClick={(e) => e.stopPropagation()}>
                      <EmailVersSmsDialog email={email} telephone={apprenant.telephone ?? ''} nom={`${apprenant.prenom ?? ''} ${apprenant.nom ?? ''}`} />
                      {email.type === 'sent' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 text-xs"
                          disabled={resendMutation.isPending || !apprenant.email}
                          onClick={() => resendMutation.mutate(email)}
                          title={apprenant.email ? `Renvoyer à ${apprenant.email}` : "Aucune adresse email"}
                        >
                          {resendMutation.isPending && resendMutation.variables?.id === email.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          Renvoyer
                        </Button>
                      )}
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="w-3 h-3" />
                        {format(getEmailDate(email), 'dd MMM yyyy HH:mm', { locale: fr })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
          )}
        </Tabs>


        {/* Info */}
        {!apprenant.email && (
          <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-sm text-amber-800">
              <strong>Note :</strong> Ajoutez une adresse email à cet apprenant pour 
              pouvoir synchroniser et envoyer des emails.
            </p>
          </div>
        )}
      </CardContent>

      {/* Email detail dialog */}
      <Dialog open={!!selectedEmail} onOpenChange={(open) => !open && setSelectedEmail(null)}>
        <DialogContent className="sm:max-w-[700px] max-h-[80vh] overflow-y-auto">
          {selectedEmail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {selectedEmail.type === 'sent' ? (
                    <Send className="w-5 h-5 text-blue-600" />
                  ) : (
                    <Inbox className="w-5 h-5 text-green-600" />
                  )}
                  {selectedEmail.subject}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="flex flex-wrap gap-4 text-sm text-muted-foreground border-b pb-3">
                  {selectedEmail.type === 'sent' ? (
                    <span><strong>À :</strong> {selectedEmail.recipients?.join(', ') || apprenant.email}</span>
                  ) : (
                    <span><strong>De :</strong> {selectedEmail.sender_name || selectedEmail.sender_email}</span>
                  )}
                  <span className="ml-auto">
                    {format(getEmailDate(selectedEmail), "dd MMMM yyyy 'à' HH:mm", { locale: fr })}
                  </span>
                </div>
                {selectedEmail.body_html ? (
                  <div 
                    className="prose prose-sm max-w-none [&_a]:text-primary [&_a]:underline [&_a]:cursor-pointer"
                    dangerouslySetInnerHTML={{ __html: selectedEmail.body_html.replace(/<a /g, '<a target="_blank" rel="noopener noreferrer" ') }} 
                  />
                ) : (
                  <div className="whitespace-pre-wrap text-sm font-sans"
                    dangerouslySetInnerHTML={{ 
                      __html: (selectedEmail.body_preview || '').replace(
                        /(https?:\/\/[^\s<]+)/g, 
                        '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-primary underline cursor-pointer">$1</a>'
                      )
                    }} 
                  />
                )}
                {selectedEmail.has_attachments && (
                  <div className="flex items-start gap-2 rounded-md border border-border bg-muted p-3 text-sm" role="status">
                    <Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div>
                      <p className="font-medium">Pièces jointes envoyées</p>
                      <p className="text-muted-foreground">Les fichiers n’ont pas été conservés dans cet historique : ils ne peuvent pas être consultés ici.</p>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t">
                  <EmailVersSmsDialog email={selectedEmail} telephone={apprenant.telephone ?? ''} nom={`${apprenant.prenom ?? ''} ${apprenant.nom ?? ''}`} />
                  {selectedEmail.type === 'sent' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => resendMutation.mutate(selectedEmail)}
                      disabled={resendMutation.isPending || !apprenant.email}
                      className="gap-2"
                      title={!apprenant.email ? "Renseignez d'abord l'adresse email de l'apprenant" : `Renvoyer à ${apprenant.email}`}
                    >
                      {resendMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RotateCcw className="w-4 h-4" />
                      )}
                      Renvoyer à l'adresse actuelle
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => handleForwardEmail(selectedEmail)} className="gap-2">
                    <Forward className="w-4 h-4" />
                    Transférer
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
