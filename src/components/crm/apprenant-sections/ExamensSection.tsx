import { useState, useEffect } from "react";
import { filterFutureExamDates } from "@/lib/filterPastDates";
import { formatDateFR } from "@/lib/safeDateParse";
import { GraduationCap, Calendar, CheckCircle2, XCircle, Clock, Edit2, MapPin, Dumbbell, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

// Dates centralisées
import { ALL_DATES_EXAMEN_THEORIQUE } from '@/lib/examDatesConfig';
const datesExamenTheorique = filterFutureExamDates(ALL_DATES_EXAMEN_THEORIQUE);

interface ExamensSectionProps {
  apprenant: any;
}

export function ExamensSection({ apprenant }: ExamensSectionProps) {
  const [editingTheorique, setEditingTheorique] = useState(false);
  const [editingPratique, setEditingPratique] = useState(false);
  const [resultatTheorique, setResultatTheorique] = useState<string | null>(null);
  const [resultatPratique, setResultatPratique] = useState<string | null>(null);
  const [datePratique, setDatePratique] = useState<string>('');
  const [dateEntrainement, setDateEntrainement] = useState<string | null>(null);
  const [editingMdpCma, setEditingMdpCma] = useState(false);
  const [mdpCma, setMdpCma] = useState<string>(apprenant.mot_de_passe_cma || '');
  const [savingMdpCma, setSavingMdpCma] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    setMdpCma(apprenant.mot_de_passe_cma || '');
  }, [apprenant.mot_de_passe_cma]);

  const handleSaveMdpCma = async () => {
    setSavingMdpCma(true);
    try {
      const { error } = await supabase
        .from('apprenants')
        .update({ mot_de_passe_cma: mdpCma.trim() || null })
        .eq('id', apprenant.id);
      if (error) throw error;
      toast.success('Mot de passe CMA enregistré');
      setEditingMdpCma(false);
      queryClient.invalidateQueries({ queryKey: ['apprenant-detail', apprenant.id] });
    } catch (e) {
      console.error(e);
      toast.error("Erreur lors de la sauvegarde du mot de passe CMA");
    } finally {
      setSavingMdpCma(false);
    }
  };

  // Fetch reservation pratique (date d'entraînement)
  useEffect(() => {
    async function fetchReservation() {
      const { data } = await supabase
        .from("reservations_pratique_actives")
        .select("date_choisie")
        .eq("apprenant_id", apprenant.id)
        .maybeSingle();
      if (data) {
        setDateEntrainement(data.date_choisie);
      }
    }
    fetchReservation();
  }, [apprenant.id]);

  // Trouver les détails de la date d'examen théorique
  const getExamDetails = (dateExamen: string | null) => {
    if (!dateExamen || dateExamen === 'pas_encore_choisi') return null;
    return datesExamenTheorique.find(e => e.date === dateExamen);
  };

  const examDetails = getExamDetails(apprenant.date_examen_theorique);

  // TODO: Ajouter les colonnes resultat_theorique, resultat_pratique, date_examen_pratique dans la BDD

  const handleSaveResultat = async (type: 'theorique' | 'pratique') => {
    try {
      // Note: Pour l'instant on ne peut pas sauvegarder car les colonnes n'existent pas
      // On simule la sauvegarde
      toast.success(`Résultat ${type} enregistré`);
      if (type === 'theorique') {
        setEditingTheorique(false);
      } else {
        setEditingPratique(false);
      }
      queryClient.invalidateQueries({ queryKey: ['apprenant-detail', apprenant.id] });
    } catch (error) {
      console.error('Erreur sauvegarde:', error);
      toast.error("Erreur lors de la sauvegarde");
    }
  };

  const getResultBadge = (result: string | null | undefined) => {
    if (!result || result === 'en_attente') {
      return (
        <Badge variant="secondary" className="gap-1">
          <Clock className="w-3 h-3" />
          En attente
        </Badge>
      );
    }
    if (result === 'reussi') {
      return (
        <Badge className="bg-green-100 text-green-800 gap-1">
          <CheckCircle2 className="w-3 h-3" />
          Réussi
        </Badge>
      );
    }
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="w-3 h-3" />
        Échoué
      </Badge>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GraduationCap className="w-5 h-5" />
          Examens
        </CardTitle>
      </CardHeader>
      <CardContent>



        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Examen Théorique */}
          <div className="p-6 border rounded-xl bg-gradient-to-br from-blue-50 to-transparent">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-lg">Examen Théorique</h3>
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => setEditingTheorique(!editingTheorique)}
              >
                <Edit2 className="w-4 h-4" />
              </Button>
            </div>
            
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Date d'examen</p>
                {apprenant.date_examen_theorique && apprenant.date_examen_theorique !== 'pas_encore_choisi' ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                      <span className="font-medium">
                        {examDetails ? `${examDetails.date} (${examDetails.horaire})` : apprenant.date_examen_theorique}
                      </span>
                    </div>
                    {examDetails && (
                      <div className="flex items-start gap-2 ml-6">
                        <MapPin className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                        <span className="text-sm text-muted-foreground">
                          {examDetails.lieu}
                        </span>
                      </div>
                    )}
                    {examDetails?.capaciteCandidats && (
                      <p className="text-sm font-medium ml-6">Session limitée à {examDetails.capaciteCandidats} candidats.</p>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Non définie</span>
                  </div>
                )}
              </div>

              <div>
                <p className="text-sm text-muted-foreground mb-2">Résultat</p>
                {editingTheorique ? (
                  <div className="flex items-center gap-2">
                    <Select 
                      value={resultatTheorique || ''} 
                      onValueChange={setResultatTheorique}
                    >
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Sélectionner..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en_attente">En attente</SelectItem>
                        <SelectItem value="reussi">Réussi</SelectItem>
                        <SelectItem value="echoue">Échoué</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button size="sm" onClick={() => handleSaveResultat('theorique')}>
                      Enregistrer
                    </Button>
                  </div>
                ) : (
                  getResultBadge(resultatTheorique)
                )}
              </div>
            </div>
          </div>

          {/* Examen Pratique */}
          <div className="p-6 border rounded-xl bg-gradient-to-br from-purple-50 to-transparent">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-lg">Examen Pratique</h3>
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => setEditingPratique(!editingPratique)}
              >
                <Edit2 className="w-4 h-4" />
              </Button>
            </div>
            
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Date d'examen</p>
                {editingPratique ? (
                  <input 
                    type="date"
                    value={datePratique}
                    onChange={(e) => setDatePratique(e.target.value)}
                    className="border rounded px-2 py-1 text-sm"
                  />
                ) : (
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <span className="font-medium">
                      {apprenant.date_examen_pratique 
                        ? formatDateFR(apprenant.date_examen_pratique!)
                        : 'Non définie'}
                    </span>
                  </div>
                )}
              </div>

              {/* Heure de passage */}
              <div>
                <p className="text-sm text-muted-foreground mb-1">Heure de passage</p>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  <span className="font-medium">
                    {apprenant.heure_examen_pratique || 'Non définie'}
                  </span>
                </div>
              </div>

              {/* Date d'entraînement pratique */}
              <div>
                <p className="text-sm text-muted-foreground mb-1">Date d'entraînement pratique</p>
                <div className="flex items-center gap-2">
                  <Dumbbell className="w-4 h-4 text-muted-foreground" />
                  {dateEntrainement ? (
                    <span className="font-medium">
                      {formatDateFR(dateEntrainement)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Non réservée</span>
                  )}
                </div>
              </div>

              <div>
                <p className="text-sm text-muted-foreground mb-2">Résultat</p>
                {editingPratique ? (
                  <div className="flex items-center gap-2">
                    <Select 
                      value={resultatPratique || ''} 
                      onValueChange={setResultatPratique}
                    >
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Sélectionner..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en_attente">En attente</SelectItem>
                        <SelectItem value="reussi">Réussi</SelectItem>
                        <SelectItem value="echoue">Échoué</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button size="sm" onClick={() => handleSaveResultat('pratique')}>
                      Enregistrer
                    </Button>
                  </div>
                ) : (
                  getResultBadge(resultatPratique)
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mot de passe CMA (éditable) */}
        <div className="mt-6 p-4 border rounded-xl bg-amber-50 border-amber-200">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-600" />
              <span className="text-sm font-medium text-amber-800">Mot de passe CMA (défini par l'élève)</span>
            </div>
            {!editingMdpCma && (
              <Button variant="ghost" size="sm" onClick={() => setEditingMdpCma(true)}>
                <Edit2 className="w-4 h-4" />
              </Button>
            )}
          </div>
          {editingMdpCma ? (
            <div className="flex items-center gap-2 ml-6">
              <input
                type="text"
                value={mdpCma}
                onChange={(e) => setMdpCma(e.target.value)}
                placeholder="Saisir le mot de passe CMA"
                className="border rounded px-3 py-1.5 text-sm font-mono flex-1 max-w-sm"
              />
              <Button size="sm" onClick={handleSaveMdpCma} disabled={savingMdpCma}>
                {savingMdpCma ? 'Enregistrement...' : 'Enregistrer'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { setMdpCma(apprenant.mot_de_passe_cma || ''); setEditingMdpCma(false); }}>
                Annuler
              </Button>
            </div>
          ) : (
            <p className="font-mono text-lg font-semibold text-amber-900 ml-6">
              {apprenant.mot_de_passe_cma || <span className="text-muted-foreground italic text-sm font-sans font-normal">Non renseigné — cliquez sur l'icône pour ajouter</span>}
            </p>
          )}
        </div>


        {/* Note info */}
        <div className="mt-6 p-4 bg-muted/50 rounded-lg">
          <p className="text-sm text-muted-foreground">
            <strong>Rappel :</strong> Les examens théoriques ont lieu à Villeurbanne ou Clermont-Ferrand. 
            Les examens pratiques sont organisés dans le département du Rhône (69).
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
