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
      cleanup_batch: { Args: never; Returns: string[] }
      dashboard: { Args: { week_start: string }; Returns: Json }
      finish_cleanup: { Args: { total: number }; Returns: undefined }
      is_disabled: { Args: never; Returns: boolean }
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
      mutate: {
        Args: { actor_id: string; op: string; payload: Json }
        Returns: Json
      }
      my_audiences: { Args: never; Returns: string[] }
      provision_admin: { Args: { subject_id: string }; Returns: undefined }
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
      set_completion: {
        Args: { completed: boolean; item: string }
        Returns: boolean
      }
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

