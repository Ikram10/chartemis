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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_rules: {
        Row: {
          account_id: string
          daily_loss_amount: number | null
          daily_loss_basis: string | null
          daily_loss_pct: number | null
          daily_reset_time: string | null
          daily_reset_tz: string | null
          max_loss_amount: number | null
          max_loss_kind: string | null
          max_loss_pct: number | null
          max_loss_trailing_base: string | null
          min_trading_days: number | null
          monthly_target_amount: number | null
          monthly_target_pct: number | null
          payout_dates: string | null
          profit_target_amount: number | null
          profit_target_pct: number | null
          source: string | null
          user_id: string
          weekly_target_amount: number | null
          weekly_target_pct: number | null
        }
        Insert: {
          account_id: string
          daily_loss_amount?: number | null
          daily_loss_basis?: string | null
          daily_loss_pct?: number | null
          daily_reset_time?: string | null
          daily_reset_tz?: string | null
          max_loss_amount?: number | null
          max_loss_kind?: string | null
          max_loss_pct?: number | null
          max_loss_trailing_base?: string | null
          min_trading_days?: number | null
          monthly_target_amount?: number | null
          monthly_target_pct?: number | null
          payout_dates?: string | null
          profit_target_amount?: number | null
          profit_target_pct?: number | null
          source?: string | null
          user_id?: string
          weekly_target_amount?: number | null
          weekly_target_pct?: number | null
        }
        Update: {
          account_id?: string
          daily_loss_amount?: number | null
          daily_loss_basis?: string | null
          daily_loss_pct?: number | null
          daily_reset_time?: string | null
          daily_reset_tz?: string | null
          max_loss_amount?: number | null
          max_loss_kind?: string | null
          max_loss_pct?: number | null
          max_loss_trailing_base?: string | null
          min_trading_days?: number | null
          monthly_target_amount?: number | null
          monthly_target_pct?: number | null
          payout_dates?: string | null
          profit_target_amount?: number | null
          profit_target_pct?: number | null
          source?: string | null
          user_id?: string
          weekly_target_amount?: number | null
          weekly_target_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "account_rules_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      account_types: {
        Row: {
          created_at: string
          id: string
          is_backtest: boolean
          name: string
          sort: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_backtest?: boolean
          name: string
          sort?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_backtest?: boolean
          name?: string
          sort?: number
          user_id?: string
        }
        Relationships: []
      }
      accounts: {
        Row: {
          account_type_id: string
          base_balance: number
          breakeven_r: number
          created_at: string
          currency: string
          enforce_news_lockout: boolean
          firm: string
          id: string
          initial_balance: number
          name: string
          stage: string
          start_date: string
          status: string
          user_id: string
        }
        Insert: {
          account_type_id: string
          base_balance: number
          breakeven_r?: number
          created_at?: string
          currency: string
          enforce_news_lockout?: boolean
          firm?: string
          id?: string
          initial_balance: number
          name: string
          stage?: string
          start_date: string
          status?: string
          user_id?: string
        }
        Update: {
          account_type_id?: string
          base_balance?: number
          breakeven_r?: number
          created_at?: string
          currency?: string
          enforce_news_lockout?: boolean
          firm?: string
          id?: string
          initial_balance?: number
          name?: string
          stage?: string
          start_date?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_account_type_id_user_id_fkey"
            columns: ["account_type_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_types"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      allowlist: {
        Row: {
          created_at: string
          email: string
        }
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      auto_fail_rules: {
        Row: {
          id: string
          key: string
          label: string
          mistake_tag: string
          sort: number
          user_id: string
          version_id: string
        }
        Insert: {
          id?: string
          key: string
          label: string
          mistake_tag: string
          sort?: number
          user_id?: string
          version_id: string
        }
        Update: {
          id?: string
          key?: string
          label?: string
          mistake_tag?: string
          sort?: number
          user_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auto_fail_rules_version_id_user_id_fkey"
            columns: ["version_id", "user_id"]
            isOneToOne: false
            referencedRelation: "strategy_versions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      prop_transactions: {
        Row: {
          account_id: string
          amount: number
          created_at: string
          id: string
          kind: string
          note: string
          occurred_on: string
          user_id: string
        }
        Insert: {
          account_id: string
          amount: number
          created_at?: string
          id?: string
          kind: string
          note?: string
          occurred_on: string
          user_id?: string
        }
        Update: {
          account_id?: string
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          note?: string
          occurred_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prop_transactions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      rubric_criteria: {
        Row: {
          criterion: string
          star: number
          user_id: string
          version_id: string
        }
        Insert: {
          criterion?: string
          star: number
          user_id?: string
          version_id: string
        }
        Update: {
          criterion?: string
          star?: number
          user_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rubric_criteria_version_id_user_id_fkey"
            columns: ["version_id", "user_id"]
            isOneToOne: false
            referencedRelation: "strategy_versions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      rule_groups: {
        Row: {
          id: string
          sort: number
          title: string
          user_id: string
          version_id: string
        }
        Insert: {
          id?: string
          sort?: number
          title: string
          user_id?: string
          version_id: string
        }
        Update: {
          id?: string
          sort?: number
          title?: string
          user_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rule_groups_version_id_user_id_fkey"
            columns: ["version_id", "user_id"]
            isOneToOne: false
            referencedRelation: "strategy_versions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      rules: {
        Row: {
          group_id: string
          id: string
          outcome_scope: string
          sort: number
          title: string
          user_id: string
          version_id: string
        }
        Insert: {
          group_id: string
          id?: string
          outcome_scope?: string
          sort?: number
          title: string
          user_id?: string
          version_id: string
        }
        Update: {
          group_id?: string
          id?: string
          outcome_scope?: string
          sort?: number
          title?: string
          user_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rules_group_id_version_id_user_id_fkey"
            columns: ["group_id", "version_id", "user_id"]
            isOneToOne: false
            referencedRelation: "rule_groups"
            referencedColumns: ["id", "version_id", "user_id"]
          },
        ]
      }
      strategies: {
        Row: {
          colour: string | null
          created_at: string
          id: string
          model: string
          name: string
          sort: number
          user_id: string
        }
        Insert: {
          colour?: string | null
          created_at?: string
          id?: string
          model: string
          name: string
          sort?: number
          user_id?: string
        }
        Update: {
          colour?: string | null
          created_at?: string
          id?: string
          model?: string
          name?: string
          sort?: number
          user_id?: string
        }
        Relationships: []
      }
      strategy_versions: {
        Row: {
          based_on_id: string | null
          change_note: string
          created_at: string
          id: string
          number: number | null
          published_at: string | null
          source: string
          status: string
          strategy_id: string
          user_id: string
        }
        Insert: {
          based_on_id?: string | null
          change_note?: string
          created_at?: string
          id?: string
          number?: number | null
          published_at?: string | null
          source?: string
          status?: string
          strategy_id: string
          user_id?: string
        }
        Update: {
          based_on_id?: string | null
          change_note?: string
          created_at?: string
          id?: string
          number?: number | null
          published_at?: string | null
          source?: string
          status?: string
          strategy_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "strategy_versions_based_on_id_user_id_fkey"
            columns: ["based_on_id", "user_id"]
            isOneToOne: false
            referencedRelation: "strategy_versions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "strategy_versions_strategy_id_user_id_fkey"
            columns: ["strategy_id", "user_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tag_categories: {
        Row: {
          description: string | null
          id: string
          key: string
          label: string
          models: string[] | null
          sort: number
          src: string
          taxonomy_version_id: string
          user_id: string
        }
        Insert: {
          description?: string | null
          id?: string
          key: string
          label: string
          models?: string[] | null
          sort?: number
          src?: string
          taxonomy_version_id: string
          user_id?: string
        }
        Update: {
          description?: string | null
          id?: string
          key?: string
          label?: string
          models?: string[] | null
          sort?: number
          src?: string
          taxonomy_version_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tag_categories_taxonomy_version_id_user_id_fkey"
            columns: ["taxonomy_version_id", "user_id"]
            isOneToOne: false
            referencedRelation: "taxonomy_versions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tags: {
        Row: {
          aliases: string[]
          category_id: string
          description: string | null
          id: string
          lineage_id: string
          models: string[] | null
          pick_group: string | null
          pick_required: boolean | null
          setup_model: string | null
          sort: number
          taxonomy_version_id: string
          user_id: string
          value: string
        }
        Insert: {
          aliases?: string[]
          category_id: string
          description?: string | null
          id?: string
          lineage_id?: string
          models?: string[] | null
          pick_group?: string | null
          pick_required?: boolean | null
          setup_model?: string | null
          sort?: number
          taxonomy_version_id: string
          user_id?: string
          value: string
        }
        Update: {
          aliases?: string[]
          category_id?: string
          description?: string | null
          id?: string
          lineage_id?: string
          models?: string[] | null
          pick_group?: string | null
          pick_required?: boolean | null
          setup_model?: string | null
          sort?: number
          taxonomy_version_id?: string
          user_id?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_category_id_taxonomy_version_id_user_id_fkey"
            columns: ["category_id", "taxonomy_version_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tag_categories"
            referencedColumns: ["id", "taxonomy_version_id", "user_id"]
          },
        ]
      }
      taxonomy_versions: {
        Row: {
          based_on_id: string | null
          change_note: string
          created_at: string
          id: string
          number: number | null
          published_at: string | null
          source: string
          status: string
          user_id: string
        }
        Insert: {
          based_on_id?: string | null
          change_note?: string
          created_at?: string
          id?: string
          number?: number | null
          published_at?: string | null
          source?: string
          status?: string
          user_id?: string
        }
        Update: {
          based_on_id?: string | null
          change_note?: string
          created_at?: string
          id?: string
          number?: number | null
          published_at?: string | null
          source?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "taxonomy_versions_based_on_id_user_id_fkey"
            columns: ["based_on_id", "user_id"]
            isOneToOne: false
            referencedRelation: "taxonomy_versions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      auto_fail_mistake_tag: { Args: { p_key: string }; Returns: string }
      copy_taxonomy_rows: {
        Args: { p_from: string; p_to: string; p_user: string }
        Returns: undefined
      }
      discard_draft: { Args: { p_version: string }; Returns: undefined }
      discard_taxonomy_draft: {
        Args: { p_version: string }
        Returns: undefined
      }
      has_plain_setup: {
        Args: { p_scope: string; p_user: string; p_version: string }
        Returns: boolean
      }
      hook_before_user_created: { Args: { event: Json }; Returns: Json }
      jsonb_is_text_array: {
        Args: { p: Json; p_allow_null: boolean }
        Returns: boolean
      }
      jsonb_object_within: {
        Args: { p: Json; p_keys: string[] }
        Returns: boolean
      }
      jsonb_text_array: { Args: { p: Json }; Returns: string[] }
      normalise_email: { Args: { email: string }; Returns: string }
      publish_draft: {
        Args: { p_note: string; p_version: string }
        Returns: Json
      }
      publish_taxonomy_draft: {
        Args: { p_note: string; p_version: string }
        Returns: Json
      }
      same_scope: { Args: { a: string[]; b: string[] }; Returns: boolean }
      save_account: {
        Args: { p_account: Json; p_id?: string; p_rules: Json }
        Returns: string
      }
      save_breakevens: { Args: { p_rows: Json }; Returns: undefined }
      save_draft: {
        Args: { p_content: Json; p_version: string }
        Returns: undefined
      }
      save_taxonomy_draft: {
        Args: { p_content: Json; p_version: string }
        Returns: undefined
      }
      seed_account_types: { Args: never; Returns: undefined }
      seed_strategies: { Args: { p_payload: Json }; Returns: undefined }
      start_draft: { Args: { p_strategy: string }; Returns: string }
      start_taxonomy_draft: { Args: never; Returns: string }
      strategy_version_problem: {
        Args: { p_user: string; p_version: string }
        Returns: string
      }
      taxonomy_category_json: {
        Args: { p_key: string; p_user: string; p_version: string }
        Returns: Json
      }
      taxonomy_version_problem: {
        Args: { p_user: string; p_version: string }
        Returns: string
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
    Enums: {},
  },
} as const
