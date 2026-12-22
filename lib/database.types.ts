// Generated from the Supabase schema. Do not edit by hand: run `npm run db:types`.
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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      activity: {
        Row: {
          actor: string | null
          at: string
          client_id: string | null
          id: string
          kind: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          at?: string
          client_id?: string | null
          id?: string
          kind: string
          payload?: NonNullable<Json>
        }
        Update: {
          actor?: string | null
          at?: string
          client_id?: string | null
          id?: string
          kind?: string
          payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "activity_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      alerts: {
        Row: {
          cleared_at: string | null
          client_id: string | null
          created_at: string
          dedupe_key: string
          entity_ref: string | null
          id: string
          link: string | null
          message: string
          resolved_at: string | null
          resolved_by: string | null
          rule: string
          severity: Database["public"]["Enums"]["alert_severity"]
          snoozed_until: string | null
        }
        ComputedFields: never
        Insert: {
          cleared_at?: string | null
          client_id?: string | null
          created_at?: string
          dedupe_key: string
          entity_ref?: string | null
          id?: string
          link?: string | null
          message: string
          resolved_at?: string | null
          resolved_by?: string | null
          rule: string
          severity: Database["public"]["Enums"]["alert_severity"]
          snoozed_until?: string | null
        }
        Update: {
          cleared_at?: string | null
          client_id?: string | null
          created_at?: string
          dedupe_key?: string
          entity_ref?: string | null
          id?: string
          link?: string | null
          message?: string
          resolved_at?: string | null
          resolved_by?: string | null
          rule?: string
          severity?: Database["public"]["Enums"]["alert_severity"]
          snoozed_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alerts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      allowed_emails: {
        Row: {
          created_at: string
          email: string
          role: Database["public"]["Enums"]["user_role"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          created_at?: string
          email?: string
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: []
      }
      app_errors: {
        Row: {
          count: number
          detail: string | null
          digest: string | null
          fingerprint: string
          first_seen_at: string
          id: string
          last_seen_at: string
          message: string
          path: string | null
          resolved_at: string | null
          resolved_by: string | null
          source: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          count?: number
          detail?: string | null
          digest?: string | null
          fingerprint: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          message: string
          path?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          source: string
          user_id?: string | null
        }
        Update: {
          count?: number
          detail?: string | null
          digest?: string | null
          fingerprint?: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          message?: string
          path?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          source?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_errors_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_errors_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          digest_enabled: boolean
          digest_time: string
          hero_mode: string
          id: boolean
          report_day: number
          spline_scene_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          digest_enabled?: boolean
          digest_time?: string
          hero_mode?: string
          id?: boolean
          report_day?: number
          spline_scene_url?: string | null
          updated_at?: string
        }
        Update: {
          digest_enabled?: boolean
          digest_time?: string
          hero_mode?: string
          id?: boolean
          report_day?: number
          spline_scene_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      approval_log: {
        Row: {
          action_type: string
          approved: Json | null
          approved_at: string
          approved_by: string
          client_id: string | null
          diff: string | null
          id: string
          parent_id: string | null
          proposed: Json | null
          proposed_by: Database["public"]["Enums"]["proposer"]
          result: string | null
          result_ref: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          approved?: Json | null
          approved_at?: string
          approved_by: string
          client_id?: string | null
          diff?: string | null
          id?: string
          parent_id?: string | null
          proposed?: Json | null
          proposed_by?: Database["public"]["Enums"]["proposer"]
          result?: string | null
          result_ref?: string | null
        }
        Update: {
          action_type?: string
          approved?: Json | null
          approved_at?: string
          approved_by?: string
          client_id?: string | null
          diff?: string | null
          id?: string
          parent_id?: string | null
          proposed?: Json | null
          proposed_by?: Database["public"]["Enums"]["proposer"]
          result?: string | null
          result_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "approval_log_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approval_log_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "approval_log"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          client_id: string
          id: string
          is_real_and_approved: boolean
          kind: Database["public"]["Enums"]["asset_kind"]
          meta: NonNullable<Json>
          path: string
          tags: string[]
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          id?: string
          is_real_and_approved?: boolean
          kind: Database["public"]["Enums"]["asset_kind"]
          meta?: NonNullable<Json>
          path: string
          tags?: string[]
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          client_id?: string
          id?: string
          is_real_and_approved?: boolean
          kind?: Database["public"]["Enums"]["asset_kind"]
          meta?: NonNullable<Json>
          path?: string
          tags?: string[]
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_items: {
        Row: {
          assignee: string | null
          done: boolean
          done_at: string | null
          done_by: string | null
          evidence_document_id: string | null
          evidence_url: string | null
          id: string
          key: string
          label: string
          recurring: boolean
          requires_evidence: boolean
          site_id: string
          sort: number
          stage_no: number
          template_version: number
        }
        ComputedFields: never
        Insert: {
          assignee?: string | null
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          evidence_document_id?: string | null
          evidence_url?: string | null
          id?: string
          key: string
          label: string
          recurring?: boolean
          requires_evidence?: boolean
          site_id: string
          sort?: number
          stage_no: number
          template_version: number
        }
        Update: {
          assignee?: string | null
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          evidence_document_id?: string | null
          evidence_url?: string | null
          id?: string
          key?: string
          label?: string
          recurring?: boolean
          requires_evidence?: boolean
          site_id?: string
          sort?: number
          stage_no?: number
          template_version?: number
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_assignee_fkey"
            columns: ["assignee"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_evidence_document_id_fkey"
            columns: ["evidence_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "site_progress"
            referencedColumns: ["site_id"]
          },
          {
            foreignKeyName: "checklist_items_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_templates: {
        Row: {
          active: boolean
          created_at: string
          id: string
          items: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          items: NonNullable<Json>
          version: number
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          version?: number
        }
        Relationships: []
      }
      clients: {
        Row: {
          business_name: string
          created_at: string
          created_by: string | null
          deposit_status: Database["public"]["Enums"]["deposit_status"]
          email: string | null
          fiscal_name: string | null
          how_we_met: string | null
          id: string
          lost_reason: string | null
          mandate_status: Database["public"]["Enums"]["mandate_status"]
          next_action: string | null
          next_action_due: string | null
          nif: string | null
          package_id: string | null
          parked_until: string | null
          phone: string | null
          referral_source: string | null
          registered_address: string | null
          relationship_holder: string | null
          slug: string
          stage: Database["public"]["Enums"]["pipeline_stage"]
          stage_changed_at: string
          stripe_customer_id: string | null
          town: string | null
          track: Database["public"]["Enums"]["sales_track"]
          updated_at: string
          value_per_customer_note: string | null
          vertical: string
          website: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          business_name: string
          created_at?: string
          created_by?: string | null
          deposit_status?: Database["public"]["Enums"]["deposit_status"]
          email?: string | null
          fiscal_name?: string | null
          how_we_met?: string | null
          id?: string
          lost_reason?: string | null
          mandate_status?: Database["public"]["Enums"]["mandate_status"]
          next_action?: string | null
          next_action_due?: string | null
          nif?: string | null
          package_id?: string | null
          parked_until?: string | null
          phone?: string | null
          referral_source?: string | null
          registered_address?: string | null
          relationship_holder?: string | null
          slug: string
          stage?: Database["public"]["Enums"]["pipeline_stage"]
          stage_changed_at?: string
          stripe_customer_id?: string | null
          town?: string | null
          track?: Database["public"]["Enums"]["sales_track"]
          updated_at?: string
          value_per_customer_note?: string | null
          vertical?: string
          website?: string | null
          whatsapp?: string | null
        }
        Update: {
          business_name?: string
          created_at?: string
          created_by?: string | null
          deposit_status?: Database["public"]["Enums"]["deposit_status"]
          email?: string | null
          fiscal_name?: string | null
          how_we_met?: string | null
          id?: string
          lost_reason?: string | null
          mandate_status?: Database["public"]["Enums"]["mandate_status"]
          next_action?: string | null
          next_action_due?: string | null
          nif?: string | null
          package_id?: string | null
          parked_until?: string | null
          phone?: string | null
          referral_source?: string | null
          registered_address?: string | null
          relationship_holder?: string | null
          slug?: string
          stage?: Database["public"]["Enums"]["pipeline_stage"]
          stage_changed_at?: string
          stripe_customer_id?: string | null
          town?: string | null
          track?: Database["public"]["Enums"]["sales_track"]
          updated_at?: string
          value_per_customer_note?: string | null
          vertical?: string
          website?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_relationship_holder_fkey"
            columns: ["relationship_holder"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          client_id: string
          created_at: string
          email: string | null
          id: string
          is_primary: boolean
          language: string
          name: string
          phone: string | null
          preferred_channel: Database["public"]["Enums"]["channel_kind"] | null
          role: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          email?: string | null
          id?: string
          is_primary?: boolean
          language?: string
          name: string
          phone?: string | null
          preferred_channel?: Database["public"]["Enums"]["channel_kind"] | null
          role?: string | null
          whatsapp?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          email?: string | null
          id?: string
          is_primary?: boolean
          language?: string
          name?: string
          phone?: string | null
          preferred_channel?: Database["public"]["Enums"]["channel_kind"] | null
          role?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category: string
          client_id: string
          id: string
          mime_type: string | null
          path: string
          size_bytes: number | null
          title: string
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          client_id: string
          id?: string
          mime_type?: string | null
          path: string
          size_bytes?: number | null
          title: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          client_id?: string
          id?: string
          mime_type?: string | null
          path?: string
          size_bytes?: number | null
          title?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      edit_requests: {
        Row: {
          channel: Database["public"]["Enums"]["channel_kind"]
          client_id: string
          created_by: string | null
          done_at: string | null
          due_at: string
          id: string
          notes: string | null
          received_at: string
          request: string
          site_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel: Database["public"]["Enums"]["channel_kind"]
          client_id: string
          created_by?: string | null
          done_at?: string | null
          due_at?: string
          id?: string
          notes?: string | null
          received_at?: string
          request: string
          site_id?: string | null
        }
        Update: {
          channel?: Database["public"]["Enums"]["channel_kind"]
          client_id?: string
          created_by?: string | null
          done_at?: string | null
          due_at?: string
          id?: string
          notes?: string | null
          received_at?: string
          request?: string
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "edit_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edit_requests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edit_requests_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "site_progress"
            referencedColumns: ["site_id"]
          },
          {
            foreignKeyName: "edit_requests_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      goals_daily: {
        Row: {
          date: string
          done: boolean
          id: string
          sort: number
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          date: string
          done?: boolean
          id?: string
          sort?: number
          text: string
          user_id: string
        }
        Update: {
          date?: string
          done?: boolean
          id?: string
          sort?: number
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_daily_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals_weekly: {
        Row: {
          actual: number
          id: string
          metric: string
          target: number
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          actual?: number
          id?: string
          metric: string
          target?: number
          user_id: string
          week_start: string
        }
        Update: {
          actual?: number
          id?: string
          metric?: string
          target?: number
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_weekly_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      health_metrics: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      intake_responses: {
        Row: {
          client_id: string
          completed_pct: number
          created_at: string
          data: NonNullable<Json>
          expires_at: string
          id: string
          submitted_at: string | null
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          completed_pct?: number
          created_at?: string
          data?: NonNullable<Json>
          expires_at: string
          id?: string
          submitted_at?: string | null
          token: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          completed_pct?: number
          created_at?: string
          data?: NonNullable<Json>
          expires_at?: string
          id?: string
          submitted_at?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "intake_responses_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          config: NonNullable<Json>
          kind: string
          last_error: string | null
          last_sync_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          kind: string
          last_error?: string | null
          last_sync_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          kind?: string
          last_error?: string | null
          last_sync_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      job_runs: {
        Row: {
          detail: NonNullable<Json>
          finished_at: string | null
          id: string
          job: string
          ok: boolean | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          detail?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          job: string
          ok?: boolean | null
          started_at?: string
        }
        Update: {
          detail?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          job?: string
          ok?: boolean | null
          started_at?: string
        }
        Relationships: []
      }
      monthly_reports: {
        Row: {
          client_id: string
          created_at: string
          data: NonNullable<Json>
          due_on: string | null
          form_enquiries: number | null
          id: string
          month: string
          owner_reported_enquiries: number | null
          sent_at: string | null
          shared_at: string | null
          suggestion: string | null
          token: string
          updated_at: string
          work_done: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          data?: NonNullable<Json>
          due_on?: string | null
          form_enquiries?: number | null
          id?: string
          month: string
          owner_reported_enquiries?: number | null
          sent_at?: string | null
          shared_at?: string | null
          suggestion?: string | null
          token?: string
          updated_at?: string
          work_done?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          data?: NonNullable<Json>
          due_on?: string | null
          form_enquiries?: number | null
          id?: string
          month?: string
          owner_reported_enquiries?: number | null
          sent_at?: string | null
          shared_at?: string | null
          suggestion?: string | null
          token?: string
          updated_at?: string
          work_done?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "monthly_reports_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      packages: {
        Row: {
          active: boolean
          build_cents: number
          id: string
          includes_retainer: boolean
          key: string
          min_term_months: number
          monthly_cents: number
          name: string
          notes: string | null
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          build_cents: number
          id?: string
          includes_retainer?: boolean
          key: string
          min_term_months?: number
          monthly_cents: number
          name: string
          notes?: string | null
          sort?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          build_cents?: number
          id?: string
          includes_retainer?: boolean
          key?: string
          min_term_months?: number
          monthly_cents?: number
          name?: string
          notes?: string | null
          sort?: number
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_cents: number
          client_id: string | null
          created_at: string
          factura_number: string | null
          id: string
          iva_cents: number
          kind: Database["public"]["Enums"]["payment_kind"]
          notes: string | null
          paid_at: string
          proposal_id: string | null
          recorded_by: string | null
          refund_of: string | null
          source: Database["public"]["Enums"]["payment_source"]
          stripe_object_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          client_id?: string | null
          created_at?: string
          factura_number?: string | null
          id?: string
          iva_cents?: number
          kind: Database["public"]["Enums"]["payment_kind"]
          notes?: string | null
          paid_at: string
          proposal_id?: string | null
          recorded_by?: string | null
          refund_of?: string | null
          source: Database["public"]["Enums"]["payment_source"]
          stripe_object_id?: string | null
        }
        Update: {
          amount_cents?: number
          client_id?: string | null
          created_at?: string
          factura_number?: string | null
          id?: string
          iva_cents?: number
          kind?: Database["public"]["Enums"]["payment_kind"]
          notes?: string | null
          paid_at?: string
          proposal_id?: string | null
          recorded_by?: string | null
          refund_of?: string | null
          source?: Database["public"]["Enums"]["payment_source"]
          stripe_object_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_refund_of_fkey"
            columns: ["refund_of"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      plan: {
        Row: {
          id: boolean
          phases: NonNullable<Json>
          start_date: string | null
          targets: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          phases?: NonNullable<Json>
          start_date?: string | null
          targets?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          id?: boolean
          phases?: NonNullable<Json>
          start_date?: string | null
          targets?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      plan_gate_values: {
        Row: {
          gate_key: string
          updated_at: string
          updated_by: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          gate_key: string
          updated_at?: string
          updated_by?: string | null
          value: number
        }
        Update: {
          gate_key?: string
          updated_at?: string
          updated_by?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "plan_gate_values_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          digest_enabled: boolean
          digest_sent_on: string | null
          email: string
          full_name: string | null
          goals_seeded_on: string | null
          id: string
          removed_at: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          digest_enabled?: boolean
          digest_sent_on?: string | null
          email: string
          full_name?: string | null
          goals_seeded_on?: string | null
          id: string
          removed_at?: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          digest_enabled?: boolean
          digest_sent_on?: string | null
          email?: string
          full_name?: string | null
          goals_seeded_on?: string | null
          id?: string
          removed_at?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      proposals: {
        Row: {
          accepted_at: string | null
          accepted_name: string | null
          build_cents: number
          checkout: NonNullable<Json>
          client_id: string
          created_at: string
          created_by: string | null
          declined_at: string | null
          expires_at: string | null
          id: string
          line_items: NonNullable<Json>
          min_term_months: number
          monthly_cents: number
          package_id: string | null
          package_name: string | null
          public_origin: string | null
          retainer_starts_on: string | null
          scope: NonNullable<Json>
          sent_at: string | null
          status: Database["public"]["Enums"]["proposal_status"]
          token: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_name?: string | null
          build_cents?: number
          checkout?: NonNullable<Json>
          client_id: string
          created_at?: string
          created_by?: string | null
          declined_at?: string | null
          expires_at?: string | null
          id?: string
          line_items?: NonNullable<Json>
          min_term_months?: number
          monthly_cents?: number
          package_id?: string | null
          package_name?: string | null
          public_origin?: string | null
          retainer_starts_on?: string | null
          scope?: NonNullable<Json>
          sent_at?: string | null
          status?: Database["public"]["Enums"]["proposal_status"]
          token: string
          viewed_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          accepted_name?: string | null
          build_cents?: number
          checkout?: NonNullable<Json>
          client_id?: string
          created_at?: string
          created_by?: string | null
          declined_at?: string | null
          expires_at?: string | null
          id?: string
          line_items?: NonNullable<Json>
          min_term_months?: number
          monthly_cents?: number
          package_id?: string | null
          package_name?: string | null
          public_origin?: string | null
          retainer_starts_on?: string | null
          scope?: NonNullable<Json>
          sent_at?: string | null
          status?: Database["public"]["Enums"]["proposal_status"]
          token?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      quarterly_reviews: {
        Row: {
          client_id: string
          domain_checked: boolean
          done_at: string | null
          done_by: string | null
          due_on: string
          id: string
          notes: string | null
          referrals_asked: boolean
          tier_checked: boolean
        }
        ComputedFields: never
        Insert: {
          client_id: string
          domain_checked?: boolean
          done_at?: string | null
          done_by?: string | null
          due_on: string
          id?: string
          notes?: string | null
          referrals_asked?: boolean
          tier_checked?: boolean
        }
        Update: {
          client_id?: string
          domain_checked?: boolean
          done_at?: string | null
          done_by?: string | null
          due_on?: string
          id?: string
          notes?: string | null
          referrals_asked?: boolean
          tier_checked?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "quarterly_reviews_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quarterly_reviews_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rank_history: {
        Row: {
          at: string
          id: string
          mrr_cents: number
          position: number
          previous: number
        }
        ComputedFields: never
        Insert: {
          at?: string
          id?: string
          mrr_cents: number
          position: number
          previous: number
        }
        Update: {
          at?: string
          id?: string
          mrr_cents?: number
          position?: number
          previous?: number
        }
        Relationships: []
      }
      ranks: {
        Row: {
          level: number | null
          mrr_cents: number
          name: string
          position: number
          tier: number
        }
        ComputedFields: never
        Insert: {
          level?: number | null
          mrr_cents: number
          name: string
          position: number
          tier: number
        }
        Update: {
          level?: number | null
          mrr_cents?: number
          name?: string
          position?: number
          tier?: number
        }
        Relationships: []
      }
      reserve_transfers: {
        Row: {
          amount_cents: number
          by: string | null
          id: string
          moved_at: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          by?: string | null
          id?: string
          moved_at?: string
          note?: string | null
        }
        Update: {
          amount_cents?: number
          by?: string | null
          id?: string
          moved_at?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reserve_transfers_by_fkey"
            columns: ["by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sites: {
        Row: {
          analytics_excludes_eu: boolean | null
          analytics_site_tag: string | null
          analytics_top_pages: Json | null
          brief_generated_at: string | null
          brief_md: string | null
          client_id: string
          created_at: string
          deploys: NonNullable<Json>
          design_decision: string | null
          design_notes: string | null
          domain: string | null
          domain_auto_renew: boolean | null
          domain_expires_at: string | null
          id: string
          kind: Database["public"]["Enums"]["site_kind"]
          label: string | null
          last_deploy_at: string | null
          last_deploy_commit: string | null
          last_deploy_status: string | null
          monitor_errors: NonNullable<Json>
          pagespeed_at: string | null
          pagespeed_mobile: number | null
          preview_url: string | null
          prod_url: string | null
          production_branch: string | null
          provider: string
          provider_project_id: string | null
          repo_url: string | null
          ssl_expires_at: string | null
          ssl_status: string | null
          status: string
          updated_at: string
          uptime_checked_at: string | null
          uptime_detail: string | null
          uptime_monitor_id: string | null
          uptime_pct_30d: number | null
          uptime_status: string | null
          visits_30d: number | null
          zone_id: string | null
          design_url: string | null
          phase: string
          preview_path: string | null
          tags: string[]
          template_id: string | null
          worked_at: string
        }
        ComputedFields: never
        Insert: {
          analytics_excludes_eu?: boolean | null
          analytics_site_tag?: string | null
          analytics_top_pages?: Json | null
          brief_generated_at?: string | null
          brief_md?: string | null
          client_id: string
          created_at?: string
          deploys?: NonNullable<Json>
          design_decision?: string | null
          design_notes?: string | null
          domain?: string | null
          domain_auto_renew?: boolean | null
          domain_expires_at?: string | null
          id?: string
          kind: Database["public"]["Enums"]["site_kind"]
          label?: string | null
          last_deploy_at?: string | null
          last_deploy_commit?: string | null
          last_deploy_status?: string | null
          monitor_errors?: NonNullable<Json>
          pagespeed_at?: string | null
          pagespeed_mobile?: number | null
          preview_url?: string | null
          prod_url?: string | null
          production_branch?: string | null
          provider?: string
          provider_project_id?: string | null
          repo_url?: string | null
          ssl_expires_at?: string | null
          ssl_status?: string | null
          status?: string
          updated_at?: string
          uptime_checked_at?: string | null
          uptime_detail?: string | null
          uptime_monitor_id?: string | null
          uptime_pct_30d?: number | null
          uptime_status?: string | null
          visits_30d?: number | null
          zone_id?: string | null
          design_url?: string | null
          phase?: string | null
          preview_path?: string | null
          tags?: string[]
          template_id?: string | null
          worked_at?: string
        }
        Update: {
          analytics_excludes_eu?: boolean | null
          analytics_site_tag?: string | null
          analytics_top_pages?: Json | null
          brief_generated_at?: string | null
          brief_md?: string | null
          client_id?: string
          created_at?: string
          deploys?: NonNullable<Json>
          design_decision?: string | null
          design_notes?: string | null
          domain?: string | null
          domain_auto_renew?: boolean | null
          domain_expires_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["site_kind"]
          label?: string | null
          last_deploy_at?: string | null
          last_deploy_commit?: string | null
          last_deploy_status?: string | null
          monitor_errors?: NonNullable<Json>
          pagespeed_at?: string | null
          pagespeed_mobile?: number | null
          preview_url?: string | null
          prod_url?: string | null
          production_branch?: string | null
          provider?: string
          provider_project_id?: string | null
          repo_url?: string | null
          ssl_expires_at?: string | null
          ssl_status?: string | null
          status?: string
          updated_at?: string
          uptime_checked_at?: string | null
          uptime_detail?: string | null
          uptime_monitor_id?: string | null
          uptime_pct_30d?: number | null
          uptime_status?: string | null
          visits_30d?: number | null
          zone_id?: string | null
          design_url?: string | null
          phase?: string | null
          preview_path?: string | null
          tags?: string[]
          template_id?: string | null
          worked_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sites_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sites_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_events: {
        Row: {
          attempts: number
          error: string | null
          id: string
          outcome: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          received_at: string
          type: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          error?: string | null
          id: string
          outcome?: string | null
          payload: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          type: string
        }
        Update: {
          attempts?: number
          error?: string | null
          id?: string
          outcome?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          type?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          canceled_at: string | null
          client_id: string | null
          created_at: string
          id: string
          min_term_end: string | null
          monthly_cents: number
          proposal_id: string | null
          started_at: string | null
          status: string
          stripe_payment_method_id: string | null
          stripe_subscription_id: string | null
          stripe_updated_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          canceled_at?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          min_term_end?: string | null
          monthly_cents: number
          proposal_id?: string | null
          started_at?: string | null
          status: string
          stripe_payment_method_id?: string | null
          stripe_subscription_id?: string | null
          stripe_updated_at?: string | null
          updated_at?: string
        }
        Update: {
          canceled_at?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          min_term_end?: string | null
          monthly_cents?: number
          proposal_id?: string | null
          started_at?: string | null
          status?: string
          stripe_payment_method_id?: string | null
          stripe_subscription_id?: string | null
          stripe_updated_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      templates: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string | null
          pages: string[]
          preview_path: string | null
          source: string
          styles: string[]
          updated_at: string
          url: string | null
          verticals: string[]
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string | null
          pages?: string[]
          preview_path?: string | null
          source?: string
          styles?: string[]
          updated_at?: string
          url?: string | null
          verticals?: string[]
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          pages?: string[]
          preview_path?: string | null
          source?: string
          styles?: string[]
          updated_at?: string
          url?: string | null
          verticals?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      touches: {
        Row: {
          at: string
          by: string | null
          channel: Database["public"]["Enums"]["channel_kind"]
          client_id: string
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string
          by?: string | null
          channel: Database["public"]["Enums"]["channel_kind"]
          client_id: string
          id?: string
          note?: string | null
        }
        Update: {
          at?: string
          by?: string | null
          channel?: Database["public"]["Enums"]["channel_kind"]
          client_id?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "touches_by_fkey"
            columns: ["by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "touches_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_reviews: {
        Row: {
          change: string
          id: string
          updated_at: string
          user_id: string
          week_start: string
          worked: string
        }
        ComputedFields: never
        Insert: {
          change?: string
          id?: string
          updated_at?: string
          user_id: string
          week_start: string
          worked?: string
        }
        Update: {
          change?: string
          id?: string
          updated_at?: string
          user_id?: string
          week_start?: string
          worked?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      site_progress: {
        Row: {
          client_id: string | null
          done: number | null
          pct: number | null
          site_id: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "sites_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      alert_resolve: { Args: { p_id: string }; Returns: boolean }
      alert_snooze: {
        Args: { p_id: string; p_until: string }
        Returns: boolean
      }
      delete_client: { Args: { p_client: string }; Returns: string }
      digest_claim: { Args: Record<PropertyKey, never>; Returns: Json }
      digest_content: { Args: Record<PropertyKey, never>; Returns: Json }
      digest_release: { Args: { p_user: string }; Returns: undefined }
      goal_add: { Args: { p_delta: number; p_metric: string }; Returns: number }
      goals_open: { Args: Record<PropertyKey, never>; Returns: undefined }
      goals_set_targets: {
        Args: { p_daily: Json; p_weekly: Json }
        Returns: undefined
      }
      health_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      intake_get: { Args: { p_token: string }; Returns: Json }
      intake_register_upload: {
        Args: { p_kind: string; p_meta?: Json; p_path: string; p_token: string }
        Returns: string
      }
      intake_remove_upload: {
        Args: { p_asset_id: string; p_token: string }
        Returns: boolean
      }
      intake_save: {
        Args: {
          p_completed_pct: number
          p_data: Json
          p_submit?: boolean
          p_token: string
        }
        Returns: boolean
      }
      invite_member: {
        Args: {
          p_email: string
          p_role: Database["public"]["Enums"]["user_role"]
        }
        Returns: string
      }
      log_app_error: {
        Args: {
          p_detail?: string
          p_digest?: string
          p_message: string
          p_path: string
          p_source: string
        }
        Returns: undefined
      }
      monitor_job_error: {
        Args: { p_error: string; p_job: string; p_site: string }
        Returns: undefined
      }
      monitor_record_deploys: {
        Args: { p_preview: Json; p_production: Json; p_site: string }
        Returns: undefined
      }
      monitor_record_health: {
        Args: { p_key: string; p_value: Json }
        Returns: undefined
      }
      monitor_record_uptime: {
        Args: {
          p_detail: string
          p_site: string
          p_up: boolean
          p_uptime_pct?: number
        }
        Returns: undefined
      }
      plan_gates: {
        Args: Record<PropertyKey, never>
        Returns: {
          gate_key: string
          met: boolean
          phase: number
          value: number
        }[]
      }
      proposal_accept: {
        Args: { p_name: string; p_token: string }
        Returns: boolean
      }
      proposal_decline: { Args: { p_token: string }; Returns: boolean }
      proposal_get: { Args: { p_token: string }; Returns: Json }
      proposal_mark_viewed: { Args: { p_token: string }; Returns: undefined }
      remove_member: { Args: { p_user: string }; Returns: undefined }
      report_get: { Args: { p_token: string }; Returns: Json }
      set_member_role: {
        Args: {
          p_role: Database["public"]["Enums"]["user_role"]
          p_user: string
        }
        Returns: undefined
      }
      stripe_process_event: { Args: { p_event_id: string }; Returns: string }
      stripe_store_event: { Args: { p_event: Json }; Returns: boolean }
    }
    Enums: {
      alert_severity: "info" | "warn" | "critical"
      asset_kind: "logo" | "photo" | "font" | "other"
      channel_kind: "phone" | "whatsapp" | "email" | "in_person" | "other"
      deposit_status: "none" | "requested" | "paid"
      mandate_status: "missing" | "pending" | "active" | "failed" | "revoked"
      payment_kind: "deposit" | "balance" | "retainer" | "other"
      payment_source: "stripe" | "manual"
      pipeline_stage:
        | "lead"
        | "demo_built"
        | "contacted"
        | "sitdown_booked"
        | "proposal_sent"
        | "won"
        | "building"
        | "live"
        | "parked"
        | "lost"
      proposal_status:
        | "draft"
        | "sent"
        | "viewed"
        | "accepted"
        | "declined"
        | "expired"
      proposer: "user" | "ai"
      sales_track: "A" | "B"
      site_kind: "demo" | "production"
      user_role: "owner" | "partner"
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
      alert_severity: ["info", "warn", "critical"],
      asset_kind: ["logo", "photo", "font", "other"],
      channel_kind: ["phone", "whatsapp", "email", "in_person", "other"],
      deposit_status: ["none", "requested", "paid"],
      mandate_status: ["missing", "pending", "active", "failed", "revoked"],
      payment_kind: ["deposit", "balance", "retainer", "other"],
      payment_source: ["stripe", "manual"],
      pipeline_stage: [
        "lead",
        "demo_built",
        "contacted",
        "sitdown_booked",
        "proposal_sent",
        "won",
        "building",
        "live",
        "parked",
        "lost",
      ],
      proposal_status: [
        "draft",
        "sent",
        "viewed",
        "accepted",
        "declined",
        "expired",
      ],
      proposer: ["user", "ai"],
      sales_track: ["A", "B"],
      site_kind: ["demo", "production"],
      user_role: ["owner", "partner"],
    },
  },
} as const
