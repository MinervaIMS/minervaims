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
      account_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          division: Database["public"]["Enums"]["org_division"] | null
          email: string
          full_name: string
          id: string
          invited_by: string | null
          invited_name: string | null
          last_sent_at: string
          note: string | null
          revoked_at: string | null
          role: string
          send_count: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          division?: Database["public"]["Enums"]["org_division"] | null
          email: string
          full_name: string
          id?: string
          invited_by?: string | null
          invited_name?: string | null
          last_sent_at?: string
          note?: string | null
          revoked_at?: string | null
          role: string
          send_count?: number
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          division?: Database["public"]["Enums"]["org_division"] | null
          email?: string
          full_name?: string
          id?: string
          invited_by?: string | null
          invited_name?: string | null
          last_sent_at?: string
          note?: string | null
          revoked_at?: string | null
          role?: string
          send_count?: number
          user_id?: string | null
        }
        Relationships: []
      }
      activity_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_name: string | null
          entity_type: string
          id: string
          section: string | null
          source: string
          subsection: string | null
          user_email: string
          user_id: string
          user_role: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_name?: string | null
          entity_type: string
          id?: string
          section?: string | null
          source?: string
          subsection?: string | null
          user_email: string
          user_id: string
          user_role: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_name?: string | null
          entity_type?: string
          id?: string
          section?: string | null
          source?: string
          subsection?: string | null
          user_email?: string
          user_id?: string
          user_role?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          id: string
          password_hash: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          password_hash: string
          username: string
        }
        Update: {
          created_at?: string
          id?: string
          password_hash?: string
          username?: string
        }
        Relationships: []
      }
      ads_spending: {
        Row: {
          ad_date: string
          amount: number
          campaign_purpose: string | null
          content: string
          created_at: string
          created_by: string | null
          effectiveness_notes: string | null
          id: string
          platform: string | null
          treasury_entry_id: string | null
        }
        ComputedFields: never
        Insert: {
          ad_date: string
          amount: number
          campaign_purpose?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          effectiveness_notes?: string | null
          id?: string
          platform?: string | null
          treasury_entry_id?: string | null
        }
        Update: {
          ad_date?: string
          amount?: number
          campaign_purpose?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          effectiveness_notes?: string | null
          id?: string
          platform?: string | null
          treasury_entry_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ads_spending_treasury_entry_id_fkey"
            columns: ["treasury_entry_id"]
            isOneToOne: false
            referencedRelation: "treasury_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      alumni: {
        Row: {
          career_area: string | null
          career_area_manual: boolean
          city: string | null
          company: string | null
          created_at: string
          graduation_year: number
          id: string
          job_area: string | null
          linkedin_url: string | null
          name: string
          surname: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          career_area?: string | null
          career_area_manual?: boolean
          city?: string | null
          company?: string | null
          created_at?: string
          graduation_year: number
          id?: string
          job_area?: string | null
          linkedin_url?: string | null
          name: string
          surname: string
          updated_at?: string
        }
        Update: {
          career_area?: string | null
          career_area_manual?: boolean
          city?: string | null
          company?: string | null
          created_at?: string
          graduation_year?: number
          id?: string
          job_area?: string | null
          linkedin_url?: string | null
          name?: string
          surname?: string
          updated_at?: string
        }
        Relationships: []
      }
      alumni_backup_step94: {
        Row: {
          city: string | null
          company: string | null
          created_at: string | null
          graduation_year: number | null
          id: string | null
          job_area: string | null
          linkedin_url: string | null
          name: string | null
          surname: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          company?: string | null
          created_at?: string | null
          graduation_year?: number | null
          id?: string | null
          job_area?: string | null
          linkedin_url?: string | null
          name?: string | null
          surname?: string | null
          updated_at?: string | null
        }
        Update: {
          city?: string | null
          company?: string | null
          created_at?: string | null
          graduation_year?: number | null
          id?: string | null
          job_area?: string | null
          linkedin_url?: string | null
          name?: string | null
          surname?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      alumni_call_participants: {
        Row: {
          alumni_id: string | null
          alumnus_name: string
          call_id: string
          created_at: string
          former_role: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          alumni_id?: string | null
          alumnus_name: string
          call_id: string
          created_at?: string
          former_role?: string | null
          id?: string
        }
        Update: {
          alumni_id?: string | null
          alumnus_name?: string
          call_id?: string
          created_at?: string
          former_role?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alumni_call_participants_alumni_id_fkey"
            columns: ["alumni_id"]
            isOneToOne: false
            referencedRelation: "alumni"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alumni_call_participants_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "alumni_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      alumni_calls: {
        Row: {
          alumnus_name: string | null
          created_at: string
          created_by: string | null
          current_company: string | null
          current_position: string | null
          division: Database["public"]["Enums"]["org_division"] | null
          event_id: string | null
          former_role: string | null
          id: string
          notes: string | null
          organiser_name: string | null
          planned_date: string | null
          poster_url: string | null
          responsible_person: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alumnus_name?: string | null
          created_at?: string
          created_by?: string | null
          current_company?: string | null
          current_position?: string | null
          division?: Database["public"]["Enums"]["org_division"] | null
          event_id?: string | null
          former_role?: string | null
          id?: string
          notes?: string | null
          organiser_name?: string | null
          planned_date?: string | null
          poster_url?: string | null
          responsible_person?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          alumnus_name?: string | null
          created_at?: string
          created_by?: string | null
          current_company?: string | null
          current_position?: string | null
          division?: Database["public"]["Enums"]["org_division"] | null
          event_id?: string | null
          former_role?: string | null
          id?: string
          notes?: string | null
          organiser_name?: string | null
          planned_date?: string | null
          poster_url?: string | null
          responsible_person?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "alumni_calls_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alumni_calls_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
        ]
      }
      alumni_career_backup_step112: {
        Row: {
          alumni_id: string
          backed_up_at: string
          career_area: string | null
          career_area_manual: boolean
        }
        ComputedFields: never
        Insert: {
          alumni_id: string
          backed_up_at?: string
          career_area?: string | null
          career_area_manual: boolean
        }
        Update: {
          alumni_id?: string
          backed_up_at?: string
          career_area?: string | null
          career_area_manual?: boolean
        }
        Relationships: []
      }
      alumni_contacts: {
        Row: {
          alumni_id: string
          created_at: string
          email: string | null
          id: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          alumni_id: string
          created_at?: string
          email?: string | null
          id?: string
          phone?: string | null
        }
        Update: {
          alumni_id?: string
          created_at?: string
          email?: string | null
          id?: string
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alumni_contacts_alumni_id_fkey"
            columns: ["alumni_id"]
            isOneToOne: true
            referencedRelation: "alumni"
            referencedColumns: ["id"]
          },
        ]
      }
      alumni_import_backup: {
        Row: {
          alumni_id: string
          batch_id: string
          before: Json | null
          imported_at: string
          imported_by: string | null
          kind: string
        }
        ComputedFields: never
        Insert: {
          alumni_id: string
          batch_id: string
          before?: Json | null
          imported_at?: string
          imported_by?: string | null
          kind: string
        }
        Update: {
          alumni_id?: string
          batch_id?: string
          before?: Json | null
          imported_at?: string
          imported_by?: string | null
          kind?: string
        }
        Relationships: []
      }
      alumni_pending: {
        Row: {
          alumni_id: string | null
          career: string | null
          created_at: string
          id: string
          last_role: string | null
          last_semester_key: string | null
          person_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          alumni_id?: string | null
          career?: string | null
          created_at?: string
          id?: string
          last_role?: string | null
          last_semester_key?: string | null
          person_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          alumni_id?: string | null
          career?: string | null
          created_at?: string
          id?: string
          last_role?: string | null
          last_semester_key?: string | null
          person_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "alumni_pending_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      aod_days: {
        Row: {
          created_at: string
          created_by: string | null
          event_date: string
          id: string
          notes: string | null
          registration_open: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          event_date: string
          id?: string
          notes?: string | null
          registration_open?: boolean
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_date?: string
          id?: string
          notes?: string | null
          registration_open?: boolean
        }
        Relationships: []
      }
      aod_signups: {
        Row: {
          created_at: string
          day_id: string
          division: Database["public"]["Enums"]["org_division"] | null
          id: string
          member_name: string
          slot_time: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_id: string
          division?: Database["public"]["Enums"]["org_division"] | null
          id?: string
          member_name: string
          slot_time: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          day_id?: string
          division?: Database["public"]["Enums"]["org_division"] | null
          id?: string
          member_name?: string
          slot_time?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "aod_signups_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "aod_days"
            referencedColumns: ["id"]
          },
        ]
      }
      applicant_codes: {
        Row: {
          application_id: string
          assigned_at: string
          code: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          assigned_at?: string
          code: string
        }
        Update: {
          application_id?: string
          assigned_at?: string
          code?: string
        }
        Relationships: [
          {
            foreignKeyName: "applicant_codes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      application_archive: {
        Row: {
          accepted_in: string | null
          applicant_code: string | null
          attached: Json | null
          bocconi_id: string | null
          communication: string | null
          details: NonNullable<Json>
          email: string | null
          full_name: string
          id: string
          import_key: string
          imported_at: string
          imported_by: string | null
          keep_until: string
          linkedin_url: string | null
          notes: NonNullable<Json>
          operations_interest: boolean | null
          outcome: string | null
          outcome_source: string | null
          person_id: string | null
          preferences: string[]
          programme: string | null
          referred_by: string | null
          register_check: string | null
          register_semester: string | null
          register_unlinked: string | null
          round_key: string
          round_label: string
          source: string
          stage: string | null
          study_year: string | null
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_in?: string | null
          applicant_code?: string | null
          attached?: Json | null
          bocconi_id?: string | null
          communication?: string | null
          details?: NonNullable<Json>
          email?: string | null
          full_name: string
          id?: string
          import_key: string
          imported_at?: string
          imported_by?: string | null
          keep_until: string
          linkedin_url?: string | null
          notes?: NonNullable<Json>
          operations_interest?: boolean | null
          outcome?: string | null
          outcome_source?: string | null
          person_id?: string | null
          preferences?: string[]
          programme?: string | null
          referred_by?: string | null
          register_check?: string | null
          register_semester?: string | null
          register_unlinked?: string | null
          round_key: string
          round_label: string
          source?: string
          stage?: string | null
          study_year?: string | null
          submitted_at?: string | null
        }
        Update: {
          accepted_in?: string | null
          applicant_code?: string | null
          attached?: Json | null
          bocconi_id?: string | null
          communication?: string | null
          details?: NonNullable<Json>
          email?: string | null
          full_name?: string
          id?: string
          import_key?: string
          imported_at?: string
          imported_by?: string | null
          keep_until?: string
          linkedin_url?: string | null
          notes?: NonNullable<Json>
          operations_interest?: boolean | null
          outcome?: string | null
          outcome_source?: string | null
          person_id?: string | null
          preferences?: string[]
          programme?: string | null
          referred_by?: string | null
          register_check?: string | null
          register_semester?: string | null
          register_unlinked?: string | null
          round_key?: string
          round_label?: string
          source?: string
          stage?: string | null
          study_year?: string | null
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_archive_person_fk"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      application_archive_corrections: {
        Row: {
          archive_id: string
          corrected_at: string
          evidence: string
          field: string
          id: string
          new_value: string | null
          old_value: string | null
          source: string
          undone_at: string | null
          undone_by: string | null
        }
        ComputedFields: never
        Insert: {
          archive_id: string
          corrected_at?: string
          evidence: string
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          source?: string
          undone_at?: string | null
          undone_by?: string | null
        }
        Update: {
          archive_id?: string
          corrected_at?: string
          evidence?: string
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          source?: string
          undone_at?: string | null
          undone_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_archive_corrections_archive_id_fkey"
            columns: ["archive_id"]
            isOneToOne: false
            referencedRelation: "application_archive"
            referencedColumns: ["id"]
          },
        ]
      }
      application_archive_deleted: {
        Row: {
          deleted_at: string
          deleted_by: string | null
          import_key: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          deleted_by?: string | null
          import_key: string
        }
        Update: {
          deleted_at?: string
          deleted_by?: string | null
          import_key?: string
        }
        Relationships: []
      }
      application_archive_files: {
        Row: {
          added_at: string
          added_by: string | null
          archive_id: string
          content_type: string
          file_key: string
          file_name: string
          id: string
          kind: string
          sha256: string | null
          size_bytes: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          archive_id: string
          content_type: string
          file_key: string
          file_name: string
          id?: string
          kind: string
          sha256?: string | null
          size_bytes: number
          storage_path: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          archive_id?: string
          content_type?: string
          file_key?: string
          file_name?: string
          id?: string
          kind?: string
          sha256?: string | null
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_archive_files_archive_id_fkey"
            columns: ["archive_id"]
            isOneToOne: false
            referencedRelation: "application_archive"
            referencedColumns: ["id"]
          },
        ]
      }
      application_archive_removed_files: {
        Row: {
          file_key: string
          removed_at: string
          removed_by: string | null
        }
        ComputedFields: never
        Insert: {
          file_key: string
          removed_at?: string
          removed_by?: string | null
        }
        Update: {
          file_key?: string
          removed_at?: string
          removed_by?: string | null
        }
        Relationships: []
      }
      application_email_map: {
        Row: {
          description: string | null
          template_key: string
          trigger_code: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          template_key: string
          trigger_code: string
        }
        Update: {
          description?: string | null
          template_key?: string
          trigger_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_email_map_template_key_fkey"
            columns: ["template_key"]
            isOneToOne: false
            referencedRelation: "auto_email_templates"
            referencedColumns: ["key"]
          },
        ]
      }
      application_notes: {
        Row: {
          application_id: string
          author_id: string | null
          author_name: string | null
          body: string
          created_at: string
          id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          author_id?: string | null
          author_name?: string | null
          body: string
          created_at?: string
          id?: string
          kind?: string
        }
        Update: {
          application_id?: string
          author_id?: string | null
          author_name?: string | null
          body?: string
          created_at?: string
          id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_notes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      application_priorities: {
        Row: {
          application_id: string
          set_at: string
          set_by: string | null
        }
        ComputedFields: never
        Insert: {
          application_id: string
          set_at?: string
          set_by?: string | null
        }
        Update: {
          application_id?: string
          set_at?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_priorities_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      application_questions: {
        Row: {
          division: Database["public"]["Enums"]["org_division"]
          question: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          division: Database["public"]["Enums"]["org_division"]
          question?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          division?: Database["public"]["Enums"]["org_division"]
          question?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      application_settings: {
        Row: {
          applications_open: boolean
          apply_form_url: string
          auto_open: boolean
          closed_divisions: string[]
          declaration_at_commitment: boolean
          declaration_at_offer: boolean
          declaration_on_join: boolean
          end_date: string | null
          id: string
          semester_label: string
          start_date: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          applications_open?: boolean
          apply_form_url?: string
          auto_open?: boolean
          closed_divisions?: string[]
          declaration_at_commitment?: boolean
          declaration_at_offer?: boolean
          declaration_on_join?: boolean
          end_date?: string | null
          id?: string
          semester_label?: string
          start_date?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          applications_open?: boolean
          apply_form_url?: string
          auto_open?: boolean
          closed_divisions?: string[]
          declaration_at_commitment?: boolean
          declaration_at_offer?: boolean
          declaration_on_join?: boolean
          end_date?: string | null
          id?: string
          semester_label?: string
          start_date?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      applications: {
        Row: {
          academic_year: string
          answer_path: string | null
          bocconi_id: string
          call_bookings_made: number
          call_invited_at: string | null
          call_invited_by: string | null
          call_outcome: string | null
          call_outcome_at: string | null
          call_outcome_by: string | null
          call_reminder_sent_at: string | null
          created_at: string
          cv_path: string | null
          cv_viewed_at: string | null
          cv_viewed_by: string | null
          declaration_asked: boolean
          degree_course: string
          email: string
          evaluation_division:
            | Database["public"]["Enums"]["org_division"]
            | null
          evaluation_division_previous:
            | Database["public"]["Enums"]["org_division"]
            | null
          first_choice: Database["public"]["Enums"]["org_division"]
          first_name: string
          id: string
          interview_bookings_made: number
          interview_division: Database["public"]["Enums"]["org_division"] | null
          interview_invited_at: string | null
          interview_reminder_sent_at: string | null
          interview_reminder2_sent_at: string | null
          linkedin_url: string | null
          offer_deadline: string | null
          offer_division: Database["public"]["Enums"]["org_division"] | null
          offer_fee_due: boolean
          offer_reminder_sent_at: string | null
          offer_role: string | null
          offer_sent_at: string | null
          offer_withdrawn_at: string | null
          offer_withdrawn_by: string | null
          phone: string
          portfolio_fund: string | null
          received_email_sent_at: string | null
          second_choice: Database["public"]["Enums"]["org_division"] | null
          selected_at: string | null
          semester_label: string
          status: string
          surname: string
          updated_at: string
          user_id: string | null
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          answer_path?: string | null
          bocconi_id: string
          call_bookings_made?: number
          call_invited_at?: string | null
          call_invited_by?: string | null
          call_outcome?: string | null
          call_outcome_at?: string | null
          call_outcome_by?: string | null
          call_reminder_sent_at?: string | null
          created_at?: string
          cv_path?: string | null
          cv_viewed_at?: string | null
          cv_viewed_by?: string | null
          declaration_asked?: boolean
          degree_course: string
          email: string
          evaluation_division?:
            | Database["public"]["Enums"]["org_division"]
            | null
          evaluation_division_previous?:
            | Database["public"]["Enums"]["org_division"]
            | null
          first_choice: Database["public"]["Enums"]["org_division"]
          first_name: string
          id?: string
          interview_bookings_made?: number
          interview_division?:
            | Database["public"]["Enums"]["org_division"]
            | null
          interview_invited_at?: string | null
          interview_reminder_sent_at?: string | null
          interview_reminder2_sent_at?: string | null
          linkedin_url?: string | null
          offer_deadline?: string | null
          offer_division?: Database["public"]["Enums"]["org_division"] | null
          offer_fee_due?: boolean
          offer_reminder_sent_at?: string | null
          offer_role?: string | null
          offer_sent_at?: string | null
          offer_withdrawn_at?: string | null
          offer_withdrawn_by?: string | null
          phone: string
          portfolio_fund?: string | null
          received_email_sent_at?: string | null
          second_choice?: Database["public"]["Enums"]["org_division"] | null
          selected_at?: string | null
          semester_label: string
          status?: string
          surname: string
          updated_at?: string
          user_id?: string | null
          withdrawn_at?: string | null
        }
        Update: {
          academic_year?: string
          answer_path?: string | null
          bocconi_id?: string
          call_bookings_made?: number
          call_invited_at?: string | null
          call_invited_by?: string | null
          call_outcome?: string | null
          call_outcome_at?: string | null
          call_outcome_by?: string | null
          call_reminder_sent_at?: string | null
          created_at?: string
          cv_path?: string | null
          cv_viewed_at?: string | null
          cv_viewed_by?: string | null
          declaration_asked?: boolean
          degree_course?: string
          email?: string
          evaluation_division?:
            | Database["public"]["Enums"]["org_division"]
            | null
          evaluation_division_previous?:
            | Database["public"]["Enums"]["org_division"]
            | null
          first_choice?: Database["public"]["Enums"]["org_division"]
          first_name?: string
          id?: string
          interview_bookings_made?: number
          interview_division?:
            | Database["public"]["Enums"]["org_division"]
            | null
          interview_invited_at?: string | null
          interview_reminder_sent_at?: string | null
          interview_reminder2_sent_at?: string | null
          linkedin_url?: string | null
          offer_deadline?: string | null
          offer_division?: Database["public"]["Enums"]["org_division"] | null
          offer_fee_due?: boolean
          offer_reminder_sent_at?: string | null
          offer_role?: string | null
          offer_sent_at?: string | null
          offer_withdrawn_at?: string | null
          offer_withdrawn_by?: string | null
          phone?: string
          portfolio_fund?: string | null
          received_email_sent_at?: string | null
          second_choice?: Database["public"]["Enums"]["org_division"] | null
          selected_at?: string | null
          semester_label?: string
          status?: string
          surname?: string
          updated_at?: string
          user_id?: string | null
          withdrawn_at?: string | null
        }
        Relationships: []
      }
      archive_files: {
        Row: {
          authors: NonNullable<Json>
          collaboration: string | null
          created_at: string
          created_by: string | null
          date: string
          deleted_at: string | null
          description: string | null
          division: string
          file_url: string
          fund: string | null
          id: string
          is_favourite: boolean
          page_count: number | null
          pdf_metadata: Json | null
          pdf_metadata_at: string | null
          pdf_original_path: string | null
          project: string | null
          report_type: string | null
          slug: string | null
          slug_locked: boolean
          status: string
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          authors?: NonNullable<Json>
          collaboration?: string | null
          created_at?: string
          created_by?: string | null
          date: string
          deleted_at?: string | null
          description?: string | null
          division: string
          file_url: string
          fund?: string | null
          id?: string
          is_favourite?: boolean
          page_count?: number | null
          pdf_metadata?: Json | null
          pdf_metadata_at?: string | null
          pdf_original_path?: string | null
          project?: string | null
          report_type?: string | null
          slug?: string | null
          slug_locked?: boolean
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          authors?: NonNullable<Json>
          collaboration?: string | null
          created_at?: string
          created_by?: string | null
          date?: string
          deleted_at?: string | null
          description?: string | null
          division?: string
          file_url?: string
          fund?: string | null
          id?: string
          is_favourite?: boolean
          page_count?: number | null
          pdf_metadata?: Json | null
          pdf_metadata_at?: string | null
          pdf_original_path?: string | null
          project?: string | null
          report_type?: string | null
          slug?: string | null
          slug_locked?: boolean
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      auth_link_receipts: {
        Row: {
          action_type: string
          created_at: string
          email: string | null
          expires_at: string
          token_sha256: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          email?: string | null
          expires_at: string
          token_sha256: string
          user_id?: string | null
        }
        Update: {
          action_type?: string
          created_at?: string
          email?: string | null
          expires_at?: string
          token_sha256?: string
          user_id?: string | null
        }
        Relationships: []
      }
      auto_email_templates: {
        Row: {
          body: string
          connected: boolean
          description: string | null
          file_url: string | null
          id: string
          key: string
          name: string
          optout_topic: string | null
          recipient_description: string | null
          schedule_description: string | null
          send_window: string
          subject: string
          trigger_description: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          connected?: boolean
          description?: string | null
          file_url?: string | null
          id?: string
          key: string
          name: string
          optout_topic?: string | null
          recipient_description?: string | null
          schedule_description?: string | null
          send_window?: string
          subject?: string
          trigger_description?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          connected?: boolean
          description?: string | null
          file_url?: string | null
          id?: string
          key?: string
          name?: string
          optout_topic?: string | null
          recipient_description?: string | null
          schedule_description?: string | null
          send_window?: string
          subject?: string
          trigger_description?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      auto_email_templates_backup: {
        Row: {
          body: string | null
          key: string
          name: string | null
          reason: string
          saved_at: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          key: string
          name?: string | null
          reason: string
          saved_at?: string
          subject?: string | null
        }
        Update: {
          body?: string | null
          key?: string
          name?: string | null
          reason?: string
          saved_at?: string
          subject?: string | null
        }
        Relationships: []
      }
      auto_email_templates_step96_backup: {
        Row: {
          backed_up_at: string | null
          body: string | null
          connected: boolean | null
          description: string | null
          file_url: string | null
          id: string | null
          key: string | null
          name: string | null
          recipient_description: string | null
          schedule_description: string | null
          subject: string | null
          trigger_description: string | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          backed_up_at?: string | null
          body?: string | null
          connected?: boolean | null
          description?: string | null
          file_url?: string | null
          id?: string | null
          key?: string | null
          name?: string | null
          recipient_description?: string | null
          schedule_description?: string | null
          subject?: string | null
          trigger_description?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          backed_up_at?: string | null
          body?: string | null
          connected?: boolean | null
          description?: string | null
          file_url?: string | null
          id?: string | null
          key?: string | null
          name?: string | null
          recipient_description?: string | null
          schedule_description?: string | null
          subject?: string | null
          trigger_description?: string | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      brainteaser_progress: {
        Row: {
          flagged: boolean
          note: string | null
          problem_id: string
          revealed_at: string | null
          status: string | null
          status_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          flagged?: boolean
          note?: string | null
          problem_id: string
          revealed_at?: string | null
          status?: string | null
          status_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          flagged?: boolean
          note?: string | null
          problem_id?: string
          revealed_at?: string | null
          status?: string | null
          status_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brainteaser_progress_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "brainteasers"
            referencedColumns: ["id"]
          },
        ]
      }
      brainteasers: {
        Row: {
          answer: string
          created_at: string
          created_by: string | null
          field: string
          firms: string[]
          hidden: boolean
          id: string
          question: string
          sort_order: number
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          created_by?: string | null
          field: string
          firms?: string[]
          hidden?: boolean
          id: string
          question: string
          sort_order?: number
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          answer?: string
          created_at?: string
          created_by?: string | null
          field?: string
          firms?: string[]
          hidden?: boolean
          id?: string
          question?: string
          sort_order?: number
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      calendar_entries: {
        Row: {
          author_name: string | null
          author_role: string | null
          created_at: string
          created_by: string | null
          description: string | null
          entry_date: string
          entry_type: string
          id: string
          location: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string | null
          author_role?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          entry_date: string
          entry_type?: string
          id?: string
          location?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          author_name?: string | null
          author_role?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          entry_date?: string
          entry_type?: string
          id?: string
          location?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      call_bookings: {
        Row: {
          application_id: string
          candidate_email: string
          candidate_name: string
          candidate_phone: string | null
          candidate_user_id: string | null
          created_at: string
          id: string
          reminder_sent_at: string | null
          slot_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          candidate_email: string
          candidate_name: string
          candidate_phone?: string | null
          candidate_user_id?: string | null
          created_at?: string
          id?: string
          reminder_sent_at?: string | null
          slot_id: string
        }
        Update: {
          application_id?: string
          candidate_email?: string
          candidate_name?: string
          candidate_phone?: string | null
          candidate_user_id?: string | null
          created_at?: string
          id?: string
          reminder_sent_at?: string | null
          slot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_bookings_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_bookings_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "call_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      call_slots: {
        Row: {
          caller_id: string | null
          caller_name: string | null
          caller_phone: string
          capacity: number
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          is_active: boolean
          slot_date: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caller_id?: string | null
          caller_name?: string | null
          caller_phone: string
          capacity?: number
          created_at?: string
          created_by?: string | null
          end_time: string
          id?: string
          is_active?: boolean
          slot_date: string
          start_time: string
          updated_at?: string
        }
        Update: {
          caller_id?: string | null
          caller_name?: string | null
          caller_phone?: string
          capacity?: number
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          is_active?: boolean
          slot_date?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      career_book_covers: {
        Row: {
          cover: string
          file_id: string
          made_at: string
          made_by: string | null
        }
        ComputedFields: never
        Insert: {
          cover: string
          file_id: string
          made_at?: string
          made_by?: string | null
        }
        Update: {
          cover?: string
          file_id?: string
          made_at?: string
          made_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "career_book_covers_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: true
            referencedRelation: "career_files"
            referencedColumns: ["id"]
          },
        ]
      }
      career_book_downloads: {
        Row: {
          downloaded_at: string
          email: string | null
          file_id: string | null
          id: string
          kind: string
          name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          downloaded_at?: string
          email?: string | null
          file_id?: string | null
          id?: string
          kind: string
          name: string
          user_id?: string | null
        }
        Update: {
          downloaded_at?: string
          email?: string | null
          file_id?: string | null
          id?: string
          kind?: string
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      career_files: {
        Row: {
          created_at: string
          display_order: number
          file_name: string
          file_path: string
          height: number | null
          id: string
          kind: string
          label: string | null
          mime_type: string | null
          size_bytes: number | null
          updated_at: string
          uploaded_by: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          file_name: string
          file_path: string
          height?: number | null
          id?: string
          kind: string
          label?: string | null
          mime_type?: string | null
          size_bytes?: number | null
          updated_at?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          created_at?: string
          display_order?: number
          file_name?: string
          file_path?: string
          height?: number | null
          id?: string
          kind?: string
          label?: string | null
          mime_type?: string | null
          size_bytes?: number | null
          updated_at?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: []
      }
      certificate_expulsion_backup_step121: {
        Row: {
          backed_up_at: string
          before: NonNullable<Json>
          certificate_id: string
        }
        ComputedFields: never
        Insert: {
          backed_up_at?: string
          before: NonNullable<Json>
          certificate_id: string
        }
        Update: {
          backed_up_at?: string
          before?: NonNullable<Json>
          certificate_id?: string
        }
        Relationships: []
      }
      city_country: {
        Row: {
          alias: string
          city: string
          country: string
        }
        ComputedFields: never
        Insert: {
          alias: string
          city: string
          country: string
        }
        Update: {
          alias?: string
          city?: string
          country?: string
        }
        Relationships: []
      }
      client_error_reports: {
        Row: {
          area: string
          browser: string
          day: string
          fingerprint: string
          first_seen: string
          id: string
          kind: string
          last_seen: string
          message: string
          occurrences: number
          page: string
        }
        ComputedFields: never
        Insert: {
          area: string
          browser: string
          day?: string
          fingerprint: string
          first_seen?: string
          id?: string
          kind: string
          last_seen?: string
          message: string
          occurrences?: number
          page: string
        }
        Update: {
          area?: string
          browser?: string
          day?: string
          fingerprint?: string
          first_seen?: string
          id?: string
          kind?: string
          last_seen?: string
          message?: string
          occurrences?: number
          page?: string
        }
        Relationships: []
      }
      commitment_campaigns: {
        Row: {
          closed_at: string | null
          id: string
          launch_kind: string
          launched_at: string
          launched_by: string | null
          reminder_after: string
          semester_label: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          id?: string
          launch_kind?: string
          launched_at?: string
          launched_by?: string | null
          reminder_after?: string
          semester_label: string
        }
        Update: {
          closed_at?: string | null
          id?: string
          launch_kind?: string
          launched_at?: string
          launched_by?: string | null
          reminder_after?: string
          semester_label?: string
        }
        Relationships: []
      }
      commitment_requests: {
        Row: {
          campaign_id: string
          created_at: string
          division: string | null
          email: string
          first_name: string | null
          id: string
          member_id: string
          membership_ended_at: string | null
          presence: string | null
          reminder_sent_at: string | null
          request_sent_at: string | null
          responded_at: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          division?: string | null
          email: string
          first_name?: string | null
          id?: string
          member_id: string
          membership_ended_at?: string | null
          presence?: string | null
          reminder_sent_at?: string | null
          request_sent_at?: string | null
          responded_at?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          division?: string | null
          email?: string
          first_name?: string | null
          id?: string
          member_id?: string
          membership_ended_at?: string | null
          presence?: string | null
          reminder_sent_at?: string | null
          request_sent_at?: string | null
          responded_at?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commitment_requests_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "commitment_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitment_requests_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      commitment_settings: {
        Row: {
          commitment_first_semester: string
          commitment_reminder_days: number
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          commitment_first_semester?: string
          commitment_reminder_days?: number
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          commitment_first_semester?: string
          commitment_reminder_days?: number
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      data_backup: {
        Row: {
          reason: string
          row_data: NonNullable<Json>
          row_id: string
          saved_at: string
          source: string
        }
        ComputedFields: never
        Insert: {
          reason: string
          row_data: NonNullable<Json>
          row_id: string
          saved_at?: string
          source: string
        }
        Update: {
          reason?: string
          row_data?: NonNullable<Json>
          row_id?: string
          saved_at?: string
          source?: string
        }
        Relationships: []
      }
      division_pages: {
        Row: {
          division: string
          flagship_ids: string[]
          review: string
          standards: string
          tools: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          division: string
          flagship_ids?: string[]
          review?: string
          standards?: string
          tools?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          division?: string
          flagship_ids?: string[]
          review?: string
          standards?: string
          tools?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      editorial_items: {
        Row: {
          created_at: string
          created_by: string | null
          event_id: string | null
          format: string
          formats: string[]
          id: string
          notes: string | null
          paid: boolean
          platform: string
          platforms: string[]
          responsible_person: string | null
          scheduled_date: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          format?: string
          formats?: string[]
          id?: string
          notes?: string | null
          paid?: boolean
          platform?: string
          platforms?: string[]
          responsible_person?: string | null
          scheduled_date?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          format?: string
          formats?: string[]
          id?: string
          notes?: string | null
          paid?: boolean
          platform?: string
          platforms?: string[]
          responsible_person?: string | null
          scheduled_date?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "editorial_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "editorial_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
        ]
      }
      email_held: {
        Row: {
          created_at: string
          id: string
          label: string | null
          payload: NonNullable<Json>
          queue_name: string
          release_at: string
          released_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          payload: NonNullable<Json>
          queue_name: string
          release_at: string
          released_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          payload?: NonNullable<Json>
          queue_name?: string
          release_at?: string
          released_at?: string | null
        }
        Relationships: []
      }
      email_optouts: {
        Row: {
          created_at: string
          email: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          topic: string
        }
        Update: {
          created_at?: string
          email?: string
          topic?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      event_alumni: {
        Row: {
          alumni_id: string | null
          company: string | null
          created_at: string
          event_id: string
          former_division: Database["public"]["Enums"]["org_division"] | null
          former_role: string | null
          headline: string | null
          id: string
          legacy_participant_id: string | null
          name: string
          position: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          alumni_id?: string | null
          company?: string | null
          created_at?: string
          event_id: string
          former_division?: Database["public"]["Enums"]["org_division"] | null
          former_role?: string | null
          headline?: string | null
          id?: string
          legacy_participant_id?: string | null
          name: string
          position?: string | null
          sort_order?: number
        }
        Update: {
          alumni_id?: string | null
          company?: string | null
          created_at?: string
          event_id?: string
          former_division?: Database["public"]["Enums"]["org_division"] | null
          former_role?: string | null
          headline?: string | null
          id?: string
          legacy_participant_id?: string | null
          name?: string
          position?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_alumni_alumni_id_fkey"
            columns: ["alumni_id"]
            isOneToOne: false
            referencedRelation: "alumni"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_alumni_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_alumni_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_alumni_calls: {
        Row: {
          added_by_name: string | null
          created_at: string
          created_by: string | null
          event_id: string
          legacy_call_id: string | null
          notes: string | null
          responsible_person: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          added_by_name?: string | null
          created_at?: string
          created_by?: string | null
          event_id: string
          legacy_call_id?: string | null
          notes?: string | null
          responsible_person?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          added_by_name?: string | null
          created_at?: string
          created_by?: string | null
          event_id?: string
          legacy_call_id?: string | null
          notes?: string | null
          responsible_person?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_alumni_calls_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_alumni_calls_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_interest: {
        Row: {
          cv_deleted_at: string | null
          cv_name: string | null
          cv_path: string | null
          cv_size: number | null
          decided_at: string | null
          decided_by: string | null
          decision: string
          email: string
          event_id: string
          id: string
          kind: string
          member_id: string | null
          name: string
          notified: string | null
          notified_at: string | null
          registration_id: string | null
          spot_opened_at: string | null
          submitted_at: string
          updated_at: string
          user_id: string
          withdrawn_at: string | null
          withdrawn_by: string | null
        }
        ComputedFields: never
        Insert: {
          cv_deleted_at?: string | null
          cv_name?: string | null
          cv_path?: string | null
          cv_size?: number | null
          decided_at?: string | null
          decided_by?: string | null
          decision?: string
          email: string
          event_id: string
          id?: string
          kind?: string
          member_id?: string | null
          name: string
          notified?: string | null
          notified_at?: string | null
          registration_id?: string | null
          spot_opened_at?: string | null
          submitted_at?: string
          updated_at?: string
          user_id: string
          withdrawn_at?: string | null
          withdrawn_by?: string | null
        }
        Update: {
          cv_deleted_at?: string | null
          cv_name?: string | null
          cv_path?: string | null
          cv_size?: number | null
          decided_at?: string | null
          decided_by?: string | null
          decision?: string
          email?: string
          event_id?: string
          id?: string
          kind?: string
          member_id?: string | null
          name?: string
          notified?: string | null
          notified_at?: string | null
          registration_id?: string | null
          spot_opened_at?: string | null
          submitted_at?: string
          updated_at?: string
          user_id?: string
          withdrawn_at?: string | null
          withdrawn_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_interest_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_interest_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_interest_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_interest_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "event_registration_members"
            referencedColumns: ["registration_id"]
          },
          {
            foreignKeyName: "event_interest_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "event_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_join_links: {
        Row: {
          event_id: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          updated_at?: string
          url: string
        }
        Update: {
          event_id?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_join_links_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_join_links_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          academic_year: string | null
          added_by: string | null
          affiliation: string | null
          attended: boolean
          cancel_token: string | null
          checked_in_at: string | null
          checkin_token: string | null
          email: string | null
          event_id: string
          id: string
          is_bocconi: boolean | null
          is_external: boolean
          is_member: boolean
          member_id: string | null
          member_link: string | null
          member_linked_at: string | null
          member_linked_by: string | null
          name: string
          person_id: string | null
          person_link: string | null
          person_linked_at: string | null
          person_linked_by: string | null
          programme: string | null
          registered_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          added_by?: string | null
          affiliation?: string | null
          attended?: boolean
          cancel_token?: string | null
          checked_in_at?: string | null
          checkin_token?: string | null
          email?: string | null
          event_id: string
          id?: string
          is_bocconi?: boolean | null
          is_external?: boolean
          is_member?: boolean
          member_id?: string | null
          member_link?: string | null
          member_linked_at?: string | null
          member_linked_by?: string | null
          name: string
          person_id?: string | null
          person_link?: string | null
          person_linked_at?: string | null
          person_linked_by?: string | null
          programme?: string | null
          registered_at?: string
          user_id?: string | null
        }
        Update: {
          academic_year?: string | null
          added_by?: string | null
          affiliation?: string | null
          attended?: boolean
          cancel_token?: string | null
          checked_in_at?: string | null
          checkin_token?: string | null
          email?: string | null
          event_id?: string
          id?: string
          is_bocconi?: boolean | null
          is_external?: boolean
          is_member?: boolean
          member_id?: string | null
          member_link?: string | null
          member_linked_at?: string | null
          member_linked_by?: string | null
          name?: string
          person_id?: string | null
          person_link?: string | null
          person_linked_at?: string | null
          person_linked_by?: string | null
          programme?: string | null
          registered_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      event_reminder_log: {
        Row: {
          event_id: string
          recipients: number
          sent_at: string
          stage: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          recipients?: number
          sent_at?: string
          stage: string
        }
        Update: {
          event_id?: string
          recipients?: number
          sent_at?: string
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_reminder_log_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_reminder_log_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_waitlist: {
        Row: {
          academic_year: string | null
          affiliation: string | null
          created_at: string
          email: string
          event_id: string
          id: string
          is_bocconi: boolean | null
          is_external: boolean
          is_member: boolean
          name: string
          programme: string | null
          token: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          affiliation?: string | null
          created_at?: string
          email: string
          event_id: string
          id?: string
          is_bocconi?: boolean | null
          is_external?: boolean
          is_member?: boolean
          name: string
          programme?: string | null
          token?: string
          user_id?: string | null
        }
        Update: {
          academic_year?: string | null
          affiliation?: string | null
          created_at?: string
          email?: string
          event_id?: string
          id?: string
          is_bocconi?: boolean | null
          is_external?: boolean
          is_member?: boolean
          name?: string
          programme?: string | null
          token?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_waitlist_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_waitlist_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          aod_day_id: string | null
          capacity: number | null
          created_at: string
          created_by: string | null
          date: string
          date_tbc: boolean
          description: string | null
          division: Database["public"]["Enums"]["org_division"] | null
          end_at: string | null
          event_type: string
          guest: string[] | null
          id: string
          in_archive: boolean
          interest_closes_at: string | null
          moderator: string | null
          online: boolean
          place: string
          poster_url: string | null
          registration_audience: string
          registration_enabled: boolean
          reminders_paused: boolean
          reminders_paused_at: string | null
          reminders_paused_by: string | null
          short_code: string | null
          show_on_website: boolean
          start_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aod_day_id?: string | null
          capacity?: number | null
          created_at?: string
          created_by?: string | null
          date: string
          date_tbc?: boolean
          description?: string | null
          division?: Database["public"]["Enums"]["org_division"] | null
          end_at?: string | null
          event_type?: string
          guest?: string[] | null
          id?: string
          in_archive?: boolean
          interest_closes_at?: string | null
          moderator?: string | null
          online?: boolean
          place: string
          poster_url?: string | null
          registration_audience?: string
          registration_enabled?: boolean
          reminders_paused?: boolean
          reminders_paused_at?: string | null
          reminders_paused_by?: string | null
          short_code?: string | null
          show_on_website?: boolean
          start_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          aod_day_id?: string | null
          capacity?: number | null
          created_at?: string
          created_by?: string | null
          date?: string
          date_tbc?: boolean
          description?: string | null
          division?: Database["public"]["Enums"]["org_division"] | null
          end_at?: string | null
          event_type?: string
          guest?: string[] | null
          id?: string
          in_archive?: boolean
          interest_closes_at?: string | null
          moderator?: string | null
          online?: boolean
          place?: string
          poster_url?: string | null
          registration_audience?: string
          registration_enabled?: boolean
          reminders_paused?: boolean
          reminders_paused_at?: string | null
          reminders_paused_by?: string | null
          short_code?: string | null
          show_on_website?: boolean
          start_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_aod_day_id_fkey"
            columns: ["aod_day_id"]
            isOneToOne: true
            referencedRelation: "aod_days"
            referencedColumns: ["id"]
          },
        ]
      }
      events_step91_description_backup: {
        Row: {
          description: string | null
          event_id: string
          saved_at: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          event_id: string
          saved_at?: string
        }
        Update: {
          description?: string | null
          event_id?: string
          saved_at?: string
        }
        Relationships: []
      }
      exam_sessions: {
        Row: {
          created_at: string
          created_by: string | null
          end_date: string
          id: string
          label: string
          start_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_date: string
          id?: string
          label: string
          start_date: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_date?: string
          id?: string
          label?: string
          start_date?: string
        }
        Relationships: []
      }
      fee_paid_moments: {
        Row: {
          fee_id: string
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fee_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          fee_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fee_paid_moments_fee_id_fkey"
            columns: ["fee_id"]
            isOneToOne: true
            referencedRelation: "membership_fees"
            referencedColumns: ["id"]
          },
        ]
      }
      fee_periods: {
        Row: {
          closed: boolean
          closed_at: string | null
          created_at: string
          created_by: string | null
          fee_amount: number
          first_deadline: string | null
          id: string
          opening_email_sent_at: string | null
          payment_account_holder: string | null
          payment_iban: string | null
          payment_method: string | null
          payment_notes: string | null
          payment_reference: string | null
          second_deadline: string | null
          semester_label: string
          treasury_entry_id: string | null
        }
        ComputedFields: never
        Insert: {
          closed?: boolean
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          fee_amount?: number
          first_deadline?: string | null
          id?: string
          opening_email_sent_at?: string | null
          payment_account_holder?: string | null
          payment_iban?: string | null
          payment_method?: string | null
          payment_notes?: string | null
          payment_reference?: string | null
          second_deadline?: string | null
          semester_label: string
          treasury_entry_id?: string | null
        }
        Update: {
          closed?: boolean
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          fee_amount?: number
          first_deadline?: string | null
          id?: string
          opening_email_sent_at?: string | null
          payment_account_holder?: string | null
          payment_iban?: string | null
          payment_method?: string | null
          payment_notes?: string | null
          payment_reference?: string | null
          second_deadline?: string | null
          semester_label?: string
          treasury_entry_id?: string | null
        }
        Relationships: []
      }
      fund_performance_years: {
        Row: {
          fund: string
          id: string
          itd: string
          months: NonNullable<Json>
          sharpe: string
          updated_at: string
          updated_by: string | null
          vol: string
          year: number
          ytd: string
        }
        ComputedFields: never
        Insert: {
          fund: string
          id?: string
          itd?: string
          months?: NonNullable<Json>
          sharpe?: string
          updated_at?: string
          updated_by?: string | null
          vol?: string
          year: number
          ytd?: string
        }
        Update: {
          fund?: string
          id?: string
          itd?: string
          months?: NonNullable<Json>
          sharpe?: string
          updated_at?: string
          updated_by?: string | null
          vol?: string
          year?: number
          ytd?: string
        }
        Relationships: []
      }
      fund_performances: {
        Row: {
          created_at: string
          created_by: string | null
          fund: string
          id: string
          monthly_return: number | null
          nav: number | null
          notes: string | null
          period_month: string
          updated_at: string
          ytd_return: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          fund: string
          id?: string
          monthly_return?: number | null
          nav?: number | null
          notes?: string | null
          period_month: string
          updated_at?: string
          ytd_return?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          fund?: string
          id?: string
          monthly_return?: number | null
          nav?: number | null
          notes?: string | null
          period_month?: string
          updated_at?: string
          ytd_return?: number | null
        }
        Relationships: []
      }
      fund_profiles: {
        Row: {
          closing_reason: string
          end_date: string | null
          fund: string
          inception_date: string | null
          methodology: string
          positions_as_of: string | null
          positions_count: number | null
          rebalancing_policy: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          closing_reason?: string
          end_date?: string | null
          fund: string
          inception_date?: string | null
          methodology?: string
          positions_as_of?: string | null
          positions_count?: number | null
          rebalancing_policy?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          closing_reason?: string
          end_date?: string | null
          fund?: string
          inception_date?: string | null
          methodology?: string
          positions_as_of?: string | null
          positions_count?: number | null
          rebalancing_policy?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      fund_reference_meta: {
        Row: {
          currency: string
          kind: string
          label: string
          position: number
          series: string
          updated_at: string
          updated_by: string | null
          variant: string
        }
        ComputedFields: never
        Insert: {
          currency?: string
          kind: string
          label: string
          position?: number
          series: string
          updated_at?: string
          updated_by?: string | null
          variant?: string
        }
        Update: {
          currency?: string
          kind?: string
          label?: string
          position?: number
          series?: string
          updated_at?: string
          updated_by?: string | null
          variant?: string
        }
        Relationships: []
      }
      fund_reference_series: {
        Row: {
          as_of: string | null
          month: string
          series: string
          source: string
          updated_at: string
          updated_by: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          as_of?: string | null
          month: string
          series: string
          source?: string
          updated_at?: string
          updated_by?: string | null
          value: number
        }
        Update: {
          as_of?: string | null
          month?: string
          series?: string
          source?: string
          updated_at?: string
          updated_by?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "fund_reference_series_series_fkey"
            columns: ["series"]
            isOneToOne: false
            referencedRelation: "fund_reference_meta"
            referencedColumns: ["series"]
          },
        ]
      }
      gpa_calculations: {
        Row: {
          average: number | null
          courses: NonNullable<Json>
          created_at: string
          id: string
          name: string
          settings: NonNullable<Json>
          system: string
          total_weight: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          average?: number | null
          courses?: NonNullable<Json>
          created_at?: string
          id?: string
          name: string
          settings?: NonNullable<Json>
          system: string
          total_weight?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          average?: number | null
          courses?: NonNullable<Json>
          created_at?: string
          id?: string
          name?: string
          settings?: NonNullable<Json>
          system?: string
          total_weight?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      greenbook_downloads: {
        Row: {
          downloaded_at: string
          email: string | null
          file_id: string | null
          id: string
          name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          downloaded_at?: string
          email?: string | null
          file_id?: string | null
          id?: string
          name: string
          user_id?: string | null
        }
        Update: {
          downloaded_at?: string
          email?: string | null
          file_id?: string | null
          id?: string
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      history_events: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          href: string | null
          image_alt: string | null
          image_url: string | null
          is_active: boolean
          media_kind: string
          number_label: string | null
          number_value: number | null
          report_file_id: string | null
          title: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          href?: string | null
          image_alt?: string | null
          image_url?: string | null
          is_active?: boolean
          media_kind?: string
          number_label?: string | null
          number_value?: number | null
          report_file_id?: string | null
          title: string
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          href?: string | null
          image_alt?: string | null
          image_url?: string | null
          is_active?: boolean
          media_kind?: string
          number_label?: string | null
          number_value?: number | null
          report_file_id?: string | null
          title?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "history_events_report_file_id_fkey"
            columns: ["report_file_id"]
            isOneToOne: false
            referencedRelation: "archive_files"
            referencedColumns: ["id"]
          },
        ]
      }
      ib_question_progress: {
        Row: {
          attempts: number
          choice: string | null
          flagged: boolean
          note: string | null
          question_id: string
          revealed_at: string | null
          status: string | null
          status_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          choice?: string | null
          flagged?: boolean
          note?: string | null
          question_id: string
          revealed_at?: string | null
          status?: string | null
          status_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          choice?: string | null
          flagged?: boolean
          note?: string | null
          question_id?: string
          revealed_at?: string | null
          status?: string | null
          status_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ib_question_progress_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "ib_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      ib_questions: {
        Row: {
          bank: string
          correct: string
          created_at: string
          created_by: string | null
          explanation: string
          hidden: boolean
          id: string
          instruction: string
          kind: string
          options: string[]
          original: string | null
          page: number | null
          question: string
          section: string
          sort_order: number
          statement: string | null
          subject: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bank: string
          correct: string
          created_at?: string
          created_by?: string | null
          explanation: string
          hidden?: boolean
          id: string
          instruction: string
          kind?: string
          options: string[]
          original?: string | null
          page?: number | null
          question: string
          section: string
          sort_order?: number
          statement?: string | null
          subject: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bank?: string
          correct?: string
          created_at?: string
          created_by?: string | null
          explanation?: string
          hidden?: boolean
          id?: string
          instruction?: string
          kind?: string
          options?: string[]
          original?: string | null
          page?: number | null
          question?: string
          section?: string
          sort_order?: number
          statement?: string | null
          subject?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      internal_form_responses: {
        Row: {
          access_hash: string | null
          amount_due: number | null
          answers: NonNullable<Json>
          client_hash: string | null
          edit_count: number
          form_id: string
          id: string
          member_division: string | null
          member_email: string | null
          member_name: string | null
          member_role: string | null
          paid: boolean
          paid_at: string | null
          paid_by_name: string | null
          respondent: string
          staff_note: string | null
          submitted_at: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_hash?: string | null
          amount_due?: number | null
          answers?: NonNullable<Json>
          client_hash?: string | null
          edit_count?: number
          form_id: string
          id?: string
          member_division?: string | null
          member_email?: string | null
          member_name?: string | null
          member_role?: string | null
          paid?: boolean
          paid_at?: string | null
          paid_by_name?: string | null
          respondent?: string
          staff_note?: string | null
          submitted_at?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          access_hash?: string | null
          amount_due?: number | null
          answers?: NonNullable<Json>
          client_hash?: string | null
          edit_count?: number
          form_id?: string
          id?: string
          member_division?: string | null
          member_email?: string | null
          member_name?: string | null
          member_role?: string | null
          paid?: boolean
          paid_at?: string | null
          paid_by_name?: string | null
          respondent?: string
          staff_note?: string | null
          submitted_at?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "internal_form_responses_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "internal_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_forms: {
        Row: {
          allow_edits: boolean
          audience: string
          closed_at: string | null
          closes_at: string | null
          confirmation_message: string | null
          cover_path: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string | null
          fields: NonNullable<Json>
          id: string
          item_label: string | null
          items_max: number
          payment_amount: number | null
          payment_instructions: string | null
          published_at: string | null
          short_code: string | null
          status: string
          title: string
          track_payments: boolean
          updated_at: string
          updated_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          allow_edits?: boolean
          audience?: string
          closed_at?: string | null
          closes_at?: string | null
          confirmation_message?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          fields?: NonNullable<Json>
          id?: string
          item_label?: string | null
          items_max?: number
          payment_amount?: number | null
          payment_instructions?: string | null
          published_at?: string | null
          short_code?: string | null
          status?: string
          title: string
          track_payments?: boolean
          updated_at?: string
          updated_by_name?: string | null
        }
        Update: {
          allow_edits?: boolean
          audience?: string
          closed_at?: string | null
          closes_at?: string | null
          confirmation_message?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string | null
          fields?: NonNullable<Json>
          id?: string
          item_label?: string | null
          items_max?: number
          payment_amount?: number | null
          payment_instructions?: string | null
          published_at?: string | null
          short_code?: string | null
          status?: string
          title?: string
          track_payments?: boolean
          updated_at?: string
          updated_by_name?: string | null
        }
        Relationships: []
      }
      interview_bookings: {
        Row: {
          application_id: string
          candidate_email: string
          candidate_name: string
          candidate_user_id: string | null
          created_at: string
          division: Database["public"]["Enums"]["org_division"]
          id: string
          reminder_30m_sent_at: string | null
          slot_id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          candidate_email: string
          candidate_name: string
          candidate_user_id?: string | null
          created_at?: string
          division: Database["public"]["Enums"]["org_division"]
          id?: string
          reminder_30m_sent_at?: string | null
          slot_id: string
        }
        Update: {
          application_id?: string
          candidate_email?: string
          candidate_name?: string
          candidate_user_id?: string | null
          created_at?: string
          division?: Database["public"]["Enums"]["org_division"]
          id?: string
          reminder_30m_sent_at?: string | null
          slot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_bookings_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interview_bookings_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: true
            referencedRelation: "interview_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      interview_slots: {
        Row: {
          created_at: string
          created_by: string | null
          division: Database["public"]["Enums"]["org_division"]
          end_time: string
          examiner_id: string | null
          examiner_name: string | null
          id: string
          is_active: boolean
          is_booked: boolean
          meeting_link: string | null
          slot_date: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          division: Database["public"]["Enums"]["org_division"]
          end_time: string
          examiner_id?: string | null
          examiner_name?: string | null
          id?: string
          is_active?: boolean
          is_booked?: boolean
          meeting_link?: string | null
          slot_date: string
          start_time: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          division?: Database["public"]["Enums"]["org_division"]
          end_time?: string
          examiner_id?: string | null
          examiner_name?: string | null
          id?: string
          is_active?: boolean
          is_booked?: boolean
          meeting_link?: string | null
          slot_date?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      join_faqs: {
        Row: {
          answer: string
          group_key: string
          group_label: string
          group_order: number
          id: string
          is_published: boolean
          link_href: string | null
          link_label: string | null
          question: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          answer: string
          group_key: string
          group_label: string
          group_order: number
          id?: string
          is_published?: boolean
          link_href?: string | null
          link_label?: string | null
          question: string
          sort_order: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          answer?: string
          group_key?: string
          group_label?: string
          group_order?: number
          id?: string
          is_published?: boolean
          link_href?: string | null
          link_label?: string | null
          question?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      join_written_questions: {
        Row: {
          division: string
          label: string
          position: number
          question: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          division: string
          label: string
          position?: number
          question?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          division?: string
          label?: string
          position?: number
          question?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      key_number_history: {
        Row: {
          as_of: string | null
          id: number
          recorded_at: string
          slug: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          as_of?: string | null
          id?: number
          recorded_at?: string
          slug: string
          value?: number | null
        }
        Update: {
          as_of?: string | null
          id?: number
          recorded_at?: string
          slug?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "key_number_history_slug_fkey"
            columns: ["slug"]
            isOneToOne: false
            referencedRelation: "key_numbers"
            referencedColumns: ["slug"]
          },
        ]
      }
      key_number_page_scan: {
        Row: {
          error: string | null
          file_id: string
          ok: boolean
          pages: number | null
          tried_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          file_id: string
          ok: boolean
          pages?: number | null
          tried_at?: string
        }
        Update: {
          error?: string | null
          file_id?: string
          ok?: boolean
          pages?: number | null
          tried_at?: string
        }
        Relationships: []
      }
      key_number_pages: {
        Row: {
          page_key: string
          position: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          page_key: string
          position: number
          slug: string
        }
        Update: {
          page_key?: string
          position?: number
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "key_number_pages_slug_fkey"
            columns: ["slug"]
            isOneToOne: false
            referencedRelation: "key_numbers"
            referencedColumns: ["slug"]
          },
        ]
      }
      key_number_wording_backup: {
        Row: {
          definition: string | null
          definition_template: string | null
          reason: string
          saved_at: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          definition?: string | null
          definition_template?: string | null
          reason: string
          saved_at?: string
          slug: string
        }
        Update: {
          definition?: string | null
          definition_template?: string | null
          reason?: string
          saved_at?: string
          slug?: string
        }
        Relationships: []
      }
      key_numbers: {
        Row: {
          as_of: string | null
          decimals: number
          definition: string | null
          definition_template: string
          format: string
          kind: string
          label: string
          period: string | null
          prefix: string
          slug: string
          source: string
          status: string
          suffix: string
          updated_at: string
          updated_by: string
          value: number | null
          virtual_portfolio: boolean
        }
        ComputedFields: never
        Insert: {
          as_of?: string | null
          decimals?: number
          definition?: string | null
          definition_template: string
          format: string
          kind: string
          label: string
          period?: string | null
          prefix?: string
          slug: string
          source: string
          status?: string
          suffix?: string
          updated_at?: string
          updated_by?: string
          value?: number | null
          virtual_portfolio?: boolean
        }
        Update: {
          as_of?: string | null
          decimals?: number
          definition?: string | null
          definition_template?: string
          format?: string
          kind?: string
          label?: string
          period?: string | null
          prefix?: string
          slug?: string
          source?: string
          status?: string
          suffix?: string
          updated_at?: string
          updated_by?: string
          value?: number | null
          virtual_portfolio?: boolean
        }
        Relationships: []
      }
      member_benefit_reveals: {
        Row: {
          code_hash: string
          id: string
          partner_id: string
          partner_name: string | null
          revealed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          id?: string
          partner_id: string
          partner_name?: string | null
          revealed_at?: string
          user_id: string
        }
        Update: {
          code_hash?: string
          id?: string
          partner_id?: string
          partner_name?: string | null
          revealed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_benefit_reveals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partnerships"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          account_status: string
          created_at: string
          deletion_scheduled_at: string | null
          display_order: number
          division: Database["public"]["Enums"]["org_division"]
          email: string | null
          fee_status: string
          first_name: string
          id: string
          is_public: boolean
          linkedin_url: string | null
          membership_status: string
          phone: string | null
          photo_url: string | null
          profile_email_count: number
          profile_email_semester: string | null
          profile_email_sent_at: string | null
          role: Database["public"]["Enums"]["app_role"]
          surname: string
          team: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          created_at?: string
          deletion_scheduled_at?: string | null
          display_order?: number
          division?: Database["public"]["Enums"]["org_division"]
          email?: string | null
          fee_status?: string
          first_name: string
          id?: string
          is_public?: boolean
          linkedin_url?: string | null
          membership_status?: string
          phone?: string | null
          photo_url?: string | null
          profile_email_count?: number
          profile_email_semester?: string | null
          profile_email_sent_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          surname: string
          team?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          account_status?: string
          created_at?: string
          deletion_scheduled_at?: string | null
          display_order?: number
          division?: Database["public"]["Enums"]["org_division"]
          email?: string | null
          fee_status?: string
          first_name?: string
          id?: string
          is_public?: boolean
          linkedin_url?: string | null
          membership_status?: string
          phone?: string | null
          photo_url?: string | null
          profile_email_count?: number
          profile_email_semester?: string | null
          profile_email_sent_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          surname?: string
          team?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      membership_certificates: {
        Row: {
          board: NonNullable<Json>
          code: string
          holder_name: string
          holder_status: string
          id: string
          issued_at: string
          member_id: string | null
          member_since: string | null
          path: Json | null
          revoked_at: string | null
          revoked_by: string | null
          revoked_reason: string | null
          role_label: string
          semester_key: string
          semester_label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board?: NonNullable<Json>
          code: string
          holder_name: string
          holder_status?: string
          id?: string
          issued_at?: string
          member_id?: string | null
          member_since?: string | null
          path?: Json | null
          revoked_at?: string | null
          revoked_by?: string | null
          revoked_reason?: string | null
          role_label: string
          semester_key: string
          semester_label: string
          user_id: string
        }
        Update: {
          board?: NonNullable<Json>
          code?: string
          holder_name?: string
          holder_status?: string
          id?: string
          issued_at?: string
          member_id?: string | null
          member_since?: string | null
          path?: Json | null
          revoked_at?: string | null
          revoked_by?: string | null
          revoked_reason?: string | null
          role_label?: string
          semester_key?: string
          semester_label?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_certificates_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_fees: {
        Row: {
          amount: number | null
          collected_at: string | null
          collected_by: string | null
          exempt: boolean
          exempt_note: string | null
          exempted_at: string | null
          exempted_by: string | null
          id: string
          member_id: string
          next_reminder_on: string | null
          paid: boolean
          period_id: string
          receipt_due_at: string | null
          receipt_queued_at: string | null
          reminder_sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          collected_at?: string | null
          collected_by?: string | null
          exempt?: boolean
          exempt_note?: string | null
          exempted_at?: string | null
          exempted_by?: string | null
          id?: string
          member_id: string
          next_reminder_on?: string | null
          paid?: boolean
          period_id: string
          receipt_due_at?: string | null
          receipt_queued_at?: string | null
          reminder_sent_at?: string | null
        }
        Update: {
          amount?: number | null
          collected_at?: string | null
          collected_by?: string | null
          exempt?: boolean
          exempt_note?: string | null
          exempted_at?: string | null
          exempted_by?: string | null
          id?: string
          member_id?: string
          next_reminder_on?: string | null
          paid?: boolean
          period_id?: string
          receipt_due_at?: string | null
          receipt_queued_at?: string | null
          reminder_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "membership_fees_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_fees_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "fee_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      network_exclusions: {
        Row: {
          created_at: string
          created_by: string | null
          name: string
          node: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          name: string
          node: string
          note?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          name?: string
          node?: string
          note?: string | null
        }
        Relationships: []
      }
      network_runs: {
        Row: {
          computed_at: string
          fingerprint: string
          id: string
          kind: string
          requested_by: string | null
          semester_key: string
          summary: NonNullable<Json>
          week: string | null
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          fingerprint: string
          id?: string
          kind: string
          requested_by?: string | null
          semester_key: string
          summary?: NonNullable<Json>
          week?: string | null
        }
        Update: {
          computed_at?: string
          fingerprint?: string
          id?: string
          kind?: string
          requested_by?: string | null
          semester_key?: string
          summary?: NonNullable<Json>
          week?: string | null
        }
        Relationships: []
      }
      network_scores: {
        Row: {
          coalition: number
          cohesion: number
          community: number
          degree: number
          division: string | null
          ego: number
          first_semester: string | null
          groups: NonNullable<Json>
          is_current: boolean
          last_semester: string | null
          mediation: number
          name: string
          node: string
          overall: number
          rank_coalition: number
          rank_mediation: number
          rank_overall: number
          rank_status: number
          reach: number
          run_id: string
          status: number
          strength: number
          x: number | null
          y: number | null
        }
        ComputedFields: never
        Insert: {
          coalition?: number
          cohesion?: number
          community?: number
          degree?: number
          division?: string | null
          ego?: number
          first_semester?: string | null
          groups?: NonNullable<Json>
          is_current?: boolean
          last_semester?: string | null
          mediation?: number
          name: string
          node: string
          overall?: number
          rank_coalition: number
          rank_mediation: number
          rank_overall: number
          rank_status: number
          reach?: number
          run_id: string
          status?: number
          strength?: number
          x?: number | null
          y?: number | null
        }
        Update: {
          coalition?: number
          cohesion?: number
          community?: number
          degree?: number
          division?: string | null
          ego?: number
          first_semester?: string | null
          groups?: NonNullable<Json>
          is_current?: boolean
          last_semester?: string | null
          mediation?: number
          name?: string
          node?: string
          overall?: number
          rank_coalition?: number
          rank_mediation?: number
          rank_overall?: number
          rank_status?: number
          reach?: number
          run_id?: string
          status?: number
          strength?: number
          x?: number | null
          y?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "network_scores_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "network_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      network_ties: {
        Row: {
          a: string
          b: string
          board: number
          division: number
          interview: number
          officer: number
          referral: number
          report: number
          run_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          a: string
          b: string
          board?: number
          division?: number
          interview?: number
          officer?: number
          referral?: number
          report?: number
          run_id: string
          weight: number
        }
        Update: {
          a?: string
          b?: string
          board?: number
          division?: number
          interview?: number
          officer?: number
          referral?: number
          report?: number
          run_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "network_ties_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "network_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          consent: boolean
          created_at: string
          email: string
          id: string
          source: string
          subscribed_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consent?: boolean
          created_at?: string
          email: string
          id?: string
          source?: string
          subscribed_at?: string
          updated_at?: string
        }
        Update: {
          consent?: boolean
          created_at?: string
          email?: string
          id?: string
          source?: string
          subscribed_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      onboarding_progress: {
        Row: {
          completed_at: string | null
          created_at: string
          hidden_at: string | null
          items: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          hidden_at?: string | null
          items?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          hidden_at?: string | null
          items?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      page_visibility: {
        Row: {
          created_at: string
          is_hidden: boolean
          page_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_hidden?: boolean
          page_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          is_hidden?: boolean
          page_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      partnership_benefits: {
        Row: {
          code: string | null
          details: string | null
          partner_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          details?: string | null
          partner_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string | null
          details?: string | null
          partner_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partnership_benefits_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: true
            referencedRelation: "partnerships"
            referencedColumns: ["id"]
          },
        ]
      }
      partnership_links: {
        Row: {
          created_at: string
          kind: string
          partner_id: string
          position: number
          target_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kind: string
          partner_id: string
          position?: number
          target_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          partner_id?: string
          position?: number
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partnership_links_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partnerships"
            referencedColumns: ["id"]
          },
        ]
      }
      partnerships: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          display_order: number
          id: string
          logo_url: string | null
          name: string
          published: boolean
          summary: string | null
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          logo_url?: string | null
          name: string
          published?: boolean
          summary?: string | null
          updated_at?: string
          url?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          logo_url?: string | null
          name?: string
          published?: boolean
          summary?: string | null
          updated_at?: string
          url?: string | null
        }
        Relationships: []
      }
      people: {
        Row: {
          code: string
          created_at: string
          expelled_at: string | null
          expelled_by: string | null
          expelled_semester: string | null
          first_name: string
          id: string
          name_key: string
          public_hidden: boolean
          surname: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expelled_at?: string | null
          expelled_by?: string | null
          expelled_semester?: string | null
          first_name: string
          id?: string
          name_key: string
          public_hidden?: boolean
          surname: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          expelled_at?: string | null
          expelled_by?: string | null
          expelled_semester?: string | null
          first_name?: string
          id?: string
          name_key?: string
          public_hidden?: boolean
          surname?: string
          updated_at?: string
        }
        Relationships: []
      }
      people_match_decisions: {
        Row: {
          decided_at: string
          decided_by: string | null
          decision: string
          person_a: string
          person_b: string
        }
        ComputedFields: never
        Insert: {
          decided_at?: string
          decided_by?: string | null
          decision: string
          person_a: string
          person_b: string
        }
        Update: {
          decided_at?: string
          decided_by?: string | null
          decision?: string
          person_a?: string
          person_b?: string
        }
        Relationships: []
      }
      people_merge_log: {
        Row: {
          first_name: string
          id: string
          into_person_id: string
          merged_at: string
          merged_code: string
          merged_person_id: string
          records: NonNullable<Json>
          surname: string
        }
        ComputedFields: never
        Insert: {
          first_name: string
          id?: string
          into_person_id: string
          merged_at?: string
          merged_code: string
          merged_person_id: string
          records: NonNullable<Json>
          surname: string
        }
        Update: {
          first_name?: string
          id?: string
          into_person_id?: string
          merged_at?: string
          merged_code?: string
          merged_person_id?: string
          records?: NonNullable<Json>
          surname?: string
        }
        Relationships: []
      }
      person_records: {
        Row: {
          linked_at: string
          person_id: string
          record_id: string
          record_type: string
        }
        ComputedFields: never
        Insert: {
          linked_at?: string
          person_id: string
          record_id: string
          record_type: string
        }
        Update: {
          linked_at?: string
          person_id?: string
          record_id?: string
          record_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_records_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_rate_limits: {
        Row: {
          key: string
          requested_at: string
        }
        ComputedFields: never
        Insert: {
          key: string
          requested_at?: string
        }
        Update: {
          key?: string
          requested_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      readings: {
        Row: {
          author: string
          contributor_name: string
          contributor_role: string
          contributor_surname: string
          created_at: string
          description: string
          display_order: number
          id: string
          publication_year: number | null
          reading_type: Database["public"]["Enums"]["reading_type"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author: string
          contributor_name: string
          contributor_role: string
          contributor_surname: string
          created_at?: string
          description: string
          display_order?: number
          id?: string
          publication_year?: number | null
          reading_type: Database["public"]["Enums"]["reading_type"]
          title: string
          updated_at?: string
        }
        Update: {
          author?: string
          contributor_name?: string
          contributor_role?: string
          contributor_surname?: string
          created_at?: string
          description?: string
          display_order?: number
          id?: string
          publication_year?: number | null
          reading_type?: Database["public"]["Enums"]["reading_type"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      report_deadlines: {
        Row: {
          created_at: string
          created_by: string | null
          division: Database["public"]["Enums"]["org_division"] | null
          due_date: string
          id: string
          notes: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          division?: Database["public"]["Enums"]["org_division"] | null
          due_date: string
          id?: string
          notes?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          division?: Database["public"]["Enums"]["org_division"] | null
          due_date?: string
          id?: string
          notes?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      report_publications: {
        Row: {
          media_sent_at: string | null
          published_at: string
          report_id: string
          thanks_sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          media_sent_at?: string | null
          published_at: string
          report_id: string
          thanks_sent_at?: string | null
        }
        Update: {
          media_sent_at?: string | null
          published_at?: string
          report_id?: string
          thanks_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_publications_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: true
            referencedRelation: "archive_files"
            referencedColumns: ["id"]
          },
        ]
      }
      request_rate_limits: {
        Row: {
          bucket: string
          key: string
          requested_at: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          key: string
          requested_at?: string
        }
        Update: {
          bucket?: string
          key?: string
          requested_at?: string
        }
        Relationships: []
      }
      role_access_changes: {
        Row: {
          changed_at: string
          changed_by: string | null
          level: string
          resource: string
          role: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          level: string
          resource: string
          role: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          level?: string
          resource?: string
          role?: string
        }
        Relationships: []
      }
      role_access_defaults: {
        Row: {
          level: string
          resource: string
          role: string
        }
        ComputedFields: never
        Insert: {
          level: string
          resource: string
          role: string
        }
        Update: {
          level?: string
          resource?: string
          role?: string
        }
        Relationships: []
      }
      role_access_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_by_name: string | null
          from_level: string
          id: number
          resource: string
          role: string
          summary: string
          to_level: string
          undo_of: number | null
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          from_level: string
          id?: number
          resource: string
          role: string
          summary: string
          to_level: string
          undo_of?: number | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          from_level?: string
          id?: number
          resource?: string
          role?: string
          summary?: string
          to_level?: string
          undo_of?: number | null
        }
        Relationships: []
      }
      role_fix_backup_step110: {
        Row: {
          backed_up_at: string
          before: NonNullable<Json>
          row_id: string
          source_table: string
        }
        ComputedFields: never
        Insert: {
          backed_up_at?: string
          before: NonNullable<Json>
          row_id: string
          source_table: string
        }
        Update: {
          backed_up_at?: string
          before?: NonNullable<Json>
          row_id?: string
          source_table?: string
        }
        Relationships: []
      }
      role_fix_backup_step112: {
        Row: {
          backed_up_at: string
          before: NonNullable<Json>
          row_id: string
          source_table: string
        }
        ComputedFields: never
        Insert: {
          backed_up_at?: string
          before: NonNullable<Json>
          row_id: string
          source_table: string
        }
        Update: {
          backed_up_at?: string
          before?: NonNullable<Json>
          row_id?: string
          source_table?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          level: string
          resource: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          level: string
          resource: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          level?: string
          resource?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      roster_entries: {
        Row: {
          created_at: string
          division_key: string
          id: string
          person_id: string
          role_label: string
          semester_key: string
          source: string
          team: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          division_key: string
          id?: string
          person_id: string
          role_label: string
          semester_key: string
          source?: string
          team?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          division_key?: string
          id?: string
          person_id?: string
          role_label?: string
          semester_key?: string
          source?: string
          team?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roster_entries_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_job_tokens: {
        Row: {
          created_at: string
          job: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          job: string
          token: string
        }
        Update: {
          created_at?: string
          job?: string
          token?: string
        }
        Relationships: []
      }
      security_notices: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          created_at: string
          digest_sent_at: string | null
          id: number
          kind: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          digest_sent_at?: string | null
          id?: number
          kind: string
          summary: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          digest_sent_at?: string | null
          id?: number
          kind?: string
          summary?: string
        }
        Relationships: []
      }
      semester_members: {
        Row: {
          division: string | null
          email: string | null
          fee_paid: boolean
          fee_period_id: string | null
          first_name: string
          id: string
          member_id: string | null
          role: string | null
          semester_key: string
          semester_label: string
          snapshotted_at: string
          surname: string
        }
        ComputedFields: never
        Insert: {
          division?: string | null
          email?: string | null
          fee_paid?: boolean
          fee_period_id?: string | null
          first_name: string
          id?: string
          member_id?: string | null
          role?: string | null
          semester_key: string
          semester_label: string
          snapshotted_at?: string
          surname: string
        }
        Update: {
          division?: string | null
          email?: string | null
          fee_paid?: boolean
          fee_period_id?: string | null
          first_name?: string
          id?: string
          member_id?: string | null
          role?: string | null
          semester_key?: string
          semester_label?: string
          snapshotted_at?: string
          surname?: string
        }
        Relationships: []
      }
      semester_snapshots: {
        Row: {
          alumni_count: number
          created_at: string
          fee_period_id: string | null
          id: string
          members_count: number
          semester_key: string
          semester_label: string
        }
        ComputedFields: never
        Insert: {
          alumni_count?: number
          created_at?: string
          fee_period_id?: string | null
          id?: string
          members_count?: number
          semester_key: string
          semester_label: string
        }
        Update: {
          alumni_count?: number
          created_at?: string
          fee_period_id?: string | null
          id?: string
          members_count?: number
          semester_key?: string
          semester_label?: string
        }
        Relationships: []
      }
      semester_story_notices: {
        Row: {
          member_id: string
          semester_key: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          member_id: string
          semester_key: string
          sent_at?: string
        }
        Update: {
          member_id?: string
          semester_key?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "semester_story_notices_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      signed_documents: {
        Row: {
          agreed: boolean
          application_id: string | null
          context: string
          created_at: string
          decision: string
          division: string | null
          id: string
          kind: string
          member_id: string | null
          membership_ended_at: string | null
          person_email: string
          person_name: string
          semester_label: string
          signed_at: string
          text_sha256: string
          text_version: string
          typed_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agreed: boolean
          application_id?: string | null
          context: string
          created_at?: string
          decision?: string
          division?: string | null
          id?: string
          kind: string
          member_id?: string | null
          membership_ended_at?: string | null
          person_email: string
          person_name: string
          semester_label: string
          signed_at?: string
          text_sha256: string
          text_version: string
          typed_name: string
          user_id?: string | null
        }
        Update: {
          agreed?: boolean
          application_id?: string | null
          context?: string
          created_at?: string
          decision?: string
          division?: string | null
          id?: string
          kind?: string
          member_id?: string | null
          membership_ended_at?: string | null
          person_email?: string
          person_name?: string
          semester_label?: string
          signed_at?: string
          text_sha256?: string
          text_version?: string
          typed_name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signed_documents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signed_documents_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      step_up_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: number
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: number
          used_at?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: number
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "step_up_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      step_up_grants: {
        Row: {
          expires_at: string
          granted_at: string
          id: number
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          granted_at?: string
          id?: number
          session_id?: string | null
          user_id: string
        }
        Update: {
          expires_at?: string
          granted_at?: string
          id?: number
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "step_up_grants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      step105_name_fix_backup: {
        Row: {
          column_name: string
          fixed_at: string
          new_value: string | null
          old_value: string | null
          row_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          column_name: string
          fixed_at?: string
          new_value?: string | null
          old_value?: string | null
          row_id: string
          table_name: string
        }
        Update: {
          column_name?: string
          fixed_at?: string
          new_value?: string | null
          old_value?: string | null
          row_id?: string
          table_name?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      team_members: {
        Row: {
          created_at: string
          display_order: number
          division: Database["public"]["Enums"]["team_division"] | null
          fund: Database["public"]["Enums"]["team_fund"] | null
          id: string
          is_board: boolean
          linkedin_url: string | null
          member_id: string | null
          name: string
          photo_url: string | null
          position: Database["public"]["Enums"]["team_position"]
          surname: string
          team: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          division?: Database["public"]["Enums"]["team_division"] | null
          fund?: Database["public"]["Enums"]["team_fund"] | null
          id?: string
          is_board?: boolean
          linkedin_url?: string | null
          member_id?: string | null
          name: string
          photo_url?: string | null
          position: Database["public"]["Enums"]["team_position"]
          surname: string
          team?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          division?: Database["public"]["Enums"]["team_division"] | null
          fund?: Database["public"]["Enums"]["team_fund"] | null
          id?: string
          is_board?: boolean
          linkedin_url?: string | null
          member_id?: string | null
          name?: string
          photo_url?: string | null
          position?: Database["public"]["Enums"]["team_position"]
          surname?: string
          team?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          alumni_id: string | null
          created_at: string
          created_by: string | null
          display_order: number
          id: string
          name: string
          published: boolean
          quote: string
          role_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alumni_id?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          name: string
          published?: boolean
          quote: string
          role_label: string
          updated_at?: string
        }
        Update: {
          alumni_id?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          id?: string
          name?: string
          published?: boolean
          quote?: string
          role_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "testimonials_alumni_id_fkey"
            columns: ["alumni_id"]
            isOneToOne: false
            referencedRelation: "alumni"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_entries: {
        Row: {
          academic_semester: string | null
          amount: number
          created_at: string
          created_by: string | null
          description: string
          division: Database["public"]["Enums"]["org_division"] | null
          execution_date: string
          flow: string
          id: string
          is_auto: boolean
          locked: boolean
          receipt_added_at: string | null
          receipt_added_by: string | null
          receipt_name: string | null
          receipt_path: string | null
          registration_date: string
          source: string | null
        }
        ComputedFields: never
        Insert: {
          academic_semester?: string | null
          amount: number
          created_at?: string
          created_by?: string | null
          description: string
          division?: Database["public"]["Enums"]["org_division"] | null
          execution_date: string
          flow: string
          id?: string
          is_auto?: boolean
          locked?: boolean
          receipt_added_at?: string | null
          receipt_added_by?: string | null
          receipt_name?: string | null
          receipt_path?: string | null
          registration_date?: string
          source?: string | null
        }
        Update: {
          academic_semester?: string | null
          amount?: number
          created_at?: string
          created_by?: string | null
          description?: string
          division?: Database["public"]["Enums"]["org_division"] | null
          execution_date?: string
          flow?: string
          id?: string
          is_auto?: boolean
          locked?: boolean
          receipt_added_at?: string | null
          receipt_added_by?: string | null
          receipt_name?: string | null
          receipt_path?: string | null
          registration_date?: string
          source?: string | null
        }
        Relationships: []
      }
      two_step_optins: {
        Row: {
          enabled_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled_at?: string
          user_id: string
        }
        Update: {
          enabled_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "two_step_optins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          division: Database["public"]["Enums"]["org_division"] | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          division?: Database["public"]["Enums"]["org_division"] | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          division?: Database["public"]["Enums"]["org_division"] | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      workspace_resources: {
        Row: {
          author_id: string | null
          author_name: string | null
          author_role: string | null
          body: string | null
          category: string
          created_at: string
          description: string | null
          division: Database["public"]["Enums"]["org_division"]
          file_url: string | null
          id: string
          is_favourite: boolean
          is_primary: boolean
          link_url: string | null
          reason: string | null
          sources: NonNullable<Json>
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          author_role?: string | null
          body?: string | null
          category: string
          created_at?: string
          description?: string | null
          division?: Database["public"]["Enums"]["org_division"]
          file_url?: string | null
          id?: string
          is_favourite?: boolean
          is_primary?: boolean
          link_url?: string | null
          reason?: string | null
          sources?: NonNullable<Json>
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          author_role?: string | null
          body?: string | null
          category?: string
          created_at?: string
          description?: string | null
          division?: Database["public"]["Enums"]["org_division"]
          file_url?: string | null
          id?: string
          is_favourite?: boolean
          is_primary?: boolean
          link_url?: string | null
          reason?: string | null
          sources?: NonNullable<Json>
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      event_registration_members: {
        Row: {
          ambiguous: boolean | null
          attended: boolean | null
          event_id: string | null
          how: string | null
          member_id: string | null
          registration_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "website_events"
            referencedColumns: ["id"]
          },
        ]
      }
      website_events: {
        Row: {
          aod_day_id: string | null
          capacity: number | null
          date: string | null
          description: string | null
          division: Database["public"]["Enums"]["org_division"] | null
          end_at: string | null
          event_type: string | null
          guest: string[] | null
          id: string | null
          in_archive: boolean | null
          interest_closes_at: string | null
          is_past: boolean | null
          listing_order: number | null
          moderator: string | null
          online: boolean | null
          place: string | null
          poster_url: string | null
          registration_audience: string | null
          registration_enabled: boolean | null
          show_on_website: boolean | null
          start_at: string | null
          title: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "events_aod_day_id_fkey"
            columns: ["aod_day_id"]
            isOneToOne: true
            referencedRelation: "aod_days"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admit_event_waitlist: {
        Args: { p_actor: string; p_event_id: string; p_waitlist_id: string }
        Returns: Json
      }
      alumni_call_prefill: {
        Args: { p_alumni_ids: string[] }
        Returns: {
          alumni_id: string
          company: string
          division_key: string
          job_area: string
          role_label: string
        }[]
      }
      alumni_career_area: {
        Args: { p_company: string; p_job_area: string }
        Returns: string
      }
      alumni_career_keys: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      alumni_career_label: { Args: { p_key: string }; Returns: string }
      alumni_employer_sector: { Args: { p_company: string }; Returns: string }
      alumni_import: { Args: { p_by: string; p_rows: Json }; Returns: Json }
      alumni_join_history: { Args: { p_alumni: string }; Returns: boolean }
      alumni_last_role: {
        Args: { p_alumni_ids: string[] }
        Returns: {
          alumni_id: string
          role_label: string
          semester_key: string
        }[]
      }
      alumni_pending_list: { Args: Record<PropertyKey, never>; Returns: Json }
      applicant_code_first_seen: { Args: { p_code: string }; Returns: string }
      applicant_code_for: {
        Args: { p_bocconi: string; p_email: string; p_user: string }
        Returns: string
      }
      applicant_code_to_adopt: { Args: { p_email: string }; Returns: string }
      applicant_codes_assign: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      applicant_new_code: { Args: Record<PropertyKey, never>; Returns: string }
      applicant_slot_divisions: { Args: { p_uid: string }; Returns: string[] }
      applicant_visible_status: {
        Args: {
          p_call_invited_at: string
          p_offer_sent_at: string
          p_status: string
        }
        Returns: string
      }
      application_archive_complete: { Args: { p_rows: Json }; Returns: number }
      application_archive_detach: {
        Args: { p_by: string; p_rows: Json }
        Returns: Json
      }
      application_archive_reconcile: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      application_archive_set_attached: {
        Args: { p_rows: Json }
        Returns: number
      }
      application_archive_unlink: {
        Args: { p_by: string; p_id: string }
        Returns: Json
      }
      applications_unconfirmed: { Args: { p_ids: string[] }; Returns: string[] }
      archive_default_type: { Args: { p_division: string }; Returns: string }
      archive_slugify: {
        Args: { p_date: string; p_title: string }
        Returns: string
      }
      archive_tags_ok: { Args: { p: string[] }; Returns: boolean }
      archive_unique_slug: {
        Args: { p_base: string; p_id: string }
        Returns: string
      }
      build_member_email: {
        Args: { _first: string; _surname: string }
        Returns: string
      }
      can_manage_calendar: { Args: { uid: string }; Returns: boolean }
      certificate_path: {
        Args: { p_holder: string; p_member_id: string; p_until: string }
        Returns: Json
      }
      city_key: { Args: { value: string }; Returns: string }
      claim_member_account: { Args: Record<PropertyKey, never>; Returns: Json }
      cleanup_expelled_members: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_expired_candidates: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      client_error_add: {
        Args: {
          p_area: string
          p_browser: string
          p_fingerprint: string
          p_kind: string
          p_message: string
          p_page: string
        }
        Returns: boolean
      }
      client_error_reports_prune: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      clock12: { Args: { p_time: string }; Returns: string }
      commitment_launch: {
        Args: { p_by: string; p_kind: string; p_label: string }
        Returns: string
      }
      commitment_send: { Args: Record<PropertyKey, never>; Returns: number }
      commitment_tick: { Args: Record<PropertyKey, never>; Returns: number }
      company_visit_candidates: {
        Args: { p_event_id: string }
        Returns: {
          events_attended_total: number
          events_attended_year: number
          interest_id: string
          last_attended: string
          missed_year: number
          visits_attended: number
          visits_missed: number
        }[]
      }
      company_visit_cv_cleanup_tick: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      company_visit_enqueue: {
        Args: {
          p_checkin: string
          p_email: string
          p_event_id: string
          p_first: string
          p_kind: string
        }
        Returns: undefined
      }
      company_visit_notice: {
        Args: { p_interest_id: string; p_kind: string }
        Returns: undefined
      }
      company_visit_notice_tests: {
        Args: { p_event_id: string; p_to: string }
        Returns: number
      }
      current_semester_key: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      declaration_retention: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      division_label: {
        Args: { _division: Database["public"]["Enums"]["org_division"] }
        Returns: string
      }
      division_to_team_division: {
        Args: { _division: Database["public"]["Enums"]["org_division"] }
        Returns: Database["public"]["Enums"]["team_division"]
      }
      email_html_to_text: { Args: { p_html: string }; Returns: string }
      email_in_working_hours: { Args: { p_at: string }; Returns: boolean }
      email_next_working_time: { Args: { p_at: string }; Returns: string }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_app_email: {
        Args: { p_key: string; p_to: string; p_vars?: Json }
        Returns: undefined
      }
      enqueue_app_email_now: {
        Args: { p_key: string; p_to: string; p_vars?: Json }
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      enqueue_staff_email: {
        Args: { p_dedupe?: string; p_key: string; p_to: string; p_vars?: Json }
        Returns: undefined
      }
      estr_fill_tick: { Args: Record<PropertyKey, never>; Returns: undefined }
      event_as_json: { Args: { p_event_id: string }; Returns: Json }
      event_attendance_recipients: {
        Args: { p_event_id: string }
        Returns: {
          cancel_token: string
          checkin_token: string
          email: string
          first_name: string
        }[]
      }
      event_calendar_block: { Args: { p_event: string }; Returns: string }
      event_cancel_block: {
        Args: { p_event: string; p_kind: string; p_token: string }
        Returns: string
      }
      event_checkin_block: { Args: { p_token: string }; Returns: string }
      event_clock: { Args: { p_at: string; p_zone?: boolean }; Returns: string }
      event_description_block: { Args: { p_desc: string }; Returns: string }
      event_guest_person_suggestions: {
        Args: { p_event: string }
        Returns: Json
      }
      event_join_block: { Args: { p_place: string }; Returns: string }
      event_join_url: { Args: { p_event_id: string }; Returns: string }
      event_notice_enqueue: {
        Args: {
          p_cancel?: string
          p_checkin?: string
          p_ev: Json
          p_first: string
          p_kind: string
          p_position?: number
          p_to: string
        }
        Returns: undefined
      }
      event_person_name_key: { Args: { p_name: string }; Returns: string }
      event_places: {
        Args: { p_event_id: string }
        Returns: {
          capacity: number
          is_full: boolean
          taken: number
          waiting: number
        }[]
      }
      event_reminder_day: {
        Args: { p_date: string; p_start_at: string }
        Returns: string
      }
      event_reminder_html: { Args: { p: string }; Returns: string }
      event_reminder_recipients: {
        Args: { p_event_id: string }
        Returns: {
          email: string
          first_name: string
        }[]
      }
      event_thank_you_recipients: {
        Args: { p_event_id: string }
        Returns: {
          email: string
          first_name: string
        }[]
      }
      event_when_text: {
        Args: { p_end: string; p_start: string }
        Returns: string
      }
      event_zone: { Args: { p_at: string }; Returns: string }
      exam_break_on: { Args: { _d: string }; Returns: string }
      fee_email_vars: { Args: { p_fee_id: string }; Returns: Json }
      fee_exempt_role: { Args: { p_role: string }; Returns: boolean }
      fee_member_status: { Args: { p_status: string }; Returns: boolean }
      fee_paid_moment: { Args: { p_fee: string }; Returns: boolean }
      fee_payment_block: { Args: { p_period_id: string }; Returns: string }
      fee_working_day_after: {
        Args: { p_days?: number; p_start: string }
        Returns: string
      }
      fund_track_record: { Args: { p_fund: string }; Returns: Json }
      guest_person_candidates: { Args: { p_name: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      intake_division_label: {
        Args: { _division: Database["public"]["Enums"]["org_division"] }
        Returns: string
      }
      interview_division_reading: {
        Args: { _division: Database["public"]["Enums"]["org_division"] }
        Returns: string
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_alumni_only: { Args: { uid: string }; Returns: boolean }
      is_board_member: { Args: { _user_id: string }; Returns: boolean }
      is_candidate: { Args: { _user_id: string }; Returns: boolean }
      is_full_access: { Args: { _user_id: string }; Returns: boolean }
      is_register_member: { Args: { uid: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      italian_easter: { Args: { y: number }; Returns: string }
      italian_holiday_on: { Args: { d: string }; Returns: string }
      kn_page_count_tick: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      kn_points: { Args: { v: string }; Returns: number }
      kn_put: {
        Args: {
          p_as_of: string
          p_ok: boolean
          p_period: string
          p_slug: string
          p_value: number
          p_vars: Json
        }
        Returns: undefined
      }
      link_member_account: { Args: { p_user_id: string }; Returns: Json }
      log_activity: {
        Args: {
          p_action: string
          p_details?: Json
          p_entity_id?: string
          p_entity_name?: string
          p_entity_type: string
          p_section?: string
          p_subsection?: string
        }
        Returns: undefined
      }
      macro_monitor_tick: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      match_member: {
        Args: { p_email: string; p_name: string; p_user_id: string }
        Returns: {
          ambiguous: boolean
          how: string
          member_id: string
        }[]
      }
      member_benefits: { Args: Record<PropertyKey, never>; Returns: Json }
      member_directory: { Args: Record<PropertyKey, never>; Returns: Json }
      member_directory_reader: { Args: { _user_id: string }; Returns: boolean }
      member_division_read: {
        Args: {
          _division: Database["public"]["Enums"]["org_division"]
          _user_id: string
        }
        Returns: boolean
      }
      member_email_addresses: {
        Args: { p_member_ids: string[] }
        Returns: {
          email: string
          member_id: string
        }[]
      }
      member_email_register: {
        Args: { p_member_ids: string[]; p_since: string }
        Returns: Json
      }
      member_rank: {
        Args: {
          _division: Database["public"]["Enums"]["org_division"]
          _role: Database["public"]["Enums"]["app_role"]
        }
        Returns: number
      }
      members_full_read: { Args: { _user_id: string }; Returns: boolean }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_application: { Args: Record<PropertyKey, never>; Returns: Json }
      my_circle: { Args: Record<PropertyKey, never>; Returns: Json }
      my_event_registrations: {
        Args: Record<PropertyKey, never>
        Returns: {
          event_id: string
          join_url: string
          status: string
        }[]
      }
      my_onboarding_context: { Args: Record<PropertyKey, never>; Returns: Json }
      my_person_id: { Args: Record<PropertyKey, never>; Returns: string }
      my_report_projects: { Args: Record<PropertyKey, never>; Returns: Json }
      my_role_access: { Args: Record<PropertyKey, never>; Returns: Json }
      my_roster_history: { Args: Record<PropertyKey, never>; Returns: Json }
      name_key_orders: { Args: { p_name: string }; Returns: string[] }
      network_input: { Args: Record<PropertyKey, never>; Returns: Json }
      network_read: { Args: Record<PropertyKey, never>; Returns: Json }
      network_set_excluded: {
        Args: {
          p_by: string
          p_name: string
          p_node: string
          p_note: string
          p_out: boolean
        }
        Returns: undefined
      }
      network_store: { Args: { p: Json }; Returns: string }
      normalise_city: { Args: { value: string }; Returns: string }
      normalize_email_part: { Args: { _s: string }; Returns: string }
      people_join: {
        Args: {
          p_first?: string
          p_keep: string
          p_merge: string
          p_reason: string
          p_surname?: string
        }
        Returns: boolean
      }
      people_match_proposals: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      people_merge_duplicates: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      people_network_tick: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      people_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      people_overview_for: { Args: { p_uid: string }; Returns: Json }
      person_by_email: { Args: { p_email: string }; Returns: string }
      person_create: {
        Args: { p_first: string; p_surname: string }
        Returns: string
      }
      person_for_alumni: { Args: { p_alumni: string }; Returns: string }
      person_for_member: { Args: { p_member: string }; Returns: string }
      person_for_register_row: {
        Args: { p_first: string; p_member: string; p_surname: string }
        Returns: string
      }
      person_match: {
        Args: { p_first: string; p_surname: string; p_type: string }
        Returns: string
      }
      person_name_key:
        | { Args: { p_first: string; p_surname: string }; Returns: string }
        | { Args: { p_name: string }; Returns: string }
      person_new_code: { Args: Record<PropertyKey, never>; Returns: string }
      person_record: { Args: { p_id: string; p_kind: string }; Returns: Json }
      person_record_for: {
        Args: { p_id: string; p_kind: string; p_uid: string }
        Returns: Json
      }
      person_set_expelled: {
        Args: { p_by: string; p_person: string; p_semester: string }
        Returns: Json
      }
      person_tokens: { Args: { p: string }; Returns: string[] }
      plans_alumni_calls: { Args: { uid: string }; Returns: boolean }
      pricing_rate_check: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      process_call_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_event_registration_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_fee_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_interview_30m_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_offer_deadlines: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      process_profile_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_report_emails: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_security_digest: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_semester_story_emails: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      profile_missing_block: {
        Args: { p_linkedin: boolean; p_phone: boolean; p_photo: boolean }
        Returns: string
      }
      profile_photo_help_block: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      promote_event_waitlist: { Args: { p_event_id: string }; Returns: number }
      public_alumni_city_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      public_alumni_classes: {
        Args: Record<PropertyKey, never>
        Returns: {
          alumni_count: number
          graduation_year: number
        }[]
      }
      public_alumni_directory: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      public_alumni_filter_count: {
        Args: { p_city?: string; p_company?: string; p_job_area?: string }
        Returns: number
      }
      public_alumni_match_count: {
        Args: { p_career_area?: string; p_city?: string; p_company?: string }
        Returns: number
      }
      public_event_share_codes: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          short_code: string
        }[]
      }
      public_form_share_links: {
        Args: Record<PropertyKey, never>
        Returns: {
          audience: string
          id: string
          short_code: string
          title: string
        }[]
      }
      public_fund_track_records: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      public_key_numbers: { Args: Record<PropertyKey, never>; Returns: Json }
      public_partnerships: { Args: Record<PropertyKey, never>; Returns: Json }
      public_past_boards: { Args: Record<PropertyKey, never>; Returns: Json }
      public_people_index: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          kind: string
          tokens: string[]
        }[]
      }
      public_people_json: { Args: Record<PropertyKey, never>; Returns: Json }
      public_reports: { Args: { p_slug?: string }; Returns: Json }
      public_testimonial_companies: {
        Args: Record<PropertyKey, never>
        Returns: {
          company: string
          testimonial_id: string
        }[]
      }
      public_track_record: { Args: Record<PropertyKey, never>; Returns: Json }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      reads_internal_events: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      reads_unpublished_reports: { Args: { uid: string }; Returns: boolean }
      refresh_key_numbers: { Args: Record<PropertyKey, never>; Returns: number }
      register_people: {
        Args: Record<PropertyKey, never>
        Returns: {
          person_id: string
          semester_key: string
        }[]
      }
      release_held_emails: { Args: Record<PropertyKey, never>; Returns: number }
      report_authorships: {
        Args: Record<PropertyKey, never>
        Returns: {
          author_ord: number
          author_role: string
          person_id: string
          report_id: string
        }[]
      }
      request_rate_check: {
        Args: {
          p_bucket: string
          p_key: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      resolve_report_authors: {
        Args: { p_authors: Json; p_people: Json }
        Returns: Json
      }
      reveal_member_benefit: {
        Args: { p_partner_id: string }
        Returns: boolean
      }
      role_access_apply: {
        Args: { p_changes: Json; p_undo_of?: number }
        Returns: Json
      }
      role_access_can_edit: { Args: { uid: string }; Returns: boolean }
      role_access_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      role_access_undo: { Args: { p_id: number }; Returns: Json }
      role_to_team_position: {
        Args: {
          _division: Database["public"]["Enums"]["org_division"]
          _role: Database["public"]["Enums"]["app_role"]
        }
        Returns: Database["public"]["Enums"]["team_position"]
      }
      rome_stamp12: { Args: { p_at: string }; Returns: string }
      roster_access: { Args: { p_uid: string }; Returns: Json }
      roster_access_pair: {
        Args: {
          p_division: Database["public"]["Enums"]["org_division"]
          p_role: Database["public"]["Enums"]["app_role"]
        }
        Returns: Record<string, unknown>
      }
      roster_canonical_role: { Args: { p_label: string }; Returns: string }
      roster_close_semester: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      roster_division_key: {
        Args: {
          p_division: Database["public"]["Enums"]["org_division"]
          p_role: Database["public"]["Enums"]["app_role"]
        }
        Returns: string
      }
      roster_division_visible: {
        Args: { p_division: string; p_divisions: string[] }
        Returns: boolean
      }
      roster_live: {
        Args: Record<PropertyKey, never>
        Returns: {
          division_key: string
          first_name: string
          member_id: string
          person_id: string
          role_label: string
          status: string
          surname: string
          team: string
        }[]
      }
      roster_office_rank: { Args: { p_label: string }; Returns: number }
      roster_person: { Args: { p_person: string }; Returns: Json }
      roster_person_for: {
        Args: { p_person: string; p_uid: string }
        Returns: Json
      }
      roster_role_label: {
        Args: {
          p_division: Database["public"]["Enums"]["org_division"]
          p_role: Database["public"]["Enums"]["app_role"]
        }
        Returns: string
      }
      roster_semester: { Args: { p_key: string }; Returns: Json }
      roster_semester_for: {
        Args: { p_key: string; p_uid: string }
        Returns: Json
      }
      roster_semesters: { Args: Record<PropertyKey, never>; Returns: Json }
      roster_semesters_for: { Args: { p_uid: string }; Returns: Json }
      roster_team_key: {
        Args: { p_division: string; p_team: string }
        Returns: string
      }
      scheduled_job_headers: { Args: { p_job: string }; Returns: Json }
      security_html: { Args: { p: string }; Returns: string }
      security_notice_add: {
        Args: {
          p_actor: string
          p_actor_name: string
          p_kind: string
          p_summary: string
        }
        Returns: undefined
      }
      sees_event_places: { Args: { uid: string }; Returns: boolean }
      semester_key: { Args: { p_day: string }; Returns: string }
      semester_key_of_label: { Args: { p_label: string }; Returns: string }
      semester_label: { Args: { p_key: string }; Returns: string }
      semester_ordinal: { Args: { p_key: string }; Returns: number }
      semester_review: { Args: { p_semester: string }; Returns: Json }
      semester_story_opens: { Args: { p_semester: string }; Returns: string }
      send_event_notice: {
        Args: {
          p_email: string
          p_event_id: string
          p_kind: string
          p_name?: string
        }
        Returns: undefined
      }
      send_event_notice_tests: {
        Args: { p_event_id?: string; p_to: string }
        Returns: number
      }
      send_event_registration_reminder: {
        Args: { p_event_id: string; p_stage: string; p_test_to?: string }
        Returns: number
      }
      send_profile_reminder_test: { Args: { p_to: string }; Returns: number }
      short_code_new: { Args: Record<PropertyKey, never>; Returns: string }
      short_link_target: {
        Args: { p_code: string; p_kind: string }
        Returns: string
      }
      step_up_ok: {
        Args: { p_session?: string; uid: string }
        Returns: boolean
      }
      step_up_required: { Args: { uid: string }; Returns: boolean }
      system_health: { Args: Record<PropertyKey, never>; Returns: Json }
      time_machine: { Args: Record<PropertyKey, never>; Returns: Json }
      time_machine_for: { Args: { p_uid: string }; Returns: Json }
      url_query_value: { Args: { p: string }; Returns: string }
      user_divisions: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["org_division"][]
      }
      verify_admin_credentials: {
        Args: { _password: string; _username: string }
        Returns: {
          admin_id: string
          admin_username: string
          is_valid: boolean
        }[]
      }
      workspace_member_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ws_canonical_role: { Args: { p_role: string }; Returns: string }
      ws_level_rank: { Args: { p_level: string }; Returns: number }
      ws_page_label: { Args: { p_resource: string }; Returns: string }
      ws_page_rule: { Args: { p_resource: string }; Returns: string }
      ws_resource_file_open: {
        Args: { p_path: string; uid: string }
        Returns: boolean
      }
      ws_resource_page: { Args: { p_category: string }; Returns: string }
      ws_role_aliases: { Args: { p_role: string }; Returns: string[] }
      ws_role_changed: {
        Args: { p_resources: string[]; p_role: string }
        Returns: boolean
      }
      ws_role_hidden: {
        Args: { p_resource: string; p_role: string }
        Returns: boolean
      }
      ws_role_label: { Args: { p_role: string }; Returns: string }
      ws_role_level: {
        Args: { p_resource: string; p_role: string }
        Returns: string
      }
      ws_view_roles: { Args: { p_resource: string }; Returns: string[] }
      ws_view_roles_default: { Args: { p_resource: string }; Returns: string[] }
      ws_views: { Args: { p_resource: string; uid: string }; Returns: boolean }
    }
    Enums: {
      app_role:
        | "admin"
        | "president"
        | "vice_president"
        | "head_of_asset_management"
        | "head_of_equity"
        | "head_of_investment"
        | "head_of_macro"
        | "head_of_portfolio"
        | "head_of_quant"
        | "head_of_operations"
        | "head_of_media"
        | "member"
        | "portfolio_manager"
        | "head_of_division"
        | "team_leader"
        | "analyst"
        | "media_analyst"
        | "advisor"
        | "silent_advisor"
        | "candidate"
        | "alumni"
        | "pending"
        | "senior_analyst"
        | "operations_analyst"
      org_division:
        | "equity"
        | "investment"
        | "macro"
        | "portfolio"
        | "quant"
        | "media"
        | "operations"
        | "board"
        | "none"
      reading_type:
        | "academic_papers"
        | "technical_textbooks"
        | "free_time_readings"
      team_division:
        | "equity"
        | "investment"
        | "macro"
        | "portfolio"
        | "quant"
        | "operations"
      team_fund: "long-short" | "multi-asset" | "dps" | "pir"
      team_position:
        | "President"
        | "Vice President"
        | "Head of Asset Management"
        | "Head of Equity Research"
        | "Head of Investment Research"
        | "Head of Macro Research"
        | "Head of Portfolio Management"
        | "Head of Quantitative Research"
        | "Portfolio Manager"
        | "Team Leader"
        | "Senior Analyst"
        | "Analyst"
        | "Head of Operations"
        | "Head of Media"
        | "Operations"
        | "Media"
        | "Co-Head of Equity Research"
        | "Co-Head of Investment Research"
        | "Co-Head of Macro Research"
        | "Co-Head of Portfolio Management"
        | "Co-Head of Quantitative Research"
        | "Co-Head of Operations"
        | "Co-Head of Media"
        | "Advisor"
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
      app_role: [
        "admin",
        "president",
        "vice_president",
        "head_of_asset_management",
        "head_of_equity",
        "head_of_investment",
        "head_of_macro",
        "head_of_portfolio",
        "head_of_quant",
        "head_of_operations",
        "head_of_media",
        "member",
        "portfolio_manager",
        "head_of_division",
        "team_leader",
        "analyst",
        "media_analyst",
        "advisor",
        "silent_advisor",
        "candidate",
        "alumni",
        "pending",
        "senior_analyst",
        "operations_analyst",
      ],
      org_division: [
        "equity",
        "investment",
        "macro",
        "portfolio",
        "quant",
        "media",
        "operations",
        "board",
        "none",
      ],
      reading_type: [
        "academic_papers",
        "technical_textbooks",
        "free_time_readings",
      ],
      team_division: [
        "equity",
        "investment",
        "macro",
        "portfolio",
        "quant",
        "operations",
      ],
      team_fund: ["long-short", "multi-asset", "dps", "pir"],
      team_position: [
        "President",
        "Vice President",
        "Head of Asset Management",
        "Head of Equity Research",
        "Head of Investment Research",
        "Head of Macro Research",
        "Head of Portfolio Management",
        "Head of Quantitative Research",
        "Portfolio Manager",
        "Team Leader",
        "Senior Analyst",
        "Analyst",
        "Head of Operations",
        "Head of Media",
        "Operations",
        "Media",
        "Co-Head of Equity Research",
        "Co-Head of Investment Research",
        "Co-Head of Macro Research",
        "Co-Head of Portfolio Management",
        "Co-Head of Quantitative Research",
        "Co-Head of Operations",
        "Co-Head of Media",
        "Advisor",
      ],
    },
  },
} as const
