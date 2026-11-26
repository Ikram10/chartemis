import type { TradingSettings } from "./types";

/**
 * A new user's settings: every rule off, no sessions, no news rules (3R spec: "risk rules start
 * off until set"). Only the time zone is filled, from where the user is.
 */
export function emptyTradingSettings(timeZone: string): TradingSettings {
  return {
    timeZone,
    anchorZone: null,
    risk: {
      maxRiskPct: null,
      discretionRiskPct: null,
      dailyStopPct: null,
      maxTradesPerDay: null,
      maxOpenRiskPct: null,
      drawdown: null,
      orderType: "any",
      stopNeverWidened: false,
    },
    sessions: [],
    executionWindows: [],
    news: { releases: [], cancelPendingMinutesBefore: null, lateRelease: null },
  };
}
