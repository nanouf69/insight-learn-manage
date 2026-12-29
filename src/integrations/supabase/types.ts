export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      agenda_blocs: {
        Row: {
          created_at: string
          discipline_color: string
          discipline_id: string
          discipline_nom: string
          formateur_id: string | null
          formation: string
          heure_debut: string
          heure_fin: string
          id: string
          jour: number
          publics_cibles: string[]
          semaine_debut: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discipline_color: string
          discipline_id: string
          discipline_nom: string
          formateur_id?: string | null
          formation: string
          heure_debut: string
          heure_fin: string
          id?: string
          jour: number
          publics_cibles?: string[]
          semaine_debut: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          discipline_color?: string
          discipline_id?: string
          discipline_nom?: string
          formateur_id?: string | null
          formation?: string
          heure_debut?: string
          heure_fin?: string
          id?: string
          jour?: number
          publics_cibles?: string[]
          semaine_debut?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_blocs_formateur_id_fkey"
            columns: ["formateur_id"]
            isOneToOne: false
            referencedRelation: "formateurs"
            referencedColumns: ["id"]
          },
        ]
      }
      agrement_blocs: {
        Row: {
          created_at: string
          id: string
          masque: boolean
          nom: string
          ordre: number
          societe: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          masque?: boolean
          nom?: string
          ordre?: number
          societe: string
          type: string
        }
        Update: {
          created_at?: string
          id?: string
          masque?: boolean
          nom?: string
          ordre?: number
          societe?: string
          type?: string
        }
        Relationships: []
      }
      agrement_dossiers: {
        Row: {
          date_delivrance: string | null
          piece3_non_concerne: boolean
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          date_delivrance?: string | null
          piece3_non_concerne?: boolean
          type: string
          updated_at?: string
        }
        Update: {
          date_delivrance?: string | null
          piece3_non_concerne?: boolean
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      agrement_dossiers_societe: {
        Row: {
          date_delivrance: string | null
          piece3_non_concerne: boolean
          societe: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          date_delivrance?: string | null
          piece3_non_concerne?: boolean
          societe: string
          type: string
          updated_at?: string
        }
        Update: {
          date_delivrance?: string | null
          piece3_non_concerne?: boolean
          societe?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      agrement_pieces_extra: {
        Row: {
          created_at: string
          dossier: string
          id: string
          label: string
          masque: boolean
          ordre: number
          societe: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dossier: string
          id?: string
          label: string
          masque?: boolean
          ordre?: number
          societe: string
        }
        Update: {
          created_at?: string
          dossier?: string
          id?: string
          label?: string
          masque?: boolean
          ordre?: number
          societe?: string
        }
        Relationships: []
      }
      agrement_pieces_fichiers: {
        Row: {
          ajoute_par: string | null
          aussi_autre_dossier: boolean
          bloc_id: string | null
          date_ajout: string
          date_expiration: string | null
          dossier: string
          id: string
          masque: boolean
          nom_fichier: string
          pdf_storage_path: string | null
          piece_code: string
          remplace_par: string | null
          societe: string | null
          sous_ligne: string | null
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          ajoute_par?: string | null
          aussi_autre_dossier?: boolean
          bloc_id?: string | null
          date_ajout?: string
          date_expiration?: string | null
          dossier: string
          id?: string
          masque?: boolean
          nom_fichier: string
          pdf_storage_path?: string | null
          piece_code: string
          remplace_par?: string | null
          societe?: string | null
          sous_ligne?: string | null
          storage_path: string
        }
        Update: {
          ajoute_par?: string | null
          aussi_autre_dossier?: boolean
          bloc_id?: string | null
          date_ajout?: string
          date_expiration?: string | null
          dossier?: string
          id?: string
          masque?: boolean
          nom_fichier?: string
          pdf_storage_path?: string | null
          piece_code?: string
          remplace_par?: string | null
          societe?: string | null
          sous_ligne?: string | null
          storage_path?: string
        }
        Relationships: []
      }
      agrement_sous_lignes_etat: {
        Row: {
          bloc_id: string | null
          dossier: string
          id: string
          non_concerne: boolean
          societe: string
          sous_ligne: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bloc_id?: string | null
          dossier: string
          id?: string
          non_concerne?: boolean
          societe: string
          sous_ligne: string
          updated_at?: string
        }
        Update: {
          bloc_id?: string | null
          dossier?: string
          id?: string
          non_concerne?: boolean
          societe?: string
          sous_ligne?: string
          updated_at?: string
        }
        Relationships: []
      }
      alertes_systeme: {
        Row: {
          created_at: string
          details: string | null
          id: string
          lu: boolean
          message: string
          titre: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          lu?: boolean
          message: string
          titre: string
          type?: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          lu?: boolean
          message?: string
          titre?: string
          type?: string
        }
        Relationships: []
      }
      answer_events: {
        Row: {
          apprenant_id: string
          attempt_id: string
          auteur: string | null
          created_at: string
          event_id: number
          origine: string | null
          question_id: string
          response_id: string
          revision_nouvelle: number
          revision_precedente: number | null
          session_origine: string | null
          valeur_nouvelle: Json | null
          valeur_precedente: Json | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          auteur?: string | null
          created_at?: string
          event_id?: number
          origine?: string | null
          question_id: string
          response_id: string
          revision_nouvelle: number
          revision_precedente?: number | null
          session_origine?: string | null
          valeur_nouvelle?: Json | null
          valeur_precedente?: Json | null
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          auteur?: string | null
          created_at?: string
          event_id?: number
          origine?: string | null
          question_id?: string
          response_id?: string
          revision_nouvelle?: number
          revision_precedente?: number | null
          session_origine?: string | null
          valeur_nouvelle?: Json | null
          valeur_precedente?: Json | null
        }
        Relationships: []
      }
      answer_state: {
        Row: {
          apprenant_id: string
          attempt_id: string
          question_id: string
          response_id: string
          revision: number
          session_origine: string | null
          updated_at: string
          updated_by: string | null
          valeur: Json | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          question_id: string
          response_id?: string
          revision?: number
          session_origine?: string | null
          updated_at?: string
          updated_by?: string | null
          valeur?: Json | null
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          question_id?: string
          response_id?: string
          revision?: number
          session_origine?: string | null
          updated_at?: string
          updated_by?: string | null
          valeur?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "answer_state_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "exam_attempts_v2"
            referencedColumns: ["attempt_id"]
          },
        ]
      }
      answer_state_historique: {
        Row: {
          ancienne_ligne: NonNullable<Json>
          apprenant_id: string | null
          created_at: string
          id: string
          nouvelle_ligne: NonNullable<Json>
          question_id: string | null
          response_id: string | null
        }
        ComputedFields: never
        Insert: {
          ancienne_ligne: NonNullable<Json>
          apprenant_id?: string | null
          created_at?: string
          id?: string
          nouvelle_ligne: NonNullable<Json>
          question_id?: string | null
          response_id?: string | null
        }
        Update: {
          ancienne_ligne?: NonNullable<Json>
          apprenant_id?: string | null
          created_at?: string
          id?: string
          nouvelle_ligne?: NonNullable<Json>
          question_id?: string | null
          response_id?: string | null
        }
        Relationships: []
      }
      app_version: {
        Row: {
          created_at: string
          id: string
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
          version?: string
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      apprenant_appels: {
        Row: {
          apprenant_id: string
          created_at: string
          created_by: string | null
          date_appel: string
          direction: string
          id: string
          notes: string | null
          sujet: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          created_by?: string | null
          date_appel?: string
          direction?: string
          id?: string
          notes?: string | null
          sujet: string
          updated_at?: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          created_by?: string | null
          date_appel?: string
          direction?: string
          id?: string
          notes?: string | null
          sujet?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_appels_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_changement_mdp_requis: {
        Row: {
          annule_le: string | null
          annule_par: string | null
          apprenant_id: string
          demande_le: string
          demande_par: string | null
          effectue_le: string | null
          id: string
          lot: string | null
          motif: string
        }
        ComputedFields: never
        Insert: {
          annule_le?: string | null
          annule_par?: string | null
          apprenant_id: string
          demande_le?: string
          demande_par?: string | null
          effectue_le?: string | null
          id?: string
          lot?: string | null
          motif?: string
        }
        Update: {
          annule_le?: string | null
          annule_par?: string | null
          apprenant_id?: string
          demande_le?: string
          demande_par?: string | null
          effectue_le?: string | null
          id?: string
          lot?: string | null
          motif?: string
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_changement_mdp_requis_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: true
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_connexions: {
        Row: {
          apprenant_id: string
          client_session_id: string | null
          created_at: string
          current_module: string | null
          end_reason: string | null
          ended_at: string | null
          id: string
          ip_address: string | null
          last_action_at: string | null
          last_seen_at: string
          source: string
          started_at: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          client_session_id?: string | null
          created_at?: string
          current_module?: string | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          ip_address?: string | null
          last_action_at?: string | null
          last_seen_at?: string
          source?: string
          started_at?: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          apprenant_id?: string
          client_session_id?: string | null
          created_at?: string
          current_module?: string | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          ip_address?: string | null
          last_action_at?: string | null
          last_seen_at?: string
          source?: string
          started_at?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_connexions_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_documents_completes: {
        Row: {
          apprenant_id: string
          completed_at: string
          created_at: string
          donnees: NonNullable<Json>
          id: string
          module_id: number | null
          titre: string
          type_document: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          completed_at?: string
          created_at?: string
          donnees?: NonNullable<Json>
          id?: string
          module_id?: number | null
          titre: string
          type_document: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          apprenant_id?: string
          completed_at?: string
          created_at?: string
          donnees?: NonNullable<Json>
          id?: string
          module_id?: number | null
          titre?: string
          type_document?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_documents_completes_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_examen_timers: {
        Row: {
          apprenant_id: string
          created_at: string
          duree_secondes: number
          exercice_id: string
          id: string
          started_at: string
          tentative: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          duree_secondes: number
          exercice_id: string
          id?: string
          started_at?: string
          tentative?: number
          user_id?: string | null
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          duree_secondes?: number
          exercice_id?: string
          id?: string
          started_at?: string
          tentative?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_examen_timers_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_identifiants_t3p: {
        Row: {
          apprenant_id: string
          created_at: string
          id: string
          nouveau_mot_de_passe: string | null
          nouvel_email: string | null
          recu_at: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          id?: string
          nouveau_mot_de_passe?: string | null
          nouvel_email?: string | null
          recu_at?: string | null
          token?: string
          updated_at?: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          id?: string
          nouveau_mot_de_passe?: string | null
          nouvel_email?: string | null
          recu_at?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_identifiants_t3p_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: true
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_module_activites: {
        Row: {
          action_type: string
          apprenant_id: string
          connexion_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          module_id: number
          module_nom: string
          occurred_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type?: string
          apprenant_id: string
          connexion_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          module_id: number
          module_nom: string
          occurred_at?: string
          user_id: string
        }
        Update: {
          action_type?: string
          apprenant_id?: string
          connexion_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          module_id?: number
          module_nom?: string
          occurred_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_module_activites_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apprenant_module_activites_connexion_id_fkey"
            columns: ["connexion_id"]
            isOneToOne: false
            referencedRelation: "apprenant_connexions"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_module_completion: {
        Row: {
          apprenant_id: string
          completed_at: string | null
          created_at: string
          details: Json | null
          id: string
          module_id: number
          pages_completees: NonNullable<Json>
          progress: number
          score_max: number | null
          score_obtenu: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          completed_at?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          module_id: number
          pages_completees?: NonNullable<Json>
          progress?: number
          score_max?: number | null
          score_obtenu?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          apprenant_id?: string
          completed_at?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          module_id?: number
          pages_completees?: NonNullable<Json>
          progress?: number
          score_max?: number | null
          score_obtenu?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_module_completion_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_paiements: {
        Row: {
          apprenant_id: string
          created_at: string
          date_paiement: string | null
          formation: string | null
          id: string
          montant: number
          moyen_paiement: string | null
          notes: string | null
          transaction_bancaire_id: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          date_paiement?: string | null
          formation?: string | null
          id?: string
          montant?: number
          moyen_paiement?: string | null
          notes?: string | null
          transaction_bancaire_id?: string | null
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          date_paiement?: string | null
          formation?: string | null
          id?: string
          montant?: number
          moyen_paiement?: string | null
          notes?: string | null
          transaction_bancaire_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_paiements_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apprenant_paiements_transaction_bancaire_id_fkey"
            columns: ["transaction_bancaire_id"]
            isOneToOne: false
            referencedRelation: "transactions_bancaires"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_question_temps: {
        Row: {
          answered: boolean
          apprenant_id: string
          correct: boolean | null
          created_at: string
          exercice_id: string | null
          id: string
          module_id: number | null
          module_nom: string | null
          occurred_at: string
          question_key: string
          question_num: number | null
          seconds: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          answered?: boolean
          apprenant_id: string
          correct?: boolean | null
          created_at?: string
          exercice_id?: string | null
          id?: string
          module_id?: number | null
          module_nom?: string | null
          occurred_at?: string
          question_key: string
          question_num?: number | null
          seconds?: number
          user_id?: string | null
        }
        Update: {
          answered?: boolean
          apprenant_id?: string
          correct?: boolean | null
          created_at?: string
          exercice_id?: string | null
          id?: string
          module_id?: number | null
          module_nom?: string | null
          occurred_at?: string
          question_key?: string
          question_num?: number | null
          seconds?: number
          user_id?: string | null
        }
        Relationships: []
      }
      apprenant_questions: {
        Row: {
          answered_at: string | null
          apprenant_id: string
          apprenant_nom: string | null
          created_at: string
          id: string
          question: string
          read_by_apprenant: boolean
          reponse: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          apprenant_id: string
          apprenant_nom?: string | null
          created_at?: string
          id?: string
          question: string
          read_by_apprenant?: boolean
          reponse?: string | null
          status?: string
        }
        Update: {
          answered_at?: string | null
          apprenant_id?: string
          apprenant_nom?: string | null
          created_at?: string
          id?: string
          question?: string
          read_by_apprenant?: boolean
          reponse?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_questions_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenant_quiz_results: {
        Row: {
          apprenant_id: string
          completed_at: string
          created_at: string
          details: Json | null
          duree_secondes: number | null
          id: string
          matiere_id: string | null
          matiere_nom: string | null
          note_sur_20: number | null
          quiz_id: string
          quiz_titre: string
          quiz_type: string
          reussi: boolean | null
          score_max: number
          score_obtenu: number
          tentative: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          completed_at?: string
          created_at?: string
          details?: Json | null
          duree_secondes?: number | null
          id?: string
          matiere_id?: string | null
          matiere_nom?: string | null
          note_sur_20?: number | null
          quiz_id: string
          quiz_titre: string
          quiz_type?: string
          reussi?: boolean | null
          score_max?: number
          score_obtenu?: number
          tentative?: number
          user_id: string
        }
        Update: {
          apprenant_id?: string
          completed_at?: string
          created_at?: string
          details?: Json | null
          duree_secondes?: number | null
          id?: string
          matiere_id?: string | null
          matiere_nom?: string | null
          note_sur_20?: number | null
          quiz_id?: string
          quiz_titre?: string
          quiz_type?: string
          reussi?: boolean | null
          score_max?: number
          score_obtenu?: number
          tentative?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apprenant_quiz_results_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apprenants: {
        Row: {
          abandonnee: boolean
          adresse: string | null
          auth_user_id: string | null
          b2_vierge: boolean | null
          civilite: string | null
          code_postal: string | null
          compte_cours_archive_at: string | null
          compte_cours_archive_par: string | null
          created_at: string
          creneau_horaire: string | null
          date_abandon: string | null
          date_acceptation_cpf: string | null
          date_debut_cours_en_ligne: string | null
          date_debut_formation: string | null
          date_examen_pratique: string | null
          date_examen_theorique: string | null
          date_fin_cours_en_ligne: string | null
          date_fin_formation: string | null
          date_formation_catalogue: string | null
          date_naissance: string | null
          date_paiement: string | null
          deleted_at: string | null
          documents_complets: boolean | null
          dossier_principal_id: string | null
          email: string | null
          emails_bloques: boolean
          facture_contact_email: string | null
          facture_contact_nom: string | null
          facture_contact_telephone: string | null
          formation_choisie: string | null
          frais_examen: string | null
          heure_examen_pratique: string | null
          heures_elearning: number | null
          heures_pratique: number | null
          heures_presentiel: number | null
          heures_totales: number | null
          id: string
          identifiant_cma: string | null
          inscrit_france_travail: boolean | null
          lieu_examen: string | null
          modalite_formation: string | null
          mode_financement: string | null
          modules_autorises: number[] | null
          montant_paye: number | null
          montant_ttc: number | null
          mot_de_passe_cma: string | null
          mot_de_passe_plateforme: string | null
          moyen_paiement: string | null
          nom: string
          notes: string | null
          numero_dossier_cma: string | null
          organisme_financeur: string | null
          parcours_version: string | null
          prenom: string
          relance_dossier_bienvenue_exclu: boolean
          responsable_contact_centre: boolean
          resultat_examen: string | null
          resultat_examen_pratique: string | null
          societe_adresse: string | null
          societe_code_postal: string | null
          societe_nom: string | null
          societe_siret: string | null
          societe_tva_intra: string | null
          societe_ville: string | null
          source_inscription: string
          statut: string | null
          statut_suivi: string | null
          telephone: string | null
          type_apprenant: string | null
          type_examen: string | null
          updated_at: string
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          abandonnee?: boolean
          adresse?: string | null
          auth_user_id?: string | null
          b2_vierge?: boolean | null
          civilite?: string | null
          code_postal?: string | null
          compte_cours_archive_at?: string | null
          compte_cours_archive_par?: string | null
          created_at?: string
          creneau_horaire?: string | null
          date_abandon?: string | null
          date_acceptation_cpf?: string | null
          date_debut_cours_en_ligne?: string | null
          date_debut_formation?: string | null
          date_examen_pratique?: string | null
          date_examen_theorique?: string | null
          date_fin_cours_en_ligne?: string | null
          date_fin_formation?: string | null
          date_formation_catalogue?: string | null
          date_naissance?: string | null
          date_paiement?: string | null
          deleted_at?: string | null
          documents_complets?: boolean | null
          dossier_principal_id?: string | null
          email?: string | null
          emails_bloques?: boolean
          facture_contact_email?: string | null
          facture_contact_nom?: string | null
          facture_contact_telephone?: string | null
          formation_choisie?: string | null
          frais_examen?: string | null
          heure_examen_pratique?: string | null
          heures_elearning?: number | null
          heures_pratique?: number | null
          heures_presentiel?: number | null
          heures_totales?: number | null
          id?: string
          identifiant_cma?: string | null
          inscrit_france_travail?: boolean | null
          lieu_examen?: string | null
          modalite_formation?: string | null
          mode_financement?: string | null
          modules_autorises?: number[] | null
          montant_paye?: number | null
          montant_ttc?: number | null
          mot_de_passe_cma?: string | null
          mot_de_passe_plateforme?: string | null
          moyen_paiement?: string | null
          nom: string
          notes?: string | null
          numero_dossier_cma?: string | null
          organisme_financeur?: string | null
          parcours_version?: string | null
          prenom: string
          relance_dossier_bienvenue_exclu?: boolean
          responsable_contact_centre?: boolean
          resultat_examen?: string | null
          resultat_examen_pratique?: string | null
          societe_adresse?: string | null
          societe_code_postal?: string | null
          societe_nom?: string | null
          societe_siret?: string | null
          societe_tva_intra?: string | null
          societe_ville?: string | null
          source_inscription?: string
          statut?: string | null
          statut_suivi?: string | null
          telephone?: string | null
          type_apprenant?: string | null
          type_examen?: string | null
          updated_at?: string
          ville?: string | null
        }
        Update: {
          abandonnee?: boolean
          adresse?: string | null
          auth_user_id?: string | null
          b2_vierge?: boolean | null
          civilite?: string | null
          code_postal?: string | null
          compte_cours_archive_at?: string | null
          compte_cours_archive_par?: string | null
          created_at?: string
          creneau_horaire?: string | null
          date_abandon?: string | null
          date_acceptation_cpf?: string | null
          date_debut_cours_en_ligne?: string | null
          date_debut_formation?: string | null
          date_examen_pratique?: string | null
          date_examen_theorique?: string | null
          date_fin_cours_en_ligne?: string | null
          date_fin_formation?: string | null
          date_formation_catalogue?: string | null
          date_naissance?: string | null
          date_paiement?: string | null
          deleted_at?: string | null
          documents_complets?: boolean | null
          dossier_principal_id?: string | null
          email?: string | null
          emails_bloques?: boolean
          facture_contact_email?: string | null
          facture_contact_nom?: string | null
          facture_contact_telephone?: string | null
          formation_choisie?: string | null
          frais_examen?: string | null
          heure_examen_pratique?: string | null
          heures_elearning?: number | null
          heures_pratique?: number | null
          heures_presentiel?: number | null
          heures_totales?: number | null
          id?: string
          identifiant_cma?: string | null
          inscrit_france_travail?: boolean | null
          lieu_examen?: string | null
          modalite_formation?: string | null
          mode_financement?: string | null
          modules_autorises?: number[] | null
          montant_paye?: number | null
          montant_ttc?: number | null
          mot_de_passe_cma?: string | null
          mot_de_passe_plateforme?: string | null
          moyen_paiement?: string | null
          nom?: string
          notes?: string | null
          numero_dossier_cma?: string | null
          organisme_financeur?: string | null
          parcours_version?: string | null
          prenom?: string
          relance_dossier_bienvenue_exclu?: boolean
          responsable_contact_centre?: boolean
          resultat_examen?: string | null
          resultat_examen_pratique?: string | null
          societe_adresse?: string | null
          societe_code_postal?: string | null
          societe_nom?: string | null
          societe_siret?: string | null
          societe_tva_intra?: string | null
          societe_ville?: string | null
          source_inscription?: string
          statut?: string | null
          statut_suivi?: string | null
          telephone?: string | null
          type_apprenant?: string | null
          type_examen?: string | null
          updated_at?: string
          ville?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "apprenants_dossier_principal_id_fkey"
            columns: ["dossier_principal_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_journal: {
        Row: {
          apprenant_id: string | null
          apres: Json | null
          attempt_id: string | null
          auteur: string | null
          auteur_email: string | null
          avant: Json | null
          cible_id: string | null
          cible_type: string
          created_at: string
          event_id: number
          exam_id: string | null
          exam_version_id: string | null
          operation: string
          origine: string | null
          session_technique: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          apres?: Json | null
          attempt_id?: string | null
          auteur?: string | null
          auteur_email?: string | null
          avant?: Json | null
          cible_id?: string | null
          cible_type: string
          created_at?: string
          event_id?: number
          exam_id?: string | null
          exam_version_id?: string | null
          operation: string
          origine?: string | null
          session_technique?: string | null
        }
        Update: {
          apprenant_id?: string | null
          apres?: Json | null
          attempt_id?: string | null
          auteur?: string | null
          auteur_email?: string | null
          avant?: Json | null
          cible_id?: string | null
          cible_type?: string
          created_at?: string
          event_id?: number
          exam_id?: string | null
          exam_version_id?: string | null
          operation?: string
          origine?: string | null
          session_technique?: string | null
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          admin_email: string | null
          admin_user_id: string
          apprenant_id: string | null
          apprenant_nom: string | null
          created_at: string
          details: Json | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_email?: string | null
          admin_user_id: string
          apprenant_id?: string | null
          apprenant_nom?: string | null
          created_at?: string
          details?: Json | null
          id?: string
        }
        Update: {
          action?: string
          admin_email?: string | null
          admin_user_id?: string
          apprenant_id?: string | null
          apprenant_nom?: string | null
          created_at?: string
          details?: Json | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      backup_bilan_examen_modules: {
        Row: {
          created_at: string
          id: string
          module_data: NonNullable<Json>
          module_id: number
          motif: string
          source_updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          module_data: NonNullable<Json>
          module_id: number
          motif: string
          source_updated_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          module_data?: NonNullable<Json>
          module_id?: number
          motif?: string
          source_updated_at?: string | null
        }
        Relationships: []
      }
      backup_resultats_0_technique: {
        Row: {
          apprenant_id: string | null
          backup_at: string
          backup_id: string
          completed_at: string | null
          created_at: string | null
          details: Json | null
          duree_secondes: number | null
          id: string
          matiere_id: string | null
          matiere_nom: string | null
          note_sur_20: number | null
          quiz_id: string | null
          quiz_titre: string | null
          quiz_type: string | null
          reussi: boolean | null
          score_max: number | null
          score_obtenu: number | null
          tentative: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          backup_at?: string
          backup_id?: string
          completed_at?: string | null
          created_at?: string | null
          details?: Json | null
          duree_secondes?: number | null
          id: string
          matiere_id?: string | null
          matiere_nom?: string | null
          note_sur_20?: number | null
          quiz_id?: string | null
          quiz_titre?: string | null
          quiz_type?: string | null
          reussi?: boolean | null
          score_max?: number | null
          score_obtenu?: number | null
          tentative?: number | null
          user_id?: string | null
        }
        Update: {
          apprenant_id?: string | null
          backup_at?: string
          backup_id?: string
          completed_at?: string | null
          created_at?: string | null
          details?: Json | null
          duree_secondes?: number | null
          id?: string
          matiere_id?: string | null
          matiere_nom?: string | null
          note_sur_20?: number | null
          quiz_id?: string | null
          quiz_titre?: string | null
          quiz_type?: string | null
          reussi?: boolean | null
          score_max?: number | null
          score_obtenu?: number | null
          tentative?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      bienvenue_regles_reponses: {
        Row: {
          apprenant_id: string
          coche: boolean
          id: string
          regle_id: string
          updated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          coche?: boolean
          id?: string
          regle_id: string
          updated_at?: string
          version_id: string
        }
        Update: {
          apprenant_id?: string
          coche?: boolean
          id?: string
          regle_id?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bienvenue_regles_reponses_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "bienvenue_regles_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bienvenue_regles_versions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          regles: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          regles?: NonNullable<Json>
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          regles?: NonNullable<Json>
          version?: number
        }
        Relationships: []
      }
      bilan_alignment_archives: {
        Row: {
          created_at: string
          id: string
          new_value: Json | null
          object_key: string
          object_type: string
          operation: string
          previous_value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          new_value?: Json | null
          object_key: string
          object_type: string
          operation: string
          previous_value: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          new_value?: Json | null
          object_key?: string
          object_type?: string
          operation?: string
          previous_value?: NonNullable<Json>
        }
        Relationships: []
      }
      bilan_code_reference_questions: {
        Row: {
          choix: NonNullable<Json>
          corrige: Json | null
          created_at: string
          enonce: string
          exercice_id: number
          module_id: number
          module_parent: number
          ord: number
          question_id: string
          source: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          choix: NonNullable<Json>
          corrige?: Json | null
          created_at?: string
          enonce: string
          exercice_id: number
          module_id: number
          module_parent: number
          ord: number
          question_id: string
          source?: string
          version?: string | null
        }
        Update: {
          choix?: NonNullable<Json>
          corrige?: Json | null
          created_at?: string
          enonce?: string
          exercice_id?: number
          module_id?: number
          module_parent?: number
          ord?: number
          question_id?: string
          source?: string
          version?: string | null
        }
        Relationships: []
      }
      bilan_future_active: {
        Row: {
          subject: number
          version_id: string
        }
        ComputedFields: never
        Insert: {
          subject: number
          version_id: string
        }
        Update: {
          subject?: number
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_future_active_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_future_common_releases: {
        Row: {
          activated_at: string
          id: string
          subject: number
          version_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          id?: string
          subject: number
          version_id: string
        }
        Update: {
          activated_at?: string
          id?: string
          subject?: number
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_future_common_releases_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_future_drafts: {
        Row: {
          answer: NonNullable<Json>
          client_token: string
          question_id: number
          receipt_id: string
          revision: number
          saved_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          answer: NonNullable<Json>
          client_token: string
          question_id: number
          receipt_id: string
          revision: number
          saved_at?: string
          version_id: string
        }
        Update: {
          answer?: NonNullable<Json>
          client_token?: string
          question_id?: number
          receipt_id?: string
          revision?: number
          saved_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_future_drafts_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "bilan_future_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bilan_future_drafts_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_future_eligibility: {
        Row: {
          authorized_at: string
          exercise_id: number
          module_id: number
          owner_id: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          authorized_at?: string
          exercise_id: number
          module_id: number
          owner_id: string
          version_id: string
        }
        Update: {
          authorized_at?: string
          exercise_id?: number
          module_id?: number
          owner_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_future_eligibility_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_future_french_releases: {
        Row: {
          activated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          version_id: string
        }
        Update: {
          activated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_future_french_releases_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: true
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_future_opening: {
        Row: {
          changed_at: string
          id: number
          open_to_new: boolean
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          id: number
          open_to_new?: boolean
        }
        Update: {
          changed_at?: string
          id?: number
          open_to_new?: boolean
        }
        Relationships: []
      }
      bilan_future_receipts: {
        Row: {
          created_at: string
          exercise_id: number
          id: string
          module_id: number
          owner_id: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: number
          id?: string
          module_id: number
          owner_id: string
          version_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: number
          id?: string
          module_id?: number
          owner_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_future_receipts_owner_id_module_id_exercise_id_fkey"
            columns: ["owner_id", "module_id", "exercise_id"]
            isOneToOne: true
            referencedRelation: "bilan_future_eligibility"
            referencedColumns: ["owner_id", "module_id", "exercise_id"]
          },
          {
            foreignKeyName: "bilan_future_receipts_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_future_submissions: {
        Row: {
          answers: NonNullable<Json>
          correct_count: number
          question_count: number
          receipt_id: string
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          correct_count: number
          question_count: number
          receipt_id: string
          submitted_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          correct_count?: number
          question_count?: number
          receipt_id?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_future_submissions_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: true
            referencedRelation: "bilan_future_receipts"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_future_versions: {
        Row: {
          created_at: string
          fingerprint: string
          id: string
          questions: NonNullable<Json>
          subject: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fingerprint: string
          id?: string
          questions: NonNullable<Json>
          subject: number
        }
        Update: {
          created_at?: string
          fingerprint?: string
          id?: string
          questions?: NonNullable<Json>
          subject?: number
        }
        Relationships: []
      }
      bilan_identite_flags: {
        Row: {
          actif: boolean
          module_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          module_id: number
          updated_at?: string
        }
        Update: {
          actif?: boolean
          module_id?: number
          updated_at?: string
        }
        Relationships: []
      }
      bilan_nouvelle_tentative_autorisations: {
        Row: {
          apprenant_id: string
          autorise_par: string | null
          created_at: string
          exercice_id: number
          id: string
          module_id: number
          motif: string
          tentative_autorisee: number
          tentative_source: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          autorise_par?: string | null
          created_at?: string
          exercice_id: number
          id?: string
          module_id: number
          motif: string
          tentative_autorisee: number
          tentative_source: number
        }
        Update: {
          apprenant_id?: string
          autorise_par?: string | null
          created_at?: string
          exercice_id?: number
          id?: string
          module_id?: number
          motif?: string
          tentative_autorisee?: number
          tentative_source?: number
        }
        Relationships: []
      }
      bilan_passage_categories: {
        Row: {
          apprenant_id: string
          categorie: string
          created_at: string
          created_by: string | null
          exercice_id: number
          id: string
          module_id: number
          motif: string | null
          tentative: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          categorie: string
          created_at?: string
          created_by?: string | null
          exercice_id: number
          id?: string
          module_id: number
          motif?: string | null
          tentative?: number
        }
        Update: {
          apprenant_id?: string
          categorie?: string
          created_at?: string
          created_by?: string | null
          exercice_id?: number
          id?: string
          module_id?: number
          motif?: string | null
          tentative?: number
        }
        Relationships: []
      }
      bilan_passage_snapshots: {
        Row: {
          apprenant_id: string
          bareme: Json | null
          created_at: string
          empreinte: string
          empreinte_source: string
          exercice_id: number
          filiere: string
          id: string
          matiere: string
          module_id: number
          nb_questions: number
          operation_id: string | null
          passage_cle: string
          questions: NonNullable<Json>
          tentative: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          bareme?: Json | null
          created_at?: string
          empreinte: string
          empreinte_source: string
          exercice_id: number
          filiere: string
          id?: string
          matiere: string
          module_id: number
          nb_questions: number
          operation_id?: string | null
          passage_cle: string
          questions: NonNullable<Json>
          tentative: number
        }
        Update: {
          apprenant_id?: string
          bareme?: Json | null
          created_at?: string
          empreinte?: string
          empreinte_source?: string
          exercice_id?: number
          filiere?: string
          id?: string
          matiere?: string
          module_id?: number
          nb_questions?: number
          operation_id?: string | null
          passage_cle?: string
          questions?: NonNullable<Json>
          tentative?: number
        }
        Relationships: []
      }
      bilan_passages_figes: {
        Row: {
          apprenant_id: string | null
          cle_figee: NonNullable<Json>
          empreinte_passage: string
          exercice_id: string
          fige_at: string
          id: string
          module_id: number
          motif: string
          nb_questions: number
          nb_repondues: number
          passage_created_at: string | null
          passage_updated_at: string | null
          reponse_apprenant_id: string
          reponses: NonNullable<Json>
          score_bonnes: number
          statut_passage: string | null
          tentative: number | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          cle_figee: NonNullable<Json>
          empreinte_passage: string
          exercice_id: string
          fige_at?: string
          id?: string
          module_id: number
          motif: string
          nb_questions: number
          nb_repondues: number
          passage_created_at?: string | null
          passage_updated_at?: string | null
          reponse_apprenant_id: string
          reponses: NonNullable<Json>
          score_bonnes: number
          statut_passage?: string | null
          tentative?: number | null
        }
        Update: {
          apprenant_id?: string | null
          cle_figee?: NonNullable<Json>
          empreinte_passage?: string
          exercice_id?: string
          fige_at?: string
          id?: string
          module_id?: number
          motif?: string
          nb_questions?: number
          nb_repondues?: number
          passage_created_at?: string | null
          passage_updated_at?: string | null
          reponse_apprenant_id?: string
          reponses?: NonNullable<Json>
          score_bonnes?: number
          statut_passage?: string | null
          tentative?: number | null
        }
        Relationships: []
      }
      bilan_projection_reference: {
        Row: {
          enonce_normalise: string
          exercice_id: number
          module_cours: number
          question_id: number
        }
        ComputedFields: never
        Insert: {
          enonce_normalise: string
          exercice_id: number
          module_cours: number
          question_id: number
        }
        Update: {
          enonce_normalise?: string
          exercice_id?: number
          module_cours?: number
          question_id?: number
        }
        Relationships: []
      }
      bilan_projection_sources: {
        Row: {
          cree_le: string
          exercice_id: number
          historique_canon: string | null
          historique_module: number | null
          module_bilan: number
          module_cours: number
          motif: string
          sources: number[]
        }
        ComputedFields: never
        Insert: {
          cree_le?: string
          exercice_id: number
          historique_canon?: string | null
          historique_module?: number | null
          module_bilan: number
          module_cours: number
          motif: string
          sources: number[]
        }
        Update: {
          cree_le?: string
          exercice_id?: number
          historique_canon?: string | null
          historique_module?: number | null
          module_bilan?: number
          module_cours?: number
          motif?: string
          sources?: number[]
        }
        Relationships: []
      }
      bilan_question_identite_etats: {
        Row: {
          created_at: string
          empreinte_contenu: string | null
          etat: string
          id: number
          motif: string | null
          numero_affiche: string | null
          uid: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empreinte_contenu?: string | null
          etat: string
          id?: number
          motif?: string | null
          numero_affiche?: string | null
          uid: string
        }
        Update: {
          created_at?: string
          empreinte_contenu?: string | null
          etat?: string
          id?: number
          motif?: string | null
          numero_affiche?: string | null
          uid?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_question_identite_etats_uid_fkey"
            columns: ["uid"]
            isOneToOne: false
            referencedRelation: "bilan_question_identites"
            referencedColumns: ["uid"]
          },
        ]
      }
      bilan_question_identites: {
        Row: {
          created_at: string
          date_connue: string | null
          empreinte_contenu: string | null
          etat_initial: string
          exercice_id: number
          filiere: string
          litigieux: boolean
          matiere: string | null
          module_id: number
          motif: string | null
          numero_technique: string
          uid: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_connue?: string | null
          empreinte_contenu?: string | null
          etat_initial?: string
          exercice_id: number
          filiere: string
          litigieux?: boolean
          matiere?: string | null
          module_id: number
          motif?: string | null
          numero_technique: string
          uid?: string
        }
        Update: {
          created_at?: string
          date_connue?: string | null
          empreinte_contenu?: string | null
          etat_initial?: string
          exercice_id?: number
          filiere?: string
          litigieux?: boolean
          matiere?: string | null
          module_id?: number
          motif?: string | null
          numero_technique?: string
          uid?: string
        }
        Relationships: []
      }
      bilan_reponse_reclassements: {
        Row: {
          ancien_statut: string
          apprenant_id: string
          cle: string
          created_at: string
          exercice_id: number
          id: string
          module_id: number
          motif: string
          nouveau_statut: string
          operation_id: string
          preuve: NonNullable<Json>
          tentative: number
          uid: string
        }
        ComputedFields: never
        Insert: {
          ancien_statut: string
          apprenant_id: string
          cle: string
          created_at?: string
          exercice_id: number
          id?: string
          module_id: number
          motif: string
          nouveau_statut: string
          operation_id: string
          preuve?: NonNullable<Json>
          tentative: number
          uid: string
        }
        Update: {
          ancien_statut?: string
          apprenant_id?: string
          cle?: string
          created_at?: string
          exercice_id?: number
          id?: string
          module_id?: number
          motif?: string
          nouveau_statut?: string
          operation_id?: string
          preuve?: NonNullable<Json>
          tentative?: number
          uid?: string
        }
        Relationships: []
      }
      bilan_reponse_statuts: {
        Row: {
          apprenant_id: string
          cle: string
          created_at: string
          exercice_id: number
          id: string
          module_id: number
          reponse: Json | null
          statut: string
          tentative: number
          uid: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          cle: string
          created_at?: string
          exercice_id: number
          id?: string
          module_id: number
          reponse?: Json | null
          statut: string
          tentative?: number
          uid?: string | null
        }
        Update: {
          apprenant_id?: string
          cle?: string
          created_at?: string
          exercice_id?: number
          id?: string
          module_id?: number
          reponse?: Json | null
          statut?: string
          tentative?: number
          uid?: string | null
        }
        Relationships: []
      }
      bilan_snapshot_flags: {
        Row: {
          actif: boolean
          module_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          module_id: number
          updated_at?: string
        }
        Update: {
          actif?: boolean
          module_id?: number
          updated_at?: string
        }
        Relationships: []
      }
      bilan_sr_taxi_release_revisions: {
        Row: {
          activated_at: string
          exercise_id: number
          id: string
          mapping: NonNullable<Json>
          module_id: number
          operation: string
          previous_version_id: string
          source_fingerprint: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          exercise_id?: number
          id?: string
          mapping: NonNullable<Json>
          module_id?: number
          operation: string
          previous_version_id: string
          source_fingerprint: string
          version_id: string
        }
        Update: {
          activated_at?: string
          exercise_id?: number
          id?: string
          mapping?: NonNullable<Json>
          module_id?: number
          operation?: string
          previous_version_id?: string
          source_fingerprint?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_sr_taxi_release_revisions_previous_version_id_fkey"
            columns: ["previous_version_id"]
            isOneToOne: false
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bilan_sr_taxi_release_revisions_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: true
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_sr_taxi_releases: {
        Row: {
          activated_at: string
          exercise_id: number
          id: string
          mapping: NonNullable<Json>
          module_id: number
          operation: string
          previous_value: NonNullable<Json>
          source_fingerprint: string
          target_fingerprint: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          exercise_id?: number
          id?: string
          mapping: NonNullable<Json>
          module_id?: number
          operation: string
          previous_value: NonNullable<Json>
          source_fingerprint: string
          target_fingerprint: string
          version_id: string
        }
        Update: {
          activated_at?: string
          exercise_id?: number
          id?: string
          mapping?: NonNullable<Json>
          module_id?: number
          operation?: string
          previous_value?: NonNullable<Json>
          source_fingerprint?: string
          target_fingerprint?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bilan_sr_taxi_releases_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "bilan_future_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_sync_backups: {
        Row: {
          created_at: string
          id: string
          label: string
          module_data: NonNullable<Json>
          module_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          module_data: NonNullable<Json>
          module_id: number
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          module_data?: NonNullable<Json>
          module_id?: number
        }
        Relationships: []
      }
      bilan_sync_journal: {
        Row: {
          apres: Json | null
          auteur: string | null
          avant: Json | null
          cible_module_id: number | null
          created_at: string
          empreinte_apres: string | null
          empreinte_avant: string | null
          evenement: string
          id: string
          lien_id: string | null
          motif: string | null
          question_id: number | null
          sens: string | null
          source_module_id: number | null
        }
        ComputedFields: never
        Insert: {
          apres?: Json | null
          auteur?: string | null
          avant?: Json | null
          cible_module_id?: number | null
          created_at?: string
          empreinte_apres?: string | null
          empreinte_avant?: string | null
          evenement: string
          id?: string
          lien_id?: string | null
          motif?: string | null
          question_id?: number | null
          sens?: string | null
          source_module_id?: number | null
        }
        Update: {
          apres?: Json | null
          auteur?: string | null
          avant?: Json | null
          cible_module_id?: number | null
          created_at?: string
          empreinte_apres?: string | null
          empreinte_avant?: string | null
          evenement?: string
          id?: string
          lien_id?: string | null
          motif?: string | null
          question_id?: number | null
          sens?: string | null
          source_module_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bilan_sync_journal_lien_id_fkey"
            columns: ["lien_id"]
            isOneToOne: false
            referencedRelation: "bilan_sync_liens"
            referencedColumns: ["id"]
          },
        ]
      }
      bilan_sync_liens: {
        Row: {
          created_at: string
          created_by: string | null
          empreinte_taxi_ref: string | null
          empreinte_vtc_ref: string | null
          id: string
          matiere_key: string
          motif: string | null
          statut: string
          taxi_exercice_id: number
          taxi_module_id: number
          taxi_question_id: number
          updated_at: string
          vtc_exercice_id: number
          vtc_module_id: number
          vtc_question_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          empreinte_taxi_ref?: string | null
          empreinte_vtc_ref?: string | null
          id?: string
          matiere_key: string
          motif?: string | null
          statut?: string
          taxi_exercice_id: number
          taxi_module_id?: number
          taxi_question_id: number
          updated_at?: string
          vtc_exercice_id: number
          vtc_module_id?: number
          vtc_question_id: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          empreinte_taxi_ref?: string | null
          empreinte_vtc_ref?: string | null
          id?: string
          matiere_key?: string
          motif?: string | null
          statut?: string
          taxi_exercice_id?: number
          taxi_module_id?: number
          taxi_question_id?: number
          updated_at?: string
          vtc_exercice_id?: number
          vtc_module_id?: number
          vtc_question_id?: number
        }
        Relationships: []
      }
      bilan_sync_removed_questions: {
        Row: {
          created_at: string
          exercice_id: string
          exercice_titre: string | null
          id: string
          module_id: number
          question: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercice_id: string
          exercice_titre?: string | null
          id?: string
          module_id: number
          question: NonNullable<Json>
        }
        Update: {
          created_at?: string
          exercice_id?: string
          exercice_titre?: string | null
          id?: string
          module_id?: number
          question?: NonNullable<Json>
        }
        Relationships: []
      }
      bpf: {
        Row: {
          annee: number
          charges_prestations: number | null
          charges_salaires_formateurs: number | null
          charges_total: number | null
          created_at: string
          date_debut: string
          date_fin: string
          dirigeant_nom: string | null
          dirigeant_qualite: string | null
          formateurs_externes_heures: number | null
          formateurs_externes_nombre: number | null
          formateurs_internes_heures: number | null
          formateurs_internes_nombre: number | null
          id: string
          objectifs: Json | null
          organisme_adresse: string | null
          organisme_code_naf: string | null
          organisme_denomination: string | null
          organisme_email: string | null
          organisme_forme_juridique: string | null
          organisme_numero_declaration: string | null
          organisme_siret: string | null
          organisme_telephone: string | null
          produits_cpf: number | null
          produits_entreprises: number | null
          produits_france_travail: number | null
          produits_opco: number | null
          produits_particuliers: number | null
          produits_total: number | null
          signature_date: string | null
          signature_lieu: string | null
          specialites: Json | null
          stagiaires_demandeurs_emploi_heures: number | null
          stagiaires_demandeurs_emploi_nombre: number | null
          stagiaires_particuliers_heures: number | null
          stagiaires_particuliers_nombre: number | null
          stagiaires_salaries_heures: number | null
          stagiaires_salaries_nombre: number | null
          stagiaires_total_heures: number | null
          stagiaires_total_nombre: number | null
          statut: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annee: number
          charges_prestations?: number | null
          charges_salaires_formateurs?: number | null
          charges_total?: number | null
          created_at?: string
          date_debut: string
          date_fin: string
          dirigeant_nom?: string | null
          dirigeant_qualite?: string | null
          formateurs_externes_heures?: number | null
          formateurs_externes_nombre?: number | null
          formateurs_internes_heures?: number | null
          formateurs_internes_nombre?: number | null
          id?: string
          objectifs?: Json | null
          organisme_adresse?: string | null
          organisme_code_naf?: string | null
          organisme_denomination?: string | null
          organisme_email?: string | null
          organisme_forme_juridique?: string | null
          organisme_numero_declaration?: string | null
          organisme_siret?: string | null
          organisme_telephone?: string | null
          produits_cpf?: number | null
          produits_entreprises?: number | null
          produits_france_travail?: number | null
          produits_opco?: number | null
          produits_particuliers?: number | null
          produits_total?: number | null
          signature_date?: string | null
          signature_lieu?: string | null
          specialites?: Json | null
          stagiaires_demandeurs_emploi_heures?: number | null
          stagiaires_demandeurs_emploi_nombre?: number | null
          stagiaires_particuliers_heures?: number | null
          stagiaires_particuliers_nombre?: number | null
          stagiaires_salaries_heures?: number | null
          stagiaires_salaries_nombre?: number | null
          stagiaires_total_heures?: number | null
          stagiaires_total_nombre?: number | null
          statut?: string | null
          updated_at?: string
        }
        Update: {
          annee?: number
          charges_prestations?: number | null
          charges_salaires_formateurs?: number | null
          charges_total?: number | null
          created_at?: string
          date_debut?: string
          date_fin?: string
          dirigeant_nom?: string | null
          dirigeant_qualite?: string | null
          formateurs_externes_heures?: number | null
          formateurs_externes_nombre?: number | null
          formateurs_internes_heures?: number | null
          formateurs_internes_nombre?: number | null
          id?: string
          objectifs?: Json | null
          organisme_adresse?: string | null
          organisme_code_naf?: string | null
          organisme_denomination?: string | null
          organisme_email?: string | null
          organisme_forme_juridique?: string | null
          organisme_numero_declaration?: string | null
          organisme_siret?: string | null
          organisme_telephone?: string | null
          produits_cpf?: number | null
          produits_entreprises?: number | null
          produits_france_travail?: number | null
          produits_opco?: number | null
          produits_particuliers?: number | null
          produits_total?: number | null
          signature_date?: string | null
          signature_lieu?: string | null
          specialites?: Json | null
          stagiaires_demandeurs_emploi_heures?: number | null
          stagiaires_demandeurs_emploi_nombre?: number | null
          stagiaires_particuliers_heures?: number | null
          stagiaires_particuliers_nombre?: number | null
          stagiaires_salaries_heures?: number | null
          stagiaires_salaries_nombre?: number | null
          stagiaires_total_heures?: number | null
          stagiaires_total_nombre?: number | null
          statut?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      canonical_exam_attempts: {
        Row: {
          apprenant_ref: string
          attempt_id: string
          is_pilot: boolean
          quiz_id: string
          snapshot: NonNullable<Json>
          snapshot_versions: NonNullable<Json>
          started_at: string
          tentative: number
        }
        ComputedFields: never
        Insert: {
          apprenant_ref: string
          attempt_id?: string
          is_pilot?: boolean
          quiz_id: string
          snapshot: NonNullable<Json>
          snapshot_versions?: NonNullable<Json>
          started_at?: string
          tentative?: number
        }
        Update: {
          apprenant_ref?: string
          attempt_id?: string
          is_pilot?: boolean
          quiz_id?: string
          snapshot?: NonNullable<Json>
          snapshot_versions?: NonNullable<Json>
          started_at?: string
          tentative?: number
        }
        Relationships: []
      }
      canonical_pilot_flags: {
        Row: {
          created_at: string
          enabled: boolean
          note: string | null
          scope_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          note?: string | null
          scope_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          note?: string | null
          scope_id?: string
        }
        Relationships: []
      }
      canonical_question_usages: {
        Row: {
          created_at: string
          exercise_id: number | null
          id: string
          module_id: number | null
          position: number
          question_id: string
          quiz_id: string
          usage_kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id?: number | null
          id?: string
          module_id?: number | null
          position?: number
          question_id: string
          quiz_id: string
          usage_kind: string
        }
        Update: {
          created_at?: string
          exercise_id?: number | null
          id?: string
          module_id?: number | null
          position?: number
          question_id?: string
          quiz_id?: string
          usage_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "canonical_question_usages_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "canonical_questions"
            referencedColumns: ["question_id"]
          },
        ]
      }
      canonical_question_write_log: {
        Row: {
          accepted: boolean
          created_at: string
          expected_version: number | null
          id: string
          origin: string | null
          payload: Json | null
          question_id: string
          reason: string | null
          resulting_version: number | null
          server_version_before: number | null
        }
        ComputedFields: never
        Insert: {
          accepted: boolean
          created_at?: string
          expected_version?: number | null
          id?: string
          origin?: string | null
          payload?: Json | null
          question_id: string
          reason?: string | null
          resulting_version?: number | null
          server_version_before?: number | null
        }
        Update: {
          accepted?: boolean
          created_at?: string
          expected_version?: number | null
          id?: string
          origin?: string | null
          payload?: Json | null
          question_id?: string
          reason?: string | null
          resulting_version?: number | null
          server_version_before?: number | null
        }
        Relationships: []
      }
      canonical_questions: {
        Row: {
          bareme: number
          bonnes_reponses: NonNullable<Json>
          choix: NonNullable<Json>
          coefficient: number
          created_at: string
          enonce: string
          explication: string | null
          explications_choix: NonNullable<Json>
          identity_key: string
          is_pilot: boolean
          medias: NonNullable<Json>
          mots_cles: NonNullable<Json>
          proprietes: NonNullable<Json>
          question_id: string
          reponse_qrc: string | null
          type: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          bareme?: number
          bonnes_reponses?: NonNullable<Json>
          choix?: NonNullable<Json>
          coefficient?: number
          created_at?: string
          enonce?: string
          explication?: string | null
          explications_choix?: NonNullable<Json>
          identity_key: string
          is_pilot?: boolean
          medias?: NonNullable<Json>
          mots_cles?: NonNullable<Json>
          proprietes?: NonNullable<Json>
          question_id?: string
          reponse_qrc?: string | null
          type?: string
          updated_at?: string
          version?: number
        }
        Update: {
          bareme?: number
          bonnes_reponses?: NonNullable<Json>
          choix?: NonNullable<Json>
          coefficient?: number
          created_at?: string
          enonce?: string
          explication?: string | null
          explications_choix?: NonNullable<Json>
          identity_key?: string
          is_pilot?: boolean
          medias?: NonNullable<Json>
          mots_cles?: NonNullable<Json>
          proprietes?: NonNullable<Json>
          question_id?: string
          reponse_qrc?: string | null
          type?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      changements_email_apprenant: {
        Row: {
          acteur: string | null
          ancienne_connexion: string | null
          ancienne_fiche: string | null
          apprenant_id: string
          auth_user_id: string | null
          cree_le: string
          erreur: string | null
          id: string
          notif_ancienne: string | null
          notif_nouvelle: string | null
          nouvelle: string
          origine: string
          statut: string
          termine_le: string | null
        }
        ComputedFields: never
        Insert: {
          acteur?: string | null
          ancienne_connexion?: string | null
          ancienne_fiche?: string | null
          apprenant_id: string
          auth_user_id?: string | null
          cree_le?: string
          erreur?: string | null
          id?: string
          notif_ancienne?: string | null
          notif_nouvelle?: string | null
          nouvelle: string
          origine: string
          statut?: string
          termine_le?: string | null
        }
        Update: {
          acteur?: string | null
          ancienne_connexion?: string | null
          ancienne_fiche?: string | null
          apprenant_id?: string
          auth_user_id?: string | null
          cree_le?: string
          erreur?: string | null
          id?: string
          notif_ancienne?: string | null
          notif_nouvelle?: string | null
          nouvelle?: string
          origine?: string
          statut?: string
          termine_le?: string | null
        }
        Relationships: []
      }
      cma_planning_attente: {
        Row: {
          candidats_ids: string[]
          created_at: string
          created_by: string | null
          date_examen: string
          filiere: string
          heure: string
          id: string
          jury: string
          nom_normalise: string
          nom_pdf: string
          numero: number
          prenom_pdf: string
          raison: string | null
          source_fichier: string
          statut_rapprochement: string
        }
        ComputedFields: never
        Insert: {
          candidats_ids?: string[]
          created_at?: string
          created_by?: string | null
          date_examen: string
          filiere: string
          heure: string
          id?: string
          jury?: string
          nom_normalise: string
          nom_pdf: string
          numero?: number
          prenom_pdf: string
          raison?: string | null
          source_fichier?: string
          statut_rapprochement: string
        }
        Update: {
          candidats_ids?: string[]
          created_at?: string
          created_by?: string | null
          date_examen?: string
          filiere?: string
          heure?: string
          id?: string
          jury?: string
          nom_normalise?: string
          nom_pdf?: string
          numero?: number
          prenom_pdf?: string
          raison?: string | null
          source_fichier?: string
          statut_rapprochement?: string
        }
        Relationships: []
      }
      cma_planning_attente_rattachements: {
        Row: {
          apprenant_id: string
          attente_id: string
          created_at: string
          created_by: string | null
          id: string
          ligne_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attente_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          ligne_id: string
        }
        Update: {
          apprenant_id?: string
          attente_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          ligne_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cma_planning_attente_rattachements_attente_id_fkey"
            columns: ["attente_id"]
            isOneToOne: true
            referencedRelation: "cma_planning_attente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cma_planning_attente_rattachements_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "cma_planning_effectif"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cma_planning_attente_rattachements_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "cma_planning_lignes"
            referencedColumns: ["id"]
          },
        ]
      }
      cma_planning_lignes: {
        Row: {
          apprenant_id: string
          created_at: string
          created_by: string | null
          date_examen: string
          filiere: string
          heure: string
          id: string
          jury: string | null
          nom_pdf: string
          numero: number | null
          prenom_pdf: string
          raison_rapprochement: string | null
          source_fichier: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          created_by?: string | null
          date_examen: string
          filiere: string
          heure: string
          id?: string
          jury?: string | null
          nom_pdf: string
          numero?: number | null
          prenom_pdf: string
          raison_rapprochement?: string | null
          source_fichier?: string | null
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          created_by?: string | null
          date_examen?: string
          filiere?: string
          heure?: string
          id?: string
          jury?: string | null
          nom_pdf?: string
          numero?: number | null
          prenom_pdf?: string
          raison_rapprochement?: string | null
          source_fichier?: string | null
        }
        Relationships: []
      }
      cma_planning_rendez_vous: {
        Row: {
          created_at: string
          created_by: string | null
          heure_rendez_vous: string
          id: string
          lieu: string | null
          ligne_id: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          heure_rendez_vous: string
          id?: string
          lieu?: string | null
          ligne_id: string
          revision?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          heure_rendez_vous?: string
          id?: string
          lieu?: string | null
          ligne_id?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "cma_planning_rendez_vous_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "cma_planning_effectif"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cma_planning_rendez_vous_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "cma_planning_lignes"
            referencedColumns: ["id"]
          },
        ]
      }
      cma_rattachement_corrections: {
        Row: {
          ancien_apprenant_id: string
          apprenant_id: string
          created_at: string
          created_by: string
          id: string
          ligne_id: string
          operation_id: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          ancien_apprenant_id: string
          apprenant_id: string
          created_at?: string
          created_by?: string
          id?: string
          ligne_id: string
          operation_id: string
          revision: number
        }
        Update: {
          ancien_apprenant_id?: string
          apprenant_id?: string
          created_at?: string
          created_by?: string
          id?: string
          ligne_id?: string
          operation_id?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "cma_rattachement_corrections_ancien_apprenant_id_fkey"
            columns: ["ancien_apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cma_rattachement_corrections_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cma_rattachement_corrections_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "cma_planning_effectif"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cma_rattachement_corrections_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "cma_planning_lignes"
            referencedColumns: ["id"]
          },
        ]
      }
      compta_classements: {
        Row: {
          annulation_motif: string | null
          annule_le: string | null
          annule_par: string | null
          categorie: string | null
          categorie_avant: string | null
          categorie_synchronisee: boolean
          cree_le: string
          cree_par: string
          date_rattachement: string | null
          id: string
          justificatif_id: string | null
          lignes: NonNullable<Json>
          note: string | null
          operation_id: string
          regle_id: string | null
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          annulation_motif?: string | null
          annule_le?: string | null
          annule_par?: string | null
          categorie?: string | null
          categorie_avant?: string | null
          categorie_synchronisee?: boolean
          cree_le?: string
          cree_par: string
          date_rattachement?: string | null
          id?: string
          justificatif_id?: string | null
          lignes: NonNullable<Json>
          note?: string | null
          operation_id: string
          regle_id?: string | null
          transaction_id: string
        }
        Update: {
          annulation_motif?: string | null
          annule_le?: string | null
          annule_par?: string | null
          categorie?: string | null
          categorie_avant?: string | null
          categorie_synchronisee?: boolean
          cree_le?: string
          cree_par?: string
          date_rattachement?: string | null
          id?: string
          justificatif_id?: string | null
          lignes?: NonNullable<Json>
          note?: string | null
          operation_id?: string
          regle_id?: string | null
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "compta_classements_regle_id_fkey"
            columns: ["regle_id"]
            isOneToOne: false
            referencedRelation: "compta_regles"
            referencedColumns: ["id"]
          },
        ]
      }
      compta_ecritures_manuelles: {
        Row: {
          annule_le: string | null
          annule_par: string | null
          compte: string
          credit: number
          cree_le: string
          cree_par: string
          date_ecriture: string
          debit: number
          id: string
          libelle: string
          operation_id: string
          piece_id: string
          piece_justificative: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          annule_le?: string | null
          annule_par?: string | null
          compte: string
          credit?: number
          cree_le?: string
          cree_par: string
          date_ecriture: string
          debit?: number
          id?: string
          libelle: string
          operation_id: string
          piece_id: string
          piece_justificative?: string | null
          type: string
        }
        Update: {
          annule_le?: string | null
          annule_par?: string | null
          compte?: string
          credit?: number
          cree_le?: string
          cree_par?: string
          date_ecriture?: string
          debit?: number
          id?: string
          libelle?: string
          operation_id?: string
          piece_id?: string
          piece_justificative?: string | null
          type?: string
        }
        Relationships: []
      }
      compta_exercices: {
        Row: {
          cree_le: string
          cree_par: string
          debut: string
          fin: string
          id: string
        }
        ComputedFields: never
        Insert: {
          cree_le?: string
          cree_par: string
          debut: string
          fin: string
          id?: string
        }
        Update: {
          cree_le?: string
          cree_par?: string
          debut?: string
          fin?: string
          id?: string
        }
        Relationships: []
      }
      compta_regles: {
        Row: {
          annule_le: string | null
          annule_par: string | null
          compte: string
          cree_le: string
          cree_par: string
          id: string
          libelle_cle: string
          note: string | null
          sens: number
        }
        ComputedFields: never
        Insert: {
          annule_le?: string | null
          annule_par?: string | null
          compte: string
          cree_le?: string
          cree_par: string
          id?: string
          libelle_cle: string
          note?: string | null
          sens: number
        }
        Update: {
          annule_le?: string | null
          annule_par?: string | null
          compte?: string
          cree_le?: string
          cree_par?: string
          id?: string
          libelle_cle?: string
          note?: string | null
          sens?: number
        }
        Relationships: []
      }
      comptes_test_techniques: {
        Row: {
          apprenant_id: string
          created_at: string
          libelle: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          libelle: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          libelle?: string
        }
        Relationships: []
      }
      contacts: {
        Row: {
          created_at: string
          email: string | null
          entreprise: string | null
          fonction: string | null
          id: string
          nom: string
          notes: string | null
          prenom: string
          statut: string | null
          telephone: string | null
          updated_at: string
          valeur_estimee: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          entreprise?: string | null
          fonction?: string | null
          id?: string
          nom: string
          notes?: string | null
          prenom: string
          statut?: string | null
          telephone?: string | null
          updated_at?: string
          valeur_estimee?: number | null
        }
        Update: {
          created_at?: string
          email?: string | null
          entreprise?: string | null
          fonction?: string | null
          id?: string
          nom?: string
          notes?: string | null
          prenom?: string
          statut?: string | null
          telephone?: string | null
          updated_at?: string
          valeur_estimee?: number | null
        }
        Relationships: []
      }
      contenu_module_fige: {
        Row: {
          created_at: string
          deleted_cours: Json | null
          deleted_exercices: Json | null
          empreinte: string
          module_data: Json | null
          module_id: number
          source_updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_cours?: Json | null
          deleted_exercices?: Json | null
          empreinte: string
          module_data?: Json | null
          module_id: number
          source_updated_at?: string | null
        }
        Update: {
          created_at?: string
          deleted_cours?: Json | null
          deleted_exercices?: Json | null
          empreinte?: string
          module_data?: Json | null
          module_id?: number
          source_updated_at?: string | null
        }
        Relationships: []
      }
      contrats_fournisseurs: {
        Row: {
          created_at: string
          destinataire_email: string | null
          destinataire_nom: string | null
          fournisseur_id: string
          id: string
          lieu_signature: string | null
          metadata: Json | null
          representant_nom: string | null
          sent_at: string | null
          sent_pdf_url: string | null
          signature_data_url: string | null
          signed_at: string | null
          signed_pdf_path: string | null
          signed_pdf_url: string | null
          status: string
          titre: string
          token: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destinataire_email?: string | null
          destinataire_nom?: string | null
          fournisseur_id: string
          id?: string
          lieu_signature?: string | null
          metadata?: Json | null
          representant_nom?: string | null
          sent_at?: string | null
          sent_pdf_url?: string | null
          signature_data_url?: string | null
          signed_at?: string | null
          signed_pdf_path?: string | null
          signed_pdf_url?: string | null
          status?: string
          titre: string
          token?: string
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          destinataire_email?: string | null
          destinataire_nom?: string | null
          fournisseur_id?: string
          id?: string
          lieu_signature?: string | null
          metadata?: Json | null
          representant_nom?: string | null
          sent_at?: string | null
          sent_pdf_url?: string | null
          signature_data_url?: string | null
          signed_at?: string | null
          signed_pdf_path?: string | null
          signed_pdf_url?: string | null
          status?: string
          titre?: string
          token?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contrats_fournisseurs_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      controle_qrc_copies: {
        Row: {
          apprenant_id: string
          created_at: string
          empreinte: string
          exercice_id: string
          id: string
          note_points: number | null
          note_total: number | null
          qcm_bons: number
          qcm_total: number
          qrc_total: number
          source_reponse_id: string | null
          statut: string
          termine_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          empreinte: string
          exercice_id: string
          id?: string
          note_points?: number | null
          note_total?: number | null
          qcm_bons?: number
          qcm_total?: number
          qrc_total?: number
          source_reponse_id?: string | null
          statut?: string
          termine_at?: string | null
          user_id: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          empreinte?: string
          exercice_id?: string
          id?: string
          note_points?: number | null
          note_total?: number | null
          qcm_bons?: number
          qcm_total?: number
          qrc_total?: number
          source_reponse_id?: string | null
          statut?: string
          termine_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      controle_qrc_items: {
        Row: {
          commentaire: string | null
          copie_id: string
          corrige: string
          enonce: string
          essais: number
          est_correct: boolean | null
          http_status: number | null
          id: string
          lease_until: string | null
          maj_at: string
          motif: string | null
          mots_cles: NonNullable<Json>
          next_at: string
          note_ia: number | null
          points: number | null
          question_id: string
          reponse: string
          run_id: string | null
          statut: string
          token: string | null
        }
        ComputedFields: never
        Insert: {
          commentaire?: string | null
          copie_id: string
          corrige: string
          enonce: string
          essais?: number
          est_correct?: boolean | null
          http_status?: number | null
          id?: string
          lease_until?: string | null
          maj_at?: string
          motif?: string | null
          mots_cles?: NonNullable<Json>
          next_at?: string
          note_ia?: number | null
          points?: number | null
          question_id: string
          reponse: string
          run_id?: string | null
          statut?: string
          token?: string | null
        }
        Update: {
          commentaire?: string | null
          copie_id?: string
          corrige?: string
          enonce?: string
          essais?: number
          est_correct?: boolean | null
          http_status?: number | null
          id?: string
          lease_until?: string | null
          maj_at?: string
          motif?: string | null
          mots_cles?: NonNullable<Json>
          next_at?: string
          note_ia?: number | null
          points?: number | null
          question_id?: string
          reponse?: string
          run_id?: string | null
          statut?: string
          token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "controle_qrc_items_copie_id_fkey"
            columns: ["copie_id"]
            isOneToOne: false
            referencedRelation: "controle_qrc_copies"
            referencedColumns: ["id"]
          },
        ]
      }
      core_bridge_comptes_test: {
        Row: {
          apprenant_id: string
          created_at: string
          created_email: string | null
          libelle: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          created_email?: string | null
          libelle?: string | null
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          created_email?: string | null
          libelle?: string | null
        }
        Relationships: []
      }
      core_bridge_flags: {
        Row: {
          actif: boolean
          cle: string
          motif: string | null
          updated_at: string
          updated_email: string | null
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          cle: string
          motif?: string | null
          updated_at?: string
          updated_email?: string | null
        }
        Update: {
          actif?: boolean
          cle?: string
          motif?: string | null
          updated_at?: string
          updated_email?: string | null
        }
        Relationships: []
      }
      core_exam_resets: {
        Row: {
          apprenant_id: string
          archived_attempt_ids: NonNullable<Json>
          archived_core_result_ids: NonNullable<Json>
          archived_legacy_result_ids: NonNullable<Json>
          created_at: string
          created_by: string | null
          created_email: string | null
          cutoff_at: string
          exam_id: string
          motif: string
          operation_id: string
          reset_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          archived_attempt_ids?: NonNullable<Json>
          archived_core_result_ids?: NonNullable<Json>
          archived_legacy_result_ids?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          created_email?: string | null
          cutoff_at?: string
          exam_id: string
          motif: string
          operation_id: string
          reset_id?: string
        }
        Update: {
          apprenant_id?: string
          archived_attempt_ids?: NonNullable<Json>
          archived_core_result_ids?: NonNullable<Json>
          archived_legacy_result_ids?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          created_email?: string | null
          cutoff_at?: string
          exam_id?: string
          motif?: string
          operation_id?: string
          reset_id?: string
        }
        Relationships: []
      }
      core_exam_results: {
        Row: {
          apprenant_id: string
          attempt_id: string
          published_at: string | null
          qrc_restantes: number
          result_id: string
          result_revision: number
          score: number | null
          status: string
          total: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          published_at?: string | null
          qrc_restantes?: number
          result_id?: string
          result_revision?: number
          score?: number | null
          status?: string
          total?: number | null
          updated_at?: string
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          published_at?: string | null
          qrc_restantes?: number
          result_id?: string
          result_revision?: number
          score?: number | null
          status?: string
          total?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "core_exam_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "exam_attempts_v2"
            referencedColumns: ["attempt_id"]
          },
        ]
      }
      core_operations: {
        Row: {
          apprenant_id: string | null
          attempt_id: string | null
          auteur: string | null
          cible: NonNullable<Json>
          created_at: string
          operation_id: string
          operation_type: string
          resultat: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          attempt_id?: string | null
          auteur?: string | null
          cible?: NonNullable<Json>
          created_at?: string
          operation_id: string
          operation_type: string
          resultat?: NonNullable<Json>
        }
        Update: {
          apprenant_id?: string | null
          attempt_id?: string | null
          auteur?: string | null
          cible?: NonNullable<Json>
          created_at?: string
          operation_id?: string
          operation_type?: string
          resultat?: NonNullable<Json>
        }
        Relationships: []
      }
      core_tentatives_neutralisees: {
        Row: {
          apprenant_id: string
          attempt_id: string
          exam_id: string
          motif: string
          neutralise_at: string
          neutralise_par: string | null
          resultat_avant: Json | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          exam_id: string
          motif: string
          neutralise_at?: string
          neutralise_par?: string | null
          resultat_avant?: Json | null
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          exam_id?: string
          motif?: string
          neutralise_at?: string
          neutralise_par?: string | null
          resultat_avant?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "core_tentatives_neutralisees_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "exam_attempts_v2"
            referencedColumns: ["attempt_id"]
          },
        ]
      }
      cpf_dossiers_eleves: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          nom: string
          numero_dossier: string
          prenom: string
          source_fichier: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          nom: string
          numero_dossier: string
          prenom?: string
          source_fichier: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          nom?: string
          numero_dossier?: string
          prenom?: string
          source_fichier?: string
        }
        Relationships: []
      }
      cpf_exports: {
        Row: {
          created_at: string
          created_by: string
          csv_original: string
          empreinte: string | null
          id: string
          nom_fichier: string
          periode_debut: string
          periode_fin: string
          siret: string
          societe: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          csv_original: string
          empreinte?: never
          id?: string
          nom_fichier: string
          periode_debut: string
          periode_fin: string
          siret: string
          societe: string
        }
        Update: {
          created_at?: string
          created_by?: string
          csv_original?: string
          empreinte?: never
          id?: string
          nom_fichier?: string
          periode_debut?: string
          periode_fin?: string
          siret?: string
          societe?: string
        }
        Relationships: []
      }
      creneaux_rdv: {
        Row: {
          apprenant_id: string | null
          created_at: string
          id: string
          nom: string
          slot: string
          telephone: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          created_at?: string
          id?: string
          nom: string
          slot: string
          telephone: string
        }
        Update: {
          apprenant_id?: string | null
          created_at?: string
          id?: string
          nom?: string
          slot?: string
          telephone?: string
        }
        Relationships: [
          {
            foreignKeyName: "creneaux_rdv_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: true
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_acces_extensions: {
        Row: {
          apprenant_id: string
          auteur: string
          created_at: string
          debut: string
          fin: string
          fin_precedente: string | null
          id: string
          operation_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur: string
          created_at?: string
          debut: string
          fin: string
          fin_precedente?: string | null
          id?: string
          operation_id: string
        }
        Update: {
          apprenant_id?: string
          auteur?: string
          created_at?: string
          debut?: string
          fin?: string
          fin_precedente?: string | null
          id?: string
          operation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_acces_extensions_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_prolongation_emails: {
        Row: {
          apprenant_id: string
          auteur: string | null
          created_at: string
          destinataire: string | null
          email_id: string | null
          erreur: string | null
          extension_id: string
          id: string
          statut: string
          termine_at: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur?: string | null
          created_at?: string
          destinataire?: string | null
          email_id?: string | null
          erreur?: string | null
          extension_id: string
          id?: string
          statut?: string
          termine_at?: string | null
        }
        Update: {
          apprenant_id?: string
          auteur?: string | null
          created_at?: string
          destinataire?: string | null
          email_id?: string | null
          erreur?: string | null
          extension_id?: string
          id?: string
          statut?: string
          termine_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_prolongation_emails_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "crm_acces_extensions"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_reinscription_choix: {
        Row: {
          apprenant_id: string
          auteur: string
          choix: string
          created_at: string
          date_examen: string
          id: string
          operation_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur: string
          choix: string
          created_at?: string
          date_examen: string
          id?: string
          operation_id: string
        }
        Update: {
          apprenant_id?: string
          auteur?: string
          choix?: string
          created_at?: string
          date_examen?: string
          id?: string
          operation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_reinscription_choix_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      demandes_coordonnees: {
        Row: {
          apprenant_id: string
          champs: string[]
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          repondu_at: string | null
          reponse: Json | null
          session_id: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          champs?: string[]
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          repondu_at?: string | null
          reponse?: Json | null
          session_id?: string | null
          token: string
        }
        Update: {
          apprenant_id?: string
          champs?: string[]
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          repondu_at?: string | null
          reponse?: Json | null
          session_id?: string | null
          token?: string
        }
        Relationships: []
      }
      demandes_inscription_urgentes: {
        Row: {
          apprenant_id: string
          apprenant_nom: string | null
          apprenant_prenom: string | null
          created_at: string
          date_examen: string
          date_limite: string
          email_destinataire: string
          email_envoye_at: string | null
          email_erreur: string | null
          email_statut: string
          examen_libelle: string
          formation: string | null
          id: string
          jours_restants: number | null
          statut: string
          statut_inscription: string | null
          traitee_at: string | null
          traitee_par: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          apprenant_nom?: string | null
          apprenant_prenom?: string | null
          created_at?: string
          date_examen: string
          date_limite: string
          email_destinataire?: string
          email_envoye_at?: string | null
          email_erreur?: string | null
          email_statut?: string
          examen_libelle: string
          formation?: string | null
          id?: string
          jours_restants?: number | null
          statut?: string
          statut_inscription?: string | null
          traitee_at?: string | null
          traitee_par?: string | null
        }
        Update: {
          apprenant_id?: string
          apprenant_nom?: string | null
          apprenant_prenom?: string | null
          created_at?: string
          date_examen?: string
          date_limite?: string
          email_destinataire?: string
          email_envoye_at?: string | null
          email_erreur?: string | null
          email_statut?: string
          examen_libelle?: string
          formation?: string | null
          id?: string
          jours_restants?: number | null
          statut?: string
          statut_inscription?: string | null
          traitee_at?: string | null
          traitee_par?: string | null
        }
        Relationships: []
      }
      devis_envoi_destinataires: {
        Row: {
          apprenant_id: string | null
          created_at: string
          devis_envoi_id: string
          email: string
          envoye_le: string | null
          erreur: string | null
          id: string
          reference: string | null
          role: string
          statut: string
          tentatives: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          created_at?: string
          devis_envoi_id: string
          email: string
          envoye_le?: string | null
          erreur?: string | null
          id?: string
          reference?: string | null
          role: string
          statut?: string
          tentatives?: number
          updated_at?: string
        }
        Update: {
          apprenant_id?: string | null
          created_at?: string
          devis_envoi_id?: string
          email?: string
          envoye_le?: string | null
          erreur?: string | null
          id?: string
          reference?: string | null
          role?: string
          statut?: string
          tentatives?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "devis_envoi_destinataires_devis_envoi_id_fkey"
            columns: ["devis_envoi_id"]
            isOneToOne: false
            referencedRelation: "devis_envois"
            referencedColumns: ["id"]
          },
        ]
      }
      devis_envois: {
        Row: {
          apprenant_id: string | null
          client_adresse: string | null
          client_code_postal: string | null
          client_email: string | null
          client_nom: string | null
          client_telephone: string | null
          client_ville: string | null
          consentements: Json | null
          contrat_conditions: Json | null
          created_at: string
          date_devis: string | null
          date_validite: string | null
          dates_formation: string | null
          devis_signe_url: string | null
          fichier_url: string
          formation: string | null
          id: string
          modele: string
          montant: string | null
          organisation_id: string | null
          retractation: Json | null
          signed_at: string | null
          statut: string
          token: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          client_adresse?: string | null
          client_code_postal?: string | null
          client_email?: string | null
          client_nom?: string | null
          client_telephone?: string | null
          client_ville?: string | null
          consentements?: Json | null
          contrat_conditions?: Json | null
          created_at?: string
          date_devis?: string | null
          date_validite?: string | null
          dates_formation?: string | null
          devis_signe_url?: string | null
          fichier_url: string
          formation?: string | null
          id?: string
          modele: string
          montant?: string | null
          organisation_id?: string | null
          retractation?: Json | null
          signed_at?: string | null
          statut?: string
          token?: string
        }
        Update: {
          apprenant_id?: string | null
          client_adresse?: string | null
          client_code_postal?: string | null
          client_email?: string | null
          client_nom?: string | null
          client_telephone?: string | null
          client_ville?: string | null
          consentements?: Json | null
          contrat_conditions?: Json | null
          created_at?: string
          date_devis?: string | null
          date_validite?: string | null
          dates_formation?: string | null
          devis_signe_url?: string | null
          fichier_url?: string
          formation?: string | null
          id?: string
          modele?: string
          montant?: string | null
          organisation_id?: string | null
          retractation?: Json | null
          signed_at?: string | null
          statut?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "devis_envois_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devis_envois_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organismes"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          apprenant_id: string | null
          created_at: string
          formation_id: string | null
          id: string
          nom: string
          session_id: string | null
          taille: number | null
          type: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          created_at?: string
          formation_id?: string | null
          id?: string
          nom: string
          session_id?: string | null
          taille?: number | null
          type: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          apprenant_id?: string | null
          created_at?: string
          formation_id?: string | null
          id?: string
          nom?: string
          session_id?: string | null
          taille?: number | null
          type?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      documents_a_signer: {
        Row: {
          apprenant_id: string | null
          champs: NonNullable<Json>
          choix: string | null
          cle_envoi: string | null
          created_at: string
          created_by: string | null
          destinataire_email: string | null
          destinataire_nom: string | null
          envoi_erreur: string | null
          envoi_etat: string | null
          envoi_tente_le: string | null
          envoye_le: string | null
          file_path: string
          id: string
          identite_figee: Json | null
          mail_html_fige: string | null
          mail_objet_fige: string | null
          modele_code: string | null
          modele_version: string | null
          nom: string
          reinscription_examen: string | null
          reponses: NonNullable<Json>
          sent_at: string | null
          signe_le_paris: string | null
          signed_at: string | null
          statut: string
          texte_empreinte: string | null
          texte_fige: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          champs?: NonNullable<Json>
          choix?: string | null
          cle_envoi?: string | null
          created_at?: string
          created_by?: string | null
          destinataire_email?: string | null
          destinataire_nom?: string | null
          envoi_erreur?: string | null
          envoi_etat?: string | null
          envoi_tente_le?: string | null
          envoye_le?: string | null
          file_path: string
          id?: string
          identite_figee?: Json | null
          mail_html_fige?: string | null
          mail_objet_fige?: string | null
          modele_code?: string | null
          modele_version?: string | null
          nom: string
          reinscription_examen?: string | null
          reponses?: NonNullable<Json>
          sent_at?: string | null
          signe_le_paris?: string | null
          signed_at?: string | null
          statut?: string
          texte_empreinte?: string | null
          texte_fige?: string | null
          token?: string
          updated_at?: string
        }
        Update: {
          apprenant_id?: string | null
          champs?: NonNullable<Json>
          choix?: string | null
          cle_envoi?: string | null
          created_at?: string
          created_by?: string | null
          destinataire_email?: string | null
          destinataire_nom?: string | null
          envoi_erreur?: string | null
          envoi_etat?: string | null
          envoi_tente_le?: string | null
          envoye_le?: string | null
          file_path?: string
          id?: string
          identite_figee?: Json | null
          mail_html_fige?: string | null
          mail_objet_fige?: string | null
          modele_code?: string | null
          modele_version?: string | null
          nom?: string
          reinscription_examen?: string | null
          reponses?: NonNullable<Json>
          sent_at?: string | null
          signe_le_paris?: string | null
          signed_at?: string | null
          statut?: string
          texte_empreinte?: string | null
          texte_fige?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      documents_a_signer_revisions: {
        Row: {
          apprenant_id: string | null
          choix: string
          created_at: string
          document_id: string
          id: string
          reinscription_examen: string | null
          signature: string
          signe_le: string
          signe_le_paris: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          choix: string
          created_at?: string
          document_id: string
          id?: string
          reinscription_examen?: string | null
          signature: string
          signe_le?: string
          signe_le_paris?: string | null
          user_agent?: string | null
        }
        Update: {
          apprenant_id?: string | null
          choix?: string
          created_at?: string
          document_id?: string
          id?: string
          reinscription_examen?: string | null
          signature?: string
          signe_le?: string
          signe_le_paris?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_a_signer_revisions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents_a_signer"
            referencedColumns: ["id"]
          },
        ]
      }
      documents_completes_brouillons_refuses: {
        Row: {
          apprenant_id: string | null
          auth_uid: string | null
          created_at: string
          document_id: string
          donnees_refusees: Json | null
          id: string
          role_auteur: string | null
          type_document: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          auth_uid?: string | null
          created_at?: string
          document_id: string
          donnees_refusees?: Json | null
          id?: string
          role_auteur?: string | null
          type_document?: string | null
        }
        Update: {
          apprenant_id?: string | null
          auth_uid?: string | null
          created_at?: string
          document_id?: string
          donnees_refusees?: Json | null
          id?: string
          role_auteur?: string | null
          type_document?: string | null
        }
        Relationships: []
      }
      documents_inscription: {
        Row: {
          analyse_ia_date: string | null
          analyse_ia_details: Json | null
          apprenant_id: string
          created_at: string
          description: string | null
          id: string
          motif_refus: string | null
          nom_fichier: string
          statut: string
          titre: string
          type_document: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          analyse_ia_date?: string | null
          analyse_ia_details?: Json | null
          apprenant_id: string
          created_at?: string
          description?: string | null
          id?: string
          motif_refus?: string | null
          nom_fichier: string
          statut?: string
          titre: string
          type_document: string
          updated_at?: string
          url: string
        }
        Update: {
          analyse_ia_date?: string | null
          analyse_ia_details?: Json | null
          apprenant_id?: string
          created_at?: string
          description?: string | null
          id?: string
          motif_refus?: string | null
          nom_fichier?: string
          statut?: string
          titre?: string
          type_document?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_inscription_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      donnees_eleves_suppressions: {
        Row: {
          alerte_envoyee_at: string | null
          apprenant_id: string | null
          auteur_role: string | null
          auteur_uid: string | null
          compte_test: boolean
          created_at: string
          id: string
          ligne: NonNullable<Json>
          motif: string | null
          table_nom: string
        }
        ComputedFields: never
        Insert: {
          alerte_envoyee_at?: string | null
          apprenant_id?: string | null
          auteur_role?: string | null
          auteur_uid?: string | null
          compte_test?: boolean
          created_at?: string
          id?: string
          ligne: NonNullable<Json>
          motif?: string | null
          table_nom: string
        }
        Update: {
          alerte_envoyee_at?: string | null
          apprenant_id?: string | null
          auteur_role?: string | null
          auteur_uid?: string | null
          compte_test?: boolean
          created_at?: string
          id?: string
          ligne?: NonNullable<Json>
          motif?: string | null
          table_nom?: string
        }
        Relationships: []
      }
      eb_notes_synchronisations: {
        Row: {
          acteur: string | null
          apprenant_id: string
          apres: NonNullable<Json>
          attempt_id: string
          avant: Json | null
          created_at: string
          id: number
          motif: string
          operation_id: string
        }
        ComputedFields: never
        Insert: {
          acteur?: string | null
          apprenant_id: string
          apres: NonNullable<Json>
          attempt_id: string
          avant?: Json | null
          created_at?: string
          id?: never
          motif: string
          operation_id: string
        }
        Update: {
          acteur?: string | null
          apprenant_id?: string
          apres?: NonNullable<Json>
          attempt_id?: string
          avant?: Json | null
          created_at?: string
          id?: never
          motif?: string
          operation_id?: string
        }
        Relationships: []
      }
      edof_fin_formation: {
        Row: {
          ancien_etat: boolean | null
          apprenant_id: string
          commentaire: string | null
          confirmation_portail: string | null
          created_at: string
          created_by: string | null
          id: string
          mis_fin_formation: boolean
          nature_action: string | null
        }
        ComputedFields: never
        Insert: {
          ancien_etat?: boolean | null
          apprenant_id: string
          commentaire?: string | null
          confirmation_portail?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          mis_fin_formation: boolean
          nature_action?: string | null
        }
        Update: {
          ancien_etat?: boolean | null
          apprenant_id?: string
          commentaire?: string | null
          confirmation_portail?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          mis_fin_formation?: boolean
          nature_action?: string | null
        }
        Relationships: []
      }
      email_accuses: {
        Row: {
          apprenant_id: string | null
          created_at: string
          delivered_at: string | null
          destinataire: string
          erreur: string | null
          failed_at: string | null
          id: string
          last_opened_at: string | null
          open_count: number
          opened_at: string | null
          provider_message_id: string | null
          sent_at: string
          statut: string
          sujet: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          created_at?: string
          delivered_at?: string | null
          destinataire: string
          erreur?: string | null
          failed_at?: string | null
          id?: string
          last_opened_at?: string | null
          open_count?: number
          opened_at?: string | null
          provider_message_id?: string | null
          sent_at?: string
          statut?: string
          sujet?: string | null
          updated_at?: string
        }
        Update: {
          apprenant_id?: string | null
          created_at?: string
          delivered_at?: string | null
          destinataire?: string
          erreur?: string | null
          failed_at?: string | null
          id?: string
          last_opened_at?: string | null
          open_count?: number
          opened_at?: string | null
          provider_message_id?: string | null
          sent_at?: string
          statut?: string
          sujet?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      email_confirmations_reception: {
        Row: {
          accuse_id: string
          confirmed_at: string | null
          created_at: string
          expires_at: string
          id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accuse_id: string
          confirmed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          token_hash: string
        }
        Update: {
          accuse_id?: string
          confirmed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_confirmations_reception_accuse_id_fkey"
            columns: ["accuse_id"]
            isOneToOne: true
            referencedRelation: "email_accuses"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body_template: string
          created_at: string
          icon: string
          id: string
          label: string
          subject_template: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_template: string
          created_at?: string
          icon?: string
          id: string
          label: string
          subject_template: string
          updated_at?: string
        }
        Update: {
          body_template?: string
          created_at?: string
          icon?: string
          id?: string
          label?: string
          subject_template?: string
          updated_at?: string
        }
        Relationships: []
      }
      emails: {
        Row: {
          apprenant_id: string | null
          body_html: string | null
          body_preview: string | null
          created_at: string
          email_accuse_id: string | null
          has_attachments: boolean | null
          id: string
          is_read: boolean | null
          outlook_message_id: string | null
          received_at: string | null
          recipients: string[] | null
          sender_email: string | null
          sender_name: string | null
          sent_at: string | null
          subject: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          body_html?: string | null
          body_preview?: string | null
          created_at?: string
          email_accuse_id?: string | null
          has_attachments?: boolean | null
          id?: string
          is_read?: boolean | null
          outlook_message_id?: string | null
          received_at?: string | null
          recipients?: string[] | null
          sender_email?: string | null
          sender_name?: string | null
          sent_at?: string | null
          subject: string
          type: string
          updated_at?: string
        }
        Update: {
          apprenant_id?: string | null
          body_html?: string | null
          body_preview?: string | null
          created_at?: string
          email_accuse_id?: string | null
          has_attachments?: boolean | null
          id?: string
          is_read?: boolean | null
          outlook_message_id?: string | null
          received_at?: string | null
          recipients?: string[] | null
          sender_email?: string | null
          sender_name?: string | null
          sent_at?: string | null
          subject?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emails_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      emargement_decisions: {
        Row: {
          admin_id: string
          apprenant_id: string
          created_at: string
          decision: string
          emargement_id: string
          id: string
          raison: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          apprenant_id: string
          created_at?: string
          decision: string
          emargement_id: string
          id?: string
          raison: string
        }
        Update: {
          admin_id?: string
          apprenant_id?: string
          created_at?: string
          decision?: string
          emargement_id?: string
          id?: string
          raison?: string
        }
        Relationships: [
          {
            foreignKeyName: "emargement_decisions_emargement_id_fkey"
            columns: ["emargement_id"]
            isOneToOne: false
            referencedRelation: "emargements_fc"
            referencedColumns: ["id"]
          },
        ]
      }
      emargement_dossiers_lies: {
        Row: {
          apprenant_id: string
          auth_user_id: string
          autorise_par: string
          created_at: string
          id: string
          motif: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auth_user_id: string
          autorise_par: string
          created_at?: string
          id?: string
          motif: string
        }
        Update: {
          apprenant_id?: string
          auth_user_id?: string
          autorise_par?: string
          created_at?: string
          id?: string
          motif?: string
        }
        Relationships: []
      }
      emargement_feuilles_vides_archive: {
        Row: {
          ancien_signed_at: string | null
          ancienne_empreinte: string
          ancienne_ligne: NonNullable<Json>
          ancienne_signature_data_url: string
          apprenant_id: string
          completee_le: string
          completee_par: string
          date_emargement: string
          demi_journee: string
          emargement_id: string
          id: string
          pixels_traces: number
        }
        ComputedFields: never
        Insert: {
          ancien_signed_at?: string | null
          ancienne_empreinte: string
          ancienne_ligne: NonNullable<Json>
          ancienne_signature_data_url: string
          apprenant_id: string
          completee_le?: string
          completee_par: string
          date_emargement: string
          demi_journee: string
          emargement_id: string
          id?: string
          pixels_traces?: number
        }
        Update: {
          ancien_signed_at?: string | null
          ancienne_empreinte?: string
          ancienne_ligne?: NonNullable<Json>
          ancienne_signature_data_url?: string
          apprenant_id?: string
          completee_le?: string
          completee_par?: string
          date_emargement?: string
          demi_journee?: string
          emargement_id?: string
          id?: string
          pixels_traces?: number
        }
        Relationships: []
      }
      emargement_regularisations: {
        Row: {
          apprenant_id: string
          auth_user_id: string
          autorise_par: string
          created_at: string
          creneaux: NonNullable<Json>
          expire_le: string
          id: string
          motif: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auth_user_id: string
          autorise_par: string
          created_at?: string
          creneaux: NonNullable<Json>
          expire_le: string
          id?: string
          motif: string
          session_id: string
        }
        Update: {
          apprenant_id?: string
          auth_user_id?: string
          autorise_par?: string
          created_at?: string
          creneaux?: NonNullable<Json>
          expire_le?: string
          id?: string
          motif?: string
          session_id?: string
        }
        Relationships: []
      }
      emargements_fc: {
        Row: {
          absent: boolean
          apprenant_id: string
          confirme_identite: boolean
          confirme_presence_creneau: boolean
          confirme_presence_lieu: boolean
          created_at: string
          date_emargement: string
          demi_journee: string
          id: string
          justificatif_url: string | null
          masque: boolean
          masque_at: string | null
          masque_motif: string | null
          motif_absence: string | null
          regularisation_id: string | null
          signature_data_url: string | null
          signed_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          absent?: boolean
          apprenant_id: string
          confirme_identite?: boolean
          confirme_presence_creneau?: boolean
          confirme_presence_lieu?: boolean
          created_at?: string
          date_emargement?: string
          demi_journee: string
          id?: string
          justificatif_url?: string | null
          masque?: boolean
          masque_at?: string | null
          masque_motif?: string | null
          motif_absence?: string | null
          regularisation_id?: string | null
          signature_data_url?: string | null
          signed_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          absent?: boolean
          apprenant_id?: string
          confirme_identite?: boolean
          confirme_presence_creneau?: boolean
          confirme_presence_lieu?: boolean
          created_at?: string
          date_emargement?: string
          demi_journee?: string
          id?: string
          justificatif_url?: string | null
          masque?: boolean
          masque_at?: string | null
          masque_motif?: string | null
          motif_absence?: string | null
          regularisation_id?: string | null
          signature_data_url?: string | null
          signed_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      enquete_satisfaction_config: {
        Row: {
          delai_relance_jours: number
          id: number
          relance_active: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          delai_relance_jours?: number
          id?: number
          relance_active?: boolean
          updated_at?: string
        }
        Update: {
          delai_relance_jours?: number
          id?: number
          relance_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      enquete_satisfaction_envois: {
        Row: {
          accuse_id: string | null
          apprenant_id: string
          created_at: string
          declenche_le: string
          destinataire: string | null
          motif: string | null
          statut: string
          traite_le: string | null
        }
        ComputedFields: never
        Insert: {
          accuse_id?: string | null
          apprenant_id: string
          created_at?: string
          declenche_le?: string
          destinataire?: string | null
          motif?: string | null
          statut?: string
          traite_le?: string | null
        }
        Update: {
          accuse_id?: string | null
          apprenant_id?: string
          created_at?: string
          declenche_le?: string
          destinataire?: string | null
          motif?: string | null
          statut?: string
          traite_le?: string | null
        }
        Relationships: []
      }
      enquete_satisfaction_journal: {
        Row: {
          apprenant_id: string
          created_at: string
          detail: string | null
          evenement: string
          id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          detail?: string | null
          evenement: string
          id?: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          detail?: string | null
          evenement?: string
          id?: string
        }
        Relationships: []
      }
      enquete_satisfaction_relances: {
        Row: {
          accuse_id: string | null
          apprenant_id: string
          declenche_le: string
          destinataire: string | null
          envoi_initial_le: string
          motif: string | null
          statut: string
          traite_le: string | null
        }
        ComputedFields: never
        Insert: {
          accuse_id?: string | null
          apprenant_id: string
          declenche_le?: string
          destinataire?: string | null
          envoi_initial_le: string
          motif?: string | null
          statut?: string
          traite_le?: string | null
        }
        Update: {
          accuse_id?: string | null
          apprenant_id?: string
          declenche_le?: string
          destinataire?: string | null
          envoi_initial_le?: string
          motif?: string | null
          statut?: string
          traite_le?: string | null
        }
        Relationships: []
      }
      envois_lien_teams: {
        Row: {
          created_at: string
          created_by: string | null
          destinataires: NonNullable<Json>
          id: string
          lien: string
          nb_echecs: number
          nb_succes: number
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          destinataires?: NonNullable<Json>
          id?: string
          lien: string
          nb_echecs?: number
          nb_succes?: number
          session_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          destinataires?: NonNullable<Json>
          id?: string
          lien?: string
          nb_echecs?: number
          nb_succes?: number
          session_id?: string | null
        }
        Relationships: []
      }
      error_logs: {
        Row: {
          component_stack: string | null
          context: Json | null
          count: number
          created_at: string
          fingerprint: string | null
          id: string
          last_seen_at: string
          level: string
          message: string
          resolved: boolean
          resolved_at: string | null
          route: string | null
          source: string
          stack: string | null
          url: string | null
          user_agent: string | null
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          component_stack?: string | null
          context?: Json | null
          count?: number
          created_at?: string
          fingerprint?: string | null
          id?: string
          last_seen_at?: string
          level?: string
          message: string
          resolved?: boolean
          resolved_at?: string | null
          route?: string | null
          source?: string
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          component_stack?: string | null
          context?: Json | null
          count?: number
          created_at?: string
          fingerprint?: string | null
          id?: string
          last_seen_at?: string
          level?: string
          message?: string
          resolved?: boolean
          resolved_at?: string | null
          route?: string | null
          source?: string
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      exam_attempts_v2: {
        Row: {
          apprenant_id: string
          attempt_id: string
          etat: string
          exam_id: string
          exam_version_id: string
          finished_at: string | null
          is_test: boolean
          snapshot: NonNullable<Json>
          snapshot_fingerprint: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id?: string
          etat?: string
          exam_id: string
          exam_version_id: string
          finished_at?: string | null
          is_test?: boolean
          snapshot: NonNullable<Json>
          snapshot_fingerprint: string
          started_at?: string
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          etat?: string
          exam_id?: string
          exam_version_id?: string
          finished_at?: string | null
          is_test?: boolean
          snapshot?: NonNullable<Json>
          snapshot_fingerprint?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_attempts_v2_exam_version_id_fkey"
            columns: ["exam_version_id"]
            isOneToOne: false
            referencedRelation: "exam_content_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_content_backup_20260921: {
        Row: {
          backup_at: string
          deleted_cours: Json | null
          deleted_exercices: Json | null
          id: string
          module_data: NonNullable<Json>
          module_id: number
          source_fingerprint: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          backup_at?: string
          deleted_cours?: Json | null
          deleted_exercices?: Json | null
          id?: string
          module_data: NonNullable<Json>
          module_id: number
          source_fingerprint?: string | null
          updated_at?: string | null
        }
        Update: {
          backup_at?: string
          deleted_cours?: Json | null
          deleted_exercices?: Json | null
          id?: string
          module_data?: NonNullable<Json>
          module_id?: number
          source_fingerprint?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      exam_content_shares: {
        Row: {
          actif: boolean
          created_at: string
          declared_by: string | null
          declared_email: string | null
          id: string
          motif: string | null
          revoked_at: string | null
          source_exam_id: string
          source_matiere: string
          target_exam_id: string
          target_matiere: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          created_at?: string
          declared_by?: string | null
          declared_email?: string | null
          id?: string
          motif?: string | null
          revoked_at?: string | null
          source_exam_id: string
          source_matiere: string
          target_exam_id: string
          target_matiere: string
        }
        Update: {
          actif?: boolean
          created_at?: string
          declared_by?: string | null
          declared_email?: string | null
          id?: string
          motif?: string | null
          revoked_at?: string | null
          source_exam_id?: string
          source_matiere?: string
          target_exam_id?: string
          target_matiere?: string
        }
        Relationships: []
      }
      exam_content_versions: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          created_email: string | null
          exam_id: string
          exam_numero: string
          filiere: string
          fingerprint: string
          id: string
          is_test: boolean
          module_id: number | null
          motif: string | null
          published_at: string | null
          published_by: string | null
          published_email: string | null
          retired_at: string | null
          statut: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          created_email?: string | null
          exam_id: string
          exam_numero: string
          filiere: string
          fingerprint?: string
          id?: string
          is_test?: boolean
          module_id?: number | null
          motif?: string | null
          published_at?: string | null
          published_by?: string | null
          published_email?: string | null
          retired_at?: string | null
          statut?: string
          version_number: number
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          created_email?: string | null
          exam_id?: string
          exam_numero?: string
          filiere?: string
          fingerprint?: string
          id?: string
          is_test?: boolean
          module_id?: number | null
          motif?: string | null
          published_at?: string | null
          published_by?: string | null
          published_email?: string | null
          retired_at?: string | null
          statut?: string
          version_number?: number
        }
        Relationships: []
      }
      exam_content_write_log: {
        Row: {
          action: string
          author_email: string | null
          author_user_id: string | null
          created_at: string
          details: Json | null
          editor_schema_version: string | null
          exam_id: string | null
          examen_source_suspecte: string | null
          id: string
          matiere_id: string | null
          module_id: number | null
          motif_refus: string | null
          origine: string | null
          questions_apres: number | null
          questions_avant: number | null
          signature_apres: string | null
          signature_avant: string | null
          statut: string
        }
        ComputedFields: never
        Insert: {
          action: string
          author_email?: string | null
          author_user_id?: string | null
          created_at?: string
          details?: Json | null
          editor_schema_version?: string | null
          exam_id?: string | null
          examen_source_suspecte?: string | null
          id?: string
          matiere_id?: string | null
          module_id?: number | null
          motif_refus?: string | null
          origine?: string | null
          questions_apres?: number | null
          questions_avant?: number | null
          signature_apres?: string | null
          signature_avant?: string | null
          statut?: string
        }
        Update: {
          action?: string
          author_email?: string | null
          author_user_id?: string | null
          created_at?: string
          details?: Json | null
          editor_schema_version?: string | null
          exam_id?: string | null
          examen_source_suspecte?: string | null
          id?: string
          matiere_id?: string | null
          module_id?: number | null
          motif_refus?: string | null
          origine?: string | null
          questions_apres?: number | null
          questions_avant?: number | null
          signature_apres?: string | null
          signature_avant?: string | null
          statut?: string
        }
        Relationships: []
      }
      exam_retake_authorizations: {
        Row: {
          apprenant_id: string
          consumed_at: string | null
          created_at: string
          exam_id: string
          granted_by: string | null
          granted_email: string | null
          id: string
          motif: string
          reset_id: string | null
          result_ids: NonNullable<Json>
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          consumed_at?: string | null
          created_at?: string
          exam_id: string
          granted_by?: string | null
          granted_email?: string | null
          id?: string
          motif?: string
          reset_id?: string | null
          result_ids?: NonNullable<Json>
          revoked_at?: string | null
        }
        Update: {
          apprenant_id?: string
          consumed_at?: string | null
          created_at?: string
          exam_id?: string
          granted_by?: string | null
          granted_email?: string | null
          id?: string
          motif?: string
          reset_id?: string | null
          result_ids?: NonNullable<Json>
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_retake_authorizations_reset_fk"
            columns: ["reset_id"]
            isOneToOne: false
            referencedRelation: "core_exam_resets"
            referencedColumns: ["reset_id"]
          },
        ]
      }
      exam_subject_reset_authorizations: {
        Row: {
          actor: string
          apprenant_id: string
          created_at: string
          exam_id: string
          filiere: string
          learner_name: string
          matiere_id: string
          operation_id: string
          source_attempt_id: string | null
          source_exercice_id: string
          source_result_id: string | null
          source_token: string
          version_token: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          apprenant_id: string
          created_at?: string
          exam_id: string
          filiere: string
          learner_name: string
          matiere_id: string
          operation_id: string
          source_attempt_id?: string | null
          source_exercice_id: string
          source_result_id?: string | null
          source_token: string
          version_token: string
        }
        Update: {
          actor?: string
          apprenant_id?: string
          created_at?: string
          exam_id?: string
          filiere?: string
          learner_name?: string
          matiere_id?: string
          operation_id?: string
          source_attempt_id?: string | null
          source_exercice_id?: string
          source_result_id?: string | null
          source_token?: string
          version_token?: string
        }
        Relationships: []
      }
      exam_subject_retakes: {
        Row: {
          apprenant_id: string
          attempt_id: string | null
          authorization_id: string | null
          created_at: string
          exam_id: string
          exercice_id: string
          matiere: NonNullable<Json>
          matiere_id: string
          moteur: string
          operation_id: string
          source_attempt_id: string | null
          source_exercice_id: string
          tentative: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id?: string | null
          authorization_id?: string | null
          created_at?: string
          exam_id: string
          exercice_id: string
          matiere: NonNullable<Json>
          matiere_id: string
          moteur: string
          operation_id: string
          source_attempt_id?: string | null
          source_exercice_id: string
          tentative: number
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string | null
          authorization_id?: string | null
          created_at?: string
          exam_id?: string
          exercice_id?: string
          matiere?: NonNullable<Json>
          matiere_id?: string
          moteur?: string
          operation_id?: string
          source_attempt_id?: string | null
          source_exercice_id?: string
          tentative?: number
        }
        Relationships: []
      }
      examen_theorique_decalages: {
        Row: {
          ancienne_date: string
          ancienne_session_id: string | null
          apprenant_id: string
          apprenant_nom: string | null
          apprenant_prenom: string | null
          auteur: string | null
          auteur_email: string | null
          created_at: string
          demandes_urgentes_closes: number
          id: string
          nouvelle_date: string
          nouvelle_session_id: string | null
          operation_id: string
          type_apprenant: string | null
        }
        ComputedFields: never
        Insert: {
          ancienne_date: string
          ancienne_session_id?: string | null
          apprenant_id: string
          apprenant_nom?: string | null
          apprenant_prenom?: string | null
          auteur?: string | null
          auteur_email?: string | null
          created_at?: string
          demandes_urgentes_closes?: number
          id?: string
          nouvelle_date: string
          nouvelle_session_id?: string | null
          operation_id: string
          type_apprenant?: string | null
        }
        Update: {
          ancienne_date?: string
          ancienne_session_id?: string | null
          apprenant_id?: string
          apprenant_nom?: string | null
          apprenant_prenom?: string | null
          auteur?: string | null
          auteur_email?: string | null
          created_at?: string
          demandes_urgentes_closes?: number
          id?: string
          nouvelle_date?: string
          nouvelle_session_id?: string | null
          operation_id?: string
          type_apprenant?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "examen_theorique_decalages_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      examens_blancs_audit_log: {
        Row: {
          action: string
          ancienne_valeur: Json | null
          author_email: string | null
          author_user_id: string | null
          created_at: string
          exam_id: string
          filiere: string | null
          id: string
          matiere_id: string | null
          matiere_nom: string | null
          nouvelle_valeur: Json | null
          numero_examen: number | null
          question_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          ancienne_valeur?: Json | null
          author_email?: string | null
          author_user_id?: string | null
          created_at?: string
          exam_id: string
          filiere?: string | null
          id?: string
          matiere_id?: string | null
          matiere_nom?: string | null
          nouvelle_valeur?: Json | null
          numero_examen?: number | null
          question_id?: string | null
        }
        Update: {
          action?: string
          ancienne_valeur?: Json | null
          author_email?: string | null
          author_user_id?: string | null
          created_at?: string
          exam_id?: string
          filiere?: string | null
          id?: string
          matiere_id?: string | null
          matiere_nom?: string | null
          nouvelle_valeur?: Json | null
          numero_examen?: number | null
          question_id?: string | null
        }
        Relationships: []
      }
      examens_blancs_parcours: {
        Row: {
          exam_id: string
          module_id: number
        }
        ComputedFields: never
        Insert: {
          exam_id: string
          module_id: number
        }
        Update: {
          exam_id?: string
          module_id?: number
        }
        Relationships: []
      }
      facture_apprenants_rattachements: {
        Row: {
          apprenant_id: string
          created_at: string
          created_by: string
          facture_id: string
          id: string
          nom_apprenant: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          created_by: string
          facture_id: string
          id?: string
          nom_apprenant: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          created_by?: string
          facture_id?: string
          id?: string
          nom_apprenant?: string
        }
        Relationships: []
      }
      facture_electronique_evenements: {
        Row: {
          created_at: string
          date_evenement: string
          facture_electronique_id: string
          id: string
          libelle: string | null
          raw: Json | null
          statut: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_evenement?: string
          facture_electronique_id: string
          id?: string
          libelle?: string | null
          raw?: Json | null
          statut: string
        }
        Update: {
          created_at?: string
          date_evenement?: string
          facture_electronique_id?: string
          id?: string
          libelle?: string | null
          raw?: Json | null
          statut?: string
        }
        Relationships: [
          {
            foreignKeyName: "facture_electronique_evenements_facture_electronique_id_fkey"
            columns: ["facture_electronique_id"]
            isOneToOne: false
            referencedRelation: "factures_electroniques"
            referencedColumns: ["id"]
          },
        ]
      }
      facture_imports_dossiers: {
        Row: {
          created_at: string
          created_by: string
          id: string
          nb_lignes: number
          rapport: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id: string
          nb_lignes: number
          rapport: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          nb_lignes?: number
          rapport?: NonNullable<Json>
        }
        Relationships: []
      }
      facture_paiements: {
        Row: {
          created_at: string
          date_paiement: string
          facture_id: string
          id: string
          montant: number
          moyen_paiement: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_paiement: string
          facture_id: string
          id?: string
          montant?: number
          moyen_paiement: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_paiement?: string
          facture_id?: string
          id?: string
          montant?: number
          moyen_paiement?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "facture_paiements_facture_id_fkey"
            columns: ["facture_id"]
            isOneToOne: false
            referencedRelation: "factures"
            referencedColumns: ["id"]
          },
        ]
      }
      facture_revisions: {
        Row: {
          apres: NonNullable<Json>
          avant: NonNullable<Json>
          created_at: string
          created_by: string
          destinataire: string
          envoi_le: string | null
          erreur: string | null
          facture_id: string
          id: string
          message_id: string | null
          pdf_path: string | null
          statut_envoi: string
        }
        ComputedFields: never
        Insert: {
          apres: NonNullable<Json>
          avant: NonNullable<Json>
          created_at?: string
          created_by: string
          destinataire: string
          envoi_le?: string | null
          erreur?: string | null
          facture_id: string
          id: string
          message_id?: string | null
          pdf_path?: string | null
          statut_envoi?: string
        }
        Update: {
          apres?: NonNullable<Json>
          avant?: NonNullable<Json>
          created_at?: string
          created_by?: string
          destinataire?: string
          envoi_le?: string | null
          erreur?: string | null
          facture_id?: string
          id?: string
          message_id?: string | null
          pdf_path?: string | null
          statut_envoi?: string
        }
        Relationships: [
          {
            foreignKeyName: "facture_revisions_facture_id_fkey"
            columns: ["facture_id"]
            isOneToOne: false
            referencedRelation: "factures"
            referencedColumns: ["id"]
          },
        ]
      }
      factures: {
        Row: {
          apprenant_id: string | null
          client_adresse: string | null
          client_email: string | null
          client_nom: string
          client_opco: string | null
          client_siret: string | null
          created_at: string
          date_echeance: string | null
          date_emission: string
          date_paiement: string | null
          id: string
          import_dossier: Json | null
          lignes_apprenants: NonNullable<Json>
          montant_ht: number
          montant_ttc: number
          montant_tva: number
          numero: string
          numero_convention: string | null
          numero_dossier_cpf: string | null
          numero_engagement: string | null
          session_id: string | null
          statut: string | null
          tva_taux: number
          type_financement: string
          type_prestation: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          client_adresse?: string | null
          client_email?: string | null
          client_nom: string
          client_opco?: string | null
          client_siret?: string | null
          created_at?: string
          date_echeance?: string | null
          date_emission?: string
          date_paiement?: string | null
          id?: string
          import_dossier?: Json | null
          lignes_apprenants?: NonNullable<Json>
          montant_ht?: number
          montant_ttc?: number
          montant_tva?: number
          numero: string
          numero_convention?: string | null
          numero_dossier_cpf?: string | null
          numero_engagement?: string | null
          session_id?: string | null
          statut?: string | null
          tva_taux?: number
          type_financement?: string
          type_prestation?: string | null
          updated_at?: string
        }
        Update: {
          apprenant_id?: string | null
          client_adresse?: string | null
          client_email?: string | null
          client_nom?: string
          client_opco?: string | null
          client_siret?: string | null
          created_at?: string
          date_echeance?: string | null
          date_emission?: string
          date_paiement?: string | null
          id?: string
          import_dossier?: Json | null
          lignes_apprenants?: NonNullable<Json>
          montant_ht?: number
          montant_ttc?: number
          montant_tva?: number
          numero?: string
          numero_convention?: string | null
          numero_dossier_cpf?: string | null
          numero_engagement?: string | null
          session_id?: string | null
          statut?: string | null
          tva_taux?: number
          type_financement?: string
          type_prestation?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "factures_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factures_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      factures_electroniques: {
        Row: {
          created_at: string
          date_echeance: string | null
          date_emission: string | null
          derniere_erreur: string | null
          devise: string
          environnement: string
          facture_id: string | null
          fichier_url: string | null
          format: string
          fournisseur_facture_id: string | null
          id: string
          montant_ht: number | null
          montant_ttc: number | null
          montant_tva: number | null
          numero: string | null
          partenaire_nom: string | null
          partenaire_siren: string | null
          pdp_document_id: string | null
          raw: Json | null
          sens: string
          statut: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_echeance?: string | null
          date_emission?: string | null
          derniere_erreur?: string | null
          devise?: string
          environnement?: string
          facture_id?: string | null
          fichier_url?: string | null
          format?: string
          fournisseur_facture_id?: string | null
          id?: string
          montant_ht?: number | null
          montant_ttc?: number | null
          montant_tva?: number | null
          numero?: string | null
          partenaire_nom?: string | null
          partenaire_siren?: string | null
          pdp_document_id?: string | null
          raw?: Json | null
          sens?: string
          statut?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_echeance?: string | null
          date_emission?: string | null
          derniere_erreur?: string | null
          devise?: string
          environnement?: string
          facture_id?: string | null
          fichier_url?: string | null
          format?: string
          fournisseur_facture_id?: string | null
          id?: string
          montant_ht?: number | null
          montant_ttc?: number | null
          montant_tva?: number | null
          numero?: string | null
          partenaire_nom?: string | null
          partenaire_siren?: string | null
          pdp_document_id?: string | null
          raw?: Json | null
          sens?: string
          statut?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "factures_electroniques_facture_id_fkey"
            columns: ["facture_id"]
            isOneToOne: false
            referencedRelation: "factures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factures_electroniques_fournisseur_facture_id_fkey"
            columns: ["fournisseur_facture_id"]
            isOneToOne: false
            referencedRelation: "fournisseur_factures"
            referencedColumns: ["id"]
          },
        ]
      }
      factures_supprimees: {
        Row: {
          client_nom: string | null
          date_emission: string | null
          deleted_at: string
          deleted_by: string | null
          deleted_by_email: string | null
          facture_id: string | null
          id: string
          montant_ttc: number | null
          motif: string | null
          numero: string
          snapshot: NonNullable<Json>
          statut: string | null
          type_financement: string | null
        }
        ComputedFields: never
        Insert: {
          client_nom?: string | null
          date_emission?: string | null
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_email?: string | null
          facture_id?: string | null
          id?: string
          montant_ttc?: number | null
          motif?: string | null
          numero: string
          snapshot?: NonNullable<Json>
          statut?: string | null
          type_financement?: string | null
        }
        Update: {
          client_nom?: string | null
          date_emission?: string | null
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_email?: string | null
          facture_id?: string | null
          id?: string
          montant_ttc?: number | null
          motif?: string | null
          numero?: string
          snapshot?: NonNullable<Json>
          statut?: string | null
          type_financement?: string | null
        }
        Relationships: []
      }
      fc_acces_config: {
        Row: {
          actif: boolean
          actif_depuis: string | null
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          actif_depuis?: string | null
          id?: boolean
          updated_at?: string
        }
        Update: {
          actif?: boolean
          actif_depuis?: string | null
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      fc_acces_envois: {
        Row: {
          apprenant_id: string
          compte: string | null
          created_at: string
          declencheur: string
          erreur: string | null
          id: string
          paiement_id: string
          statut: string
          termine_at: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          compte?: string | null
          created_at?: string
          declencheur?: string
          erreur?: string | null
          id?: string
          paiement_id: string
          statut?: string
          termine_at?: string | null
        }
        Update: {
          apprenant_id?: string
          compte?: string | null
          created_at?: string
          declencheur?: string
          erreur?: string | null
          id?: string
          paiement_id?: string
          statut?: string
          termine_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fc_acces_envois_paiement_id_fkey"
            columns: ["paiement_id"]
            isOneToOne: false
            referencedRelation: "fc_paiements"
            referencedColumns: ["id"]
          },
        ]
      }
      fc_paiements: {
        Row: {
          apprenant_id: string | null
          associe_par: string | null
          candidats: string[]
          created_at: string
          date_operation: string
          empreinte: string
          historique: boolean
          id: string
          libelle: string
          montant: number
          motif: string | null
          statut: string
          transaction_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          associe_par?: string | null
          candidats?: string[]
          created_at?: string
          date_operation: string
          empreinte: string
          historique?: boolean
          id?: string
          libelle: string
          montant: number
          motif?: string | null
          statut?: string
          transaction_ids?: string[]
          updated_at?: string
        }
        Update: {
          apprenant_id?: string | null
          associe_par?: string | null
          candidats?: string[]
          created_at?: string
          date_operation?: string
          empreinte?: string
          historique?: boolean
          id?: string
          libelle?: string
          montant?: number
          motif?: string | null
          statut?: string
          transaction_ids?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      fc_signatures_papier: {
        Row: {
          apprenant_id: string
          created_at: string
          created_by: string
          creneau: string
          date_presence: string
          document_id: string
          heures: number
          id: string
          inscription_id: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          created_by: string
          creneau: string
          date_presence: string
          document_id: string
          heures: number
          id?: string
          inscription_id: string
          session_id: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          created_by?: string
          creneau?: string
          date_presence?: string
          document_id?: string
          heures?: number
          id?: string
          inscription_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fc_signatures_papier_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fc_signatures_papier_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents_inscription"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fc_signatures_papier_inscription_id_fkey"
            columns: ["inscription_id"]
            isOneToOne: false
            referencedRelation: "session_apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fc_signatures_papier_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      financeurs_fc: {
        Row: {
          adresse: string | null
          apprenant_id: string
          code_postal: string | null
          contact_email: string | null
          contact_nom: string | null
          contact_telephone: string | null
          created_at: string
          email_facturation: string | null
          id: string
          notes: string | null
          numero_dossier: string | null
          numero_tva: string | null
          organisme_financeur: string | null
          pays: string | null
          raison_sociale: string | null
          siren: string | null
          siret: string | null
          type_financeur: string
          updated_at: string
          user_id: string
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          apprenant_id: string
          code_postal?: string | null
          contact_email?: string | null
          contact_nom?: string | null
          contact_telephone?: string | null
          created_at?: string
          email_facturation?: string | null
          id?: string
          notes?: string | null
          numero_dossier?: string | null
          numero_tva?: string | null
          organisme_financeur?: string | null
          pays?: string | null
          raison_sociale?: string | null
          siren?: string | null
          siret?: string | null
          type_financeur?: string
          updated_at?: string
          user_id: string
          ville?: string | null
        }
        Update: {
          adresse?: string | null
          apprenant_id?: string
          code_postal?: string | null
          contact_email?: string | null
          contact_nom?: string | null
          contact_telephone?: string | null
          created_at?: string
          email_facturation?: string | null
          id?: string
          notes?: string | null
          numero_dossier?: string | null
          numero_tva?: string | null
          organisme_financeur?: string | null
          pays?: string | null
          raison_sociale?: string | null
          siren?: string | null
          siret?: string | null
          type_financeur?: string
          updated_at?: string
          user_id?: string
          ville?: string | null
        }
        Relationships: []
      }
      formateur_emargements: {
        Row: {
          blocs_snapshot: NonNullable<Json>
          created_at: string
          date_jour: string
          formateur_id: string | null
          fournisseur_id: string
          id: string
          ip_address: string | null
          signature_data_url: string
          signed_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          blocs_snapshot?: NonNullable<Json>
          created_at?: string
          date_jour: string
          formateur_id?: string | null
          fournisseur_id: string
          id?: string
          ip_address?: string | null
          signature_data_url: string
          signed_at?: string
          user_agent?: string | null
        }
        Update: {
          blocs_snapshot?: NonNullable<Json>
          created_at?: string
          date_jour?: string
          formateur_id?: string | null
          fournisseur_id?: string
          id?: string
          ip_address?: string | null
          signature_data_url?: string
          signed_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "formateur_emargements_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      formateurs: {
        Row: {
          adresse: string | null
          banque: string | null
          bic: string | null
          civilite: string | null
          code_postal: string | null
          created_at: string
          email: string | null
          iban: string | null
          id: string
          nom: string
          numero_tva: string | null
          prenom: string
          siren: string | null
          site_web: string | null
          societe_nom: string | null
          specialites: string | null
          tarif_horaire: number | null
          telephone: string | null
          type: string | null
          updated_at: string
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          banque?: string | null
          bic?: string | null
          civilite?: string | null
          code_postal?: string | null
          created_at?: string
          email?: string | null
          iban?: string | null
          id?: string
          nom: string
          numero_tva?: string | null
          prenom: string
          siren?: string | null
          site_web?: string | null
          societe_nom?: string | null
          specialites?: string | null
          tarif_horaire?: number | null
          telephone?: string | null
          type?: string | null
          updated_at?: string
          ville?: string | null
        }
        Update: {
          adresse?: string | null
          banque?: string | null
          bic?: string | null
          civilite?: string | null
          code_postal?: string | null
          created_at?: string
          email?: string | null
          iban?: string | null
          id?: string
          nom?: string
          numero_tva?: string | null
          prenom?: string
          siren?: string | null
          site_web?: string | null
          societe_nom?: string | null
          specialites?: string | null
          tarif_horaire?: number | null
          telephone?: string | null
          type?: string | null
          updated_at?: string
          ville?: string | null
        }
        Relationships: []
      }
      formations: {
        Row: {
          code_nsf: string | null
          code_rncp: string | null
          code_rs: string | null
          created_at: string
          description: string | null
          duree_heures: number
          id: string
          nom: string
          objectifs: string | null
          prix_ht: number
          tva_taux: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code_nsf?: string | null
          code_rncp?: string | null
          code_rs?: string | null
          created_at?: string
          description?: string | null
          duree_heures?: number
          id?: string
          nom: string
          objectifs?: string | null
          prix_ht?: number
          tva_taux?: number
          updated_at?: string
        }
        Update: {
          code_nsf?: string | null
          code_rncp?: string | null
          code_rs?: string | null
          created_at?: string
          description?: string | null
          duree_heures?: number
          id?: string
          nom?: string
          objectifs?: string | null
          prix_ht?: number
          tva_taux?: number
          updated_at?: string
        }
        Relationships: []
      }
      fournisseur_apprenants: {
        Row: {
          adresse: string | null
          civilite: string | null
          code_postal: string | null
          created_at: string
          creneau_horaire: string | null
          date_examen_pratique: string | null
          date_examen_theorique: string | null
          date_formation_catalogue: string | null
          documents_complets: boolean | null
          email: string | null
          formation_choisie: string | null
          fournisseur_id: string
          id: string
          inscrit_france_travail: boolean | null
          mode_financement: string | null
          montant_ttc: number | null
          nom: string
          notes: string | null
          organisme_financeur: string | null
          prenom: string
          telephone: string | null
          type_apprenant: string | null
          updated_at: string
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          civilite?: string | null
          code_postal?: string | null
          created_at?: string
          creneau_horaire?: string | null
          date_examen_pratique?: string | null
          date_examen_theorique?: string | null
          date_formation_catalogue?: string | null
          documents_complets?: boolean | null
          email?: string | null
          formation_choisie?: string | null
          fournisseur_id: string
          id?: string
          inscrit_france_travail?: boolean | null
          mode_financement?: string | null
          montant_ttc?: number | null
          nom: string
          notes?: string | null
          organisme_financeur?: string | null
          prenom: string
          telephone?: string | null
          type_apprenant?: string | null
          updated_at?: string
          ville?: string | null
        }
        Update: {
          adresse?: string | null
          civilite?: string | null
          code_postal?: string | null
          created_at?: string
          creneau_horaire?: string | null
          date_examen_pratique?: string | null
          date_examen_theorique?: string | null
          date_formation_catalogue?: string | null
          documents_complets?: boolean | null
          email?: string | null
          formation_choisie?: string | null
          fournisseur_id?: string
          id?: string
          inscrit_france_travail?: boolean | null
          mode_financement?: string | null
          montant_ttc?: number | null
          nom?: string
          notes?: string | null
          organisme_financeur?: string | null
          prenom?: string
          telephone?: string | null
          type_apprenant?: string | null
          updated_at?: string
          ville?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fournisseur_apprenants_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      fournisseur_documents: {
        Row: {
          created_at: string
          fournisseur_apprenant_id: string
          fournisseur_id: string
          id: string
          nom_fichier: string
          titre: string
          type_document: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fournisseur_apprenant_id: string
          fournisseur_id: string
          id?: string
          nom_fichier: string
          titre: string
          type_document?: string
          url: string
        }
        Update: {
          created_at?: string
          fournisseur_apprenant_id?: string
          fournisseur_id?: string
          id?: string
          nom_fichier?: string
          titre?: string
          type_document?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "fournisseur_documents_fournisseur_apprenant_id_fkey"
            columns: ["fournisseur_apprenant_id"]
            isOneToOne: false
            referencedRelation: "fournisseur_apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fournisseur_documents_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      fournisseur_factures: {
        Row: {
          created_at: string
          date_facture: string | null
          date_paiement: string | null
          description: string | null
          destinataire: string
          fournisseur_id: string
          id: string
          mois_annee: string | null
          montant: number | null
          moyen_paiement: string | null
          nom_fichier: string
          numero_facture: string | null
          statut: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_facture?: string | null
          date_paiement?: string | null
          description?: string | null
          destinataire: string
          fournisseur_id: string
          id?: string
          mois_annee?: string | null
          montant?: number | null
          moyen_paiement?: string | null
          nom_fichier: string
          numero_facture?: string | null
          statut?: string
          url: string
        }
        Update: {
          created_at?: string
          date_facture?: string | null
          date_paiement?: string | null
          description?: string | null
          destinataire?: string
          fournisseur_id?: string
          id?: string
          mois_annee?: string | null
          montant?: number | null
          moyen_paiement?: string | null
          nom_fichier?: string
          numero_facture?: string | null
          statut?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "fournisseur_factures_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      fournisseur_paiements: {
        Row: {
          created_at: string
          date_paiement: string
          facture_id: string
          id: string
          montant: number
          moyen_paiement: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_paiement?: string
          facture_id: string
          id?: string
          montant?: number
          moyen_paiement?: string
          notes?: string | null
        }
        Update: {
          created_at?: string
          date_paiement?: string
          facture_id?: string
          id?: string
          montant?: number
          moyen_paiement?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fournisseur_paiements_facture_id_fkey"
            columns: ["facture_id"]
            isOneToOne: false
            referencedRelation: "fournisseur_factures"
            referencedColumns: ["id"]
          },
        ]
      }
      fournisseur_shared_docs: {
        Row: {
          created_at: string
          description: string | null
          fournisseur_id: string
          id: string
          nom_fichier: string
          sent_at: string | null
          sent_to: string | null
          titre: string
          uploaded_by: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          fournisseur_id: string
          id?: string
          nom_fichier: string
          sent_at?: string | null
          sent_to?: string | null
          titre: string
          uploaded_by?: string
          url: string
        }
        Update: {
          created_at?: string
          description?: string | null
          fournisseur_id?: string
          id?: string
          nom_fichier?: string
          sent_at?: string | null
          sent_to?: string | null
          titre?: string
          uploaded_by?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "fournisseur_shared_docs_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      fournisseurs: {
        Row: {
          actif: boolean
          adresse: string | null
          banque: string | null
          bic: string | null
          code_postal: string | null
          comptable_only: boolean | null
          created_at: string
          email: string | null
          factures_only: boolean | null
          formateur_id: string | null
          iban: string | null
          id: string
          nom: string
          numero_tva: string | null
          pays: string | null
          siren: string | null
          siret: string | null
          site_web: string | null
          telephone: string | null
          token: string
          updated_at: string
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          adresse?: string | null
          banque?: string | null
          bic?: string | null
          code_postal?: string | null
          comptable_only?: boolean | null
          created_at?: string
          email?: string | null
          factures_only?: boolean | null
          formateur_id?: string | null
          iban?: string | null
          id?: string
          nom: string
          numero_tva?: string | null
          pays?: string | null
          siren?: string | null
          siret?: string | null
          site_web?: string | null
          telephone?: string | null
          token?: string
          updated_at?: string
          ville?: string | null
        }
        Update: {
          actif?: boolean
          adresse?: string | null
          banque?: string | null
          bic?: string | null
          code_postal?: string | null
          comptable_only?: boolean | null
          created_at?: string
          email?: string | null
          factures_only?: boolean | null
          formateur_id?: string | null
          iban?: string | null
          id?: string
          nom?: string
          numero_tva?: string | null
          pays?: string | null
          siren?: string | null
          siret?: string | null
          site_web?: string | null
          telephone?: string | null
          token?: string
          updated_at?: string
          ville?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fournisseurs_formateur_id_fkey"
            columns: ["formateur_id"]
            isOneToOne: false
            referencedRelation: "formateurs"
            referencedColumns: ["id"]
          },
        ]
      }
      grilles_notation_conduite: {
        Row: {
          apprenant_id: string
          avis: string | null
          created_at: string
          created_by: string | null
          criteres: NonNullable<Json>
          date_passage: string
          evaluateur: string | null
          id: string
          note_globale: number | null
          notes_themes: NonNullable<Json>
          observations: string | null
          passage: string | null
          session_id: string | null
          statut: string
          temps_preparation: string | null
          type_formation: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          avis?: string | null
          created_at?: string
          created_by?: string | null
          criteres?: NonNullable<Json>
          date_passage?: string
          evaluateur?: string | null
          id?: string
          note_globale?: number | null
          notes_themes?: NonNullable<Json>
          observations?: string | null
          passage?: string | null
          session_id?: string | null
          statut?: string
          temps_preparation?: string | null
          type_formation?: string
          updated_at?: string
        }
        Update: {
          apprenant_id?: string
          avis?: string | null
          created_at?: string
          created_by?: string | null
          criteres?: NonNullable<Json>
          date_passage?: string
          evaluateur?: string | null
          id?: string
          note_globale?: number | null
          notes_themes?: NonNullable<Json>
          observations?: string | null
          passage?: string | null
          session_id?: string | null
          statut?: string
          temps_preparation?: string | null
          type_formation?: string
          updated_at?: string
        }
        Relationships: []
      }
      incidents_examens_statut: {
        Row: {
          apprenant_id: string | null
          attempt_id: string | null
          code: string
          exam_id: string | null
          id: string
          incident_cle: string
          matiere: string | null
          note: string | null
          resolu: boolean
          resolu_le: string
          resolu_par: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          attempt_id?: string | null
          code: string
          exam_id?: string | null
          id?: string
          incident_cle: string
          matiere?: string | null
          note?: string | null
          resolu?: boolean
          resolu_le?: string
          resolu_par?: string | null
        }
        Update: {
          apprenant_id?: string | null
          attempt_id?: string | null
          code?: string
          exam_id?: string | null
          id?: string
          incident_cle?: string
          matiere?: string | null
          note?: string | null
          resolu?: boolean
          resolu_le?: string
          resolu_par?: string | null
        }
        Relationships: []
      }
      inscriptions_formations: {
        Row: {
          active: boolean
          apprenant_id: string
          cle_doublon: string
          created_at: string
          cree_par: string | null
          donnees: NonNullable<Json>
          dossier_principal_id: string
          id: string
          operation_id: string
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          apprenant_id: string
          cle_doublon: string
          created_at?: string
          cree_par?: string | null
          donnees?: NonNullable<Json>
          dossier_principal_id: string
          id?: string
          operation_id: string
          session_id?: string | null
        }
        Update: {
          active?: boolean
          apprenant_id?: string
          cle_doublon?: string
          created_at?: string
          cree_par?: string | null
          donnees?: NonNullable<Json>
          dossier_principal_id?: string
          id?: string
          operation_id?: string
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inscriptions_formations_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: true
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inscriptions_formations_dossier_principal_id_fkey"
            columns: ["dossier_principal_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inscriptions_formations_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      intervenant_contresignatures_centre: {
        Row: {
          admin_user_id: string
          consentement_texte: string
          created_at: string
          document_id: string
          id: string
          operation_id: string
          pdf_empreinte: string
          pdf_intervenant_empreinte: string
          pdf_path: string
          preuve_intervenant_id: string
          signataire_nom: string
          signataire_qualite: string
          signature_data_url: string
          signature_empreinte: string
          signe_le_paris: string
          signed_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          admin_user_id: string
          consentement_texte: string
          created_at?: string
          document_id: string
          id?: string
          operation_id: string
          pdf_empreinte: string
          pdf_intervenant_empreinte: string
          pdf_path: string
          preuve_intervenant_id: string
          signataire_nom: string
          signataire_qualite: string
          signature_data_url: string
          signature_empreinte: string
          signe_le_paris: string
          signed_at: string
          user_agent?: string | null
        }
        Update: {
          admin_user_id?: string
          consentement_texte?: string
          created_at?: string
          document_id?: string
          id?: string
          operation_id?: string
          pdf_empreinte?: string
          pdf_intervenant_empreinte?: string
          pdf_path?: string
          preuve_intervenant_id?: string
          signataire_nom?: string
          signataire_qualite?: string
          signature_data_url?: string
          signature_empreinte?: string
          signe_le_paris?: string
          signed_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "intervenant_contresignatures_centre_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents_a_signer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervenant_contresignatures_centre_preuve_intervenant_id_fkey"
            columns: ["preuve_intervenant_id"]
            isOneToOne: false
            referencedRelation: "intervenant_signature_preuves"
            referencedColumns: ["id"]
          },
        ]
      }
      intervenant_signature_preuves: {
        Row: {
          charge_utile: NonNullable<Json>
          consentement_texte: string
          created_at: string
          document_empreinte: string
          document_id: string
          id: string
          operation_id: string
          pdf_empreinte: string
          pdf_path: string
          requete_empreinte: string
          signature_data_url: string
          signature_empreinte: string
          signe_le_paris: string
          signed_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          charge_utile: NonNullable<Json>
          consentement_texte: string
          created_at?: string
          document_empreinte: string
          document_id: string
          id?: string
          operation_id: string
          pdf_empreinte: string
          pdf_path: string
          requete_empreinte: string
          signature_data_url: string
          signature_empreinte: string
          signe_le_paris: string
          signed_at: string
          user_agent?: string | null
        }
        Update: {
          charge_utile?: NonNullable<Json>
          consentement_texte?: string
          created_at?: string
          document_empreinte?: string
          document_id?: string
          id?: string
          operation_id?: string
          pdf_empreinte?: string
          pdf_path?: string
          requete_empreinte?: string
          signature_data_url?: string
          signature_empreinte?: string
          signe_le_paris?: string
          signed_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "intervenant_signature_preuves_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents_a_signer"
            referencedColumns: ["id"]
          },
        ]
      }
      justificatif_capture_journal: {
        Row: {
          acteur: string | null
          action: string
          capture_id: string
          created_at: string
          details: NonNullable<Json>
          id: number
        }
        ComputedFields: never
        Insert: {
          acteur?: string | null
          action: string
          capture_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
        }
        Update: {
          acteur?: string | null
          action?: string
          capture_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "justificatif_capture_journal_capture_id_fkey"
            columns: ["capture_id"]
            isOneToOne: false
            referencedRelation: "justificatif_captures"
            referencedColumns: ["id"]
          },
        ]
      }
      justificatif_captures: {
        Row: {
          analyse_debut: string | null
          analyse_erreur: string | null
          analyse_fin: string | null
          analyse_modele: string | null
          analyse_statut: string
          analyse_tentatives: number
          banque: string | null
          categorie: string | null
          categorie_suggeree: string | null
          champs_corriges: string[]
          created_at: string
          cree_par: string
          date_piece: string | null
          derniere_association: Json | null
          devise: string | null
          fournisseur: string | null
          id: string
          justificatif_id: string | null
          lisibilite: string | null
          mime: string
          montant_ht: number | null
          montant_ttc: number | null
          nom_fichier: string
          ocr_brut: Json | null
          ocr_path: string | null
          operation_id: string
          sens: string
          sha256: string
          storage_path: string
          taille: number
          transactions_ecartees: string[]
          tva_a_verifier: boolean
          tva_lignes: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analyse_debut?: string | null
          analyse_erreur?: string | null
          analyse_fin?: string | null
          analyse_modele?: string | null
          analyse_statut?: string
          analyse_tentatives?: number
          banque?: string | null
          categorie?: string | null
          categorie_suggeree?: string | null
          champs_corriges?: string[]
          created_at?: string
          cree_par: string
          date_piece?: string | null
          derniere_association?: Json | null
          devise?: string | null
          fournisseur?: string | null
          id?: string
          justificatif_id?: string | null
          lisibilite?: string | null
          mime: string
          montant_ht?: number | null
          montant_ttc?: number | null
          nom_fichier: string
          ocr_brut?: Json | null
          ocr_path?: string | null
          operation_id: string
          sens?: string
          sha256: string
          storage_path: string
          taille: number
          transactions_ecartees?: string[]
          tva_a_verifier?: boolean
          tva_lignes?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          analyse_debut?: string | null
          analyse_erreur?: string | null
          analyse_fin?: string | null
          analyse_modele?: string | null
          analyse_statut?: string
          analyse_tentatives?: number
          banque?: string | null
          categorie?: string | null
          categorie_suggeree?: string | null
          champs_corriges?: string[]
          created_at?: string
          cree_par?: string
          date_piece?: string | null
          derniere_association?: Json | null
          devise?: string | null
          fournisseur?: string | null
          id?: string
          justificatif_id?: string | null
          lisibilite?: string | null
          mime?: string
          montant_ht?: number | null
          montant_ttc?: number | null
          nom_fichier?: string
          ocr_brut?: Json | null
          ocr_path?: string | null
          operation_id?: string
          sens?: string
          sha256?: string
          storage_path?: string
          taille?: number
          transactions_ecartees?: string[]
          tva_a_verifier?: boolean
          tva_lignes?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "justificatif_captures_justificatif_id_fkey"
            columns: ["justificatif_id"]
            isOneToOne: false
            referencedRelation: "justificatifs"
            referencedColumns: ["id"]
          },
        ]
      }
      justificatifs: {
        Row: {
          categorie: string | null
          created_at: string
          date_operation: string | null
          description: string | null
          facture_id: string | null
          fournisseur: string | null
          id: string
          montant_ttc: number | null
          nom_fichier: string
          notes: string | null
          statut: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          categorie?: string | null
          created_at?: string
          date_operation?: string | null
          description?: string | null
          facture_id?: string | null
          fournisseur?: string | null
          id?: string
          montant_ttc?: number | null
          nom_fichier: string
          notes?: string | null
          statut?: string
          updated_at?: string
          url: string
        }
        Update: {
          categorie?: string | null
          created_at?: string
          date_operation?: string | null
          description?: string | null
          facture_id?: string | null
          fournisseur?: string | null
          id?: string
          montant_ttc?: number | null
          nom_fichier?: string
          notes?: string | null
          statut?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "justificatifs_facture_id_fkey"
            columns: ["facture_id"]
            isOneToOne: false
            referencedRelation: "factures"
            referencedColumns: ["id"]
          },
        ]
      }
      liens_mot_de_passe: {
        Row: {
          cree_le: string
          email: string
          expire_le: string
          id: string
          jeton_hash: string
          user_id: string
          utilise_le: string | null
        }
        ComputedFields: never
        Insert: {
          cree_le?: string
          email: string
          expire_le: string
          id?: string
          jeton_hash: string
          user_id: string
          utilise_le?: string | null
        }
        Update: {
          cree_le?: string
          email?: string
          expire_le?: string
          id?: string
          jeton_hash?: string
          user_id?: string
          utilise_le?: string | null
        }
        Relationships: []
      }
      live_participants: {
        Row: {
          apprenant_id: string | null
          device_token: string
          display_name: string
          id: string
          joined_at: string
          last_seen_at: string
          live_session_id: string
          score: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          device_token: string
          display_name: string
          id?: string
          joined_at?: string
          last_seen_at?: string
          live_session_id: string
          score?: number
        }
        Update: {
          apprenant_id?: string | null
          device_token?: string
          display_name?: string
          id?: string
          joined_at?: string
          last_seen_at?: string
          live_session_id?: string
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "live_participants_live_session_id_fkey"
            columns: ["live_session_id"]
            isOneToOne: false
            referencedRelation: "live_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_responses: {
        Row: {
          commentaire: string | null
          corrected_at: string | null
          corrected_by: string | null
          corrigee_manuellement: boolean
          created_at: string
          est_correcte: boolean | null
          id: string
          live_session_id: string
          participant_id: string
          points_max: number
          points_obtenus: number | null
          question_id: string
          question_index: number
          question_type: string
          reponse: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commentaire?: string | null
          corrected_at?: string | null
          corrected_by?: string | null
          corrigee_manuellement?: boolean
          created_at?: string
          est_correcte?: boolean | null
          id?: string
          live_session_id: string
          participant_id: string
          points_max?: number
          points_obtenus?: number | null
          question_id: string
          question_index?: number
          question_type?: string
          reponse?: string | null
          updated_at?: string
        }
        Update: {
          commentaire?: string | null
          corrected_at?: string | null
          corrected_by?: string | null
          corrigee_manuellement?: boolean
          created_at?: string
          est_correcte?: boolean | null
          id?: string
          live_session_id?: string
          participant_id?: string
          points_max?: number
          points_obtenus?: number | null
          question_id?: string
          question_index?: number
          question_type?: string
          reponse?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_responses_live_session_id_fkey"
            columns: ["live_session_id"]
            isOneToOne: false
            referencedRelation: "live_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_responses_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "live_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      live_sessions: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          current_index: number
          ended_at: string | null
          id: string
          masquer_noms: boolean
          questions_snapshot: NonNullable<Json>
          reveal_results: boolean
          source_label: string | null
          source_quiz_id: string | null
          statut: string
          titre: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          current_index?: number
          ended_at?: string | null
          id?: string
          masquer_noms?: boolean
          questions_snapshot?: NonNullable<Json>
          reveal_results?: boolean
          source_label?: string | null
          source_quiz_id?: string | null
          statut?: string
          titre?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          current_index?: number
          ended_at?: string | null
          id?: string
          masquer_noms?: boolean
          questions_snapshot?: NonNullable<Json>
          reveal_results?: boolean
          source_label?: string | null
          source_quiz_id?: string | null
          statut?: string
          titre?: string
          updated_at?: string
        }
        Relationships: []
      }
      module_acces_derogations: {
        Row: {
          apprenant_id: string
          created_at: string
          id: string
          module_id: number
          motif: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          id?: string
          module_id: number
          motif: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          id?: string
          module_id?: number
          motif?: string
        }
        Relationships: [
          {
            foreignKeyName: "module_acces_derogations_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      module_admin_audit_log: {
        Row: {
          action: string
          after_value: Json | null
          author_email: string | null
          author_user_id: string | null
          before_value: Json | null
          created_at: string
          exercice_id: string | null
          field: string | null
          id: string
          module_id: number
          module_nom: string | null
          origin: string | null
          question_id: string | null
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          after_value?: Json | null
          author_email?: string | null
          author_user_id?: string | null
          before_value?: Json | null
          created_at?: string
          exercice_id?: string | null
          field?: string | null
          id?: string
          module_id: number
          module_nom?: string | null
          origin?: string | null
          question_id?: string | null
          summary?: string | null
        }
        Update: {
          action?: string
          after_value?: Json | null
          author_email?: string | null
          author_user_id?: string | null
          before_value?: Json | null
          created_at?: string
          exercice_id?: string | null
          field?: string | null
          id?: string
          module_id?: number
          module_nom?: string | null
          origin?: string | null
          question_id?: string | null
          summary?: string | null
        }
        Relationships: []
      }
      module_change_notifications: {
        Row: {
          change_summary: string
          changed_at: string
          created_at: string
          id: string
          module_id: number
          module_nom: string
        }
        ComputedFields: never
        Insert: {
          change_summary: string
          changed_at?: string
          created_at?: string
          id?: string
          module_id: number
          module_nom: string
        }
        Update: {
          change_summary?: string
          changed_at?: string
          created_at?: string
          id?: string
          module_id?: number
          module_nom?: string
        }
        Relationships: []
      }
      module_completion_validations_admin: {
        Row: {
          apprenant_id: string
          auteur_role: string
          auteur_uid: string | null
          created_at: string
          id: string
          module_id: number
          motif: string
          preuves: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur_role: string
          auteur_uid?: string | null
          created_at?: string
          id?: string
          module_id: number
          motif: string
          preuves: NonNullable<Json>
        }
        Update: {
          apprenant_id?: string
          auteur_role?: string
          auteur_uid?: string | null
          created_at?: string
          id?: string
          module_id?: number
          motif?: string
          preuves?: NonNullable<Json>
        }
        Relationships: []
      }
      module_editor_state: {
        Row: {
          created_at: string
          deleted_cours: NonNullable<Json>
          deleted_exercices: NonNullable<Json>
          id: string
          module_data: NonNullable<Json>
          module_id: number
          source_fingerprint: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_cours?: NonNullable<Json>
          deleted_exercices?: NonNullable<Json>
          id?: string
          module_data?: NonNullable<Json>
          module_id: number
          source_fingerprint?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_cours?: NonNullable<Json>
          deleted_exercices?: NonNullable<Json>
          id?: string
          module_data?: NonNullable<Json>
          module_id?: number
          source_fingerprint?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      module_editor_state_reference_20260928: {
        Row: {
          captured_at: string | null
          deleted_cours: Json | null
          deleted_exercices: Json | null
          module_data: Json | null
          module_id: number | null
          source_fingerprint: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          captured_at?: string | null
          deleted_cours?: Json | null
          deleted_exercices?: Json | null
          module_data?: Json | null
          module_id?: number | null
          source_fingerprint?: string | null
          updated_at?: string | null
        }
        Update: {
          captured_at?: string | null
          deleted_cours?: Json | null
          deleted_exercices?: Json | null
          module_data?: Json | null
          module_id?: number | null
          source_fingerprint?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      module_notification_dismissals: {
        Row: {
          apprenant_id: string
          dismissed_at: string
          id: string
          notification_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          dismissed_at?: string
          id?: string
          notification_id: string
        }
        Update: {
          apprenant_id?: string
          dismissed_at?: string
          id?: string
          notification_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "module_notification_dismissals_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "module_notification_dismissals_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "module_change_notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      module_quiz_requis_serveur: {
        Row: {
          created_at: string
          exercice_id: number
          module_id: number
          module_parent: number | null
          motif: string
          ordre: number
          titre: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercice_id: number
          module_id: number
          module_parent?: number | null
          motif: string
          ordre: number
          titre: string
        }
        Update: {
          created_at?: string
          exercice_id?: number
          module_id?: number
          module_parent?: number | null
          motif?: string
          ordre?: number
          titre?: string
        }
        Relationships: []
      }
      module_regles_validation: {
        Row: {
          contient_questions: boolean | null
          module_id: number
          nom: string
          note: string | null
          protection_serveur: boolean
          regle_fin: string
          source_questions: string
          type_activite: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contient_questions?: boolean | null
          module_id: number
          nom: string
          note?: string | null
          protection_serveur?: boolean
          regle_fin: string
          source_questions?: string
          type_activite: string
          updated_at?: string
        }
        Update: {
          contient_questions?: boolean | null
          module_id?: number
          nom?: string
          note?: string | null
          protection_serveur?: boolean
          regle_fin?: string
          source_questions?: string
          type_activite?: string
          updated_at?: string
        }
        Relationships: []
      }
      notes_frais: {
        Row: {
          categorie: string | null
          created_at: string
          date_depense: string
          description: string
          fournisseur: string | null
          id: string
          montant: number
          nom_fichier: string | null
          notes: string | null
          statut: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          categorie?: string | null
          created_at?: string
          date_depense?: string
          description: string
          fournisseur?: string | null
          id?: string
          montant?: number
          nom_fichier?: string | null
          notes?: string | null
          statut?: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          categorie?: string | null
          created_at?: string
          date_depense?: string
          description?: string
          fournisseur?: string | null
          id?: string
          montant?: number
          nom_fichier?: string | null
          notes?: string | null
          statut?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: []
      }
      notifications_inscription: {
        Row: {
          apprenant_id: string | null
          cle: string
          cree_le: string
          destinataire: string
          email_accuse_id: string | null
          erreur: string | null
          maj_le: string
          nature: string
          statut: string
          sujet: string
          tentatives: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          cle: string
          cree_le?: string
          destinataire: string
          email_accuse_id?: string | null
          erreur?: string | null
          maj_le?: string
          nature: string
          statut?: string
          sujet: string
          tentatives?: number
        }
        Update: {
          apprenant_id?: string | null
          cle?: string
          cree_le?: string
          destinataire?: string
          email_accuse_id?: string | null
          erreur?: string | null
          maj_le?: string
          nature?: string
          statut?: string
          sujet?: string
          tentatives?: number
        }
        Relationships: []
      }
      onboarding_invitations: {
        Row: {
          apprenant_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          last_sent_at: string | null
          last_used_at: string | null
          revoked_at: string | null
          sent_count: number
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          last_sent_at?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          sent_count?: number
          token_hash: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          last_sent_at?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          sent_count?: number
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_invitations_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_invite_rate_limit: {
        Row: {
          created_at: string
          id: string
          ip_hash: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip_hash: string
          kind?: string
        }
        Update: {
          created_at?: string
          id?: string
          ip_hash?: string
          kind?: string
        }
        Relationships: []
      }
      onboarding_search_rate_limit: {
        Row: {
          attempts: number
          created_at: string
          id: string
          ip_hash: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          ip_hash: string
          window_start?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          ip_hash?: string
          window_start?: string
        }
        Relationships: []
      }
      operations_personnelles: {
        Row: {
          banque: string
          created_at: string
          cree_par: string | null
          date_operation: string
          id: string
          libelle: string
          montant: number
          rang: number
          releve_id: string
          solde: number | null
        }
        ComputedFields: never
        Insert: {
          banque: string
          created_at?: string
          cree_par?: string | null
          date_operation: string
          id?: string
          libelle?: string
          montant: number
          rang: number
          releve_id: string
          solde?: number | null
        }
        Update: {
          banque?: string
          created_at?: string
          cree_par?: string | null
          date_operation?: string
          id?: string
          libelle?: string
          montant?: number
          rang?: number
          releve_id?: string
          solde?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operations_personnelles_releve_id_fkey"
            columns: ["releve_id"]
            isOneToOne: false
            referencedRelation: "releves_bancaires"
            referencedColumns: ["id"]
          },
        ]
      }
      organismes: {
        Row: {
          adresse: string | null
          code_naf: string | null
          code_postal: string | null
          created_at: string
          email: string | null
          id: string
          nom: string
          numero_declaration: string | null
          numero_tva: string | null
          siret: string | null
          siret_complet: string | null
          telephone: string | null
          updated_at: string
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          code_naf?: string | null
          code_postal?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nom: string
          numero_declaration?: string | null
          numero_tva?: string | null
          siret?: string | null
          siret_complet?: string | null
          telephone?: string | null
          updated_at?: string
          ville?: string | null
        }
        Update: {
          adresse?: string | null
          code_naf?: string | null
          code_postal?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nom?: string
          numero_declaration?: string | null
          numero_tva?: string | null
          siret?: string | null
          siret_complet?: string | null
          telephone?: string | null
          updated_at?: string
          ville?: string | null
        }
        Relationships: []
      }
      parcours_prerequis_config: {
        Row: {
          actif: boolean
          active_le: string | null
          id: boolean
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          active_le?: string | null
          id?: boolean
          updated_at?: string
          version?: string
        }
        Update: {
          actif?: boolean
          active_le?: string | null
          id?: boolean
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      planning_pratique_config: {
        Row: {
          created_at: string
          date_pratique: string
          day_time_slots: NonNullable<Json>
          exam_date: string
          excluded_days: string[]
          extra_candidats: string[]
          extra_days: string[]
          id: string
          lettre_exclus_ids: string[] | null
          max_per_day: number
          max_per_day_map: NonNullable<Json>
          note_lettre_cma: string | null
          planning_end_date: string
          planning_start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_pratique: string
          day_time_slots?: NonNullable<Json>
          exam_date: string
          excluded_days?: string[]
          extra_candidats?: string[]
          extra_days?: string[]
          id?: string
          lettre_exclus_ids?: string[] | null
          max_per_day?: number
          max_per_day_map?: NonNullable<Json>
          note_lettre_cma?: string | null
          planning_end_date: string
          planning_start_date: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_pratique?: string
          day_time_slots?: NonNullable<Json>
          exam_date?: string
          excluded_days?: string[]
          extra_candidats?: string[]
          extra_days?: string[]
          id?: string
          lettre_exclus_ids?: string[] | null
          max_per_day?: number
          max_per_day_map?: NonNullable<Json>
          note_lettre_cma?: string | null
          planning_end_date?: string
          planning_start_date?: string
          updated_at?: string
        }
        Relationships: []
      }
      positionnement_rattrapage_commentaires_20261211: {
        Row: {
          charge_le: string
          commentaire_positionnement: NonNullable<Json>
          document_id: string
          md5_donnees_avant: string
          niveaux_rubriques: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          charge_le?: string
          commentaire_positionnement: NonNullable<Json>
          document_id: string
          md5_donnees_avant: string
          niveaux_rubriques: NonNullable<Json>
        }
        Update: {
          charge_le?: string
          commentaire_positionnement?: NonNullable<Json>
          document_id?: string
          md5_donnees_avant?: string
          niveaux_rubriques?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "positionnement_rattrapage_commentaires_2026121_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "positionnement_rattrapage_sauvegarde_20261211"
            referencedColumns: ["document_id"]
          },
        ]
      }
      positionnement_rattrapage_sauvegarde_20261211: {
        Row: {
          apprenant_id: string | null
          completed_at: string | null
          created_at: string | null
          document_id: string
          donnees: NonNullable<Json>
          md5_answers: string | null
          md5_donnees: string
          module_id: number | null
          sauvegarde_le: string
          titre: string | null
          type_document: string
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          completed_at?: string | null
          created_at?: string | null
          document_id: string
          donnees: NonNullable<Json>
          md5_answers?: string | null
          md5_donnees: string
          module_id?: number | null
          sauvegarde_le?: string
          titre?: string | null
          type_document: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          apprenant_id?: string | null
          completed_at?: string | null
          created_at?: string | null
          document_id?: string
          donnees?: NonNullable<Json>
          md5_answers?: string | null
          md5_donnees?: string
          module_id?: number | null
          sauvegarde_le?: string
          titre?: string | null
          type_document?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      pratique_candidate_note_revisions: {
        Row: {
          apprenant_id: string
          created_at: string
          created_by: string
          date_pratique: string
          exam_date: string
          id: string
          note: string
          operation_id: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          created_by?: string
          date_pratique?: string
          exam_date?: string
          id?: string
          note?: string
          operation_id: string
          revision?: number
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          created_by?: string
          date_pratique?: string
          exam_date?: string
          id?: string
          note?: string
          operation_id?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "pratique_candidate_note_revisions_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pratique_deplacements: {
        Row: {
          apprenant_id: string
          auteur: string | null
          cible_examen: string
          created_at: string
          id: string
          operation_id: string
          reservations_originales: NonNullable<Json>
          source_examen: string
          source_periode: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur?: string | null
          cible_examen: string
          created_at?: string
          id?: string
          operation_id: string
          reservations_originales?: NonNullable<Json>
          source_examen: string
          source_periode: string
        }
        Update: {
          apprenant_id?: string
          auteur?: string | null
          cible_examen?: string
          created_at?: string
          id?: string
          operation_id?: string
          reservations_originales?: NonNullable<Json>
          source_examen?: string
          source_periode?: string
        }
        Relationships: [
          {
            foreignKeyName: "pratique_deplacements_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      prerequis_signatures_verifiees: {
        Row: {
          apprenant_id: string
          document_id: string
          empreinte: string
          hauteur: number
          id: string
          largeur: number
          type_document: string
          verifie_le: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          document_id: string
          empreinte: string
          hauteur: number
          id?: string
          largeur: number
          type_document: string
          verifie_le?: string
        }
        Update: {
          apprenant_id?: string
          document_id?: string
          empreinte?: string
          hauteur?: number
          id?: string
          largeur?: number
          type_document?: string
          verifie_le?: string
        }
        Relationships: []
      }
      presentiel_heures_validees: {
        Row: {
          apprenant_id: string
          categorie: string | null
          created_at: string
          created_by: string | null
          date_presence: string | null
          heures: number
          id: string
          motif: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          categorie?: string | null
          created_at?: string
          created_by?: string | null
          date_presence?: string | null
          heures: number
          id?: string
          motif?: string | null
        }
        Update: {
          apprenant_id?: string
          categorie?: string | null
          created_at?: string
          created_by?: string | null
          date_presence?: string | null
          heures?: number
          id?: string
          motif?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "presentiel_heures_validees_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      presentiel_presence_creneaux: {
        Row: {
          apprenant_id: string
          auteur: string
          created_at: string
          creneau: string
          date_presence: string
          debut: string
          fin: string
          formateur_id: string | null
          formateur_nom: string | null
          id: string
          inscription_id: string
          justificatif: string
          justificatif_libelle: string | null
          minutes: number
          operation_id: string
          pdf_chemin: string
          remplace: string[]
          session_id: string
          validation_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur: string
          created_at?: string
          creneau: string
          date_presence: string
          debut: string
          fin: string
          formateur_id?: string | null
          formateur_nom?: string | null
          id?: string
          inscription_id: string
          justificatif: string
          justificatif_libelle?: string | null
          minutes: number
          operation_id: string
          pdf_chemin: string
          remplace?: string[]
          session_id: string
          validation_id: string
        }
        Update: {
          apprenant_id?: string
          auteur?: string
          created_at?: string
          creneau?: string
          date_presence?: string
          debut?: string
          fin?: string
          formateur_id?: string | null
          formateur_nom?: string | null
          id?: string
          inscription_id?: string
          justificatif?: string
          justificatif_libelle?: string | null
          minutes?: number
          operation_id?: string
          pdf_chemin?: string
          remplace?: string[]
          session_id?: string
          validation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "presentiel_presence_creneaux_validation_id_fkey"
            columns: ["validation_id"]
            isOneToOne: true
            referencedRelation: "presentiel_heures_validees"
            referencedColumns: ["id"]
          },
        ]
      }
      presentiel_validation_decisions: {
        Row: {
          action: string
          apprenant_id: string
          created_at: string
          created_by: string
          id: string
          motif: string
          operation_id: string
          original: NonNullable<Json>
          validation_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          action: string
          apprenant_id: string
          created_at?: string
          created_by: string
          id?: string
          motif: string
          operation_id: string
          original: NonNullable<Json>
          validation_id: string
          version: number
        }
        Update: {
          action?: string
          apprenant_id?: string
          created_at?: string
          created_by?: string
          id?: string
          motif?: string
          operation_id?: string
          original?: NonNullable<Json>
          validation_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "presentiel_validation_decisions_validation_id_fkey"
            columns: ["validation_id"]
            isOneToOne: false
            referencedRelation: "presentiel_heures_validees"
            referencedColumns: ["id"]
          },
        ]
      }
      prestataire_dossiers: {
        Row: {
          adresse: string | null
          commentaire_interne: string | null
          created_at: string
          created_by: string | null
          date_paiement: string | null
          date_prestation: string | null
          derniere_action_le: string | null
          description_prestation: string | null
          email: string | null
          est_test: boolean
          facture_montant_ht: number | null
          facture_montant_ttc: number | null
          facture_numero: string | null
          facture_recue_le: string | null
          facture_tva: number | null
          id: string
          mode_paiement: string | null
          montant_ht: number | null
          montant_paye: number | null
          montant_ttc: number | null
          numero_commande: string | null
          periode_debut: string | null
          periode_fin: string | null
          prestataire_nom: string | null
          prestataire_prenom: string | null
          raison_sociale: string | null
          reference: string | null
          reference_paiement: string | null
          siren: string | null
          siret: string | null
          statut: string
          telephone: string | null
          tva: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          commentaire_interne?: string | null
          created_at?: string
          created_by?: string | null
          date_paiement?: string | null
          date_prestation?: string | null
          derniere_action_le?: string | null
          description_prestation?: string | null
          email?: string | null
          est_test?: boolean
          facture_montant_ht?: number | null
          facture_montant_ttc?: number | null
          facture_numero?: string | null
          facture_recue_le?: string | null
          facture_tva?: number | null
          id?: string
          mode_paiement?: string | null
          montant_ht?: number | null
          montant_paye?: number | null
          montant_ttc?: number | null
          numero_commande?: string | null
          periode_debut?: string | null
          periode_fin?: string | null
          prestataire_nom?: string | null
          prestataire_prenom?: string | null
          raison_sociale?: string | null
          reference?: string | null
          reference_paiement?: string | null
          siren?: string | null
          siret?: string | null
          statut?: string
          telephone?: string | null
          tva?: number | null
          updated_at?: string
        }
        Update: {
          adresse?: string | null
          commentaire_interne?: string | null
          created_at?: string
          created_by?: string | null
          date_paiement?: string | null
          date_prestation?: string | null
          derniere_action_le?: string | null
          description_prestation?: string | null
          email?: string | null
          est_test?: boolean
          facture_montant_ht?: number | null
          facture_montant_ttc?: number | null
          facture_numero?: string | null
          facture_recue_le?: string | null
          facture_tva?: number | null
          id?: string
          mode_paiement?: string | null
          montant_ht?: number | null
          montant_paye?: number | null
          montant_ttc?: number | null
          numero_commande?: string | null
          periode_debut?: string | null
          periode_fin?: string | null
          prestataire_nom?: string | null
          prestataire_prenom?: string | null
          raison_sociale?: string | null
          reference?: string | null
          reference_paiement?: string | null
          siren?: string | null
          siret?: string | null
          statut?: string
          telephone?: string | null
          tva?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      prestataire_email_templates: {
        Row: {
          corps: string
          id: string
          objet: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          corps?: string
          id: string
          objet?: string
          updated_at?: string
        }
        Update: {
          corps?: string
          id?: string
          objet?: string
          updated_at?: string
        }
        Relationships: []
      }
      prestataire_envois: {
        Row: {
          corps_html: string
          created_at: string
          declenche_par: string | null
          declenche_par_email: string | null
          destinataire_email: string
          destinataire_nom: string | null
          dossier_id: string
          envoye_le: string | null
          erreur: string | null
          id: string
          objet: string
          provider_message_id: string | null
          statut: string
          type_envoi: string
        }
        ComputedFields: never
        Insert: {
          corps_html: string
          created_at?: string
          declenche_par?: string | null
          declenche_par_email?: string | null
          destinataire_email: string
          destinataire_nom?: string | null
          dossier_id: string
          envoye_le?: string | null
          erreur?: string | null
          id?: string
          objet: string
          provider_message_id?: string | null
          statut?: string
          type_envoi?: string
        }
        Update: {
          corps_html?: string
          created_at?: string
          declenche_par?: string | null
          declenche_par_email?: string | null
          destinataire_email?: string
          destinataire_nom?: string | null
          dossier_id?: string
          envoye_le?: string | null
          erreur?: string | null
          id?: string
          objet?: string
          provider_message_id?: string | null
          statut?: string
          type_envoi?: string
        }
        Relationships: [
          {
            foreignKeyName: "prestataire_envois_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "prestataire_dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      prestataire_historique: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          dossier_id: string
          id: string
          utilisateur: string | null
          utilisateur_email: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          dossier_id: string
          id?: string
          utilisateur?: string | null
          utilisateur_email?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          dossier_id?: string
          id?: string
          utilisateur?: string | null
          utilisateur_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prestataire_historique_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "prestataire_dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      prestataire_pieces: {
        Row: {
          chemin: string
          content_type: string | null
          created_at: string
          created_by: string | null
          dossier_id: string
          id: string
          nom_fichier: string | null
          taille: number | null
          titre: string | null
          type_piece: string
        }
        ComputedFields: never
        Insert: {
          chemin: string
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          dossier_id: string
          id?: string
          nom_fichier?: string | null
          taille?: number | null
          titre?: string | null
          type_piece?: string
        }
        Update: {
          chemin?: string
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          dossier_id?: string
          id?: string
          nom_fichier?: string | null
          taille?: number | null
          titre?: string | null
          type_piece?: string
        }
        Relationships: [
          {
            foreignKeyName: "prestataire_pieces_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "prestataire_dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string | null
          email: string | null
          full_name: string | null
          id: string
          role: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          role?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          role?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      qrc_bareme_restaure: {
        Row: {
          bareme: number
          created_at: string
          mention: string
          nb_preuves: number
          preuves: NonNullable<Json>
          qrc_instance_id: string
        }
        ComputedFields: never
        Insert: {
          bareme: number
          created_at?: string
          mention?: string
          nb_preuves: number
          preuves: NonNullable<Json>
          qrc_instance_id: string
        }
        Update: {
          bareme?: number
          created_at?: string
          mention?: string
          nb_preuves?: number
          preuves?: NonNullable<Json>
          qrc_instance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qrc_bareme_restaure_qrc_instance_id_fkey"
            columns: ["qrc_instance_id"]
            isOneToOne: true
            referencedRelation: "qrc_instances_v2"
            referencedColumns: ["qrc_instance_id"]
          },
        ]
      }
      qrc_commentaires_rapides: {
        Row: {
          archive: boolean
          created_at: string
          created_by: string
          id: string
          texte: string
          updated_at: string
          updated_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          archive?: boolean
          created_at?: string
          created_by?: string
          id?: string
          texte: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Update: {
          archive?: boolean
          created_at?: string
          created_by?: string
          id?: string
          texte?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: []
      }
      qrc_correction_events: {
        Row: {
          apprenant_id: string
          attempt_id: string
          commentaire: string | null
          correction_event_id: number
          corrige_email: string | null
          corrige_par: string | null
          created_at: string
          etat_nouveau: string
          etat_precedent: string | null
          note_nouvelle: number | null
          note_precedente: number | null
          operation_id: string | null
          qrc_instance_id: string
          question_id: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          commentaire?: string | null
          correction_event_id?: never
          corrige_email?: string | null
          corrige_par?: string | null
          created_at?: string
          etat_nouveau: string
          etat_precedent?: string | null
          note_nouvelle?: number | null
          note_precedente?: number | null
          operation_id?: string | null
          qrc_instance_id: string
          question_id: string
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          commentaire?: string | null
          correction_event_id?: never
          corrige_email?: string | null
          corrige_par?: string | null
          created_at?: string
          etat_nouveau?: string
          etat_precedent?: string | null
          note_nouvelle?: number | null
          note_precedente?: number | null
          operation_id?: string | null
          qrc_instance_id?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qrc_correction_events_qrc_instance_id_fkey"
            columns: ["qrc_instance_id"]
            isOneToOne: false
            referencedRelation: "qrc_instances_v2"
            referencedColumns: ["qrc_instance_id"]
          },
        ]
      }
      qrc_engine_flags: {
        Row: {
          created_at: string
          enabled: boolean
          note: string | null
          quiz_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          note?: string | null
          quiz_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          note?: string | null
          quiz_id?: string
        }
        Relationships: []
      }
      qrc_historique_corrections: {
        Row: {
          acteur: string
          apprenant_id: string
          bareme: number
          commentaire: string
          correction_precedente: Json | null
          created_at: string
          id: string
          matiere_id: string | null
          note: number
          note_precedente: number | null
          note20_apres: number | null
          note20_avant: number | null
          operation_id: string
          provenance: string
          question_id: string
          quiz_id: string
          reconnaissance: string | null
          result_id: string
          reussi_apres: boolean | null
          reussi_avant: boolean | null
          revision: number
          score_apres: number | null
          score_avant: number | null
          tentative: number | null
        }
        ComputedFields: never
        Insert: {
          acteur: string
          apprenant_id: string
          bareme: number
          commentaire?: string
          correction_precedente?: Json | null
          created_at?: string
          id?: string
          matiere_id?: string | null
          note: number
          note_precedente?: number | null
          note20_apres?: number | null
          note20_avant?: number | null
          operation_id: string
          provenance: string
          question_id: string
          quiz_id: string
          reconnaissance?: string | null
          result_id: string
          reussi_apres?: boolean | null
          reussi_avant?: boolean | null
          revision?: number
          score_apres?: number | null
          score_avant?: number | null
          tentative?: number | null
        }
        Update: {
          acteur?: string
          apprenant_id?: string
          bareme?: number
          commentaire?: string
          correction_precedente?: Json | null
          created_at?: string
          id?: string
          matiere_id?: string | null
          note?: number
          note_precedente?: number | null
          note20_apres?: number | null
          note20_avant?: number | null
          operation_id?: string
          provenance?: string
          question_id?: string
          quiz_id?: string
          reconnaissance?: string | null
          result_id?: string
          reussi_apres?: boolean | null
          reussi_avant?: boolean | null
          revision?: number
          score_apres?: number | null
          score_avant?: number | null
          tentative?: number | null
        }
        Relationships: []
      }
      qrc_historique_liaisons_remise: {
        Row: {
          apprenant_id: string
          created_at: string
          empreinte_reponses_remise: string
          empreinte_reponses_resultat: string
          empreinte_snapshot: string
          evenements_journal: number
          exercice_id: string
          id: string
          matiere_id: string
          motif: string
          quiz_id: string
          remise_id: string
          result_id: string
          tentative_remise: number
          tentative_resultat: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          empreinte_reponses_remise: string
          empreinte_reponses_resultat: string
          empreinte_snapshot: string
          evenements_journal: number
          exercice_id: string
          id?: string
          matiere_id: string
          motif: string
          quiz_id: string
          remise_id: string
          result_id: string
          tentative_remise: number
          tentative_resultat: number
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          empreinte_reponses_remise?: string
          empreinte_reponses_resultat?: string
          empreinte_snapshot?: string
          evenements_journal?: number
          exercice_id?: string
          id?: string
          matiere_id?: string
          motif?: string
          quiz_id?: string
          remise_id?: string
          result_id?: string
          tentative_remise?: number
          tentative_resultat?: number
        }
        Relationships: []
      }
      qrc_ia_budget_config: {
        Row: {
          eur_par_credit: number
          id: boolean
          plafond_eur: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          eur_par_credit?: number
          id?: boolean
          plafond_eur?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          eur_par_credit?: number
          id?: boolean
          plafond_eur?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      qrc_ia_budget_reservations: {
        Row: {
          created_at: string
          id: string
          mois: string
          reel_eur: number | null
          ref: string
          regle_at: string | null
          reserve_eur: number
          source: string
          statut: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mois: string
          reel_eur?: number | null
          ref: string
          regle_at?: string | null
          reserve_eur: number
          source: string
          statut?: string
        }
        Update: {
          created_at?: string
          id?: string
          mois?: string
          reel_eur?: number | null
          ref?: string
          regle_at?: string | null
          reserve_eur?: number
          source?: string
          statut?: string
        }
        Relationships: []
      }
      qrc_ia_config: {
        Row: {
          actif: boolean
          actif_depuis: string | null
          id: boolean
          modele: string
          pause_depuis: string | null
          pause_motif: string | null
          updated_at: string
          updated_by: string | null
          updated_email: string | null
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          actif_depuis?: string | null
          id?: boolean
          modele?: string
          pause_depuis?: string | null
          pause_motif?: string | null
          updated_at?: string
          updated_by?: string | null
          updated_email?: string | null
        }
        Update: {
          actif?: boolean
          actif_depuis?: string | null
          id?: boolean
          modele?: string
          pause_depuis?: string | null
          pause_motif?: string | null
          updated_at?: string
          updated_by?: string | null
          updated_email?: string | null
        }
        Relationships: []
      }
      qrc_ia_corrections: {
        Row: {
          apprenant_id: string
          attempt_id: string
          bareme: number | null
          cle_idempotence: string
          cout_estime: number | null
          created_at: string
          exam_id: string | null
          http_status: number | null
          id: string
          justification: string | null
          matiere: string | null
          modele: string | null
          motif: string | null
          note: number | null
          qrc_instance_id: string
          question_id: string
          reponse_hash: string
          run_id: string | null
          statut: string
          termine_at: string | null
          trace: Json | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          bareme?: number | null
          cle_idempotence: string
          cout_estime?: number | null
          created_at?: string
          exam_id?: string | null
          http_status?: number | null
          id?: string
          justification?: string | null
          matiere?: string | null
          modele?: string | null
          motif?: string | null
          note?: number | null
          qrc_instance_id: string
          question_id: string
          reponse_hash: string
          run_id?: string | null
          statut?: string
          termine_at?: string | null
          trace?: Json | null
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          bareme?: number | null
          cle_idempotence?: string
          cout_estime?: number | null
          created_at?: string
          exam_id?: string | null
          http_status?: number | null
          id?: string
          justification?: string | null
          matiere?: string | null
          modele?: string | null
          motif?: string | null
          note?: number | null
          qrc_instance_id?: string
          question_id?: string
          reponse_hash?: string
          run_id?: string | null
          statut?: string
          termine_at?: string | null
          trace?: Json | null
        }
        Relationships: []
      }
      qrc_ia_rattrapages_historiques: {
        Row: {
          apprenant_id: string
          attempt_id: string
          autorise_par: string | null
          created_at: string
          exam_id: string
          matiere_id: string
          motif: string
          result_id: string
          tentative: number | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          autorise_par?: string | null
          created_at?: string
          exam_id: string
          matiere_id: string
          motif: string
          result_id: string
          tentative?: number | null
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          autorise_par?: string | null
          created_at?: string
          exam_id?: string
          matiere_id?: string
          motif?: string
          result_id?: string
          tentative?: number | null
        }
        Relationships: []
      }
      qrc_ia_reprise_exceptionnelle_constats: {
        Row: {
          attempt_id: string
          autorisation: string
          constate_at: string
          correction_id: string
          passerelle_duree_ms: number
          passerelle_fin_at: string
          passerelle_jetons_sortie: number
          passerelle_log_id: string
          passerelle_run_id: string
          passerelle_statut: number
          qrc_instance_id: string
          reponse_hash: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          autorisation: string
          constate_at?: string
          correction_id: string
          passerelle_duree_ms: number
          passerelle_fin_at: string
          passerelle_jetons_sortie: number
          passerelle_log_id: string
          passerelle_run_id: string
          passerelle_statut: number
          qrc_instance_id: string
          reponse_hash: string
        }
        Update: {
          attempt_id?: string
          autorisation?: string
          constate_at?: string
          correction_id?: string
          passerelle_duree_ms?: number
          passerelle_fin_at?: string
          passerelle_jetons_sortie?: number
          passerelle_log_id?: string
          passerelle_run_id?: string
          passerelle_statut?: number
          qrc_instance_id?: string
          reponse_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "qrc_ia_reprise_exceptionnelle_constats_qrc_instance_id_fkey"
            columns: ["qrc_instance_id"]
            isOneToOne: true
            referencedRelation: "qrc_instances_v2"
            referencedColumns: ["qrc_instance_id"]
          },
        ]
      }
      qrc_ia_reprises: {
        Row: {
          base: NonNullable<Json>
          created_at: string
          exceptionnelle: boolean
          http_status: number | null
          id: string
          lease_until: string
          message: string | null
          numero: number
          qrc_instance_id: string
          resultat: Json | null
          run_id: string | null
          statut: string
          termine_at: string | null
          trace: Json | null
        }
        ComputedFields: never
        Insert: {
          base: NonNullable<Json>
          created_at?: string
          exceptionnelle?: boolean
          http_status?: number | null
          id?: string
          lease_until?: string
          message?: string | null
          numero?: number
          qrc_instance_id: string
          resultat?: Json | null
          run_id?: string | null
          statut?: string
          termine_at?: string | null
          trace?: Json | null
        }
        Update: {
          base?: NonNullable<Json>
          created_at?: string
          exceptionnelle?: boolean
          http_status?: number | null
          id?: string
          lease_until?: string
          message?: string | null
          numero?: number
          qrc_instance_id?: string
          resultat?: Json | null
          run_id?: string | null
          statut?: string
          termine_at?: string | null
          trace?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "qrc_ia_reprises_qrc_instance_id_fkey"
            columns: ["qrc_instance_id"]
            isOneToOne: false
            referencedRelation: "qrc_instances_v2"
            referencedColumns: ["qrc_instance_id"]
          },
        ]
      }
      qrc_ia_suites: {
        Row: {
          attempt_id: string
          created_at: string
          dernier_code: string | null
          dernier_run_id: string | null
          dispatches: number
          lease_until: string | null
          maj_at: string | null
          message: string | null
          next_at: string
          origine: string | null
          remaining: number
          statut: string
          token: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          created_at?: string
          dernier_code?: string | null
          dernier_run_id?: string | null
          dispatches?: number
          lease_until?: string | null
          maj_at?: string | null
          message?: string | null
          next_at?: string
          origine?: string | null
          remaining?: number
          statut?: string
          token?: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          dernier_code?: string | null
          dernier_run_id?: string | null
          dispatches?: number
          lease_until?: string | null
          maj_at?: string | null
          message?: string | null
          next_at?: string
          origine?: string | null
          remaining?: number
          statut?: string
          token?: string
        }
        Relationships: []
      }
      qrc_instances: {
        Row: {
          apprenant_id: string
          attempt_id: string
          commentaire: string | null
          corrected_at: string | null
          corrected_by: string | null
          created_at: string
          etat: Database["public"]["Enums"]["qrc_instance_etat"]
          id: string
          matiere_id: string
          points_max: number
          points_obtenus: number | null
          question_id: string
          quiz_id: string
          reponse_eleve: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          commentaire?: string | null
          corrected_at?: string | null
          corrected_by?: string | null
          created_at?: string
          etat?: Database["public"]["Enums"]["qrc_instance_etat"]
          id?: string
          matiere_id: string
          points_max?: number
          points_obtenus?: number | null
          question_id: string
          quiz_id: string
          reponse_eleve?: string
          updated_at?: string
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          commentaire?: string | null
          corrected_at?: string | null
          corrected_by?: string | null
          created_at?: string
          etat?: Database["public"]["Enums"]["qrc_instance_etat"]
          id?: string
          matiere_id?: string
          points_max?: number
          points_obtenus?: number | null
          question_id?: string
          quiz_id?: string
          reponse_eleve?: string
          updated_at?: string
        }
        Relationships: []
      }
      qrc_instances_v2: {
        Row: {
          apprenant_id: string
          attempt_id: string
          corrige_at: string | null
          corrige_email: string | null
          corrige_par: string | null
          created_at: string
          etat: string
          note: number | null
          qrc_instance_id: string
          question_id: string
          reponse: Json | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          corrige_at?: string | null
          corrige_email?: string | null
          corrige_par?: string | null
          created_at?: string
          etat?: string
          note?: number | null
          qrc_instance_id?: string
          question_id: string
          reponse?: Json | null
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          corrige_at?: string | null
          corrige_email?: string | null
          corrige_par?: string | null
          created_at?: string
          etat?: string
          note?: number | null
          qrc_instance_id?: string
          question_id?: string
          reponse?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "qrc_instances_v2_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "exam_attempts_v2"
            referencedColumns: ["attempt_id"]
          },
        ]
      }
      qrc_practice_answer_events: {
        Row: {
          answer: NonNullable<Json>
          attempt_id: string
          id: string
          operation_id: string
          question_key: string
          revision: number
          saved_at: string
        }
        ComputedFields: never
        Insert: {
          answer: NonNullable<Json>
          attempt_id: string
          id?: string
          operation_id: string
          question_key: string
          revision: number
          saved_at?: string
        }
        Update: {
          answer?: NonNullable<Json>
          attempt_id?: string
          id?: string
          operation_id?: string
          question_key?: string
          revision?: number
          saved_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qrc_practice_answer_events_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "qrc_practice_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      qrc_practice_attempts: {
        Row: {
          created_at: string
          id: string
          manifest: NonNullable<Json>
          opening_operation: string
          owner_id: string
          quiz: string
          revision: number
          saved_at: string | null
          submit_operation: string | null
          submitted_answers: Json | null
          submitted_at: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          manifest?: NonNullable<Json>
          opening_operation: string
          owner_id: string
          quiz: string
          revision?: number
          saved_at?: string | null
          submit_operation?: string | null
          submitted_answers?: Json | null
          submitted_at?: string | null
          version: string
        }
        Update: {
          created_at?: string
          id?: string
          manifest?: NonNullable<Json>
          opening_operation?: string
          owner_id?: string
          quiz?: string
          revision?: number
          saved_at?: string | null
          submit_operation?: string | null
          submitted_answers?: Json | null
          submitted_at?: string | null
          version?: string
        }
        Relationships: []
      }
      qrc_taxi_ia_gate: {
        Row: {
          http_status: number | null
          id: boolean
          message: string | null
          paused: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          http_status?: number | null
          id?: boolean
          message?: string | null
          paused?: boolean
          updated_at?: string
        }
        Update: {
          http_status?: number | null
          id?: boolean
          message?: string | null
          paused?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      qrc_taxi_ia_receipts: {
        Row: {
          answer_hash: string
          attempt: number
          created_at: string
          error_message: string | null
          finished_at: string | null
          http_status: number | null
          id: string
          identity_hash: string
          question_id: number
          quiz: string
          result: Json | null
          retry_at: string | null
          run_id: string | null
          status: string
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          answer_hash: string
          attempt?: number
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          identity_hash: string
          question_id: number
          quiz: string
          result?: Json | null
          retry_at?: string | null
          run_id?: string | null
          status?: string
          user_id: string
          version: string
        }
        Update: {
          answer_hash?: string
          attempt?: number
          created_at?: string
          error_message?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          identity_hash?: string
          question_id?: number
          quiz?: string
          result?: Json | null
          retry_at?: string | null
          run_id?: string | null
          status?: string
          user_id?: string
          version?: string
        }
        Relationships: []
      }
      qrc_verification_demandes: {
        Row: {
          apprenant_id: string
          attempt_id: string
          created_at: string
          id: string
          note_finale: number | null
          note_ia: number | null
          qrc_instance_id: string
          question_id: string
          statut: string
          traitee_at: string | null
          traitee_email: string | null
          traitee_par: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          attempt_id: string
          created_at?: string
          id?: string
          note_finale?: number | null
          note_ia?: number | null
          qrc_instance_id: string
          question_id: string
          statut?: string
          traitee_at?: string | null
          traitee_email?: string | null
          traitee_par?: string | null
        }
        Update: {
          apprenant_id?: string
          attempt_id?: string
          created_at?: string
          id?: string
          note_finale?: number | null
          note_ia?: number | null
          qrc_instance_id?: string
          question_id?: string
          statut?: string
          traitee_at?: string | null
          traitee_email?: string | null
          traitee_par?: string | null
        }
        Relationships: []
      }
      qualiopi_adaptations: {
        Row: {
          adaptation: string
          besoin: string
          created_at: string
          created_by: string
          date_decision: string
          date_mise_en_place: string
          id: string
          mise_en_oeuvre_confirmee: boolean
          preuve_application: string
          responsable: string
          session_reference: string
          stagiaire_reference: string
          suite: string
          validation: string
          verification_efficacite: string
        }
        ComputedFields: never
        Insert: {
          adaptation: string
          besoin: string
          created_at?: string
          created_by?: string
          date_decision: string
          date_mise_en_place: string
          id?: string
          mise_en_oeuvre_confirmee?: boolean
          preuve_application: string
          responsable: string
          session_reference: string
          stagiaire_reference: string
          suite: string
          validation: string
          verification_efficacite: string
        }
        Update: {
          adaptation?: string
          besoin?: string
          created_at?: string
          created_by?: string
          date_decision?: string
          date_mise_en_place?: string
          id?: string
          mise_en_oeuvre_confirmee?: boolean
          preuve_application?: string
          responsable?: string
          session_reference?: string
          stagiaire_reference?: string
          suite?: string
          validation?: string
          verification_efficacite?: string
        }
        Relationships: []
      }
      qualiopi_audits: {
        Row: {
          auditeur: string
          constat: string
          created_at: string
          created_by: string | null
          date_audit: string
          heure_debut: string
          heure_fin: string
          id: string
          lieu: string
          note: string
          organisme: string
          prix_ht: number | null
          prix_ttc: number | null
          type_audit: string
        }
        ComputedFields: never
        Insert: {
          auditeur?: string
          constat?: string
          created_at?: string
          created_by?: string | null
          date_audit: string
          heure_debut?: string
          heure_fin?: string
          id?: string
          lieu?: string
          note?: string
          organisme?: string
          prix_ht?: number | null
          prix_ttc?: number | null
          type_audit?: string
        }
        Update: {
          auditeur?: string
          constat?: string
          created_at?: string
          created_by?: string | null
          date_audit?: string
          heure_debut?: string
          heure_fin?: string
          id?: string
          lieu?: string
          note?: string
          organisme?: string
          prix_ht?: number | null
          prix_ttc?: number | null
          type_audit?: string
        }
        Relationships: []
      }
      qualiopi_collecte_config: {
        Row: {
          cle: string
          id: number
          lot_max: number
          retention_journal_jours: number
        }
        ComputedFields: never
        Insert: {
          cle?: string
          id?: number
          lot_max?: number
          retention_journal_jours?: number
        }
        Update: {
          cle?: string
          id?: number
          lot_max?: number
          retention_journal_jours?: number
        }
        Relationships: []
      }
      qualiopi_collecte_empreintes: {
        Row: {
          created_at: string
          origine: string
          preuve_id: string | null
          regle: string
          source_id: string
          version_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          origine: string
          preuve_id?: string | null
          regle: string
          source_id: string
          version_hash: string
        }
        Update: {
          created_at?: string
          origine?: string
          preuve_id?: string | null
          regle?: string
          source_id?: string
          version_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "qualiopi_collecte_empreintes_preuve_id_fkey"
            columns: ["preuve_id"]
            isOneToOne: false
            referencedRelation: "qualiopi_preuves"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualiopi_collecte_empreintes_regle_fkey"
            columns: ["regle"]
            isOneToOne: false
            referencedRelation: "qualiopi_collecte_regles"
            referencedColumns: ["code"]
          },
        ]
      }
      qualiopi_collecte_executions: {
        Row: {
          compteurs: NonNullable<Json>
          debut: string
          declencheur: string
          erreur: string | null
          fin: string | null
          id: string
          statut: string
        }
        ComputedFields: never
        Insert: {
          compteurs?: NonNullable<Json>
          debut?: string
          declencheur: string
          erreur?: string | null
          fin?: string | null
          id?: string
          statut?: string
        }
        Update: {
          compteurs?: NonNullable<Json>
          debut?: string
          declencheur?: string
          erreur?: string | null
          fin?: string | null
          id?: string
          statut?: string
        }
        Relationships: []
      }
      qualiopi_collecte_file: {
        Row: {
          cree_le: string
          derniere_erreur: string | null
          id: number
          regle: string
          source_id: string
          statut: string
          tentatives: number
          traite_le: string | null
        }
        ComputedFields: never
        Insert: {
          cree_le?: string
          derniere_erreur?: string | null
          id?: never
          regle: string
          source_id: string
          statut?: string
          tentatives?: number
          traite_le?: string | null
        }
        Update: {
          cree_le?: string
          derniere_erreur?: string | null
          id?: never
          regle?: string
          source_id?: string
          statut?: string
          tentatives?: number
          traite_le?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qualiopi_collecte_file_regle_fkey"
            columns: ["regle"]
            isOneToOne: false
            referencedRelation: "qualiopi_collecte_regles"
            referencedColumns: ["code"]
          },
        ]
      }
      qualiopi_collecte_journal: {
        Row: {
          action: string
          created_at: string
          detail: string | null
          execution_id: string | null
          id: number
          preuve_id: string | null
          regle: string | null
          source_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          detail?: string | null
          execution_id?: string | null
          id?: never
          preuve_id?: string | null
          regle?: string | null
          source_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          detail?: string | null
          execution_id?: string | null
          id?: never
          preuve_id?: string | null
          regle?: string | null
          source_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qualiopi_collecte_journal_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "qualiopi_collecte_executions"
            referencedColumns: ["id"]
          },
        ]
      }
      qualiopi_collecte_regles: {
        Row: {
          actif: boolean
          code: string
          curseur: string | null
          derniere_erreur: string | null
          derniere_execution: string | null
          description: string | null
          indicateurs: number[]
          libelle: string
          sensible: boolean
          source_table: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          code: string
          curseur?: string | null
          derniere_erreur?: string | null
          derniere_execution?: string | null
          description?: string | null
          indicateurs: number[]
          libelle: string
          sensible?: boolean
          source_table: string
          updated_at?: string
        }
        Update: {
          actif?: boolean
          code?: string
          curseur?: string | null
          derniere_erreur?: string | null
          derniere_execution?: string | null
          description?: string | null
          indicateurs?: number[]
          libelle?: string
          sensible?: boolean
          source_table?: string
          updated_at?: string
        }
        Relationships: []
      }
      qualiopi_indicateurs_etat: {
        Row: {
          applicable: boolean
          commentaire_auditeur: string | null
          created_at: string
          date_verification: string | null
          id: string
          indicateur: number
          maj_annuelle: boolean
          points_vigilance: string | null
          remarques: string | null
          responsable: string | null
          script_auditeur: string | null
          statut: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicable?: boolean
          commentaire_auditeur?: string | null
          created_at?: string
          date_verification?: string | null
          id?: string
          indicateur: number
          maj_annuelle?: boolean
          points_vigilance?: string | null
          remarques?: string | null
          responsable?: string | null
          script_auditeur?: string | null
          statut?: string
          updated_at?: string
        }
        Update: {
          applicable?: boolean
          commentaire_auditeur?: string | null
          created_at?: string
          date_verification?: string | null
          id?: string
          indicateur?: number
          maj_annuelle?: boolean
          points_vigilance?: string | null
          remarques?: string | null
          responsable?: string | null
          script_auditeur?: string | null
          statut?: string
          updated_at?: string
        }
        Relationships: []
      }
      qualiopi_liens_cpf: {
        Row: {
          id: string
          intitule: string
          revision: number
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          id: string
          intitule: string
          revision?: number
          updated_at?: string
          url: string
        }
        Update: {
          id?: string
          intitule?: string
          revision?: number
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      qualiopi_matrice_correspondance: {
        Row: {
          competence_officielle: string
          contenu_cours: string
          couverture: string
          created_at: string
          evaluation_quiz: string
          id: string
          matiere: string
          observations: string
          preuve_id: string
          ref_key: string
          reference_diapos: string
          referentiel_url: string
          source_modele: string
          verification_source: string | null
          verifie_le: string | null
        }
        ComputedFields: never
        Insert: {
          competence_officielle: string
          contenu_cours?: string
          couverture?: string
          created_at?: string
          evaluation_quiz?: string
          id?: string
          matiere: string
          observations?: string
          preuve_id: string
          ref_key: string
          reference_diapos?: string
          referentiel_url?: string
          source_modele?: string
          verification_source?: string | null
          verifie_le?: string | null
        }
        Update: {
          competence_officielle?: string
          contenu_cours?: string
          couverture?: string
          created_at?: string
          evaluation_quiz?: string
          id?: string
          matiere?: string
          observations?: string
          preuve_id?: string
          ref_key?: string
          reference_diapos?: string
          referentiel_url?: string
          source_modele?: string
          verification_source?: string | null
          verifie_le?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qualiopi_matrice_correspondance_preuve_id_fkey"
            columns: ["preuve_id"]
            isOneToOne: false
            referencedRelation: "qualiopi_preuves"
            referencedColumns: ["id"]
          },
        ]
      }
      qualiopi_notes_audit: {
        Row: {
          audit_id: string | null
          contenu: string
          created_at: string
          created_by: string | null
          fichiers: NonNullable<Json>
          id: string
          indicateur: number
        }
        ComputedFields: never
        Insert: {
          audit_id?: string | null
          contenu?: string
          created_at?: string
          created_by?: string | null
          fichiers?: NonNullable<Json>
          id?: string
          indicateur: number
        }
        Update: {
          audit_id?: string | null
          contenu?: string
          created_at?: string
          created_by?: string | null
          fichiers?: NonNullable<Json>
          id?: string
          indicateur?: number
        }
        Relationships: [
          {
            foreignKeyName: "qualiopi_notes_audit_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "qualiopi_prochains_audits"
            referencedColumns: ["id"]
          },
        ]
      }
      qualiopi_preuve_liens: {
        Row: {
          created_at: string
          id: string
          indicateur: number
          justification: string | null
          preuve_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          indicateur: number
          justification?: string | null
          preuve_id: string
        }
        Update: {
          created_at?: string
          id?: string
          indicateur?: number
          justification?: string | null
          preuve_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qualiopi_preuve_liens_preuve_id_fkey"
            columns: ["preuve_id"]
            isOneToOne: false
            referencedRelation: "qualiopi_preuves"
            referencedColumns: ["id"]
          },
        ]
      }
      qualiopi_preuves: {
        Row: {
          apercus: NonNullable<Json>
          archivee: boolean
          archivee_le: string | null
          ce_que_demontre: string | null
          collecte_empreinte: string | null
          collecte_regle: string | null
          collectee_le: string | null
          created_at: string
          created_by: string | null
          date_evenement: string | null
          date_preuve: string | null
          description: string | null
          emplacement: string | null
          fichiers: NonNullable<Json>
          id: string
          lien_url: string | null
          ref_key: string | null
          remarque_interne: string | null
          remplace_preuve_id: string | null
          source_id: string | null
          source_libelle: string | null
          source_table: string | null
          source_type: string
          titre: string
          updated_at: string
          valide_au: string | null
          valide_du: string | null
        }
        ComputedFields: never
        Insert: {
          apercus?: NonNullable<Json>
          archivee?: boolean
          archivee_le?: string | null
          ce_que_demontre?: string | null
          collecte_empreinte?: string | null
          collecte_regle?: string | null
          collectee_le?: string | null
          created_at?: string
          created_by?: string | null
          date_evenement?: string | null
          date_preuve?: string | null
          description?: string | null
          emplacement?: string | null
          fichiers?: NonNullable<Json>
          id?: string
          lien_url?: string | null
          ref_key?: string | null
          remarque_interne?: string | null
          remplace_preuve_id?: string | null
          source_id?: string | null
          source_libelle?: string | null
          source_table?: string | null
          source_type?: string
          titre: string
          updated_at?: string
          valide_au?: string | null
          valide_du?: string | null
        }
        Update: {
          apercus?: NonNullable<Json>
          archivee?: boolean
          archivee_le?: string | null
          ce_que_demontre?: string | null
          collecte_empreinte?: string | null
          collecte_regle?: string | null
          collectee_le?: string | null
          created_at?: string
          created_by?: string | null
          date_evenement?: string | null
          date_preuve?: string | null
          description?: string | null
          emplacement?: string | null
          fichiers?: NonNullable<Json>
          id?: string
          lien_url?: string | null
          ref_key?: string | null
          remarque_interne?: string | null
          remplace_preuve_id?: string | null
          source_id?: string | null
          source_libelle?: string | null
          source_table?: string | null
          source_type?: string
          titre?: string
          updated_at?: string
          valide_au?: string | null
          valide_du?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qualiopi_preuves_remplace_preuve_id_fkey"
            columns: ["remplace_preuve_id"]
            isOneToOne: false
            referencedRelation: "qualiopi_preuves"
            referencedColumns: ["id"]
          },
        ]
      }
      qualiopi_prochains_audits: {
        Row: {
          annee: number
          created_at: string
          created_by: string | null
          id: string
          libelle: string | null
          mois: number
        }
        ComputedFields: never
        Insert: {
          annee: number
          created_at?: string
          created_by?: string | null
          id?: string
          libelle?: string | null
          mois: number
        }
        Update: {
          annee?: number
          created_at?: string
          created_by?: string | null
          id?: string
          libelle?: string | null
          mois?: number
        }
        Relationships: []
      }
      qualiopi_renouvellements_config: {
        Row: {
          delai_competences_mois: number
          delai_satisfaction_mois: number
          id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          delai_competences_mois?: number
          delai_satisfaction_mois?: number
          id?: number
          updated_at?: string
        }
        Update: {
          delai_competences_mois?: number
          delai_satisfaction_mois?: number
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      qualiopi_renouvellements_suivi: {
        Row: {
          brouillon_id: string | null
          brouillon_prepare_le: string | null
          categorie: string
          cle: string
          date_signature: string | null
          dernier_titre: string | null
          detecte_le: string
          echeance: string | null
          formateur_id: string | null
          indicateurs: number[]
          motif: string | null
          personne: string
          rappel_j30_le: string | null
          rappel_j7_le: string | null
          source_id: string | null
          source_table: string | null
          statut: string
          type_doc: string
        }
        ComputedFields: never
        Insert: {
          brouillon_id?: string | null
          brouillon_prepare_le?: string | null
          categorie: string
          cle: string
          date_signature?: string | null
          dernier_titre?: string | null
          detecte_le?: string
          echeance?: string | null
          formateur_id?: string | null
          indicateurs: number[]
          motif?: string | null
          personne: string
          rappel_j30_le?: string | null
          rappel_j7_le?: string | null
          source_id?: string | null
          source_table?: string | null
          statut: string
          type_doc: string
        }
        Update: {
          brouillon_id?: string | null
          brouillon_prepare_le?: string | null
          categorie?: string
          cle?: string
          date_signature?: string | null
          dernier_titre?: string | null
          detecte_le?: string
          echeance?: string | null
          formateur_id?: string | null
          indicateurs?: number[]
          motif?: string | null
          personne?: string
          rappel_j30_le?: string | null
          rappel_j7_le?: string | null
          source_id?: string | null
          source_table?: string | null
          statut?: string
          type_doc?: string
        }
        Relationships: []
      }
      question_change_log: {
        Row: {
          apres: Json | null
          auteur_email: string | null
          auteur_type: string
          auteur_user_id: string | null
          avant: Json | null
          created_at: string
          exercice_id: string | null
          exercice_titre: string | null
          id: string
          module_id: number
          module_nom: string | null
          notifie_at: string | null
          origine: string | null
          question_id: string | null
          type_changement: string
        }
        ComputedFields: never
        Insert: {
          apres?: Json | null
          auteur_email?: string | null
          auteur_type: string
          auteur_user_id?: string | null
          avant?: Json | null
          created_at?: string
          exercice_id?: string | null
          exercice_titre?: string | null
          id?: string
          module_id: number
          module_nom?: string | null
          notifie_at?: string | null
          origine?: string | null
          question_id?: string | null
          type_changement: string
        }
        Update: {
          apres?: Json | null
          auteur_email?: string | null
          auteur_type?: string
          auteur_user_id?: string | null
          avant?: Json | null
          created_at?: string
          exercice_id?: string | null
          exercice_titre?: string | null
          id?: string
          module_id?: number
          module_nom?: string | null
          notifie_at?: string | null
          origine?: string | null
          question_id?: string | null
          type_changement?: string
        }
        Relationships: []
      }
      quiz_instantane_exercices: {
        Row: {
          actif: boolean
          active_le: string
          auteur_uid: string | null
          exercice_id: number
          module_id: number
          motif: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          active_le?: string
          auteur_uid?: string | null
          exercice_id: number
          module_id: number
          motif: string
        }
        Update: {
          actif?: boolean
          active_le?: string
          auteur_uid?: string | null
          exercice_id?: number
          module_id?: number
          motif?: string
        }
        Relationships: []
      }
      quiz_instantanes_ouverture: {
        Row: {
          apprenant_id: string
          auteur_uid: string | null
          corriges: NonNullable<Json>
          created_at: string
          empreinte: string
          exercice_id: string
          generation: number
          id: string
          module_id: number
          question_ids: string[]
          question_versions: string[]
          revision: string | null
          source_fingerprint: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur_uid?: string | null
          corriges?: NonNullable<Json>
          created_at?: string
          empreinte: string
          exercice_id: string
          generation?: number
          id?: string
          module_id: number
          question_ids: string[]
          question_versions: string[]
          revision?: string | null
          source_fingerprint?: string | null
        }
        Update: {
          apprenant_id?: string
          auteur_uid?: string | null
          corriges?: NonNullable<Json>
          created_at?: string
          empreinte?: string
          exercice_id?: string
          generation?: number
          id?: string
          module_id?: number
          question_ids?: string[]
          question_versions?: string[]
          revision?: string | null
          source_fingerprint?: string | null
        }
        Relationships: []
      }
      quiz_lyon_cohortes: {
        Row: {
          apprenant_id: string
          cree_le: string
          seuil: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          cree_le?: string
          seuil?: number
        }
        Update: {
          apprenant_id?: string
          cree_le?: string
          seuil?: number
        }
        Relationships: []
      }
      quiz_question_bindings: {
        Row: {
          created_at: string
          exercise_id: number
          id: string
          module_id: number
          quiz_id: string
          section_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: number
          id?: string
          module_id: number
          quiz_id: string
          section_id: number
        }
        Update: {
          created_at?: string
          exercise_id?: number
          id?: string
          module_id?: number
          quiz_id?: string
          section_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "quiz_question_bindings_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quiz_question_sets"
            referencedColumns: ["quiz_id"]
          },
        ]
      }
      quiz_question_migration_audit: {
        Row: {
          canonical_question_id: string | null
          content_fingerprint: string
          created_at: string
          id: string
          legacy_question_id: number
          quiz_id: string
          section_id: number
          source_kind: string
          source_reference: NonNullable<Json>
          source_updated_at: string
          was_selected: boolean
        }
        ComputedFields: never
        Insert: {
          canonical_question_id?: string | null
          content_fingerprint: string
          created_at?: string
          id?: string
          legacy_question_id: number
          quiz_id: string
          section_id: number
          source_kind: string
          source_reference?: NonNullable<Json>
          source_updated_at: string
          was_selected?: boolean
        }
        Update: {
          canonical_question_id?: string | null
          content_fingerprint?: string
          created_at?: string
          id?: string
          legacy_question_id?: number
          quiz_id?: string
          section_id?: number
          source_kind?: string
          source_reference?: NonNullable<Json>
          source_updated_at?: string
          was_selected?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "quiz_question_migration_audit_canonical_question_id_fkey"
            columns: ["canonical_question_id"]
            isOneToOne: false
            referencedRelation: "quiz_questions"
            referencedColumns: ["question_id"]
          },
        ]
      }
      quiz_question_sets: {
        Row: {
          created_at: string
          label: string
          quiz_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          label: string
          quiz_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          label?: string
          quiz_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      quiz_questions: {
        Row: {
          active: boolean
          choix: NonNullable<Json>
          created_at: string
          enonce: string
          explication: string | null
          image: string | null
          image_size: string | null
          legacy_question_id: number
          position: number
          question_id: string
          quiz_id: string
          section_id: number
          source: string
          updated_at: string
          updated_by_fournisseur_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          choix?: NonNullable<Json>
          created_at?: string
          enonce: string
          explication?: string | null
          image?: string | null
          image_size?: string | null
          legacy_question_id: number
          position?: number
          question_id?: string
          quiz_id: string
          section_id: number
          source?: string
          updated_at?: string
          updated_by_fournisseur_id?: string | null
        }
        Update: {
          active?: boolean
          choix?: NonNullable<Json>
          created_at?: string
          enonce?: string
          explication?: string | null
          image?: string | null
          image_size?: string | null
          legacy_question_id?: number
          position?: number
          question_id?: string
          quiz_id?: string
          section_id?: number
          source?: string
          updated_at?: string
          updated_by_fournisseur_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quiz_question_sets"
            referencedColumns: ["quiz_id"]
          },
          {
            foreignKeyName: "quiz_questions_updated_by_fournisseur_id_fkey"
            columns: ["updated_by_fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions_affichees: {
        Row: {
          apprenant_id: string
          auteur_uid: string | null
          created_at: string
          empreinte: string
          exercice_id: string
          id: string
          question_ids: string[]
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur_uid?: string | null
          created_at?: string
          empreinte: string
          exercice_id: string
          id?: string
          question_ids: string[]
        }
        Update: {
          apprenant_id?: string
          auteur_uid?: string | null
          created_at?: string
          empreinte?: string
          exercice_id?: string
          id?: string
          question_ids?: string[]
        }
        Relationships: []
      }
      quiz_questions_overrides: {
        Row: {
          choix: NonNullable<Json>
          created_at: string
          enonce: string
          fournisseur_id: string
          id: string
          question_id: number
          quiz_id: string
          section_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          choix?: NonNullable<Json>
          created_at?: string
          enonce: string
          fournisseur_id: string
          id?: string
          question_id: number
          quiz_id: string
          section_id: number
          updated_at?: string
        }
        Update: {
          choix?: NonNullable<Json>
          created_at?: string
          enonce?: string
          fournisseur_id?: string
          id?: string
          question_id?: number
          quiz_id?: string
          section_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_overrides_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_validation_echecs: {
        Row: {
          alerte_id: string | null
          apprenant_id: string
          created_at: string
          etape: string
          exercice_id: string
          id: string
          module_id: number
        }
        ComputedFields: never
        Insert: {
          alerte_id?: string | null
          apprenant_id: string
          created_at?: string
          etape: string
          exercice_id: string
          id?: string
          module_id: number
        }
        Update: {
          alerte_id?: string | null
          apprenant_id?: string
          created_at?: string
          etape?: string
          exercice_id?: string
          id?: string
          module_id?: number
        }
        Relationships: []
      }
      quiz_valide_reecritures_refusees: {
        Row: {
          apprenant_id: string
          auteur: string | null
          champs: string[]
          cle: string
          created_at: string
          id: string
          table_cible: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur?: string | null
          champs?: string[]
          cle: string
          created_at?: string
          id?: string
          table_cible: string
        }
        Update: {
          apprenant_id?: string
          auteur?: string | null
          champs?: string[]
          cle?: string
          created_at?: string
          id?: string
          table_cible?: string
        }
        Relationships: []
      }
      rapport_activite_liste_manuelle: {
        Row: {
          action: string
          annee: string
          annule_le: string | null
          annule_par: string | null
          apprenant_id: string
          cree_le: string
          cree_par: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          annee: string
          annule_le?: string | null
          annule_par?: string | null
          apprenant_id: string
          cree_le?: string
          cree_par?: string | null
          id?: string
        }
        Update: {
          action?: string
          annee?: string
          annule_le?: string | null
          annule_par?: string | null
          apprenant_id?: string
          cree_le?: string
          cree_par?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rapport_activite_liste_manuelle_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rattachements_dossiers: {
        Row: {
          actif: boolean
          compte_cote: string | null
          compte_uid: string | null
          constat: NonNullable<Json>
          created_at: string
          cree_par: string | null
          delie_le: string | null
          delie_par: string | null
          dossiers: NonNullable<Json>
          id: string
          inscriptions: NonNullable<Json>
          motif_deliaison: string | null
          operation_id: string
          racine_principale: string
          racine_rattachee: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          compte_cote?: string | null
          compte_uid?: string | null
          constat?: NonNullable<Json>
          created_at?: string
          cree_par?: string | null
          delie_le?: string | null
          delie_par?: string | null
          dossiers: NonNullable<Json>
          id?: string
          inscriptions?: NonNullable<Json>
          motif_deliaison?: string | null
          operation_id: string
          racine_principale: string
          racine_rattachee: string
        }
        Update: {
          actif?: boolean
          compte_cote?: string | null
          compte_uid?: string | null
          constat?: NonNullable<Json>
          created_at?: string
          cree_par?: string | null
          delie_le?: string | null
          delie_par?: string | null
          dossiers?: NonNullable<Json>
          id?: string
          inscriptions?: NonNullable<Json>
          motif_deliaison?: string | null
          operation_id?: string
          racine_principale?: string
          racine_rattachee?: string
        }
        Relationships: [
          {
            foreignKeyName: "rattachements_dossiers_racine_principale_fkey"
            columns: ["racine_principale"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rattachements_dossiers_racine_rattachee_fkey"
            columns: ["racine_rattachee"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rdv_carte_vtc_slots: {
        Row: {
          created_at: string
          date: string
          email: string | null
          heure: string
          id: string
          nom: string | null
          notes: string | null
          prenom: string | null
          statut: string
          telephone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          email?: string | null
          heure: string
          id?: string
          nom?: string | null
          notes?: string | null
          prenom?: string | null
          statut?: string
          telephone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          email?: string | null
          heure?: string
          id?: string
          nom?: string | null
          notes?: string | null
          prenom?: string | null
          statut?: string
          telephone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      rdv_carte_vtc_slots_audit: {
        Row: {
          action: string
          actor_role: string | null
          actor_user_id: string | null
          changed_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          slot_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_role?: string | null
          actor_user_id?: string | null
          changed_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          slot_id: string
        }
        Update: {
          action?: string
          actor_role?: string | null
          actor_user_id?: string | null
          changed_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          slot_id?: string
        }
        Relationships: []
      }
      releve_jalons_calcul_fige: {
        Row: {
          base_gel_id: string | null
          calcul: NonNullable<Json>
          code_ref: string
          created_at: string
          gel_id: string
          methode: string
        }
        ComputedFields: never
        Insert: {
          base_gel_id?: string | null
          calcul: NonNullable<Json>
          code_ref: string
          created_at?: string
          gel_id: string
          methode: string
        }
        Update: {
          base_gel_id?: string | null
          calcul?: NonNullable<Json>
          code_ref?: string
          created_at?: string
          gel_id?: string
          methode?: string
        }
        Relationships: [
          {
            foreignKeyName: "releve_jalons_calcul_fige_gel_id_fkey"
            columns: ["gel_id"]
            isOneToOne: true
            referencedRelation: "releve_jalons_fin_acces"
            referencedColumns: ["id"]
          },
        ]
      }
      releve_jalons_corrections: {
        Row: {
          apprenant_id: string
          approuve_par: string
          created_at: string
          gel_nouveau_id: string
          gel_original_id: string
          id: string
          modules_invalides: number[]
          motif: string
          preuves: NonNullable<Json>
          taux_apres: number
          taux_avant: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          approuve_par: string
          created_at?: string
          gel_nouveau_id: string
          gel_original_id: string
          id?: string
          modules_invalides: number[]
          motif: string
          preuves: NonNullable<Json>
          taux_apres: number
          taux_avant: number
        }
        Update: {
          apprenant_id?: string
          approuve_par?: string
          created_at?: string
          gel_nouveau_id?: string
          gel_original_id?: string
          id?: string
          modules_invalides?: number[]
          motif?: string
          preuves?: NonNullable<Json>
          taux_apres?: number
          taux_avant?: number
        }
        Relationships: [
          {
            foreignKeyName: "releve_jalons_corrections_gel_nouveau_id_fkey"
            columns: ["gel_nouveau_id"]
            isOneToOne: true
            referencedRelation: "releve_jalons_fin_acces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "releve_jalons_corrections_gel_original_id_fkey"
            columns: ["gel_original_id"]
            isOneToOne: false
            referencedRelation: "releve_jalons_fin_acces"
            referencedColumns: ["id"]
          },
        ]
      }
      releve_jalons_fin_acces: {
        Row: {
          apprenant_id: string
          contenu: NonNullable<Json>
          created_at: string
          cree_par: string | null
          fin_acces: string
          heures_validee_id: string | null
          historique_prouve: boolean
          id: string
          methode_version: string
          modules_modifies_apres_fin: number | null
          nature: string
          remplace_id: string | null
          sources: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          contenu: NonNullable<Json>
          created_at?: string
          cree_par?: string | null
          fin_acces: string
          heures_validee_id?: string | null
          historique_prouve: boolean
          id?: string
          methode_version?: string
          modules_modifies_apres_fin?: number | null
          nature: string
          remplace_id?: string | null
          sources: NonNullable<Json>
          version: number
        }
        Update: {
          apprenant_id?: string
          contenu?: NonNullable<Json>
          created_at?: string
          cree_par?: string | null
          fin_acces?: string
          heures_validee_id?: string | null
          historique_prouve?: boolean
          id?: string
          methode_version?: string
          modules_modifies_apres_fin?: number | null
          nature?: string
          remplace_id?: string | null
          sources?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "releve_jalons_fin_acces_remplace_id_fkey"
            columns: ["remplace_id"]
            isOneToOne: false
            referencedRelation: "releve_jalons_fin_acces"
            referencedColumns: ["id"]
          },
        ]
      }
      releve_jalons_gels: {
        Row: {
          apprenant_id: string
          created_at: string
          cree_par: string
          date_fin_formation: string
          empreinte: string
          id: string
          methode: string
          motif: string
          payload: NonNullable<Json>
          remplace_gel_id: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          cree_par: string
          date_fin_formation: string
          empreinte: string
          id?: string
          methode: string
          motif: string
          payload: NonNullable<Json>
          remplace_gel_id?: string | null
          version: number
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          cree_par?: string
          date_fin_formation?: string
          empreinte?: string
          id?: string
          methode?: string
          motif?: string
          payload?: NonNullable<Json>
          remplace_gel_id?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "releve_jalons_gels_remplace_gel_id_fkey"
            columns: ["remplace_gel_id"]
            isOneToOne: false
            referencedRelation: "releve_jalons_gels"
            referencedColumns: ["id"]
          },
        ]
      }
      releve_jalons_resolution: {
        Row: {
          created_at: string
          cree_par: string | null
          gel_id: string
          limites: NonNullable<Json>
          methode_code: string
          volumes: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cree_par?: string | null
          gel_id: string
          limites?: NonNullable<Json>
          methode_code: string
          volumes: NonNullable<Json>
        }
        Update: {
          created_at?: string
          cree_par?: string | null
          gel_id?: string
          limites?: NonNullable<Json>
          methode_code?: string
          volumes?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "releve_jalons_resolution_gel_id_fkey"
            columns: ["gel_id"]
            isOneToOne: true
            referencedRelation: "releve_jalons_fin_acces"
            referencedColumns: ["id"]
          },
        ]
      }
      releves_bancaires: {
        Row: {
          banque: string
          created_at: string
          id: string
          mois_annee: string
          nom_fichier: string
          notes: string | null
          type_compte: string
          url: string
        }
        ComputedFields: never
        Insert: {
          banque?: string
          created_at?: string
          id?: string
          mois_annee: string
          nom_fichier: string
          notes?: string | null
          type_compte?: string
          url: string
        }
        Update: {
          banque?: string
          created_at?: string
          id?: string
          mois_annee?: string
          nom_fichier?: string
          notes?: string | null
          type_compte?: string
          url?: string
        }
        Relationships: []
      }
      remediation_contacts: {
        Row: {
          apprenant_id: string
          auteur: string
          contact_le: string
          created_at: string
          id: string
          module_id: number
          nb_echecs: number
          type_contact: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur?: string
          contact_le?: string
          created_at?: string
          id?: string
          module_id: number
          nb_echecs?: number
          type_contact: string
        }
        Update: {
          apprenant_id?: string
          auteur?: string
          contact_le?: string
          created_at?: string
          id?: string
          module_id?: number
          nb_echecs?: number
          type_contact?: string
        }
        Relationships: []
      }
      renouvellements: {
        Row: {
          categorie: string
          created_at: string
          date_debut: string | null
          date_echeance: string | null
          id: string
          libelle: string
          notes: string | null
          ordre: number
          reference: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categorie: string
          created_at?: string
          date_debut?: string | null
          date_echeance?: string | null
          id?: string
          libelle: string
          notes?: string | null
          ordre?: number
          reference?: string | null
          updated_at?: string
        }
        Update: {
          categorie?: string
          created_at?: string
          date_debut?: string | null
          date_echeance?: string | null
          id?: string
          libelle?: string
          notes?: string | null
          ordre?: number
          reference?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      reponses_apprenants: {
        Row: {
          apprenant_id: string
          bonnes_reponses: number | null
          completed: boolean
          created_at: string
          exercice_id: string
          exercice_type: string
          id: string
          originaux_exacts: NonNullable<Json>
          reponses: NonNullable<Json>
          reponses_meta: NonNullable<Json>
          score: number | null
          source_noyau: string | null
          status: string
          submitted_at: string | null
          tentative: number
          total_questions: number | null
          updated_at: string
          user_id: string
          write_seq: number
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          bonnes_reponses?: number | null
          completed?: boolean
          created_at?: string
          exercice_id: string
          exercice_type?: string
          id?: string
          originaux_exacts?: NonNullable<Json>
          reponses?: NonNullable<Json>
          reponses_meta?: NonNullable<Json>
          score?: number | null
          source_noyau?: string | null
          status?: string
          submitted_at?: string | null
          tentative?: number
          total_questions?: number | null
          updated_at?: string
          user_id: string
          write_seq?: number
        }
        Update: {
          apprenant_id?: string
          bonnes_reponses?: number | null
          completed?: boolean
          created_at?: string
          exercice_id?: string
          exercice_type?: string
          id?: string
          originaux_exacts?: NonNullable<Json>
          reponses?: NonNullable<Json>
          reponses_meta?: NonNullable<Json>
          score?: number | null
          source_noyau?: string | null
          status?: string
          submitted_at?: string | null
          tentative?: number
          total_questions?: number | null
          updated_at?: string
          user_id?: string
          write_seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "reponses_apprenants_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      reponses_apprenants_historique: {
        Row: {
          apprenant_id: string
          archived_at: string
          bonnes_reponses: number | null
          created_at: string
          exercice_id: string
          exercice_type: string
          id: string
          reponses: NonNullable<Json>
          score: number | null
          status: string
          submitted_at: string | null
          tentative: number
          total_questions: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          archived_at?: string
          bonnes_reponses?: number | null
          created_at?: string
          exercice_id: string
          exercice_type: string
          id?: string
          reponses?: NonNullable<Json>
          score?: number | null
          status?: string
          submitted_at?: string | null
          tentative?: number
          total_questions?: number | null
          user_id?: string | null
        }
        Update: {
          apprenant_id?: string
          archived_at?: string
          bonnes_reponses?: number | null
          created_at?: string
          exercice_id?: string
          exercice_type?: string
          id?: string
          reponses?: NonNullable<Json>
          score?: number | null
          status?: string
          submitted_at?: string | null
          tentative?: number
          total_questions?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      reponses_apprenants_journal: {
        Row: {
          apprenant_id: string
          client_saved_at: string | null
          created_at: string
          event_id: string
          exercice_id: string
          exercice_type: string
          id: string
          module_id: number | null
          question_id: string
          tentative: number
          user_id: string | null
          valeur: NonNullable<Json>
          valeur_originale: Json | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          client_saved_at?: string | null
          created_at?: string
          event_id?: string
          exercice_id: string
          exercice_type?: string
          id?: string
          module_id?: number | null
          question_id: string
          tentative?: number
          user_id?: string | null
          valeur?: NonNullable<Json>
          valeur_originale?: Json | null
        }
        Update: {
          apprenant_id?: string
          client_saved_at?: string | null
          created_at?: string
          event_id?: string
          exercice_id?: string
          exercice_type?: string
          id?: string
          module_id?: number | null
          question_id?: string
          tentative?: number
          user_id?: string | null
          valeur?: NonNullable<Json>
          valeur_originale?: Json | null
        }
        Relationships: []
      }
      resend_webhook_config: {
        Row: {
          created_at: string
          endpoint: string
          id: number
          signing_secret: string
          webhook_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint: string
          id?: number
          signing_secret: string
          webhook_id: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: number
          signing_secret?: string
          webhook_id?: string
        }
        Relationships: []
      }
      reservations_pratique: {
        Row: {
          apprenant_id: string
          created_at: string
          creneau: string
          date_choisie: string
          id: string
          liberee_le: string | null
          type_formation: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          creneau?: string
          date_choisie: string
          id?: string
          liberee_le?: string | null
          type_formation: string
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          creneau?: string
          date_choisie?: string
          id?: string
          liberee_le?: string | null
          type_formation?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_pratique_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: true
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      revolut_tokens: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string | null
          expires_in: number | null
          id: string
          refresh_token: string | null
          token_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          expires_at?: string | null
          expires_in?: number | null
          id?: string
          refresh_token?: string | null
          token_type?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string | null
          expires_in?: number | null
          id?: string
          refresh_token?: string | null
          token_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      session_apprenants: {
        Row: {
          apprenant_id: string
          created_at: string
          date_debut: string | null
          date_fin: string | null
          date_fin_personnalisee: string | null
          emargements_exclus: boolean
          heure_debut_personnalisee: string | null
          heure_fin_personnalisee: string | null
          id: string
          liste_attente: boolean
          mode_financement: string | null
          montant_paye: number | null
          montant_total: number | null
          moyen_paiement: string | null
          notes: string | null
          objectif_signatures_ta_historique: number | null
          presence_pratique: string | null
          session_id: string
          statut_suivi: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          created_at?: string
          date_debut?: string | null
          date_fin?: string | null
          date_fin_personnalisee?: string | null
          emargements_exclus?: boolean
          heure_debut_personnalisee?: string | null
          heure_fin_personnalisee?: string | null
          id?: string
          liste_attente?: boolean
          mode_financement?: string | null
          montant_paye?: number | null
          montant_total?: number | null
          moyen_paiement?: string | null
          notes?: string | null
          objectif_signatures_ta_historique?: number | null
          presence_pratique?: string | null
          session_id: string
          statut_suivi?: string | null
        }
        Update: {
          apprenant_id?: string
          created_at?: string
          date_debut?: string | null
          date_fin?: string | null
          date_fin_personnalisee?: string | null
          emargements_exclus?: boolean
          heure_debut_personnalisee?: string | null
          heure_fin_personnalisee?: string | null
          id?: string
          liste_attente?: boolean
          mode_financement?: string | null
          montant_paye?: number | null
          montant_total?: number | null
          moyen_paiement?: string | null
          notes?: string | null
          objectif_signatures_ta_historique?: number | null
          presence_pratique?: string | null
          session_id?: string
          statut_suivi?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "session_apprenants_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_apprenants_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_calendrier_jours: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          jour: string
          libelle: string | null
          nature: string
          plages: NonNullable<Json>
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          jour: string
          libelle?: string | null
          nature?: string
          plages?: NonNullable<Json>
          session_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          jour?: string
          libelle?: string | null
          nature?: string
          plages?: NonNullable<Json>
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_calendrier_jours_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_formateurs: {
        Row: {
          created_at: string
          formateur_id: string
          heures_effectuees: number | null
          id: string
          presence: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          formateur_id: string
          heures_effectuees?: number | null
          id?: string
          presence?: string
          session_id: string
        }
        Update: {
          created_at?: string
          formateur_id?: string
          heures_effectuees?: number | null
          id?: string
          presence?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_formateurs_formateur_id_fkey"
            columns: ["formateur_id"]
            isOneToOne: false
            referencedRelation: "formateurs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_formateurs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          created_at: string
          creneaux: string[] | null
          date_debut: string
          date_fin: string
          formation_id: string | null
          heure_debut: string | null
          heure_fin: string | null
          heures_total: number | null
          id: string
          lieu: string | null
          nom: string | null
          places_disponibles: number | null
          statut: string | null
          type_session: string
          types_apprenant: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creneaux?: string[] | null
          date_debut: string
          date_fin: string
          formation_id?: string | null
          heure_debut?: string | null
          heure_fin?: string | null
          heures_total?: number | null
          id?: string
          lieu?: string | null
          nom?: string | null
          places_disponibles?: number | null
          statut?: string | null
          type_session?: string
          types_apprenant?: string[] | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          creneaux?: string[] | null
          date_debut?: string
          date_fin?: string
          formation_id?: string | null
          heure_debut?: string | null
          heure_fin?: string | null
          heures_total?: number | null
          id?: string
          lieu?: string | null
          nom?: string | null
          places_disponibles?: number | null
          statut?: string | null
          type_session?: string
          types_apprenant?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations"
            referencedColumns: ["id"]
          },
        ]
      }
      signalements_apprenants: {
        Row: {
          apprenant_email: string | null
          apprenant_id: string
          apprenant_nom: string | null
          auth_user_id: string
          captures: NonNullable<Json>
          created_at: string
          envoi_erreur: string | null
          envoi_le: string | null
          envoi_statut: string
          explication: string
          id: string
          pieces_jointes: boolean | null
          qualiopi_indicateur: number
          qualiopi_preuve_id: string | null
          reference: string
          statut: string
          statut_modifie_le: string | null
          statut_modifie_par: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          apprenant_email?: string | null
          apprenant_id: string
          apprenant_nom?: string | null
          auth_user_id: string
          captures?: NonNullable<Json>
          created_at?: string
          envoi_erreur?: string | null
          envoi_le?: string | null
          envoi_statut?: string
          explication: string
          id?: string
          pieces_jointes?: boolean | null
          qualiopi_indicateur?: number
          qualiopi_preuve_id?: string | null
          reference?: string
          statut?: string
          statut_modifie_le?: string | null
          statut_modifie_par?: string | null
          type: string
        }
        Update: {
          apprenant_email?: string | null
          apprenant_id?: string
          apprenant_nom?: string | null
          auth_user_id?: string
          captures?: NonNullable<Json>
          created_at?: string
          envoi_erreur?: string | null
          envoi_le?: string | null
          envoi_statut?: string
          explication?: string
          id?: string
          pieces_jointes?: boolean | null
          qualiopi_indicateur?: number
          qualiopi_preuve_id?: string | null
          reference?: string
          statut?: string
          statut_modifie_le?: string | null
          statut_modifie_par?: string | null
          type?: string
        }
        Relationships: []
      }
      signalements_reponses_envois: {
        Row: {
          copie_html: string
          copie_texte: string
          created_at: string
          demande_par: string | null
          demande_par_nom: string | null
          destinataire: string
          envoye_le: string | null
          erreur: string | null
          id: string
          signalement_id: string
          statut: string
          suivi_id: string
          sujet: string
        }
        ComputedFields: never
        Insert: {
          copie_html: string
          copie_texte: string
          created_at?: string
          demande_par?: string | null
          demande_par_nom?: string | null
          destinataire: string
          envoye_le?: string | null
          erreur?: string | null
          id?: string
          signalement_id: string
          statut?: string
          suivi_id: string
          sujet: string
        }
        Update: {
          copie_html?: string
          copie_texte?: string
          created_at?: string
          demande_par?: string | null
          demande_par_nom?: string | null
          destinataire?: string
          envoye_le?: string | null
          erreur?: string | null
          id?: string
          signalement_id?: string
          statut?: string
          suivi_id?: string
          sujet?: string
        }
        Relationships: [
          {
            foreignKeyName: "signalements_reponses_envois_signalement_id_fkey"
            columns: ["signalement_id"]
            isOneToOne: false
            referencedRelation: "signalements_apprenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signalements_reponses_envois_suivi_id_fkey"
            columns: ["suivi_id"]
            isOneToOne: false
            referencedRelation: "signalements_suivi"
            referencedColumns: ["id"]
          },
        ]
      }
      signalements_suivi: {
        Row: {
          auteur_id: string | null
          auteur_nom: string | null
          contenu: string | null
          created_at: string
          id: string
          nature: string
          signalement_id: string
          statut_apres: string | null
          statut_avant: string | null
          visible_apprenant: boolean
        }
        ComputedFields: never
        Insert: {
          auteur_id?: string | null
          auteur_nom?: string | null
          contenu?: string | null
          created_at?: string
          id?: string
          nature: string
          signalement_id: string
          statut_apres?: string | null
          statut_avant?: string | null
          visible_apprenant?: boolean
        }
        Update: {
          auteur_id?: string | null
          auteur_nom?: string | null
          contenu?: string | null
          created_at?: string
          id?: string
          nature?: string
          signalement_id?: string
          statut_apres?: string | null
          statut_avant?: string | null
          visible_apprenant?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "signalements_suivi_signalement_id_fkey"
            columns: ["signalement_id"]
            isOneToOne: false
            referencedRelation: "signalements_apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_envois: {
        Row: {
          created_at: string
          declencheur_email: string | null
          declencheur_type: string
          declencheur_user_id: string | null
          destinataire_hash: string | null
          destinataire_masque: string | null
          detail: string | null
          id: string
          nb_caracteres: number | null
          nb_destinataires: number
          ovh_ids: Json | null
          resultat: string
          type_sms: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          declencheur_email?: string | null
          declencheur_type: string
          declencheur_user_id?: string | null
          destinataire_hash?: string | null
          destinataire_masque?: string | null
          detail?: string | null
          id?: string
          nb_caracteres?: number | null
          nb_destinataires?: number
          ovh_ids?: Json | null
          resultat: string
          type_sms?: string | null
        }
        Update: {
          created_at?: string
          declencheur_email?: string | null
          declencheur_type?: string
          declencheur_user_id?: string | null
          destinataire_hash?: string | null
          destinataire_masque?: string | null
          detail?: string | null
          id?: string
          nb_caracteres?: number | null
          nb_destinataires?: number
          ovh_ids?: Json | null
          resultat?: string
          type_sms?: string | null
        }
        Relationships: []
      }
      suivi_pedagogique_evenements: {
        Row: {
          apprenant_id: string
          auteur: string | null
          auteur_nom: string | null
          automatique: boolean
          bonnes: number | null
          corrigees: number | null
          created_at: string
          echec_le: string | null
          echec_ref: string | null
          exercice_id: string
          fausses: number | null
          id: string
          module_id: number
          nb_echecs: number | null
          source: string | null
          tentative: number | null
          total: number | null
          type: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id: string
          auteur?: string | null
          auteur_nom?: string | null
          automatique?: boolean
          bonnes?: number | null
          corrigees?: number | null
          created_at?: string
          echec_le?: string | null
          echec_ref?: string | null
          exercice_id: string
          fausses?: number | null
          id?: string
          module_id: number
          nb_echecs?: number | null
          source?: string | null
          tentative?: number | null
          total?: number | null
          type: string
        }
        Update: {
          apprenant_id?: string
          auteur?: string | null
          auteur_nom?: string | null
          automatique?: boolean
          bonnes?: number | null
          corrigees?: number | null
          created_at?: string
          echec_le?: string | null
          echec_ref?: string | null
          exercice_id?: string
          fausses?: number | null
          id?: string
          module_id?: number
          nb_echecs?: number | null
          source?: string | null
          tentative?: number | null
          total?: number | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "suivi_pedagogique_evenements_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: false
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
      taches: {
        Row: {
          created_at: string
          cree_par: string | null
          description: string | null
          echeance: string | null
          id: string
          priorite: string
          terminee: boolean
          terminee_at: string | null
          terminee_par: string | null
          titre: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cree_par?: string | null
          description?: string | null
          echeance?: string | null
          id?: string
          priorite?: string
          terminee?: boolean
          terminee_at?: string | null
          terminee_par?: string | null
          titre: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cree_par?: string | null
          description?: string | null
          echeance?: string | null
          id?: string
          priorite?: string
          terminee?: boolean
          terminee_at?: string | null
          terminee_par?: string | null
          titre?: string
          updated_at?: string
        }
        Relationships: []
      }
      transactions_bancaires: {
        Row: {
          apprenant_id: string | null
          banque: string
          categorie: string | null
          created_at: string
          date_operation: string
          fournisseur_client: string | null
          id: string
          justificatif_id: string | null
          libelle: string
          montant: number
          montant_ht: number | null
          montant_tva: number | null
          notes: string | null
          reference: string | null
          releve_id: string | null
          solde: number | null
          source: string
          statut: string
          tva_rate: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          banque?: string
          categorie?: string | null
          created_at?: string
          date_operation: string
          fournisseur_client?: string | null
          id?: string
          justificatif_id?: string | null
          libelle: string
          montant: number
          montant_ht?: number | null
          montant_tva?: number | null
          notes?: string | null
          reference?: string | null
          releve_id?: string | null
          solde?: number | null
          source?: string
          statut?: string
          tva_rate?: number | null
          updated_at?: string
        }
        Update: {
          apprenant_id?: string | null
          banque?: string
          categorie?: string | null
          created_at?: string
          date_operation?: string
          fournisseur_client?: string | null
          id?: string
          justificatif_id?: string | null
          libelle?: string
          montant?: number
          montant_ht?: number | null
          montant_tva?: number | null
          notes?: string | null
          reference?: string | null
          releve_id?: string | null
          solde?: number | null
          source?: string
          statut?: string
          tva_rate?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_bancaires_justificatif_id_fkey"
            columns: ["justificatif_id"]
            isOneToOne: false
            referencedRelation: "justificatifs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_bancaires_releve_id_fkey"
            columns: ["releve_id"]
            isOneToOne: false
            referencedRelation: "releves_bancaires"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      virements_factures_rapprochements: {
        Row: {
          annule_le: string | null
          annule_par: string | null
          cree_le: string
          cree_par: string
          facture_id: string
          facture_numero: string | null
          id: string
          note: string | null
          operation_id: string
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          annule_le?: string | null
          annule_par?: string | null
          cree_le?: string
          cree_par: string
          facture_id: string
          facture_numero?: string | null
          id?: string
          note?: string | null
          operation_id: string
          transaction_id: string
        }
        Update: {
          annule_le?: string | null
          annule_par?: string | null
          cree_le?: string
          cree_par?: string
          facture_id?: string
          facture_numero?: string | null
          id?: string
          note?: string | null
          operation_id?: string
          transaction_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      bilan_reponse_statuts_effectifs: {
        Row: {
          apprenant_id: string | null
          cle: string | null
          created_at: string | null
          exercice_id: number | null
          id: string | null
          module_id: number | null
          reclasse: boolean | null
          reponse: Json | null
          statut: string | null
          statut_initial: string | null
          tentative: number | null
          uid: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      cma_planning_effectif: {
        Row: {
          apprenant_id: string | null
          apprenant_originel_id: string | null
          created_at: string | null
          created_by: string | null
          date_examen: string | null
          filiere: string | null
          heure: string | null
          id: string | null
          jury: string | null
          nom_pdf: string | null
          numero: number | null
          prenom_pdf: string | null
          raison_rapprochement: string | null
          revision: number | null
          source_fichier: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      reservations_pratique_actives: {
        Row: {
          apprenant_id: string | null
          created_at: string | null
          creneau: string | null
          date_choisie: string | null
          id: string | null
          liberee_le: string | null
          type_formation: string | null
        }
        ComputedFields: never
        Insert: {
          apprenant_id?: string | null
          created_at?: string | null
          creneau?: string | null
          date_choisie?: string | null
          id?: string | null
          liberee_le?: string | null
          type_formation?: string | null
        }
        Update: {
          apprenant_id?: string | null
          created_at?: string | null
          creneau?: string | null
          date_choisie?: string | null
          id?: string | null
          liberee_le?: string | null
          type_formation?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reservations_pratique_apprenant_id_fkey"
            columns: ["apprenant_id"]
            isOneToOne: true
            referencedRelation: "apprenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      activites_taxi_2026_protection_prete: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      admin_activer_dossier_compte: {
        Args: { p_apprenant_id: string }
        Returns: Json
      }
      admin_authorize_exam_subject_reset: {
        Args: {
          p_apprenant_id: string
          p_exam_id: string
          p_filiere: string
          p_learner_name: string
          p_matiere_id: string
          p_operation_id: string
          p_source_token: string
          p_version_token: string
        }
        Returns: {
          actor: string
          apprenant_id: string
          created_at: string
          exam_id: string
          filiere: string
          learner_name: string
          matiere_id: string
          operation_id: string
          source_attempt_id: string | null
          source_exercice_id: string
          source_result_id: string | null
          source_token: string
          version_token: string
        }
        SetofOptions: {
          from: "*"
          to: "exam_subject_reset_authorizations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_signalements_validation_modules: {
        Args: Record<PropertyKey, never>
        Returns: {
          apprenant_id: string
          completed_at: string
          est_compte_test: boolean
          module_id: number
          nom: string
          prenom: string
          type_signalement: string
        }[]
      }
      admin_valider_module_preuve_legacy: {
        Args: { _apprenant_id: string; _module_id: number; _motif: string }
        Returns: {
          apprenant_id: string
          auteur_role: string
          auteur_uid: string | null
          created_at: string
          id: string
          module_id: number
          motif: string
          preuves: NonNullable<Json>
        }
        SetofOptions: {
          from: "*"
          to: "module_completion_validations_admin"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      agenda_blocs_emargement_eleve: {
        Args: { p_apprenant_id: string }
        Returns: {
          formation: string
          heure_debut: string
          heure_fin: string
          id: string
          jour: number
          publics_cibles: string[]
          semaine_debut: string
        }[]
      }
      ajouter_inscription_formation: {
        Args: { p_donnees: Json; p_operation_id: string; p_source: string }
        Returns: Json
      }
      alerter_qrc_ia_attente_24h: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      alerter_qrc_ia_coupee: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      aligner_identite_groupe: {
        Args: { p_auteur: string; p_origine: string; p_racine: string }
        Returns: number
      }
      annuler_validation_edof: {
        Args: {
          _apprenant_id: string
          _confirmation_portail: string
          _motif: string
        }
        Returns: Json
      }
      apercu_regroupement_fiches: {
        Args: { p_principal: string; p_rattache: string }
        Returns: Json
      }
      appliquer_email_apprenant: {
        Args: { p_apprenant: string; p_attendu: string; p_nouveau: string }
        Returns: Json
      }
      apply_admin_canonical_quiz_actions: {
        Args: { p_actions: Json; p_module_id: number }
        Returns: {
          active: boolean
          choix: NonNullable<Json>
          created_at: string
          enonce: string
          explication: string | null
          image: string | null
          image_size: string | null
          legacy_question_id: number
          position: number
          question_id: string
          quiz_id: string
          section_id: number
          source: string
          updated_at: string
          updated_by_fournisseur_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "quiz_questions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      apprenant_examen_blanc_en_cours: {
        Args: { _apprenant_id: string }
        Returns: boolean
      }
      attestation_fc_autorisee: { Args: { p_apprenant: string }; Returns: Json }
      attestation_fc_autorisee_session: {
        Args: { p_apprenant: string; p_session: string }
        Returns: Json
      }
      attestation_fc_confirmer_dates: {
        Args: { p_apprenant: string; p_dates: string[] }
        Returns: Json
      }
      attestation_fc_controle: { Args: { p_apprenant: string }; Returns: Json }
      attestation_fc_controle_dossier: {
        Args: { p_apprenant: string }
        Returns: Json
      }
      attestation_fc_controle_dossier_session: {
        Args: { p_apprenant: string; p_session: string }
        Returns: Json
      }
      attestation_fc_controle_session: {
        Args: { p_apprenant: string; p_session: string }
        Returns: Json
      }
      attestation_fc_controle_titre: {
        Args: { p_apprenant: string; p_titre: string }
        Returns: Json
      }
      autovalidate_module_if_complete: {
        Args: {
          _apprenant_id: string
          _module_id: number
          _total_questions: number
        }
        Returns: {
          answered: number
          total: number
          validated: boolean
        }[]
      }
      basculer_dossier_formation: {
        Args: { p_apprenant_id: string }
        Returns: Json
      }
      bienvenue_regles_publier: {
        Args: { _regles: Json; _version_attendue: number }
        Returns: {
          created_at: string
          created_by: string | null
          id: string
          regles: NonNullable<Json>
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "bienvenue_regles_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bienvenue_regles_version_courante: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      bilan_alignment_canonical: { Args: { q: Json }; Returns: Json }
      bilan_alignment_future: { Args: { q: Json }; Returns: Json }
      bilan_alignment_set_questions: {
        Args: { exo: number; md: Json; qs: Json }
        Returns: Json
      }
      bilan_autoriser_nouvelle_tentative: {
        Args: {
          p_apprenant_id: string
          p_confirmation: string
          p_exercice_id: number
          p_module_id: number
          p_motif: string
        }
        Returns: {
          apprenant_id: string
          autorise_par: string | null
          created_at: string
          exercice_id: number
          id: string
          module_id: number
          motif: string
          tentative_autorisee: number
          tentative_source: number
        }
        SetofOptions: {
          from: "*"
          to: "bilan_nouvelle_tentative_autorisations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bilan_code_corrige: { Args: { _choix: Json }; Returns: Json }
      bilan_corriger_snapshot: {
        Args: { p_reponses: Json; p_snapshot_id: string }
        Returns: Json
      }
      bilan_demarrer_passage: {
        Args: {
          p_apprenant_id: string
          p_exercice_id: number
          p_module_id: number
          p_operation_id?: string
          p_tentative: number
        }
        Returns: {
          apprenant_id: string
          bareme: Json | null
          created_at: string
          empreinte: string
          empreinte_source: string
          exercice_id: number
          filiere: string
          id: string
          matiere: string
          module_id: number
          nb_questions: number
          operation_id: string | null
          passage_cle: string
          questions: NonNullable<Json>
          tentative: number
        }
        SetofOptions: {
          from: "*"
          to: "bilan_passage_snapshots"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bilan_future_admin_apercu: {
        Args: { p_apprenant: string; p_module: number }
        Returns: Json
      }
      bilan_future_admin_grant: {
        Args: { p_apprenant: string; p_module: number }
        Returns: boolean
      }
      bilan_future_correction: { Args: { p_receipt: string }; Returns: Json }
      bilan_future_grant_internal: {
        Args: { p_module: number; p_owner: string }
        Returns: boolean
      }
      bilan_future_open: {
        Args: { p_exercise: number; p_module: number }
        Returns: Json
      }
      bilan_future_questions: { Args: { p_receipt: string }; Returns: Json }
      bilan_future_resume: { Args: { p_receipt: string }; Returns: Json }
      bilan_future_route: { Args: { p_module: number }; Returns: string }
      bilan_future_sans_trace_ancienne: {
        Args: { p_apprenant: string; p_module: number }
        Returns: boolean
      }
      bilan_future_save_draft: {
        Args: {
          p_answer: Json
          p_question: number
          p_receipt: string
          p_revision: number
          p_token: string
          p_version: string
        }
        Returns: Json
      }
      bilan_future_seed: {
        Args: { p_questions: Json; p_subject: number }
        Returns: string
      }
      bilan_future_submit: {
        Args: { p_answers: Json; p_receipt: string }
        Returns: Json
      }
      bilan_identite_creer: {
        Args: { p_exercice_id: number; p_module_id: number; p_question: Json }
        Returns: Json
      }
      bilan_normaliser_enonce: { Args: { _t: string }; Returns: string }
      bilan_ouvrir_passage_eleve: {
        Args: { p_exercice_id: number; p_module_id: number }
        Returns: Json
      }
      bilan_projection_historique_canon: {
        Args: { _type: string }
        Returns: Json
      }
      bilan_projection_questions: {
        Args: { _exercice: number; _module_bilan: number }
        Returns: {
          corrige: Json
          ord: number
          question_id: string
          version: string
        }[]
      }
      bilan_projection_selection_canon: {
        Args: { _type: string }
        Returns: Json
      }
      bilan_reponse_identite_valide: {
        Args: {
          p_cle_historique: string
          p_exercice_id: number
          p_module_id: number
          p_uid: string
        }
        Returns: boolean
      }
      bilan_snapshot_question_valide: {
        Args: { p_cle: string; p_snapshot_id: string }
        Returns: boolean
      }
      bilan_sync_champs: { Args: Record<PropertyKey, never>; Returns: string[] }
      bilan_sync_empreinte: { Args: { q: Json }; Returns: string }
      bilan_sync_enregistrer: {
        Args: {
          p_cote_source: string
          p_empreinte_attendue: string
          p_lien_id: string
          p_motif?: string
          p_question: Json
        }
        Returns: Json
      }
      bilan_sync_mapping: { Args: Record<PropertyKey, never>; Returns: Json }
      bilan_sync_payload: { Args: { q: Json }; Returns: Json }
      bilan_sync_router_editeur: {
        Args: {
          p_expected_updated_at: string
          p_module_data: Json
          p_module_id: number
        }
        Returns: Json
      }
      canonical_get_quiz_questions: {
        Args: { p_quiz_id: string }
        Returns: Json
      }
      canonical_start_exam_attempt: {
        Args: {
          p_apprenant_ref: string
          p_quiz_id: string
          p_tentative?: number
        }
        Returns: Json
      }
      canonical_update_question: {
        Args: {
          p_expected_version: number
          p_fields: Json
          p_origin?: string
          p_question_id: string
        }
        Returns: Json
      }
      capture_justificatif_annuler_association: {
        Args: { p_capture_id: string }
        Returns: Json
      }
      capture_justificatif_associer: {
        Args: { p_capture_id: string; p_transaction_id: string }
        Returns: Json
      }
      capture_justificatif_associer_interne: {
        Args: { p_capture_id: string; p_mode: string; p_transaction_id: string }
        Returns: Json
      }
      capture_justificatif_candidats: {
        Args: { p_capture_id: string }
        Returns: {
          banque: string
          date_operation: string
          ecart_jours: number
          forte: boolean
          fournisseur_client: string
          fournisseur_concorde: boolean
          libelle: string
          montant: number
          statut: string
          transaction_id: string
        }[]
      }
      capture_justificatif_candidats_interne: {
        Args: { p_capture_id: string }
        Returns: {
          banque: string
          date_operation: string
          ecart_jours: number
          forte: boolean
          fournisseur_client: string
          fournisseur_concorde: boolean
          libelle: string
          montant: number
          statut: string
          transaction_id: string
        }[]
      }
      capture_justificatif_categorie_valide: {
        Args: { p: string }
        Returns: boolean
      }
      capture_justificatif_corriger: {
        Args: { p_capture_id: string; p_champs: Json }
        Returns: Json
      }
      capture_justificatif_creer: {
        Args: {
          p_banque?: string
          p_mime: string
          p_nom_fichier: string
          p_ocr_path: string
          p_operation_id: string
          p_sha256: string
          p_storage_path: string
          p_taille: number
          p_url: string
        }
        Returns: Json
      }
      capture_justificatif_enregistrer_analyse: {
        Args: {
          p_capture_id: string
          p_erreur?: string
          p_modele: string
          p_resultat: Json
        }
        Returns: Json
      }
      capture_justificatif_exiger_admin: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      capture_justificatif_fournisseur_concorde: {
        Args: { p_fournisseur: string; p_libelle: string }
        Returns: boolean
      }
      capture_justificatif_journaliser: {
        Args: { p_action: string; p_capture_id: string; p_details: Json }
        Returns: undefined
      }
      capture_justificatif_nombre: {
        Args: { p: Json; p_cle: string }
        Returns: number
      }
      capture_justificatif_normaliser: { Args: { p: string }; Returns: string }
      capture_justificatif_rapprocher_auto: {
        Args: { p_capture_id: string }
        Returns: Json
      }
      capture_justificatif_rapprocher_interne: {
        Args: { p_capture_id: string }
        Returns: Json
      }
      capture_justificatif_reporter_fiche: {
        Args: { p_capture_id: string }
        Returns: undefined
      }
      capture_justificatif_reserver_analyse: {
        Args: { p_capture_id: string; p_forcer?: boolean }
        Returns: Json
      }
      capture_justificatif_transaction_liee: {
        Args: { p_justificatif_id: string }
        Returns: string
      }
      capture_justificatifs_liste: {
        Args: { p_avant?: string; p_limite?: number }
        Returns: Json
      }
      capture_justificatifs_relancer: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      capture_justificatifs_relancer_interne: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      check_apprenant_session: {
        Args: { _apprenant_id: string; _connexion_id: string; _event?: string }
        Returns: {
          disconnect_reason: string
          is_valid: boolean
          remaining_presence_seconds: number
          server_now: string
          session_started_at: string
          should_show_presence_prompt: boolean
        }[]
      }
      close_apprenant_connexion: {
        Args: { _apprenant_id?: string; _connexion_id: string }
        Returns: {
          closed: boolean
          ended_at: string
          reason: string
        }[]
      }
      cma_corriger_rattachement: {
        Args: {
          p_ancien: string
          p_apprenant: string
          p_ligne: string
          p_operation: string
          p_revision: number
        }
        Returns: string
      }
      compta_classement_annuler: { Args: { p_id: string }; Returns: boolean }
      compta_classer: {
        Args: {
          p_date_rattachement?: string
          p_justificatif_id?: string
          p_lignes: Json
          p_note?: string
          p_operation_id: string
          p_regle_cle?: string
          p_transaction_id: string
        }
        Returns: string
      }
      compta_classer_categorie: {
        Args: {
          p_categorie?: string
          p_date_rattachement?: string
          p_justificatif_id?: string
          p_lignes: Json
          p_note?: string
          p_operation_id: string
          p_regle_cle?: string
          p_transaction_id: string
        }
        Returns: string
      }
      compta_ecriture_annuler: {
        Args: { p_piece_id: string }
        Returns: boolean
      }
      compta_ecriture_enregistrer: {
        Args: {
          p_date: string
          p_lignes: Json
          p_operation_id: string
          p_piece_justificative?: string
          p_type: string
        }
        Returns: string
      }
      compta_exercice_ajouter: {
        Args: { p_debut: string; p_fin: string }
        Returns: string
      }
      compta_exiger_admin: { Args: Record<PropertyKey, never>; Returns: string }
      compta_regle_annuler: { Args: { p_id: string }; Returns: boolean }
      confirmer_changement_mdp_effectue: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      controle_qrc_armer: { Args: Record<PropertyKey, never>; Returns: number }
      controle_qrc_cloturer: { Args: { p_copie: string }; Returns: undefined }
      controle_qrc_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      core_admin_reset_exam: {
        Args: {
          p_admin_email?: string
          p_apprenant_id: string
          p_exam_id: string
          p_motif: string
          p_operation_id: string
        }
        Returns: {
          apprenant_id: string
          archived_attempt_ids: NonNullable<Json>
          archived_core_result_ids: NonNullable<Json>
          archived_legacy_result_ids: NonNullable<Json>
          created_at: string
          created_by: string | null
          created_email: string | null
          cutoff_at: string
          exam_id: string
          motif: string
          operation_id: string
          reset_id: string
        }
        SetofOptions: {
          from: "*"
          to: "core_exam_resets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      core_assert_session_owner: {
        Args: { p_apprenant_id: string }
        Returns: undefined
      }
      core_bridge_actif: { Args: { p_is_test: boolean }; Returns: boolean }
      core_bridge_actif_pour: {
        Args: { p_apprenant_id: string }
        Returns: boolean
      }
      core_bridge_compte_test: {
        Args: { p_apprenant_id: string }
        Returns: boolean
      }
      core_commenter_qrc: {
        Args: {
          p_commentaire: string
          p_corrige_email?: string
          p_dernier_evenement_attendu: number
          p_note_attendue: number
          p_operation_id: string
          p_qrc_instance_id: string
        }
        Returns: Json
      }
      core_contexte_correction_autorise: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      core_contexte_tentative_autorise: {
        Args: { p_apprenant_id: string }
        Returns: boolean
      }
      core_correct_qrc: {
        Args: {
          p_commentaire?: string
          p_corrige_email?: string
          p_note: number
          p_operation_id: string
          p_qrc_instance_id: string
        }
        Returns: Json
      }
      core_correct_qrc_publish: {
        Args: {
          p_commentaire?: string
          p_corrige_email?: string
          p_note: number
          p_operation_id: string
          p_qrc_instance_id: string
        }
        Returns: Json
      }
      core_est_elearning: { Args: { p_type: string }; Returns: boolean }
      core_est_proprietaire: {
        Args: { p_apprenant_id: string }
        Returns: boolean
      }
      core_finalize_attempt: {
        Args: {
          p_attempt_id: string
          p_operation_id: string
          p_qrc_questions?: string[]
          p_resultat?: Json
        }
        Returns: Json
      }
      core_identite_api_verifiee: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      core_import_passage_finalise: {
        Args: { p_result_id: string }
        Returns: Json
      }
      core_import_passages_finalises: {
        Args: { p_exam_prefix?: string; p_limit?: number }
        Returns: Json
      }
      core_note_attempt: {
        Args: { p_attempt_id: string }
        Returns: {
          points_qcm: number
          points_qrc: number
          qrc_restantes: number
          score20: number
          total: number
        }[]
      }
      core_operation_replay: {
        Args: { p_operation_id: string; p_operation_type: string }
        Returns: Json
      }
      core_publish_exam_version: {
        Args: {
          p_operation_id: string
          p_published_email?: string
          p_version_id: string
        }
        Returns: Json
      }
      core_publish_version_contenu: {
        Args: {
          p_content: Json
          p_email?: string
          p_exam_id: string
          p_exam_numero: string
          p_filiere: string
          p_is_test?: boolean
          p_module_id: number
          p_operation_id: string
        }
        Returns: {
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          created_email: string | null
          exam_id: string
          exam_numero: string
          filiere: string
          fingerprint: string
          id: string
          is_test: boolean
          module_id: number | null
          motif: string | null
          published_at: string | null
          published_by: string | null
          published_email: string | null
          retired_at: string | null
          statut: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "exam_content_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      core_purge_donnees_test: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      core_recalc_result: {
        Args: { p_attempt_id: string }
        Returns: {
          apprenant_id: string
          attempt_id: string
          published_at: string | null
          qrc_restantes: number
          result_id: string
          result_revision: number
          score: number | null
          status: string
          total: number | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "core_exam_results"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      core_reponse_qrc_vide: { Args: { p: Json }; Returns: boolean }
      core_restart_matiere: {
        Args: { p_attempt_id: string; p_motif?: string; p_operation_id: string }
        Returns: {
          apprenant_id: string
          attempt_id: string
          etat: string
          exam_id: string
          exam_version_id: string
          finished_at: string | null
          is_test: boolean
          snapshot: NonNullable<Json>
          snapshot_fingerprint: string
          started_at: string
        }
        SetofOptions: {
          from: "*"
          to: "exam_attempts_v2"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      core_retirer_version_examen: {
        Args: { p_exam_id: string; p_motif?: string; p_operation_id: string }
        Returns: {
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          created_email: string | null
          exam_id: string
          exam_numero: string
          filiere: string
          fingerprint: string
          id: string
          is_test: boolean
          module_id: number | null
          motif: string | null
          published_at: string | null
          published_by: string | null
          published_email: string | null
          retired_at: string | null
          statut: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "exam_content_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      core_revise_qrc_publish: {
        Args: {
          p_commentaire?: string
          p_corrige_email?: string
          p_note: number
          p_note_attendue: number
          p_operation_id: string
          p_qrc_instance_id: string
        }
        Returns: Json
      }
      core_save_answer: {
        Args: {
          p_attempt_id: string
          p_expected_revision: number
          p_operation_id: string
          p_question_id: string
          p_session_origine?: string
          p_valeur: Json
        }
        Returns: Json
      }
      core_snapshot_has_question: {
        Args: { p_question_id: string; p_snapshot: Json }
        Returns: boolean
      }
      core_snapshot_question_ids: { Args: { p_node: Json }; Returns: string[] }
      core_start_attempt: {
        Args: {
          p_apprenant_id: string
          p_exam_id: string
          p_is_test?: boolean
          p_matiere: string
          p_operation_id: string
        }
        Returns: {
          apprenant_id: string
          attempt_id: string
          etat: string
          exam_id: string
          exam_version_id: string
          finished_at: string | null
          is_test: boolean
          snapshot: NonNullable<Json>
          snapshot_fingerprint: string
          started_at: string
        }
        SetofOptions: {
          from: "*"
          to: "exam_attempts_v2"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      core_sujet_publie: { Args: { p_exam_id: string }; Returns: boolean }
      corrige_officiel_actuel: {
        Args: { p_attempt_ids: string[] }
        Returns: Json
      }
      corriger_releve_gel_bug: {
        Args: {
          _apprenant_id: string
          _approuve_par: string
          _modules: number[]
          _motif: string
          _preuves: Json
        }
        Returns: Json
      }
      corriger_releve_gel_bug_v2: {
        Args: {
          _apprenant_id: string
          _approuve_par: string
          _motif: string
          _preuves: Json
          _progressions: Json
        }
        Returns: Json
      }
      corriger_releve_gel_eb_v3: {
        Args: {
          _apprenant_id: string
          _approuve_par: string
          _limites?: Json
          _minutes_total: number
          _module_eb: number
          _motif: string
          _progression: number
          _provisoire: boolean
          _remises: Json
        }
        Returns: Json
      }
      creer_facture_commune_fc: {
        Args: {
          _confirmer_factures_existantes?: boolean
          _id: string
          _lignes: Json
          _payeur_apprenant_id: string
          _session_id: string
        }
        Returns: {
          apprenant_id: string | null
          client_adresse: string | null
          client_email: string | null
          client_nom: string
          client_opco: string | null
          client_siret: string | null
          created_at: string
          date_echeance: string | null
          date_emission: string
          date_paiement: string | null
          id: string
          import_dossier: Json | null
          lignes_apprenants: NonNullable<Json>
          montant_ht: number
          montant_ttc: number
          montant_tva: number
          numero: string
          numero_convention: string | null
          numero_dossier_cpf: string | null
          numero_engagement: string | null
          session_id: string | null
          statut: string | null
          tva_taux: number
          type_financement: string
          type_prestation: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "factures"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      crm_date_examen_iso: { Args: { p_text: string }; Returns: string }
      crm_enregistrer_reinscription: {
        Args: {
          p_apprenant: string
          p_choix: string
          p_examen: string
          p_operation: string
          p_precedent?: string
        }
        Returns: {
          apprenant_id: string
          auteur: string
          choix: string
          created_at: string
          date_examen: string
          id: string
          operation_id: string
        }
        SetofOptions: {
          from: "*"
          to: "crm_reinscription_choix"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      crm_lire_extension_acces: { Args: { p_apprenant: string }; Returns: Json }
      crm_preparer_reactivation: {
        Args: { p_apprenant: string }
        Returns: Json
      }
      crm_reactiver_un_mois: {
        Args: {
          p_apprenant: string
          p_fin_confirmee: string
          p_fin_precedente: string
          p_operation: string
        }
        Returns: {
          apprenant_id: string
          auteur: string
          created_at: string
          debut: string
          fin: string
          fin_precedente: string | null
          id: string
          operation_id: string
        }
        SetofOptions: {
          from: "*"
          to: "crm_acces_extensions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      daitch_mokotoff: { Args: { "": string }; Returns: string[] }
      decaler_examen_theorique: {
        Args: {
          p_ancienne_date: string
          p_apprenant_id: string
          p_email?: string
          p_nouveau_lieu?: string
          p_nouvelle_date: string
          p_nouvelle_iso: string
          p_operation_id: string
        }
        Returns: {
          ancienne_date: string
          ancienne_session_id: string | null
          apprenant_id: string
          apprenant_nom: string | null
          apprenant_prenom: string | null
          auteur: string | null
          auteur_email: string | null
          created_at: string
          demandes_urgentes_closes: number
          id: string
          nouvelle_date: string
          nouvelle_session_id: string | null
          operation_id: string
          type_apprenant: string | null
        }
        SetofOptions: {
          from: "*"
          to: "examen_theorique_decalages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delier_fiches_regroupees: {
        Args: { p_motif: string; p_rattachement_id: string }
        Returns: Json
      }
      deplacer_candidats_pratique: {
        Args: {
          p_apprenant_ids: string[]
          p_cible_examen: string
          p_operation_id: string
          p_source_examen: string
          p_source_periode: string
        }
        Returns: Json
      }
      deplacer_candidats_pratique_v2: {
        Args: {
          p_apprenant_ids: string[]
          p_cible_examen: string
          p_operation_id: string
          p_reservations?: Json
          p_source_examen: string
          p_source_periode: string
        }
        Returns: Json
      }
      deplacer_compte_vers_dossier: {
        Args: {
          p_auteur: string
          p_cible: string
          p_origine: string
          p_uid: string
        }
        Returns: Json
      }
      desacquitter_facture: { Args: { p_facture_id: string }; Returns: Json }
      dmetaphone: { Args: { "": string }; Returns: string }
      dmetaphone_alt: { Args: { "": string }; Returns: string }
      document_admin_valide: {
        Args: { d: Json; p_type: string }
        Returns: boolean
      }
      document_prerequis_rempli: {
        Args: { d: Json; p_type: string }
        Returns: boolean
      }
      document_prerequis_signe: {
        Args: { d: Json; p_doc: string; p_type: string }
        Returns: boolean
      }
      dossier_racine: { Args: { _apprenant_id: string }; Returns: string }
      eb_notes_actualiser: {
        Args: {
          p_attempt_id: string
          p_operation_id: string
          p_revision_attendue: number
        }
        Returns: Json
      }
      eb_notes_diagnostic: {
        Args: { p_apres?: string; p_attempt_id?: string; p_limite?: number }
        Returns: Json
      }
      eb_notes_diagnostic_ancien: {
        Args: { p_apres?: string; p_limite?: number }
        Returns: Json
      }
      eb_reponses_renseignees: { Args: { _r: Json }; Returns: boolean }
      emargement_annuler_refus: {
        Args: { p_emargement_id: string; p_raison: string }
        Returns: Json
      }
      emargement_completer_feuille_vide: {
        Args: {
          p_auteur: string
          p_confirme_identite: boolean
          p_confirme_lieu: boolean
          p_emargement_id: string
          p_image_vierge: string
          p_signature: string
          p_user_agent: string
        }
        Returns: Json
      }
      emargement_controle_creneau: {
        Args: { p_apprenant_id: string; p_creneau: string; p_date: string }
        Returns: Json
      }
      emargement_creneaux_reels: {
        Args: { p_apprenant_id: string }
        Returns: {
          creneau: string
          date_cours: string
          debut: string
          fin: string
          pratique: boolean
        }[]
      }
      emargement_fenetre_ouverte: {
        Args: { p_date: string; p_debut: string; p_maintenant: string }
        Returns: boolean
      }
      emargement_fenetres_eleve: {
        Args: { p_apprenant_id: string }
        Returns: {
          creneau: string
          date_cours: string
          debut: string
          fin: string
          ouverte: boolean
          ouvre_le: string
          pratique: boolean
          serveur_le: string
        }[]
      }
      emargement_pratique_matin_signe: {
        Args: { p_apprenant_id: string; p_date: string }
        Returns: boolean
      }
      emargement_refuser: {
        Args: { p_emargement_id: string; p_raison: string }
        Returns: Json
      }
      emargement_theorie_inscrite: {
        Args: { p_apprenant_id: string; p_session_id?: string }
        Returns: {
          creneau: string
          date_cours: string
          debut: string
          fin: string
          pratique: boolean
        }[]
      }
      enforce_apprenant_session_limits: {
        Args: Record<PropertyKey, never>
        Returns: {
          closed_max_duration: number
          closed_no_response: number
        }[]
      }
      enquete_satisfaction_conclure: {
        Args: {
          _accuse: string
          _apprenant_id: string
          _destinataire: string
          _detail: string
          _statut: string
        }
        Returns: undefined
      }
      enquete_satisfaction_envoi_initial: {
        Args: { _apprenant_id: string }
        Returns: string
      }
      enquete_satisfaction_est_afajdar: {
        Args: { _texte: string }
        Returns: boolean
      }
      enquete_satisfaction_motif_refus: {
        Args: { _apprenant_id: string }
        Returns: string
      }
      enquete_satisfaction_reclamer: {
        Args: { _apprenant_id: string }
        Returns: {
          destinataire: string
          formation: string
          nom: string
          prenom: string
        }[]
      }
      enquete_satisfaction_relance_conclure: {
        Args: {
          _accuse: string
          _apprenant_id: string
          _destinataire: string
          _detail: string
          _statut: string
        }
        Returns: undefined
      }
      enquete_satisfaction_relance_motif: {
        Args: { _apprenant_id: string }
        Returns: string
      }
      enquete_satisfaction_relance_reclamer: {
        Args: { _apprenant_id: string }
        Returns: {
          destinataire: string
          formation: string
          nom: string
          prenom: string
        }[]
      }
      enquete_satisfaction_relances_enfiler: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      enregistrer_questions_affichees: {
        Args: {
          _apprenant_id: string
          _exercice_id: string
          _question_ids: string[]
        }
        Returns: string[]
      }
      est_compte_test: { Args: { _apprenant_id: string }; Returns: boolean }
      est_dossier_lie_emargement: {
        Args: { _apprenant_id: string }
        Returns: boolean
      }
      est_proprietaire_apprenant: {
        Args: { _apprenant_id: string }
        Returns: boolean
      }
      etat_completion_modules: {
        Args: { _apprenant_id: string }
        Returns: {
          completed_at: string
          module_id: number
          preuve_complete: boolean
          progress: number
          progress_effectif: number
          questions_prouvees: number
          questions_requises: number
          status: string
          status_effectif: string
        }[]
      }
      exam_editor_required_schema_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      exam_id_for_module: { Args: { _module_id: number }; Returns: string }
      exam_matiere_signature: { Args: { _matiere: Json }; Returns: string }
      exam_numero_from_id: { Args: { _exam_id: string }; Returns: number }
      exam_subject_reset_context: {
        Args: {
          p_apprenant_id: string
          p_exam_id: string
          p_matiere_id: string
        }
        Returns: Json
      }
      exam_subject_reset_expired_empty: {
        Args: { p_attempt_id: string; p_source_exercice_id: string }
        Returns: boolean
      }
      examens_blancs_controle: {
        Args: { _apprenant_id: string; _module_id: number }
        Returns: Json
      }
      examens_blancs_preuve_soumission: {
        Args: { _apprenant_id: string; _module_id: number }
        Returns: boolean
      }
      examens_blancs_valider_si_complet: {
        Args: { _apprenant_id: string; _exam_id: string }
        Returns: undefined
      }
      facture_modifier_version: {
        Args: {
          _email: string
          _expected: string
          _id: string
          _operation: string
          _patch: Json
        }
        Returns: {
          apres: NonNullable<Json>
          avant: NonNullable<Json>
          created_at: string
          created_by: string
          destinataire: string
          envoi_le: string | null
          erreur: string | null
          facture_id: string
          id: string
          message_id: string | null
          pdf_path: string | null
          statut_envoi: string
        }
        SetofOptions: {
          from: "*"
          to: "facture_revisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      facture_rattacher_apprenants: {
        Args: { _apprenant_ids: string[]; _facture_id: string }
        Returns: {
          apprenant_id: string
          created_at: string
          created_by: string
          facture_id: string
          id: string
          nom_apprenant: string
        }[]
        SetofOptions: {
          from: "*"
          to: "facture_apprenants_rattachements"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      fc_papier_creneaux: {
        Args: { p_apprenant: string }
        Returns: {
          date_emargement: string
          demi_journee: string
          document_id: string
          heures: number
          id: string
          session_id: string
        }[]
      }
      figer_releve_jalons: {
        Args: {
          _apprenant_id: string
          _empreinte: string
          _methode: string
          _motif: string
          _nouvelle_version?: boolean
          _payload: Json
        }
        Returns: {
          apprenant_id: string
          created_at: string
          cree_par: string
          date_fin_formation: string
          empreinte: string
          id: string
          methode: string
          motif: string
          payload: NonNullable<Json>
          remplace_gel_id: string | null
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "releve_jalons_gels"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fin_acces_elearning: { Args: { _id: string }; Returns: string }
      fusion_details_progression: {
        Args: { _ancien: Json; _nouveau: Json }
        Returns: Json
      }
      geler_releves_fin_acces: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      generer_emargements_planning_pratique: {
        Args: { p_apprenant_id?: string }
        Returns: number
      }
      generer_emargements_session: {
        Args: { p_session_id: string }
        Returns: number
      }
      get_active_apprenant_connexion_info: {
        Args: { _apprenant_id: string; _client_session_id?: string }
        Returns: {
          ip_address: string
          last_seen_at: string
          source: string
          started_at: string
          user_agent: string
        }[]
      }
      get_canonical_quiz_questions: {
        Args: { p_fournisseur_token: string; p_quiz_id: string }
        Returns: {
          active: boolean
          choix: NonNullable<Json>
          created_at: string
          enonce: string
          explication: string | null
          image: string | null
          image_size: string | null
          legacy_question_id: number
          position: number
          question_id: string
          quiz_id: string
          section_id: number
          source: string
          updated_at: string
          updated_by_fournisseur_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "quiz_questions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_pratique_candidate_notes: {
        Args: { p_date_pratique: string; p_exam_date: string }
        Returns: {
          apprenant_id: string
          created_at: string
          created_by: string
          date_pratique: string
          exam_date: string
          id: string
          note: string
          operation_id: string
          revision: number
        }[]
        SetofOptions: {
          from: "*"
          to: "pratique_candidate_note_revisions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      historique_obligations_modules: {
        Args: { _apprenant_id: string }
        Returns: {
          ajout: string
          exercice_id: string
          module_id: number
          question_id: string
          supp: string
        }[]
      }
      importer_dossiers_brouillons: {
        Args: { _lignes: Json; _operation: string; _organisme: string }
        Returns: Json
      }
      is_current_user_apprenant: {
        Args: { _apprenant_id: string }
        Returns: boolean
      }
      jsonb_as_array: { Args: { p: Json }; Returns: Json }
      live_correct_response: {
        Args: { _commentaire: string; _points: number; _response_id: string }
        Returns: {
          commentaire: string | null
          corrected_at: string | null
          corrected_by: string | null
          corrigee_manuellement: boolean
          created_at: string
          est_correcte: boolean | null
          id: string
          live_session_id: string
          participant_id: string
          points_max: number
          points_obtenus: number | null
          question_id: string
          question_index: number
          question_type: string
          reponse: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "live_responses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      live_join_session: {
        Args: { _code: string; _device_token: string; _display_name: string }
        Returns: {
          apprenant_id: string | null
          device_token: string
          display_name: string
          id: string
          joined_at: string
          last_seen_at: string
          live_session_id: string
          score: number
        }
        SetofOptions: {
          from: "*"
          to: "live_participants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      live_submit_response: {
        Args: {
          _device_token: string
          _est_correcte: boolean
          _participant_id: string
          _points_max: number
          _question_id: string
          _question_index: number
          _question_type: string
          _reponse: string
        }
        Returns: {
          commentaire: string | null
          corrected_at: string | null
          corrected_by: string | null
          corrigee_manuellement: boolean
          created_at: string
          est_correcte: boolean | null
          id: string
          live_session_id: string
          participant_id: string
          points_max: number
          points_obtenus: number | null
          question_id: string
          question_index: number
          question_type: string
          reponse: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "live_responses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      log_error: {
        Args: {
          _component_stack?: string
          _context?: Json
          _fingerprint?: string
          _level?: string
          _message: string
          _route?: string
          _source?: string
          _stack?: string
          _url?: string
          _user_agent?: string
          _user_email?: string
          _user_id?: string
        }
        Returns: string
      }
      mes_formations: {
        Args: Record<PropertyKey, never>
        Returns: {
          acces_debut: string
          acces_fin: string
          actif: boolean
          apprenant_id: string
          date_debut: string
          date_fin: string
          formation_choisie: string
          ouvrable: boolean
          sessions: string
          type_apprenant: string
        }[]
      }
      module_quiz_requis_actifs: {
        Args: { _module_id: number }
        Returns: {
          exercice_id: number
          ordre: number
          titre: string
        }[]
      }
      mon_changement_mdp_requis: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      obligations_non_datees_anterieures: {
        Args: { _apprenant_id: string }
        Returns: {
          exercice_id: string
          module_id: number
          question_id: string
        }[]
      }
      ouvrir_quiz_instantane: {
        Args: { _apprenant_id: string; _exercice_id: string }
        Returns: {
          empreinte: string
          question_ids: string[]
          revision: string
        }[]
      }
      parcours_modalite: {
        Args: { p_formation: string; p_type: string }
        Returns: string
      }
      persist_answer_batch: {
        Args: {
          p_apprenant_id: string
          p_completed: boolean
          p_events: Json
          p_exercice_id: string
          p_exercice_type: string
          p_module_id: number
          p_reponses: Json
          p_score: number
          p_updated_at: string
          p_user_id: string
        }
        Returns: {
          accepted_event_ids: string[]
          saved: boolean
          stored_reponses: Json
          stored_tentative: number
          stored_updated_at: string
        }[]
      }
      persist_answer_batch_v2: {
        Args: {
          p_apprenant_id: string
          p_base_seq: number
          p_completed: boolean
          p_events: Json
          p_exercice_id: string
          p_exercice_type: string
          p_module_id: number
          p_reponses: Json
          p_score: number
          p_user_id: string
        }
        Returns: {
          accepted_event_ids: string[]
          frozen: boolean
          saved: boolean
          skipped_questions: string[]
          stored_reponses: Json
          stored_tentative: number
          stored_updated_at: string
          stored_write_seq: number
        }[]
      }
      persist_answer_batch_v3: {
        Args: {
          p_apprenant_id: string
          p_base_seq: number
          p_completed: boolean
          p_events: Json
          p_exercice_id: string
          p_exercice_type: string
          p_module_id: number
          p_originaux: Json
          p_reponses: Json
          p_score: number
          p_user_id: string
        }
        Returns: {
          accepted_event_ids: string[]
          frozen: boolean
          saved: boolean
          skipped_questions: string[]
          stored_meta: Json
          stored_originaux: Json
          stored_reponses: Json
          stored_tentative: number
          stored_updated_at: string
          stored_write_seq: number
        }[]
      }
      peut_lire_contenu_pedagogique: {
        Args: { _uid: string }
        Returns: boolean
      }
      pratique_creneaux_planifies: {
        Args: { p_creneau?: string; p_date: string }
        Returns: {
          creneau: string
          debut: string
          fin: string
        }[]
      }
      prerequis_administratifs_etat: {
        Args: { p_apprenant: string }
        Returns: Json
      }
      prerequis_attester_signature: {
        Args: {
          p_doc: string
          p_hauteur: number
          p_largeur: number
          p_signature: string
        }
        Returns: boolean
      }
      prerequis_cours_autorise: {
        Args: { p_apprenant: string }
        Returns: boolean
      }
      prerequis_cours_autorise_utilisateur: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      prerequis_documents_candidats: {
        Args: { p_apprenant: string }
        Returns: {
          apprenant_id: string
          document_id: string
          propre: boolean
          rempli: boolean
          signature: string
          signe: boolean
          type_document: string
          updated_at: string
        }[]
      }
      prerequis_signer_document: {
        Args: {
          p_apprenant: string
          p_hauteur: number
          p_largeur: number
          p_signature: string
          p_type: string
        }
        Returns: Json
      }
      presentiel_bilan_jour: {
        Args: { p_apprenant: string; p_date: string; p_exclure: string[] }
        Returns: {
          prevues: number
          signees: number
          validees: number
        }[]
      }
      presentiel_decider_validation: {
        Args: {
          p_action: string
          p_apprenant: string
          p_motif: string
          p_operation: string
          p_validation: string
          p_version: number
        }
        Returns: {
          action: string
          apprenant_id: string
          created_at: string
          created_by: string
          id: string
          motif: string
          operation_id: string
          original: NonNullable<Json>
          validation_id: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "presentiel_validation_decisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      presentiel_decision_active: {
        Args: { p_validation: string }
        Returns: boolean
      }
      presentiel_dossier_protege: {
        Args: { p_apprenant: string }
        Returns: boolean
      }
      presentiel_signature_valide: { Args: { u: string }; Returns: boolean }
      presentiel_validations_effectives: {
        Args: { p_apprenant: string }
        Returns: {
          apprenant_id: string
          categorie: string | null
          created_at: string
          created_by: string | null
          date_presence: string | null
          heures: number
          id: string
          motif: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "presentiel_heures_validees"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      presentiel_valider_creneau: {
        Args: {
          p_apprenant: string
          p_confirme: boolean
          p_creneau: string
          p_date: string
          p_debut: string
          p_fin: string
          p_formateur: string
          p_formateur_nom: string
          p_inscription: string
          p_justificatif: string
          p_justificatif_libelle: string
          p_operation: string
          p_pdf_chemin: string
          p_remplace: string[]
          p_session: string
        }
        Returns: Json
      }
      qrc_attempt_publication_state: {
        Args: { p_attempt_id: string }
        Returns: {
          corrigees: number
          en_attente: number
          publiable: boolean
          total: number
        }[]
      }
      qrc_commentaire_rapide_enregistrer: {
        Args: {
          p_archive?: boolean
          p_id: string
          p_texte: string
          p_version?: number
        }
        Returns: {
          archive: boolean
          created_at: string
          created_by: string
          id: string
          texte: string
          updated_at: string
          updated_by: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "qrc_commentaires_rapides"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      qrc_demander_verification: {
        Args: { p_qrc_instance_id: string }
        Returns: Json
      }
      qrc_disable_engine: {
        Args: { p_quiz_id: string; p_reason?: string }
        Returns: boolean
      }
      qrc_engine_enabled: { Args: { _quiz_id: string }; Returns: boolean }
      qrc_historique_choix: { Args: { p: Json }; Returns: Json }
      qrc_historique_commentaires_eleve: {
        Args: { p_result_ids: string[] }
        Returns: {
          commentaire: string
          created_at: string
          note: number
          question_id: string
          result_id: string
          revision: number
        }[]
      }
      qrc_historique_commenter: {
        Args: {
          p_commentaire: string
          p_note_attendue: number
          p_operation_id: string
          p_question_id: string
          p_result_id: string
          p_revision_attendue: number
        }
        Returns: Json
      }
      qrc_historique_liaison_prouvee: {
        Args: { p_result_id: string }
        Returns: boolean
      }
      qrc_historique_noter: {
        Args: {
          p_commentaire?: string
          p_note: number
          p_operation_id: string
          p_question_id: string
          p_reconnaissance?: string
          p_result_id: string
          p_score_attendu: number
          p_seuil?: number
        }
        Returns: Json
      }
      qrc_historique_preuve_remise: {
        Args: { p_result_id: string }
        Returns: Json
      }
      qrc_historique_reponses_identiques: {
        Args: { p_details: Json; p_reponses: Json }
        Returns: boolean
      }
      qrc_historique_reviser: {
        Args: {
          p_commentaire?: string
          p_note: number
          p_note_attendue: number
          p_operation_id: string
          p_question_id: string
          p_reconnaissance?: string
          p_result_id: string
          p_score_attendu: number
          p_seuil?: number
        }
        Returns: Json
      }
      qrc_historique_valide: { Args: { c: Json }; Returns: boolean }
      qrc_ia_bilan_statuts: {
        Args: Record<PropertyKey, never>
        Returns: {
          apprenant_id: string
          attempt_id: string
          exam_id: string
          finished_at: string
          qrc_instance_id: string
          statut: string
          suite_code: string
          suite_statut: string
          trace_http: number
          trace_statut: string
        }[]
      }
      qrc_ia_budget_engage: { Args: { p_mois: string }; Returns: number }
      qrc_ia_budget_etat: { Args: Record<PropertyKey, never>; Returns: Json }
      qrc_ia_budget_regler: {
        Args: { p_annuler?: boolean; p_credits_reels: number; p_id: string }
        Returns: undefined
      }
      qrc_ia_budget_reserver: {
        Args: { p_credits_max: number; p_ref: string; p_source: string }
        Returns: string
      }
      qrc_ia_compter_copies_en_attente: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      qrc_ia_copie_rattrapable: {
        Args: { p_result_id: string }
        Returns: string
      }
      qrc_ia_copies_en_attente_elearning: {
        Args: { p_min_age?: string }
        Returns: {
          apprenant_id: string
          attempt_id: string
          exam_id: string
          fin: string
          nb: number
        }[]
      }
      qrc_ia_definir_actif: {
        Args: { p_actif: boolean; p_email?: string }
        Returns: Json
      }
      qrc_ia_dispatch_suites: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      qrc_ia_enfiler: {
        Args: { p_attempt: string; p_origine?: string }
        Returns: string
      }
      qrc_ia_identite_compte_test: {
        Args: { p_email: string; p_nom: string; p_prenom: string }
        Returns: boolean
      }
      qrc_ia_mois_paris: { Args: { p?: string }; Returns: string }
      qrc_ia_publier_auto: {
        Args: {
          p_attempt: string
          p_id: string
          p_initial: boolean
          p_justification: string
          p_note: number
          p_operation: string
          p_qrc: string
          p_reponse: Json
          p_run_id?: string
        }
        Returns: Json
      }
      qrc_ia_publier_initial: {
        Args: {
          p_id: string
          p_justification: string
          p_note: number
          p_operation: string
        }
        Returns: Json
      }
      qrc_ia_publier_reprise: {
        Args: {
          p_id: string
          p_justification: string
          p_note: number
          p_operation: string
          p_run_id?: string
        }
        Returns: Json
      }
      qrc_ia_raison_file: { Args: { p_attempt: string }; Returns: string }
      qrc_ia_rattrapage_historique: {
        Args: { p_motif: string; p_result_id: string }
        Returns: Json
      }
      qrc_ia_rattrapage_historique_lot: {
        Args: { p_limite?: number }
        Returns: Json
      }
      qrc_ia_reconcilier: { Args: Record<PropertyKey, never>; Returns: Json }
      qrc_ia_reserver_auto: {
        Args: { p_base: Json; p_qrc: string }
        Returns: Json
      }
      qrc_ia_reserver_reprise: {
        Args: {
          p_base: Json
          p_interruption_confirmee?: boolean
          p_qrc: string
        }
        Returns: string
      }
      qrc_ia_reserver_reprise_exceptionnelle: {
        Args: { p_base: Json; p_qrc: string }
        Returns: string
      }
      qrc_ia_suite_claim: {
        Args: { p_attempt: string; p_token?: string }
        Returns: boolean
      }
      qrc_ia_type_elearning: {
        Args: { p_modalite: string; p_type: string }
        Returns: boolean
      }
      qrc_pilot_integrity: {
        Args: { p_quiz_id: string }
        Returns: {
          anomalie: boolean
          corrections_perdues: number
          corrigees: number
          doublons: number
          en_attente: number
          ids_crees: number
          manquantes: number
          passages: number
          qrc_repondues: number
        }[]
      }
      qrc_practice_access: { Args: { p_quiz: string }; Returns: boolean }
      qrc_practice_answer_valid: {
        Args: { p_answer: Json; p_complete?: boolean; p_rule: Json }
        Returns: boolean
      }
      qrc_practice_manifest: { Args: { p_quiz: string }; Returns: Json }
      qrc_practice_open: {
        Args: { p_new?: boolean; p_operation: string; p_quiz: string }
        Returns: Json
      }
      qrc_practice_read: { Args: { p_attempt: string }; Returns: Json }
      qrc_practice_save: {
        Args: {
          p_answer: Json
          p_attempt: string
          p_expected: number
          p_key: string
          p_operation: string
        }
        Returns: Json
      }
      qrc_practice_submit: {
        Args: { p_attempt: string; p_expected: number; p_operation: string }
        Returns: Json
      }
      qrc_practice_zone_options: { Args: { p_zone: string }; Returns: Json }
      qrc_taxi_ia_claim: {
        Args: {
          p_answer_hash: string
          p_identity: string
          p_question: number
          p_quiz: string
          p_retry?: boolean
          p_user: string
          p_version: string
        }
        Returns: Json
      }
      qualiopi_collecte_cle_valide: { Args: { _cle: string }; Returns: boolean }
      qualiopi_collecte_enregistrer: {
        Args: {
          _date_evenement: string
          _description: string
          _emplacement: string
          _execution_id: string
          _fichiers: Json
          _lien_url: string
          _regle: string
          _source_id: string
          _source_libelle: string
          _titre: string
          _version_hash: string
        }
        Returns: {
          action: string
          preuve_id: string
        }[]
      }
      qualiopi_collecte_purger: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      qualiopi_collecte_relancer_echecs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      qualiopi_personne_renouvelable: {
        Args: { _nom: string }
        Returns: boolean
      }
      qualiopi_renouvellement_brouillon: {
        Args: { _cle: string }
        Returns: string
      }
      qualiopi_renouvellements_detecter: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      quiz_cas_pratique_feries_protection_prete: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      quiz_equipements_taxi_protection_prete: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      quiz_instantane_note_remise: {
        Args: {
          _apprenant_id: string
          _cree: string
          _exercice_id: string
          _reponses: Json
        }
        Returns: Record<string, unknown>
      }
      quiz_instantane_remises_non_prouvees: {
        Args: { _apprenant_id: string; _module_id: number }
        Returns: string
      }
      quiz_lyon_reponses_completes: {
        Args: { _apprenant_id: string; _reponses?: Json }
        Returns: boolean
      }
      quiz_lyon_seuil: { Args: { _apprenant_id: string }; Returns: number }
      rattacher_attente_cma: {
        Args: { p_apprenant: string; p_attente: string }
        Returns: string
      }
      rattacher_fiches_existantes: {
        Args: {
          p_compte_attendu: string
          p_confirmations: string[]
          p_operation_id: string
          p_principal: string
          p_rattache: string
        }
        Returns: Json
      }
      rechercher_fiches_a_regrouper: {
        Args: { p_apprenant: string; p_recherche?: string }
        Returns: {
          a_compte: boolean
          abandonnee: boolean
          date_naissance: string
          email: string
          formation_choisie: string
          id: string
          meme_email: boolean
          meme_naissance: boolean
          meme_nom: boolean
          meme_telephone: boolean
          nom: string
          prenom: string
          racine: string
          statut: string
          telephone: string
        }[]
      }
      reconcilier_inscriptions_pratique: {
        Args: { p_depuis?: string }
        Returns: {
          out_apprenant_id: string
          out_date_pratique: string
          out_session_id: string
        }[]
      }
      regroupement_apercu_interne: {
        Args: { p_principal: string; p_rattache: string }
        Returns: Json
      }
      regroupement_donnees_dossier: { Args: { p_id: string }; Returns: Json }
      regroupement_norm_nom: { Args: { t: string }; Returns: string }
      regroupement_norm_tel: { Args: { t: string }; Returns: string }
      regroupement_prenom_proche: {
        Args: { a: string; b: string }
        Returns: boolean
      }
      releve_demander_resolution: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      releve_figer_contenu: { Args: Record<PropertyKey, never>; Returns: Json }
      releve_sources_apprenant: { Args: { _id: string }; Returns: Json }
      reponse_enregistree: { Args: { v: Json }; Returns: boolean }
      reset_quiz_attempt: {
        Args: { _apprenant_id: string; _exercice_id: string }
        Returns: {
          apprenant_id: string
          bonnes_reponses: number | null
          completed: boolean
          created_at: string
          exercice_id: string
          exercice_type: string
          id: string
          originaux_exacts: NonNullable<Json>
          reponses: NonNullable<Json>
          reponses_meta: NonNullable<Json>
          score: number | null
          source_noyau: string | null
          status: string
          submitted_at: string | null
          tentative: number
          total_questions: number | null
          updated_at: string
          user_id: string
          write_seq: number
        }
        SetofOptions: {
          from: "*"
          to: "reponses_apprenants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      run_bilan_t3p_gestion_alignment_20261108: {
        Args: { p_expected: Json }
        Returns: Json
      }
      save_canonical_quiz_question: {
        Args: {
          p_active?: boolean
          p_choix: Json
          p_enonce: string
          p_explication?: string
          p_fournisseur_token: string
          p_image?: string
          p_image_size?: string
          p_legacy_question_id: number
          p_position: number
          p_quiz_id: string
          p_section_id: number
        }
        Returns: {
          active: boolean
          choix: NonNullable<Json>
          created_at: string
          enonce: string
          explication: string | null
          image: string | null
          image_size: string | null
          legacy_question_id: number
          position: number
          question_id: string
          quiz_id: string
          section_id: number
          source: string
          updated_at: string
          updated_by_fournisseur_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "quiz_questions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_canonical_quiz_question_v2: {
        Args: {
          p_active?: boolean
          p_choix: Json
          p_enonce: string
          p_expected_updated_at?: string
          p_explication?: string
          p_fournisseur_token: string
          p_image?: string
          p_image_size?: string
          p_legacy_question_id: number
          p_position: number
          p_quiz_id: string
          p_section_id: number
        }
        Returns: {
          active: boolean
          choix: NonNullable<Json>
          created_at: string
          enonce: string
          explication: string | null
          image: string | null
          image_size: string | null
          legacy_question_id: number
          position: number
          question_id: string
          quiz_id: string
          section_id: number
          source: string
          updated_at: string
          updated_by_fournisseur_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "quiz_questions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_module_completion: {
        Args: {
          _apprenant_id: string
          _completed?: boolean
          _details?: Json
          _module_id: number
          _progress?: number
          _score_max?: number
          _score_obtenu?: number
        }
        Returns: {
          apprenant_id: string
          completed_at: string | null
          created_at: string
          details: Json | null
          id: string
          module_id: number
          pages_completees: NonNullable<Json>
          progress: number
          score_max: number | null
          score_obtenu: number | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "apprenant_module_completion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_module_editor_state: {
        Args: {
          p_deleted_cours: Json
          p_deleted_exercices: Json
          p_expected_updated_at?: string
          p_module_data: Json
          p_module_id: number
          p_source_fingerprint: string
        }
        Returns: {
          updated_at: string
        }[]
      }
      save_module_pages_progress: {
        Args: {
          _apprenant_id: string
          _module_id: number
          _pages: Json
          _progress?: number
        }
        Returns: {
          apprenant_id: string
          completed_at: string | null
          created_at: string
          details: Json | null
          id: string
          module_id: number
          pages_completees: NonNullable<Json>
          progress: number
          score_max: number | null
          score_obtenu: number | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "apprenant_module_completion"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_pratique_candidate_note: {
        Args: {
          p_apprenant_id: string
          p_date_pratique: string
          p_exam_date: string
          p_expected_revision: number
          p_note: string
          p_operation_id: string
        }
        Returns: {
          apprenant_id: string
          created_at: string
          created_by: string
          date_pratique: string
          exam_date: string
          id: string
          note: string
          operation_id: string
          revision: number
        }
        SetofOptions: {
          from: "*"
          to: "pratique_candidate_note_revisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      search_apprenant_onboarding: {
        Args: { p_nom: string; p_prenom: string }
        Returns: {
          adresse: string
          code_postal: string
          email: string
          id: string
          nom: string
          prenom: string
          telephone: string
          ville: string
        }[]
      }
      sessions_publiques_devis: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      shared_exercice_key: { Args: { e: Json }; Returns: string }
      shared_exercice_strict_key: { Args: { e: Json }; Returns: string }
      signalement_ajouter_suivi: {
        Args: {
          _contenu: string
          _nature: string
          _nouveau_statut: string
          _signalement_id: string
          _visible_apprenant: boolean
        }
        Returns: string
      }
      signaler_echec_validation_quiz: {
        Args: {
          _apprenant_id: string
          _etape: string
          _exercice_id: string
          _module_id: number
        }
        Returns: Json
      }
      signature_document_extraite: { Args: { d: Json }; Returns: string }
      signature_empreinte: { Args: { s: string }; Returns: string }
      soundex: { Args: { "": string }; Returns: string }
      start_apprenant_connexion:
        | {
            Args: { _apprenant_id: string; _source?: string }
            Returns: {
              id: string
              started_at: string
            }[]
          }
        | {
            Args: {
              _apprenant_id: string
              _client_session_id?: string
              _source?: string
            }
            Returns: {
              id: string
              started_at: string
            }[]
          }
      start_exam_subject_retake: {
        Args: {
          p_apprenant_id: string
          p_exam_id: string
          p_matiere_id: string
          p_operation_id: string
          p_source_attempt_id?: string
          p_source_exercice_id: string
        }
        Returns: {
          apprenant_id: string
          attempt_id: string | null
          authorization_id: string | null
          created_at: string
          exam_id: string
          exercice_id: string
          matiere: NonNullable<Json>
          matiere_id: string
          moteur: string
          operation_id: string
          source_attempt_id: string | null
          source_exercice_id: string
          tentative: number
        }
        SetofOptions: {
          from: "*"
          to: "exam_subject_retakes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_or_get_exam_timer:
        | {
            Args: {
              _apprenant_id: string
              _duree_secondes: number
              _exercice_id: string
            }
            Returns: {
              duree_secondes: number
              remaining_seconds: number
              server_now: string
              started_at: string
            }[]
          }
        | {
            Args: {
              _apprenant_id: string
              _duree_secondes: number
              _exercice_id: string
              _tentative: number
            }
            Returns: {
              duree_secondes: number
              remaining_seconds: number
              server_now: string
              started_at: string
            }[]
          }
      submit_quiz_attempt: {
        Args: {
          _apprenant_id: string
          _bonnes_reponses?: number
          _exercice_id: string
          _exercice_type: string
          _reponses: Json
          _score?: number
          _total_questions?: number
        }
        Returns: {
          apprenant_id: string
          bonnes_reponses: number | null
          completed: boolean
          created_at: string
          exercice_id: string
          exercice_type: string
          id: string
          originaux_exacts: NonNullable<Json>
          reponses: NonNullable<Json>
          reponses_meta: NonNullable<Json>
          score: number | null
          source_noyau: string | null
          status: string
          submitted_at: string | null
          tentative: number
          total_questions: number | null
          updated_at: string
          user_id: string
          write_seq: number
        }
        SetofOptions: {
          from: "*"
          to: "reponses_apprenants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      suivi_pedagogique_generer: {
        Args: { p_apprenant: string }
        Returns: number
      }
      suivi_pedagogique_marquer_vu: { Args: { p_items: Json }; Returns: number }
      suivi_pedagogique_mes_messages: {
        Args: { p_apprenant: string }
        Returns: Json
      }
      suivi_pedagogique_norm: { Args: { v: Json }; Returns: Json }
      suivi_pedagogique_reprise_terminee: {
        Args: {
          p_apprenant: string
          p_corrigees: number
          p_exercice_id: string
          p_fausses: number
        }
        Returns: Json
      }
      suivi_pedagogique_resultats: {
        Args: { p_apprenant: string }
        Returns: {
          apprenant_id: string
          bonnes: number
          corrigees: number
          echec: boolean
          exercice_id: string
          fausses: number
          module_id: number
          rang_echec: number
          ref: string
          resultat_le: string
          tentative: number
          total: number
        }[]
      }
      suivi_pedagogique_semaine: {
        Args: { p_depuis: string }
        Returns: {
          apprenant_id: string
          bonnes: number
          corrigees: number
          derniere_question: string
          echec_le: string
          exercice_id: string
          fausses: number
          message_auto_le: string
          module_id: number
          nb_echecs: number
          nb_questions: number
          nom: string
          prenom: string
          ref: string
          tentative: number
          total: number
          traite_le: string
          traite_par: string
        }[]
      }
      suivi_pedagogique_semaine_v2: {
        Args: { p_depuis: string }
        Returns: {
          apprenant_id: string
          bonnes: number
          corrigees: number
          derniere_question: string
          echec_le: string
          exercice_id: string
          fausses: number
          message_auto_le: string
          module_id: number
          nb_echecs: number
          nb_questions: number
          nom: string
          prenom: string
          ref: string
          resolu_automatiquement: boolean
          resolu_le: string
          resolution_bonnes: number
          resolution_corrigees: number
          resolution_fausses: number
          resolution_ref: string
          resolution_total: number
          tentative: number
          total: number
          traite_le: string
          traite_par: string
        }[]
      }
      surveillance_compte_reponses: {
        Args: { p_attempt_ids: string[] }
        Returns: {
          attempt_id: string
          nb_reponses: number
        }[]
      }
      surveillance_compte_reponses_service: {
        Args: { p_attempt_ids: string[] }
        Returns: {
          attempt_id: string
          nb_reponses: number
        }[]
      }
      sync_admin_canonical_quiz_questions: {
        Args: { p_exercises: Json; p_module_id: number }
        Returns: undefined
      }
      sync_bilan_from_cours: {
        Args: {
          _dst_module: number
          _log_removed?: boolean
          _src_module: number
        }
        Returns: number
      }
      text_soundex: { Args: { "": string }; Returns: string }
      unaccent: { Args: { "": string }; Returns: string }
      unaccent_safe: { Args: { v: string }; Returns: string }
      update_own_apprenant_coordonnees: {
        Args: {
          _adresse: string
          _apprenant_id: string
          _code_postal: string
          _email: string
          _telephone: string
          _ville: string
        }
        Returns: {
          abandonnee: boolean
          adresse: string | null
          auth_user_id: string | null
          b2_vierge: boolean | null
          civilite: string | null
          code_postal: string | null
          compte_cours_archive_at: string | null
          compte_cours_archive_par: string | null
          created_at: string
          creneau_horaire: string | null
          date_abandon: string | null
          date_acceptation_cpf: string | null
          date_debut_cours_en_ligne: string | null
          date_debut_formation: string | null
          date_examen_pratique: string | null
          date_examen_theorique: string | null
          date_fin_cours_en_ligne: string | null
          date_fin_formation: string | null
          date_formation_catalogue: string | null
          date_naissance: string | null
          date_paiement: string | null
          deleted_at: string | null
          documents_complets: boolean | null
          dossier_principal_id: string | null
          email: string | null
          emails_bloques: boolean
          facture_contact_email: string | null
          facture_contact_nom: string | null
          facture_contact_telephone: string | null
          formation_choisie: string | null
          frais_examen: string | null
          heure_examen_pratique: string | null
          heures_elearning: number | null
          heures_pratique: number | null
          heures_presentiel: number | null
          heures_totales: number | null
          id: string
          identifiant_cma: string | null
          inscrit_france_travail: boolean | null
          lieu_examen: string | null
          modalite_formation: string | null
          mode_financement: string | null
          modules_autorises: number[] | null
          montant_paye: number | null
          montant_ttc: number | null
          mot_de_passe_cma: string | null
          mot_de_passe_plateforme: string | null
          moyen_paiement: string | null
          nom: string
          notes: string | null
          numero_dossier_cma: string | null
          organisme_financeur: string | null
          parcours_version: string | null
          prenom: string
          relance_dossier_bienvenue_exclu: boolean
          responsable_contact_centre: boolean
          resultat_examen: string | null
          resultat_examen_pratique: string | null
          societe_adresse: string | null
          societe_code_postal: string | null
          societe_nom: string | null
          societe_siret: string | null
          societe_tva_intra: string | null
          societe_ville: string | null
          source_inscription: string
          statut: string | null
          statut_suivi: string | null
          telephone: string | null
          type_apprenant: string | null
          type_examen: string | null
          updated_at: string
          ville: string | null
        }
        SetofOptions: {
          from: "*"
          to: "apprenants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_qrc_instances: {
        Args: {
          p_apprenant_id: string
          p_attempt_id: string
          p_items: Json
          p_matiere_id: string
          p_quiz_id: string
        }
        Returns: {
          apprenant_id: string
          attempt_id: string
          commentaire: string | null
          corrected_at: string | null
          corrected_by: string | null
          created_at: string
          etat: Database["public"]["Enums"]["qrc_instance_etat"]
          id: string
          matiere_id: string
          points_max: number
          points_obtenus: number | null
          question_id: string
          quiz_id: string
          reponse_eleve: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "qrc_instances"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      validate_qrc_instance: {
        Args: { p_commentaire: string; p_instance_id: string; p_points: number }
        Returns: {
          apprenant_id: string
          attempt_id: string
          commentaire: string | null
          corrected_at: string | null
          corrected_by: string | null
          created_at: string
          etat: Database["public"]["Enums"]["qrc_instance_etat"]
          id: string
          matiere_id: string
          points_max: number
          points_obtenus: number | null
          question_id: string
          quiz_id: string
          reponse_eleve: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "qrc_instances"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      virement_facture_annuler: { Args: { p_id: string }; Returns: boolean }
      virement_facture_rapprocher: {
        Args: {
          p_facture_id: string
          p_note?: string
          p_operation_id: string
          p_transaction_id: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      qrc_instance_etat: "en_attente" | "corrigee"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
      qrc_instance_etat: ["en_attente", "corrigee"],
    },
  },
} as const
