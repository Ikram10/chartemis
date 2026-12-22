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
      account_blueprints: {
        Row: {
          breakeven_r: number
          category: string
          created_at: string
          currency: string
          firm: string
          from_account_id: string | null
          id: string
          name: string
          rules: NonNullable<Json>
          size: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          breakeven_r?: number
          category: string
          created_at?: string
          currency: string
          firm?: string
          from_account_id?: string | null
          id?: string
          name: string
          rules?: NonNullable<Json>
          size: number
          user_id?: string
        }
        Update: {
          breakeven_r?: number
          category?: string
          created_at?: string
          currency?: string
          firm?: string
          from_account_id?: string | null
          id?: string
          name?: string
          rules?: NonNullable<Json>
          size?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_blueprints_from_account_id_user_id_fkey"
            columns: ["from_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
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
        ComputedFields: never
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
          category: string
          created_at: string
          id: string
          is_backtest: boolean
          name: string
          sort: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          id?: string
          is_backtest?: boolean
          name: string
          sort?: number
          user_id?: string
        }
        Update: {
          category?: string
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
          promoted_from_id: string | null
          stage: string
          start_date: string
          status: string
          user_id: string
        }
        ComputedFields: never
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
          promoted_from_id?: string | null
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
          promoted_from_id?: string | null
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
          {
            foreignKeyName: "accounts_promoted_from_fk"
            columns: ["promoted_from_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      allowlist: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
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
      attachment_uploads: {
        Row: {
          day: string | null
          expires_at: string
          id: string
          note_id: string | null
          path: string
          trade_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day?: string | null
          expires_at: string
          id: string
          note_id?: string | null
          path: string
          trade_id?: string | null
          user_id?: string
        }
        Update: {
          day?: string | null
          expires_at?: string
          id?: string
          note_id?: string | null
          path?: string
          trade_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachment_uploads_note_id_user_id_fkey"
            columns: ["note_id", "user_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "attachment_uploads_trade_id_user_id_fkey"
            columns: ["trade_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      attachments: {
        Row: {
          created_at: string
          day: string | null
          id: string
          mime: string
          note_id: string | null
          path: string
          size_bytes: number
          trade_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day?: string | null
          id: string
          mime: string
          note_id?: string | null
          path: string
          size_bytes: number
          trade_id?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          day?: string | null
          id?: string
          mime?: string
          note_id?: string | null
          path?: string
          size_bytes?: number
          trade_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachments_note_id_user_id_fkey"
            columns: ["note_id", "user_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "attachments_trade_id_user_id_fkey"
            columns: ["trade_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      backtest_bookmarks: {
        Row: {
          body: NonNullable<Json>
          rev: number
          session_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: NonNullable<Json>
          rev?: number
          session_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          body?: NonNullable<Json>
          rev?: number
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "backtest_bookmarks_session_id_user_id_fkey"
            columns: ["session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "backtest_sessions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      backtest_sessions: {
        Row: {
          account_id: string
          archived_at: string | null
          chart_zone: string | null
          commission_per_lot: number | null
          created_at: string
          fx_rates: NonNullable<Json>
          id: string
          model_id: string
          name: string
          range_from: string
          range_to: string
          rev: number
          risk_pct: number | null
          studied_on: string
          symbol: string | null
          target_trades: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          archived_at?: string | null
          chart_zone?: string | null
          commission_per_lot?: number | null
          created_at?: string
          fx_rates?: NonNullable<Json>
          id: string
          model_id: string
          name: string
          range_from: string
          range_to: string
          rev?: number
          risk_pct?: number | null
          studied_on: string
          symbol?: string | null
          target_trades?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          account_id?: string
          archived_at?: string | null
          chart_zone?: string | null
          commission_per_lot?: number | null
          created_at?: string
          fx_rates?: NonNullable<Json>
          id?: string
          model_id?: string
          name?: string
          range_from?: string
          range_to?: string
          rev?: number
          risk_pct?: number | null
          studied_on?: string
          symbol?: string | null
          target_trades?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "backtest_sessions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "backtest_sessions_model_id_user_id_fkey"
            columns: ["model_id", "user_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      daily_entries: {
        Row: {
          closed_at: string | null
          confidence: number | null
          created_at: string
          day: string
          mood: number | null
          note: string | null
          plan: string | null
          plan_first_saved_at: string | null
          plan_saved_at: string | null
          rev: number
          sleep: number | null
          tomorrow: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          confidence?: number | null
          created_at?: string
          day: string
          mood?: number | null
          note?: string | null
          plan?: string | null
          plan_first_saved_at?: string | null
          plan_saved_at?: string | null
          rev?: number
          sleep?: number | null
          tomorrow?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          closed_at?: string | null
          confidence?: number | null
          created_at?: string
          day?: string
          mood?: number | null
          note?: string | null
          plan?: string | null
          plan_first_saved_at?: string | null
          plan_saved_at?: string | null
          rev?: number
          sleep?: number | null
          tomorrow?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      economic_events: {
        Row: {
          at: string
          currency: string
          fetched_at: string
          id: number
          source: string
          source_id: string
          time_basis: string
          title: string
        }
        ComputedFields: never
        Insert: {
          at: string
          currency: string
          fetched_at?: string
          id?: never
          source: string
          source_id: string
          time_basis: string
          title: string
        }
        Update: {
          at?: string
          currency?: string
          fetched_at?: string
          id?: never
          source?: string
          source_id?: string
          time_basis?: string
          title?: string
        }
        Relationships: []
      }
      grading_drafts: {
        Row: {
          body: NonNullable<Json>
          rev: number
          trade_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: NonNullable<Json>
          rev?: number
          trade_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          body?: NonNullable<Json>
          rev?: number
          trade_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "grading_drafts_trade_id_user_id_fkey"
            columns: ["trade_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      imports: {
        Row: {
          account_id: string
          backtest_session_id: string | null
          blocked: number
          closes_added: number
          created_at: string
          file_name: string
          id: string
          restore: NonNullable<Json>
          seq: number
          skipped: number
          source: string
          trades_added: number
          undone_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          backtest_session_id?: string | null
          blocked?: number
          closes_added?: number
          created_at?: string
          file_name: string
          id?: string
          restore?: NonNullable<Json>
          seq?: never
          skipped?: number
          source: string
          trades_added?: number
          undone_at?: string | null
          user_id?: string
        }
        Update: {
          account_id?: string
          backtest_session_id?: string | null
          blocked?: number
          closes_added?: number
          created_at?: string
          file_name?: string
          id?: string
          restore?: NonNullable<Json>
          seq?: never
          skipped?: number
          source?: string
          trades_added?: number
          undone_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "imports_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "imports_backtest_session_fk"
            columns: ["backtest_session_id", "account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "backtest_sessions"
            referencedColumns: ["id", "account_id", "user_id"]
          },
        ]
      }
      instruments: {
        Row: {
          archived_at: string | null
          asset_class: string
          commission_per_unit: number | null
          created_at: string
          fee_per_trade: number | null
          id: string
          label: string
          min_size: number
          notional_pct: number | null
          pip_size: number
          pip_value_amount: number
          pip_value_currency: string
          pip_value_kind: string
          rev: number
          size_step: number
          sort: number
          step_name: string
          symbol: string
          unit: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          asset_class: string
          commission_per_unit?: number | null
          created_at?: string
          fee_per_trade?: number | null
          id?: string
          label: string
          min_size?: number
          notional_pct?: number | null
          pip_size: number
          pip_value_amount: number
          pip_value_currency?: string
          pip_value_kind: string
          rev?: number
          size_step?: number
          sort?: number
          step_name?: string
          symbol: string
          unit?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          asset_class?: string
          commission_per_unit?: number | null
          created_at?: string
          fee_per_trade?: number | null
          id?: string
          label?: string
          min_size?: number
          notional_pct?: number | null
          pip_size?: number
          pip_value_amount?: number
          pip_value_currency?: string
          pip_value_kind?: string
          rev?: number
          size_step?: number
          sort?: number
          step_name?: string
          symbol?: string
          unit?: string
          user_id?: string
        }
        Relationships: []
      }
      models: {
        Row: {
          archived_at: string | null
          colour: string | null
          created_at: string
          description: string
          icon: string | null
          id: string
          min_r: number | null
          name: string
          pass_mark: number | null
          rev: number
          slug: string
          sort: number
          template_key: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          colour?: string | null
          created_at?: string
          description?: string
          icon?: string | null
          id?: string
          min_r?: number | null
          name: string
          pass_mark?: number | null
          rev?: number
          slug: string
          sort?: number
          template_key?: string | null
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          colour?: string | null
          created_at?: string
          description?: string
          icon?: string | null
          id?: string
          min_r?: number | null
          name?: string
          pass_mark?: number | null
          rev?: number
          slug?: string
          sort?: number
          template_key?: string | null
          user_id?: string
        }
        Relationships: []
      }
      note_folders: {
        Row: {
          created_at: string
          default_template_id: string | null
          id: string
          kind: string
          name: string
          rev: number
          sort: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_template_id?: string | null
          id: string
          kind: string
          name: string
          rev?: number
          sort?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          default_template_id?: string | null
          id?: string
          kind?: string
          name?: string
          rev?: number
          sort?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_folders_default_template_id_user_id_fkey"
            columns: ["default_template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      notes: {
        Row: {
          backtest_session_id: string | null
          body: NonNullable<Json>
          body_text: string
          created_at: string
          favorite: boolean
          folder_id: string
          id: string
          rev: number
          search_text: string | null
          title: string
          trade_id: string | null
          trashed_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          backtest_session_id?: string | null
          body: NonNullable<Json>
          body_text?: string
          created_at?: string
          favorite?: boolean
          folder_id: string
          id: string
          rev?: number
          search_text?: never
          title?: string
          trade_id?: string | null
          trashed_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          backtest_session_id?: string | null
          body?: NonNullable<Json>
          body_text?: string
          created_at?: string
          favorite?: boolean
          folder_id?: string
          id?: string
          rev?: number
          search_text?: never
          title?: string
          trade_id?: string | null
          trashed_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_backtest_session_fk"
            columns: ["backtest_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "backtest_sessions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "notes_folder_id_user_id_fkey"
            columns: ["folder_id", "user_id"]
            isOneToOne: false
            referencedRelation: "note_folders"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "notes_trade_id_user_id_fkey"
            columns: ["trade_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      progress_rules: {
        Row: {
          enabled: boolean
          key: string
          limit_time: string | null
          rev: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          key: string
          limit_time?: string | null
          rev?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          enabled?: boolean
          key?: string
          limit_time?: string | null
          rev?: number
          updated_at?: string
          user_id?: string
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
        ComputedFields: never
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
      recap_views: {
        Row: {
          kind: string
          period_start: string
          user_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          period_start: string
          user_id?: string
          viewed_at?: string
        }
        Update: {
          kind?: string
          period_start?: string
          user_id?: string
          viewed_at?: string
        }
        Relationships: []
      }
      rule_groups: {
        Row: {
          archived_at: string | null
          graded: boolean
          id: string
          model_id: string
          rev: number
          sort: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          graded?: boolean
          id?: string
          model_id: string
          rev?: number
          sort?: number
          title: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          graded?: boolean
          id?: string
          model_id?: string
          rev?: number
          sort?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rule_groups_model_id_user_id_fkey"
            columns: ["model_id", "user_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      rules: {
        Row: {
          applies_to: string
          archived_at: string | null
          auto_check: string | null
          detail: string | null
          group_id: string
          id: string
          kind: string
          mistake_tag_id: string | null
          model_id: string
          rev: number
          sort: number
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          applies_to?: string
          archived_at?: string | null
          auto_check?: string | null
          detail?: string | null
          group_id: string
          id?: string
          kind: string
          mistake_tag_id?: string | null
          model_id: string
          rev?: number
          sort?: number
          text: string
          user_id?: string
        }
        Update: {
          applies_to?: string
          archived_at?: string | null
          auto_check?: string | null
          detail?: string | null
          group_id?: string
          id?: string
          kind?: string
          mistake_tag_id?: string | null
          model_id?: string
          rev?: number
          sort?: number
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rules_group_id_model_id_user_id_fkey"
            columns: ["group_id", "model_id", "user_id"]
            isOneToOne: false
            referencedRelation: "rule_groups"
            referencedColumns: ["id", "model_id", "user_id"]
          },
          {
            foreignKeyName: "rules_mistake_tag_id_user_id_fkey"
            columns: ["mistake_tag_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      saved_views: {
        Row: {
          created_at: string
          id: string
          name: string
          query: string
          screen: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          query: string
          screen: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          query?: string
          screen?: string
          user_id?: string
        }
        Relationships: []
      }
      tag_categories: {
        Row: {
          archived_at: string | null
          description: string | null
          id: string
          kind: string
          label: string
          no_model: boolean
          pick_one: boolean
          required: boolean
          rev: number
          sort: number
          template_key: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          description?: string | null
          id?: string
          kind: string
          label: string
          no_model?: boolean
          pick_one?: boolean
          required?: boolean
          rev?: number
          sort?: number
          template_key?: string | null
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          description?: string | null
          id?: string
          kind?: string
          label?: string
          no_model?: boolean
          pick_one?: boolean
          required?: boolean
          rev?: number
          sort?: number
          template_key?: string | null
          user_id?: string
        }
        Relationships: []
      }
      tag_category_models: {
        Row: {
          category_id: string
          model_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          model_id: string
          user_id?: string
        }
        Update: {
          category_id?: string
          model_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tag_category_models_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tag_categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tag_category_models_model_id_user_id_fkey"
            columns: ["model_id", "user_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tag_models: {
        Row: {
          model_id: string
          tag_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          model_id: string
          tag_id: string
          user_id?: string
        }
        Update: {
          model_id?: string
          tag_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tag_models_model_id_user_id_fkey"
            columns: ["model_id", "user_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tag_models_tag_id_user_id_fkey"
            columns: ["tag_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tags: {
        Row: {
          aliases: string[]
          archived_at: string | null
          category_id: string
          description: string | null
          id: string
          no_model: boolean
          rev: number
          sort: number
          template_key: string | null
          user_id: string
          value: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          archived_at?: string | null
          category_id: string
          description?: string | null
          id?: string
          no_model?: boolean
          rev?: number
          sort?: number
          template_key?: string | null
          user_id?: string
          value: string
        }
        Update: {
          aliases?: string[]
          archived_at?: string | null
          category_id?: string
          description?: string | null
          id?: string
          no_model?: boolean
          rev?: number
          sort?: number
          template_key?: string | null
          user_id?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tag_categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      templates: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          name: string
          rev: number
          template_key: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id: string
          kind: string
          name: string
          rev?: number
          template_key?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          name?: string
          rev?: number
          template_key?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      trade_legs: {
        Row: {
          account_id: string
          at: string
          commission: number
          dedupe_key: string | null
          id: string
          import_id: string | null
          lots: number
          price: number
          side: string
          sort: number
          swap: number
          trade_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          at: string
          commission?: number
          dedupe_key?: string | null
          id?: string
          import_id?: string | null
          lots: number
          price: number
          side: string
          sort?: number
          swap?: number
          trade_id: string
          user_id?: string
        }
        Update: {
          account_id?: string
          at?: string
          commission?: number
          dedupe_key?: string | null
          id?: string
          import_id?: string | null
          lots?: number
          price?: number
          side?: string
          sort?: number
          swap?: number
          trade_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_legs_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "trade_legs_import_id_user_id_fkey"
            columns: ["import_id", "user_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "trade_legs_trade_id_user_id_fkey"
            columns: ["trade_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      trade_reviews: {
        Row: {
          a_plus: boolean
          discretionary: boolean
          emotion: string | null
          execution_stars: number | null
          graded_at: string
          graded_closed_at: string | null
          graded_lots: number | null
          graded_net: number | null
          graded_r: number | null
          model_id: string | null
          score_basis: string | null
          score_passed: number | null
          score_total: number | null
          seconds: number | null
          snapshot: Json | null
          trade_id: string
          user_id: string
          verdict: string
        }
        ComputedFields: never
        Insert: {
          a_plus?: boolean
          discretionary?: boolean
          emotion?: string | null
          execution_stars?: number | null
          graded_at?: string
          graded_closed_at?: string | null
          graded_lots?: number | null
          graded_net?: number | null
          graded_r?: number | null
          model_id?: string | null
          score_basis?: string | null
          score_passed?: number | null
          score_total?: number | null
          seconds?: number | null
          snapshot?: Json | null
          trade_id: string
          user_id?: string
          verdict: string
        }
        Update: {
          a_plus?: boolean
          discretionary?: boolean
          emotion?: string | null
          execution_stars?: number | null
          graded_at?: string
          graded_closed_at?: string | null
          graded_lots?: number | null
          graded_net?: number | null
          graded_r?: number | null
          model_id?: string | null
          score_basis?: string | null
          score_passed?: number | null
          score_total?: number | null
          seconds?: number | null
          snapshot?: Json | null
          trade_id?: string
          user_id?: string
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_reviews_model_id_user_id_fkey"
            columns: ["model_id", "user_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "trade_reviews_trade_id_user_id_fkey"
            columns: ["trade_id", "user_id"]
            isOneToOne: true
            referencedRelation: "trades"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      trade_rule_results: {
        Row: {
          reason: string | null
          result: string
          rule_id: string
          trade_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          reason?: string | null
          result: string
          rule_id: string
          trade_id: string
          user_id?: string
        }
        Update: {
          reason?: string | null
          result?: string
          rule_id?: string
          trade_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_rule_results_rule_id_user_id_fkey"
            columns: ["rule_id", "user_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "trade_rule_results_trade_id_user_id_fkey"
            columns: ["trade_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trade_reviews"
            referencedColumns: ["trade_id", "user_id"]
          },
        ]
      }
      trade_tags: {
        Row: {
          tag_id: string
          trade_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          tag_id: string
          trade_id: string
          user_id?: string
        }
        Update: {
          tag_id?: string
          trade_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_tags_tag_id_user_id_fkey"
            columns: ["tag_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "trade_tags_trade_id_user_id_fkey"
            columns: ["trade_id", "user_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      trades: {
        Row: {
          account_id: string
          archived_at: string | null
          backtest_session_id: string | null
          closed_at: string | null
          commission: number
          created_at: string
          direction: string
          discretionary: boolean
          entry: number
          exit: number | null
          exit_reason: string | null
          fx: Json | null
          gross: number | null
          hand_edited: boolean
          id: string
          import_id: string | null
          instrument_id: string
          lots: number | null
          mae: number | null
          mfe: number | null
          model_id: string | null
          net: number | null
          no_stop: boolean
          opened_at: string
          pips: number | null
          planned_r: number | null
          position_id: string | null
          r: number | null
          r_status: string
          result: string | null
          rev: number
          risk: number | null
          save_hash: string | null
          session: string | null
          sized_balance: number | null
          source: string
          stop: number | null
          stop_source: string | null
          swap: number
          symbol: string
          target: number | null
          trade_type: string
          updated_at: string
          user_id: string
          window: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          archived_at?: string | null
          backtest_session_id?: string | null
          closed_at?: string | null
          commission?: number
          created_at?: string
          direction: string
          discretionary?: boolean
          entry: number
          exit?: number | null
          exit_reason?: string | null
          fx?: Json | null
          gross?: number | null
          hand_edited?: boolean
          id?: string
          import_id?: string | null
          instrument_id: string
          lots?: number | null
          mae?: number | null
          mfe?: number | null
          model_id?: string | null
          net?: number | null
          no_stop?: boolean
          opened_at: string
          pips?: number | null
          planned_r?: number | null
          position_id?: string | null
          r?: number | null
          r_status: string
          result?: string | null
          rev?: number
          risk?: number | null
          save_hash?: string | null
          session?: string | null
          sized_balance?: number | null
          source?: string
          stop?: number | null
          stop_source?: string | null
          swap?: number
          symbol: string
          target?: number | null
          trade_type?: string
          updated_at?: string
          user_id?: string
          window?: string | null
        }
        Update: {
          account_id?: string
          archived_at?: string | null
          backtest_session_id?: string | null
          closed_at?: string | null
          commission?: number
          created_at?: string
          direction?: string
          discretionary?: boolean
          entry?: number
          exit?: number | null
          exit_reason?: string | null
          fx?: Json | null
          gross?: number | null
          hand_edited?: boolean
          id?: string
          import_id?: string | null
          instrument_id?: string
          lots?: number | null
          mae?: number | null
          mfe?: number | null
          model_id?: string | null
          net?: number | null
          no_stop?: boolean
          opened_at?: string
          pips?: number | null
          planned_r?: number | null
          position_id?: string | null
          r?: number | null
          r_status?: string
          result?: string | null
          rev?: number
          risk?: number | null
          save_hash?: string | null
          session?: string | null
          sized_balance?: number | null
          source?: string
          stop?: number | null
          stop_source?: string | null
          swap?: number
          symbol?: string
          target?: number | null
          trade_type?: string
          updated_at?: string
          user_id?: string
          window?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trades_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "trades_backtest_session_fk"
            columns: ["backtest_session_id", "account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "backtest_sessions"
            referencedColumns: ["id", "account_id", "user_id"]
          },
          {
            foreignKeyName: "trades_import_id_user_id_fkey"
            columns: ["import_id", "user_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "trades_instrument_id_user_id_fkey"
            columns: ["instrument_id", "user_id"]
            isOneToOne: false
            referencedRelation: "instruments"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "trades_model_id_user_id_fkey"
            columns: ["model_id", "user_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      trading_settings: {
        Row: {
          anchor_zone: string | null
          daily_stop_pct: number | null
          discretion_risk_pct: number | null
          drawdown_reduced_pct: number | null
          drawdown_restore_fraction: number | null
          drawdown_trigger_pct: number | null
          execution_windows: NonNullable<Json>
          instruments_rev: number
          max_open_risk_pct: number | null
          max_risk_pct: number | null
          max_trades_per_day: number | null
          news: NonNullable<Json>
          order_type: string
          rev: number
          risk_cap_mistake_tag_id: string | null
          sessions: NonNullable<Json>
          stop_never_widened: boolean
          template_key: string | null
          time_zone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anchor_zone?: string | null
          daily_stop_pct?: number | null
          discretion_risk_pct?: number | null
          drawdown_reduced_pct?: number | null
          drawdown_restore_fraction?: number | null
          drawdown_trigger_pct?: number | null
          execution_windows?: NonNullable<Json>
          instruments_rev?: number
          max_open_risk_pct?: number | null
          max_risk_pct?: number | null
          max_trades_per_day?: number | null
          news?: NonNullable<Json>
          order_type?: string
          rev?: number
          risk_cap_mistake_tag_id?: string | null
          sessions?: NonNullable<Json>
          stop_never_widened?: boolean
          template_key?: string | null
          time_zone: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          anchor_zone?: string | null
          daily_stop_pct?: number | null
          discretion_risk_pct?: number | null
          drawdown_reduced_pct?: number | null
          drawdown_restore_fraction?: number | null
          drawdown_trigger_pct?: number | null
          execution_windows?: NonNullable<Json>
          instruments_rev?: number
          max_open_risk_pct?: number | null
          max_risk_pct?: number | null
          max_trades_per_day?: number | null
          news?: NonNullable<Json>
          order_type?: string
          rev?: number
          risk_cap_mistake_tag_id?: string | null
          sessions?: NonNullable<Json>
          stop_never_widened?: boolean
          template_key?: string | null
          time_zone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trading_settings_risk_cap_tag_fk"
            columns: ["risk_cap_mistake_tag_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      weekly_reviews: {
        Row: {
          created_at: string
          id: string
          keep_line: string | null
          rev: number
          stop_line: string | null
          try_line: string | null
          updated_at: string
          user_id: string
          watch_rule_id: string | null
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          keep_line?: string | null
          rev?: number
          stop_line?: string | null
          try_line?: string | null
          updated_at?: string
          user_id?: string
          watch_rule_id?: string | null
          week_start: string
        }
        Update: {
          created_at?: string
          id?: string
          keep_line?: string | null
          rev?: number
          stop_line?: string | null
          try_line?: string | null
          updated_at?: string
          user_id?: string
          watch_rule_id?: string | null
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_reviews_watch_rule_id_user_id_fkey"
            columns: ["watch_rule_id", "user_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_model_ops: { Args: { p_model: string; p_ops: Json }; Returns: Json }
      apply_setup: { Args: { p_payload: Json }; Returns: string }
      apply_tag_ops: { Args: { p_ops: Json }; Returns: Json }
      attachment_owner: {
        Args: { p_me: string; p_owner: Json }
        Returns: Record<string, unknown>
      }
      attachment_owner_problem: { Args: { p: Json }; Returns: string }
      backtest_date_ok: { Args: { p: Json }; Returns: boolean }
      backtest_num_ok: {
        Args: { p: Json; p_max: number; p_min: number; p_open: boolean }
        Returns: boolean
      }
      backtest_rates_ok: { Args: { p: Json }; Returns: boolean }
      backtest_session_problem: { Args: { p: Json }; Returns: string }
      blueprint_limit_problem: {
        Args: {
          p_amount: Json
          p_label: string
          p_loss: boolean
          p_pct: Json
          p_size: number
        }
        Returns: string
      }
      blueprint_rules_problem: {
        Args: { p: Json; p_size: number }
        Returns: string
      }
      bookmark_line_ok: { Args: { p: Json; p_max: number }; Returns: boolean }
      bookmark_wall_problem: {
        Args: { p_at: string; p_zone: string }
        Returns: string
      }
      confirm_trade_stops: {
        Args: { p_import?: string; p_stops: Json }
        Returns: number
      }
      create_model: { Args: { p_id: string; p_payload: Json }; Returns: string }
      delete_attachment: { Args: { p_id: string }; Returns: string }
      delete_blueprint: { Args: { p_id: string }; Returns: undefined }
      delete_grading_draft: {
        Args: { p_rev: number; p_trade: string }
        Returns: undefined
      }
      delete_model: { Args: { p_id: string }; Returns: undefined }
      delete_note: { Args: { p_id: string; p_rev: number }; Returns: string[] }
      delete_note_folder: {
        Args: { p_id: string; p_rev: number }
        Returns: number
      }
      delete_saved_view: { Args: { p_id: string }; Returns: undefined }
      delete_template: {
        Args: { p_id: string; p_rev: number }
        Returns: undefined
      }
      duplicate_model: {
        Args: { p_id: string; p_source: string }
        Returns: string
      }
      empty_note_trash: { Args: Record<PropertyKey, never>; Returns: Json }
      ensure_notebook: { Args: Record<PropertyKey, never>; Returns: undefined }
      ensure_progress_rules: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ensure_user_defaults: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      folder_name_problem: { Args: { p_name: string }; Returns: string }
      history_balances: {
        Args: { p_accounts: string[]; p_limit?: number }
        Returns: Json
      }
      history_fills: {
        Args: { p_accounts: string[]; p_limit?: number; p_session?: string }
        Returns: Json
      }
      history_trades: {
        Args: { p_accounts: string[]; p_limit?: number; p_session?: string }
        Returns: Json
      }
      hook_before_user_created: { Args: { event: Json }; Returns: Json }
      import_trades: { Args: { p_import: Json }; Returns: string }
      instrument_num_ok: {
        Args: { p: Json; p_dec: number; p_max: number; p_min: number }
        Returns: boolean
      }
      instrument_problem: { Args: { p_rows: Json }; Returns: string }
      instrument_shape_ok: {
        Args: { p: Json; p_need_id: boolean }
        Returns: boolean
      }
      instrument_values: {
        Args: { p: Json }
        Returns: {
          asset_class: string
          commission_per_unit: number
          fee_per_trade: number
          label: string
          min_size: number
          notional_pct: number
          pip_size: number
          pip_value_amount: number
          pip_value_currency: string
          pip_value_kind: string
          size_step: number
          step_name: string
          symbol: string
          unit: string
        }[]
      }
      is_backtest_account: {
        Args: { me: string; p_account: string }
        Returns: boolean
      }
      journal_day_problem: {
        Args: { p_day: string; p_me: string }
        Returns: string
      }
      journal_today: { Args: { p_me: string }; Returns: string }
      mark_recap_viewed: {
        Args: { p_kind: string; p_period_start: string }
        Returns: undefined
      }
      models_aliases_ok: { Args: { p_aliases: string[] }; Returns: boolean }
      models_check_fields: {
        Args: { p_allowed: string[]; p_fields: Json }
        Returns: undefined
      }
      models_check_rev: {
        Args: { p_rev: number; p_seen: Json }
        Returns: undefined
      }
      models_free_label: {
        Args: { p_base: string; p_me: string }
        Returns: string
      }
      models_free_name: {
        Args: { p_base: string; p_me: string }
        Returns: string
      }
      models_free_slug: {
        Args: { p_me: string; p_name: string }
        Returns: string
      }
      models_free_value: {
        Args: { p_base: string; p_category: string }
        Returns: string
      }
      models_insert: {
        Args: { p_id: string; p_me: string; p_payload: Json }
        Returns: string
      }
      models_place: {
        Args: { p_before: string; p_id: string; p_ids: string[] }
        Returns: string[]
      }
      models_scope_problem: {
        Args: { p_me: string; p_model: string }
        Returns: string
      }
      models_tag_in_scope: {
        Args: { p_me: string; p_model: string; p_tag: string }
        Returns: boolean
      }
      models_tag_problem: {
        Args: { p_me: string; p_model: string; p_tag: string }
        Returns: string
      }
      models_template_category: {
        Args: { p_cat: Json; p_me: string }
        Returns: Record<string, unknown>
      }
      models_template_tag: {
        Args: { p_category: string; p_me: string; p_tag: Json }
        Returns: Record<string, unknown>
      }
      normalise_email: { Args: { email: string }; Returns: string }
      note_body_problem: { Args: { p_body: Json }; Returns: string }
      note_body_text: { Args: { p_body: Json }; Returns: string }
      note_title_problem: { Args: { p_title: string }; Returns: string }
      promote_account: {
        Args: { p_account: Json; p_from: string; p_rules: Json }
        Returns: string
      }
      register_attachment: {
        Args: { p_ext: string; p_id: string; p_owner: Json }
        Returns: undefined
      }
      rename_blueprint: {
        Args: { p_id: string; p_name: string }
        Returns: undefined
      }
      reorder_models: { Args: { p_ids: string[] }; Returns: undefined }
      replace_economic_events: {
        Args: { p_events: Json; p_source: string }
        Returns: number
      }
      reserve_attachment: {
        Args: { p_ext: string; p_id: string; p_owner: Json }
        Returns: string
      }
      review_problem: { Args: { p: Json; p_me: string }; Returns: string }
      save_account: {
        Args: { p_account: Json; p_id?: string; p_rules: Json }
        Returns: string
      }
      save_backtest_session: {
        Args: { p: Json; p_id: string; p_rev: number }
        Returns: number
      }
      save_blueprint: { Args: { p: Json; p_id: string }; Returns: string }
      save_breakevens: { Args: { p_rows: Json }; Returns: undefined }
      save_daily_entry: {
        Args: { p: Json; p_day: string; p_rev: number }
        Returns: number
      }
      save_grading_draft: {
        Args: { p_body: Json; p_rev: number; p_trade: string }
        Returns: number
      }
      save_instruments: {
        Args: { p_rev: number; p_rows: Json }
        Returns: number
      }
      save_note: {
        Args: { p: Json; p_id: string; p_rev: number }
        Returns: number
      }
      save_note_folder: {
        Args: { p: Json; p_id: string; p_rev: number }
        Returns: number
      }
      save_progress_rule: {
        Args: {
          p_enabled: boolean
          p_key: string
          p_limit_time: string
          p_rev: number
        }
        Returns: number
      }
      save_review: { Args: { p: Json; p_rev: number }; Returns: number }
      save_saved_view: {
        Args: { p_name: string; p_query: string; p_screen: string }
        Returns: string
      }
      save_session_bookmark: {
        Args: { p_body: Json; p_rev: number; p_session: string }
        Returns: number
      }
      save_template: {
        Args: { p: Json; p_id: string; p_rev: number }
        Returns: number
      }
      save_trade: { Args: { p_rev: number; p_trade: Json }; Returns: number }
      save_trading_settings: {
        Args: { p_rev: number; p_settings: Json }
        Returns: number
      }
      save_weekly_review: {
        Args: { p: Json; p_rev: number; p_week: string }
        Returns: number
      }
      seed_account_types: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      set_backtest_session_archived: {
        Args: { p_archived: boolean; p_id: string; p_rev: number }
        Returns: number
      }
      set_day_closed: {
        Args: { p_closed: boolean; p_day: string; p_rev: number }
        Returns: number
      }
      set_model_archived: {
        Args: { p_archived: boolean; p_id: string; p_rev: number }
        Returns: number
      }
      set_note_favorite: {
        Args: { p_favorite: boolean; p_id: string; p_rev: number }
        Returns: number
      }
      set_note_trashed: {
        Args: { p_id: string; p_rev: number; p_trashed: boolean }
        Returns: number
      }
      set_risk_cap_tag: { Args: { p_tag: string }; Returns: undefined }
      set_rule_auto_check: {
        Args: { p_auto_check: string; p_rule: string }
        Returns: undefined
      }
      set_trade_archived: {
        Args: { p_archived: boolean; p_id: string; p_rev: number }
        Returns: number
      }
      set_trade_excursion: {
        Args: { p_id: string; p_mae: number; p_mfe: number; p_rev: number }
        Returns: number
      }
      set_trade_stop: { Args: { p: Json; p_rev: number }; Returns: number }
      settings_inside: {
        Args: { ei: number; eo: number; si: number; so: number }
        Returns: boolean
      }
      settings_is_clock: { Args: { m: number }; Returns: boolean }
      settings_is_id: { Args: { p: Json }; Returns: boolean }
      settings_is_num: { Args: { p: Json }; Returns: boolean }
      settings_january_summer: { Args: { z: string }; Returns: boolean }
      settings_label_problem: {
        Args: { p_value: string; p_where: string }
        Returns: string
      }
      settings_minutes_of: { Args: { e: number; s: number }; Returns: number }
      settings_news_label: { Args: { p_key: string }; Returns: string }
      settings_num: { Args: { p: Json }; Returns: number }
      settings_overlap: {
        Args: { e1: number; e2: number; s1: number; s2: number }
        Returns: boolean
      }
      settings_problem: { Args: { p: Json }; Returns: string }
      settings_shape_ok: { Args: { p: Json }; Returns: boolean }
      settings_spans: { Args: { e: number; s: number }; Returns: number[] }
      settings_trim: { Args: { p: string }; Returns: string }
      settings_write: {
        Args: { p: Json; p_me: string; p_template: string }
        Returns: number
      }
      settings_zone_ok: { Args: { z: string }; Returns: boolean }
      template_problem: {
        Args: { p_body: string; p_name: string }
        Returns: string
      }
      trade_fx_ok: { Args: { fx: Json }; Returns: boolean }
      trade_leg_shape_ok: { Args: { p: Json }; Returns: boolean }
      trade_num_ok: { Args: { p: Json }; Returns: boolean }
      trade_owner_problem: {
        Args: {
          me: string
          p: Json
          p_existing_instrument: string
          p_existing_model: string
        }
        Returns: string
      }
      trade_pos: { Args: { p: Json }; Returns: boolean }
      trade_problem: { Args: { p: Json }; Returns: string }
      trade_shape_ok: { Args: { p: Json }; Returns: boolean }
      trade_ts: { Args: { p: Json }; Returns: string }
      trade_write: {
        Args: {
          me: string
          p: Json
          p_hash: string
          p_import: string
          p_leg_imports: Json
          p_position: string
          p_source: string
        }
        Returns: undefined
      }
      undo_import: { Args: { p_import_id: string }; Returns: undefined }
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
