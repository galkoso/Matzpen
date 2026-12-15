export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          audience: string
          author: string
          author_name: string
          body: string
          id: string
          important: boolean
          published_at: string
          title: string
          visible: boolean
        }
        Insert: {
          audience: string
          author: string
          author_name: string
          body: string
          id?: string
          important: boolean
          published_at?: string
          title: string
          visible: boolean
        }
        Update: {
          audience?: string
          author?: string
          author_name?: string
          body?: string
          id?: string
          important?: boolean
          published_at?: string
          title?: string
          visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "announcements_author_fkey"
            columns: ["author"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          experience_id: string | null
          item_id: string | null
          name: string
          path: string
        }
        Insert: {
          experience_id?: string | null
          item_id?: string | null
          name: string
          path: string
        }
        Update: {
          experience_id?: string | null
          item_id?: string | null
          name?: string
          path?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachments_experience_id_fkey"
            columns: ["experience_id"]
            isOneToOne: false
            referencedRelation: "experiences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      attempts: {
        Row: {
          actor: string
          since: string
          tries: number
        }
        Insert: {
          actor: string
          since: string
          tries: number
        }
        Update: {
          actor?: string
          since?: string
          tries?: number
        }
        Relationships: []
      }
      audit: {
        Row: {
          action: string
          actor: string | null
          at: string | null
          id: number
          target: string | null
        }
        Insert: {
          action: string
          actor?: string | null
          at?: string | null
          id?: never
          target?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          at?: string | null
          id?: never
          target?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      battalions: {
        Row: {
          course_id: number
          id: number
          name: string
        }
        Insert: {
          course_id: number
          id: number
          name: string
        }
        Update: {
          course_id?: number
          id?: number
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "battalions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          battalion_id: number
          color: string
          id: number
          name: string
        }
        Insert: {
          battalion_id?: number
          color: string
          id?: number
          name: string
        }
        Update: {
          battalion_id?: number
          color?: string
          id?: number
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "companies_battalion_id_fkey"
            columns: ["battalion_id"]
            isOneToOne: false
            referencedRelation: "battalions"
            referencedColumns: ["id"]
          },
        ]
      }
      completions: {
        Row: {
          done_at: string | null
          item_id: string
          user_id: string
        }
        Insert: {
          done_at?: string | null
          item_id: string
          user_id: string
        }
        Update: {
          done_at?: string | null
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "completions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          ends: string | null
          id: number
          starts: string | null
        }
        Insert: {
          ends?: string | null
          id: number
          starts?: string | null
        }
        Update: {
          ends?: string | null
          id?: number
          starts?: string | null
        }
        Relationships: []
      }
      deadlines: {
        Row: {
          due: string
          item_id: string
          team_id: number
        }
        Insert: {
          due: string
          item_id: string
          team_id: number
        }
        Update: {
          due?: string
          item_id?: string
          team_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "deadlines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadlines_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          all_day: boolean
          company_id: number | null
          ends: string
          id: string
          location: string | null
          occurrence: string | null
          remote_id: string | null
          source: string | null
          starts: string
          team_id: number | null
          title: string
        }
        Insert: {
          all_day?: boolean
          company_id?: number | null
          ends: string
          id?: string
          location?: string | null
          occurrence?: string | null
          remote_id?: string | null
          source?: string | null
          starts: string
          team_id?: number | null
          title: string
        }
        Update: {
          all_day?: boolean
          company_id?: number | null
          ends?: string
          id?: string
          location?: string | null
          occurrence?: string | null
          remote_id?: string | null
          source?: string | null
          starts?: string
          team_id?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      experiences: {
        Row: {
          id: string
          instructions: string
          notes: string
          objectives: string
          title: string
        }
        Insert: {
          id?: string
          instructions: string
          notes: string
          objectives: string
          title: string
        }
        Update: {
          id?: string
          instructions?: string
          notes?: string
          objectives?: string
          title?: string
        }
        Relationships: []
      }
      history: {
        Row: {
          actor: string
          changed_at: string | null
          due: string
          id: number
          item_id: string
          previous: string | null
          team_id: number
        }
        Insert: {
          actor: string
          changed_at?: string | null
          due: string
          id?: never
          item_id: string
          previous?: string | null
          team_id: number
        }
        Update: {
          actor?: string
          changed_at?: string | null
          due?: string
          id?: never
          item_id?: string
          previous?: string | null
          team_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "history_actor_fkey"
            columns: ["actor"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "history_item_id_team_id_fkey"
            columns: ["item_id", "team_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["item_id", "team_id"]
          },
        ]
      }
      invitations: {
        Row: {
          cipher: string | null
          created_at: string | null
          digest: string
          id: string
          redeemed_at: string | null
          redeemed_by: string | null
          revoked_at: string | null
          team_id: number
        }
        Insert: {
          cipher?: string | null
          created_at?: string | null
          digest: string
          id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          revoked_at?: string | null
          team_id: number
        }
        Update: {
          cipher?: string | null
          created_at?: string | null
          digest?: string
          id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          revoked_at?: string | null
          team_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "invitations_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_packages: {
        Row: {
          description: string
          id: string
          published: boolean
          title: string
          updated_at: string
          week: number
        }
        Insert: {
          description?: string
          id?: string
          published?: boolean
          title: string
          updated_at?: string
          week: number
        }
        Update: {
          description?: string
          id?: string
          published?: boolean
          title?: string
          updated_at?: string
          week?: number
        }
        Relationships: []
      }
      learning_resource_reads: {
        Row: {
          read_at: string
          resource_id: string
          user_id: string
        }
        Insert: {
          read_at?: string
          resource_id: string
          user_id: string
        }
        Update: {
          read_at?: string
          resource_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_resource_reads_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "learning_resources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_resource_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_resources: {
        Row: {
          description: string
          file_name: string | null
          id: string
          kind: string
          package_id: string | null
          path: string | null
          published: boolean
          size: number | null
          title: string
          updated_at: string
          url: string | null
          week: number
        }
        Insert: {
          description?: string
          file_name?: string | null
          id?: string
          kind: string
          package_id?: string | null
          path?: string | null
          published?: boolean
          size?: number | null
          title: string
          updated_at?: string
          url?: string | null
          week: number
        }
        Update: {
          description?: string
          file_name?: string | null
          id?: string
          kind?: string
          package_id?: string | null
          path?: string | null
          published?: boolean
          size?: number | null
          title?: string
          updated_at?: string
          url?: string | null
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_resources_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "knowledge_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      media_categories: {
        Row: {
          id: number
          name: string
        }
        Insert: {
          id?: never
          name: string
        }
        Update: {
          id?: never
          name?: string
        }
        Relationships: []
      }
      media_files: {
        Row: {
          candidate: boolean
          category_id: number | null
          company_id: number
          created_at: string
          fingerprint: string
          id: string
          mime: string
          name: string
          preview: boolean
          provider: string
          remote_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          size: number
          status: string
          stored_at: string | null
          taken_on: string
          team_id: number
          thumb: boolean
          upload: string
          uploader: string
          uploader_name: string
          week: number
        }
        Insert: {
          candidate?: boolean
          category_id?: number | null
          company_id: number
          created_at?: string
          fingerprint: string
          id?: string
          mime: string
          name: string
          preview?: boolean
          provider: string
          remote_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          size: number
          status?: string
          stored_at?: string | null
          taken_on: string
          team_id: number
          thumb?: boolean
          upload?: string
          uploader: string
          uploader_name: string
          week: number
        }
        Update: {
          candidate?: boolean
          category_id?: number | null
          company_id?: number
          created_at?: string
          fingerprint?: string
          id?: string
          mime?: string
          name?: string
          preview?: boolean
          provider?: string
          remote_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          size?: number
          status?: string
          stored_at?: string | null
          taken_on?: string
          team_id?: number
          thumb?: boolean
          upload?: string
          uploader?: string
          uploader_name?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "media_files_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "media_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_files_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_files_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_files_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_files_uploader_fkey"
            columns: ["uploader"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          adjustments: Json
          body: string
          kind: string
          on_date: string
          owner_id: string
          revision: number
          updated_at: string
        }
        Insert: {
          adjustments?: Json
          body: string
          kind: string
          on_date: string
          owner_id: string
          revision?: number
          updated_at?: string
        }
        Update: {
          adjustments?: Json
          body?: string
          kind?: string
          on_date?: string
          owner_id?: string
          revision?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      positions: {
        Row: {
          id: number
          name: string
        }
        Insert: {
          id?: never
          name: string
        }
        Update: {
          id?: never
          name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          first_name: string
          id: string
          last_name: string
          team_id: number
        }
        Insert: {
          active?: boolean
          first_name: string
          id: string
          last_name: string
          team_id: number
        }
        Update: {
          active?: boolean
          first_name?: string
          id?: string
          last_name?: string
          team_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "profiles_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      publishers: {
        Row: {
          audience: string
          user_id: string
        }
        Insert: {
          audience: string
          user_id: string
        }
        Update: {
          audience?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "publishers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_deliveries: {
        Row: {
          fire_at: string
          reminder_id: string
          sent_at: string
        }
        Insert: {
          fire_at: string
          reminder_id: string
          sent_at?: string
        }
        Update: {
          fire_at?: string
          reminder_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_deliveries_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "reminders"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          event_id: string | null
          fixed_at: string | null
          id: string
          item_id: string | null
          kind: string
          minutes_before: number | null
          owner_id: string
          remote_id: string | null
          source: string | null
        }
        Insert: {
          event_id?: string | null
          fixed_at?: string | null
          id?: string
          item_id?: string | null
          kind: string
          minutes_before?: number | null
          owner_id: string
          remote_id?: string | null
          source?: string | null
        }
        Update: {
          event_id?: string | null
          fixed_at?: string | null
          id?: string
          item_id?: string | null
          kind?: string
          minutes_before?: number | null
          owner_id?: string
          remote_id?: string | null
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reminders_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          company_id: number
          id: number
          name: string
        }
        Insert: {
          company_id: number
          id?: number
          name: string
        }
        Update: {
          company_id?: number
          id?: number
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_positions: {
        Row: {
          position_id: number
          scope: string
          user_id: string
        }
        Insert: {
          position_id: number
          scope: string
          user_id: string
        }
        Update: {
          position_id?: number
          scope?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_positions_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_positions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          role: string
          user_id: string
        }
        Insert: {
          role: string
          user_id: string
        }
        Update: {
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      work_items: {
        Row: {
          description: string
          id: string
          instructions: string
          kind: string
          title: string
          url: string | null
        }
        Insert: {
          description: string
          id?: string
          instructions: string
          kind: string
          title: string
          url?: string | null
        }
        Update: {
          description?: string
          id?: string
          instructions?: string
          kind?: string
          title?: string
          url?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allow_publisher: {
        Args: { destination: string; enabled: boolean; person: string }
        Returns: boolean
      }
      calendar_job: {
        Args: {
          actor_id: string
          args?: Json
          operation: string
          resource: string
        }
        Returns: Json
      }
      calendar_list: { Args: never; Returns: Json }
      calendar_summary: { Args: never; Returns: Json }
      claim_reminders: { Args: never; Returns: Json }
      cleanup_batch: { Args: never; Returns: string[] }
      dashboard: { Args: { week_start: string }; Returns: Json }
      delete_learning: { Args: { item: string }; Returns: string }
      delete_subscription: { Args: { target: string }; Returns: boolean }
      drive_maintenance: { Args: { args?: Json; op: string }; Returns: Json }
      drop_subscription: { Args: { target: string }; Returns: undefined }
      finish_cleanup: { Args: { total: number }; Returns: undefined }
      is_disabled: { Args: never; Returns: boolean }
      learning_snapshot: { Args: never; Returns: Json }
      manage_notices: {
        Args: never
        Returns: {
          audience: string
          author: string
          author_name: string
          body: string
          id: string
          important: boolean
          published_at: string
          title: string
          visible: boolean
        }[]
        SetofOptions: {
          from: "*"
          to: "announcements"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      mark_read: { Args: { done: boolean; resource: string }; Returns: boolean }
      media_derived: {
        Args: {
          actor_id: string
          has_preview: boolean
          has_thumb: boolean
          item: string
        }
        Returns: boolean
      }
      media_job: {
        Args: { actor_id: string; args?: Json; op: string }
        Returns: Json
      }
      media_page: { Args: { f?: Json; view: string }; Returns: Json }
      mutate: {
        Args: { actor_id: string; op: string; payload: Json }
        Returns: Json
      }
      my_audiences: { Args: never; Returns: string[] }
      provision_admin: { Args: { subject_id: string }; Returns: undefined }
      provision_jobs: {
        Args: {
          app_url: string
          cron_secret: string
          functions_url: string
          service_token: string
        }
        Returns: string[]
      }
      publish_notice: {
        Args: {
          content: string
          destination: string
          heading: string
          notice: string
          priority: boolean
          shown: boolean
        }
        Returns: string
      }
      reminder_list: {
        Args: never
        Returns: {
          fire_at: string
          id: string
          kind: string
          minutes_before: number
          target: string
          target_at: string
          title: string
        }[]
      }
      save_note: {
        Args: {
          changes: Json
          content: string
          day_key: string
          expected: number
          note_kind: string
        }
        Returns: number
      }
      save_package: {
        Args: {
          heading: string
          package: string
          shown: boolean
          summary: string
          week_no: number
        }
        Returns: string
      }
      save_reminder: {
        Args: {
          category: string
          instant: string
          lead_minutes: number
          reminder: string
          target: string
        }
        Returns: string
      }
      save_resource: {
        Args: {
          file_path: string
          heading: string
          link: string
          original: string
          package: string
          resource: string
          resource_kind: string
          shown: boolean
          summary: string
          week_no: number
        }
        Returns: string
      }
      save_subscription: {
        Args: { key: string; secret: string; target: string }
        Returns: boolean
      }
      set_completion: {
        Args: { completed: boolean; item: string }
        Returns: boolean
      }
      upload_orphans: { Args: never; Returns: Json }
      whoami: { Args: never; Returns: string }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

