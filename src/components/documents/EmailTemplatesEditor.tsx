import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pencil, Save, X, Mail, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { RichHtmlEditor } from "./RichHtmlEditor";
import { fusionnerModelesManuels } from "@/lib/catalogueMailsTypes";
import { PrestataireEmailTemplatesTab } from "@/components/settings/PrestataireEmailTemplatesTab";


interface EmailTemplate {
  id: string;
  label: string;
  icon: string;
  subject_template: string;
  body_template: string;
  updated_at: string;
}

export function EmailTemplatesEditor() {
  const [search, setSearch] = useState("");
  const [showPrestataires, setShowPrestataires] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate | null>(null);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editLabel, setEditLabel] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: templates = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["email_templates"],
    queryFn: async () => {
      const rows: EmailTemplate[] = [];
      for (let offset = 0; ; ) {
        const { data, error } = await supabase.from("email_templates").select("*").order("id").range(offset, offset + 499);
        if (error) throw error;
        if (!data?.length) break;
        rows.push(...data);
        offset += data.length;
      }
      return fusionnerModelesManuels(rows);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, label, subject_template, body_template }: { id: string; label: string; subject_template: string; body_template: string }) => {
      const values = { label, subject_template, body_template, updated_at: new Date().toISOString() };
      const request = editingTemplate?.updated_at
        ? supabase.from("email_templates").update(values).eq("id", id).eq("updated_at", editingTemplate.updated_at)
        : supabase.from("email_templates").insert({ id, icon: editingTemplate?.icon || '✉️', ...values });
      const { data, error } = await request.select("*").single();
      if (error) throw error;
      if (!data || data.subject_template !== subject_template || data.body_template !== body_template || data.label !== label) {
        throw new Error("L’enregistrement n’a pas été confirmé. Votre texte reste ouvert : réessayez.");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["email_templates"] });
      setEditingTemplate(null);
      toast({ title: "Modèle mis à jour", description: "Le mail type a été enregistré avec succès." });
    },
    onError: (error: any) => {
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
    },
  });

  const openEdit = (t: { id: string; label: string; icon: string; subject_template: string; body_template: string; updated_at?: string }) => {
    setEditingTemplate(t as EmailTemplate);
    setEditLabel(t.label);
    setEditSubject(t.subject_template);
    setEditBody(t.body_template);
  };

  const handleSave = () => {
    if (!editingTemplate) return;
    updateMutation.mutate({
      id: editingTemplate.id,
      label: editLabel,
      subject_template: editSubject,
      body_template: editBody,
    });
  };

  if (isLoading) {
    return <div className="text-center py-8 text-muted-foreground">Chargement des mails types...</div>;
  }

  if (isError) return <div role="alert" className="space-y-3 p-4 border rounded-lg">Impossible de charger les mails types. Aucun modèle partiel n’est affiché.<Button onClick={() => refetch()}>Réessayer</Button></div>;
  const filteredTemplates = templates.filter(t => `${t.label} ${t.subject_template} ${t.body_template}`.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr')));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Modifiez le nom, l’objet et le texte des modèles. Les mails déjà envoyés restent inchangés ; enregistrer n’envoie aucun mail.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant={!showPrestataires ? 'default' : 'outline'} onClick={() => setShowPrestataires(false)}>Apprenants et sessions ({templates.length})</Button>
        <Button variant={showPrestataires ? 'default' : 'outline'} onClick={() => setShowPrestataires(true)}>Prestataires (4 modèles)</Button>
      </div>
      {showPrestataires ? <PrestataireEmailTemplatesTab /> : <>
      <Input aria-label="Rechercher un mail type" placeholder="Rechercher un mail type, un objet ou un texte..." value={search} onChange={e => setSearch(e.target.value)} />
      <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 border border-border">
        <Info className="h-4 w-4 text-muted-foreground shrink-0" />
        <p className="text-sm text-muted-foreground">
          Variables disponibles : <code className="text-xs bg-muted px-1 rounded">{"{{prenom}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{nom}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{formation}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{date_debut}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{civilite}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{adresse}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{code_postal}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{ville}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{onboarding_url}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{booking_url}}"}</code> <code className="text-xs bg-muted px-1 rounded">{"{{date_jour}}"}</code>
        </p>
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="font-semibold">Mail type</TableHead>
              <TableHead className="font-semibold">Objet</TableHead>
              <TableHead className="font-semibold w-24 text-center">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTemplates.length === 0 && <TableRow><TableCell colSpan={3}>Aucun mail type ne correspond à votre recherche.</TableCell></TableRow>}
            {filteredTemplates.map((t) => (
              <TableRow key={t.id} className="hover:bg-muted/30">
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span>{t.icon}</span>
                    <span className="font-medium text-sm">{t.label}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                  {t.subject_template}
                </TableCell>
                <TableCell className="text-center">
                  <Button aria-label={`Modifier ${t.label}`} variant="ghost" size="icon" onClick={() => openEdit(t)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      </>}

      <Dialog open={!!editingTemplate} onOpenChange={(open) => !open && setEditingTemplate(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Modifier le mail type
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <Label htmlFor="mail-modele-nom">Nom du modèle</Label>
              <Input id="mail-modele-nom" value={editLabel} onChange={(e) => setEditLabel(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="mail-modele-objet">Objet de l'email</Label>
              <Input id="mail-modele-objet" value={editSubject} onChange={(e) => setEditSubject(e.target.value)} />
            </div>
            <div>
              <Label>Corps de l'email</Label>
              {editingTemplate?.id.startsWith('resultat-pratique-')
                ? <Textarea aria-label="Corps de l'email" rows={16} value={editBody} onChange={e => setEditBody(e.target.value)} className="mt-1" />
                : <RichHtmlEditor value={editBody} onChange={setEditBody} className="mt-1" />}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditingTemplate(null)}>
                <X className="h-4 w-4 mr-1" /> Annuler
              </Button>
              <Button onClick={handleSave} disabled={updateMutation.isPending}>
                <Save className="h-4 w-4 mr-1" /> Enregistrer
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
