/**
 * A brand-new account for the empty-state screens (Ikram, 21 Nov 2026): Chartemis starts with no
 * data, so day one is empty everywhere. The account is set up (Settings), nothing is imported, and
 * it is Monday 23 Nov 2026, 06:45 UK, before the 07:00 journal deadline.
 */

import { dayClosed, journalBy, maxLossPerDay, maxLossPerTrade, playbookMatch, scoreDay, stopLossMatch, streaks, type RuleOutcome } from "@chartemis/core";
import { PROGRESS_RULES, type RuleId } from "./progress-data";
import { FTMO_ACCOUNT, type AccountForm } from "./settings-data";
import { LAB_SETTINGS } from "./trading-settings";

export const EMPTY_NOW = { year: 2026, month: 11, day: 23, hour: 6, minute: 45 } as const;
const NOW_HHMM = `${String(EMPTY_NOW.hour).padStart(2, "0")}:${String(EMPTY_NOW.minute).padStart(2, "0")}`;

export const NEW_ACCOUNT: AccountForm = { ...FTMO_ACCOUNT, id: "new-account", startDate: "2026-11-23" };

/** No trades and no day entries yet. */
export const NEW_TRADES: readonly never[] = [];

/** Today's Progress Tracker outcomes for the new account, through the core rules. */
function outcomeOf(id: RuleId): RuleOutcome {
  switch (id) {
    case "journal-by":
      return journalBy({ planFirstSavedAt: null, firstEntryAt: null, dayClosed: false, now: NOW_HHMM, limit: "07:00" }).outcome;
    case "playbook-match":
      return playbookMatch([]);
    case "stop-loss-match":
      return stopLossMatch([]);
    case "max-loss-trade":
      return maxLossPerTrade([]);
    case "max-loss-day":
      return maxLossPerDay(null, false, LAB_SETTINGS.risk.dailyStopPct);
    case "day-closed":
      return dayClosed({ journaled: false, dayOver: false, traded: false, planned: false });
  }
}

export const EMPTY_TODAY: readonly { readonly rule: RuleId; readonly title: string; readonly outcome: RuleOutcome }[] = PROGRESS_RULES.map((rule) => ({
  rule: rule.id,
  title: rule.title,
  outcome: outcomeOf(rule.id),
}));

export const emptyScore = () => scoreDay(EMPTY_TODAY.map((r) => r.outcome));
export const emptyStreak = () => streaks([emptyScore().perfect]);
