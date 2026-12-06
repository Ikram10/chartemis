/**
 * Settings and instruments as 0016 stores them: core's shape with no `src` (a template's sources
 * stay in the template). The settings pages save this, and the London/NY FX setup sends it.
 */
import { instrumentSpec, PIP_VALUE_DEFAULT_CURRENCY, type Instrument, type TradingSettings } from "./types";

/** The settings document as 0016 stores it: core's shape with no `src` (sources stay in the template). */
export type SettingsPayload = TradingSettings;
export type InstrumentPayload = Omit<Instrument, "id" | "src">;

/** A trading template without its sources, as `save_trading_settings` and `apply_setup` take it. */
export function settingsPayload(s: TradingSettings): SettingsPayload {
  return {
    timeZone: s.timeZone,
    anchorZone: s.anchorZone,
    risk: { ...s.risk, drawdown: s.risk.drawdown ? { ...s.risk.drawdown } : null },
    sessions: s.sessions.map(({ id, label, start, end, entriesAllowed }) => ({ id, label, start, end, entriesAllowed })),
    executionWindows: s.executionWindows.map(({ id, label, sessionId, start, end }) => ({ id, label, sessionId, start, end })),
    news: {
      releases: s.news.releases.map(({ key, mode, minutes }) => ({ key, mode, minutes })),
      cancelPendingMinutesBefore: s.news.cancelPendingMinutesBefore,
      lateRelease: s.news.lateRelease ? { ...s.news.lateRelease } : null,
    },
  };
}

/**
 * An instrument as 0016/0030 store it, every field named (V1.2 P0-2 to P0-4): the spec's defaults are
 * written out, so SQL never guesses one. The pip value's currency defaults to USD (Q115).
 */
export const instrumentPayload = (i: Instrument): InstrumentPayload => {
  const spec = instrumentSpec(i);
  return {
    symbol: i.symbol,
    label: i.label,
    assetClass: i.assetClass,
    pipSize: i.pipSize,
    pipValue: { kind: i.pipValue.kind, amount: i.pipValue.amount, currency: (i.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).trim().toUpperCase() },
    unit: spec.unit,
    stepName: spec.stepName,
    sizeStep: spec.sizeStep,
    minSize: spec.minSize,
    costs: { ...spec.costs },
  };
};
