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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      hook_before_user_created: { Args: { event: Json }; Returns: Json }
      normalise_email: { Args: { email: string }; Returns: string }
      save_account: {
        Args: { p_account: Json; p_id?: string; p_rules: Json }
        Returns: string
      }
      save_breakevens: { Args: { p_rows: Json }; Returns: undefined }
      seed_account_types: { Args: never; Returns: undefined }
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
