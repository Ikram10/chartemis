/**
 * Settings and instruments as 0016 stores them: core's shape with no `src` (a template's sources
 * stay in the template). The settings pages save this, and the London/NY FX setup sends it.
 */
import type { Instrument, TradingSettings } from "./types";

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

export const instrumentPayload = ({ symbol, label, assetClass, pipSize, pipValue }: Instrument): InstrumentPayload => ({
  symbol,
  label,
  assetClass,
  pipSize,
  pipValue: { ...pipValue },
});

