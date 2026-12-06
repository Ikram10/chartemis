/**
 * 0016 rows to core's settings and the settings pages' instrument rows. The jsonb columns are
 * written by `save_trading_settings` in core's own shape, so they map across as they are.
 */
import type { ExecutionWindowSetting, NewsSettings, SessionSetting, TradingSettings } from "@chartemis/core";
import type { InstrumentRow } from "@/components/trading-settings/store";
import type { Tables } from "@/lib/supabase/database.types";

export type SettingsRow = Tables<"trading_settings">;
export type InstrumentDbRow = Tables<"instruments">;

const EMPTY_NEWS: NewsSettings = { releases: [], cancelPendingMinutesBefore: null, lateRelease: null };

export function settingsFromRow(row: SettingsRow): TradingSettings {
  const news = (row.news ?? EMPTY_NEWS) as unknown as NewsSettings;
  return {
    timeZone: row.time_zone,
    anchorZone: row.anchor_zone,
    risk: {
      maxRiskPct: row.max_risk_pct,
      discretionRiskPct: row.discretion_risk_pct,
      dailyStopPct: row.daily_stop_pct,
      maxTradesPerDay: row.max_trades_per_day,
      maxOpenRiskPct: row.max_open_risk_pct,
      drawdown:
        row.drawdown_trigger_pct === null || row.drawdown_reduced_pct === null || row.drawdown_restore_fraction === null
          ? null
          : { triggerPct: row.drawdown_trigger_pct, reducedRiskPct: row.drawdown_reduced_pct, restoreFraction: row.drawdown_restore_fraction },
      orderType: row.order_type === "limit" ? "limit" : "any",
      stopNeverWidened: row.stop_never_widened,
    },
    sessions: (row.sessions ?? []) as unknown as SessionSetting[],
    executionWindows: (row.execution_windows ?? []) as unknown as ExecutionWindowSetting[],
    news: {
      releases: news.releases ?? [],
      cancelPendingMinutesBefore: news.cancelPendingMinutesBefore ?? null,
      lateRelease: news.lateRelease ?? null,
    },
  };
}

export function instrumentFromRow(row: InstrumentDbRow): InstrumentRow {
  return {
    id: row.id,
    symbol: row.symbol,
    label: row.label,
    assetClass: row.asset_class as InstrumentRow["assetClass"],
    pipSize: row.pip_size,
    // The currency is named only when it isn't the default USD (Q115), so saved rows read like the template's.
    pipValue: {
      kind: row.pip_value_kind === "quoteDivided" ? "quoteDivided" : "fixed",
      amount: row.pip_value_amount,
      ...(row.pip_value_currency && row.pip_value_currency !== "USD" ? { currency: row.pip_value_currency } : {}),
    },
    // V1.2 P0-2/P0-3: the spec and the costs (0030 writes the defaults, so every row has them).
    unit: row.unit as InstrumentRow["unit"],
    stepName: row.step_name as InstrumentRow["stepName"],
    sizeStep: row.size_step,
    minSize: row.min_size,
    costs: { commissionPerUnit: row.commission_per_unit, feePerTrade: row.fee_per_trade, notionalPct: row.notional_pct },
    archived: row.archived_at !== null,
  };
}
