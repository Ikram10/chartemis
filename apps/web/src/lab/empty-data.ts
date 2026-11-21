/**
 * A brand-new account for the empty-state screens (Ikram, 21 Nov 2026): Chartemis starts with no
 * data, so day one is empty everywhere. The account is set up (Settings), nothing is imported, and
 * it is Monday 23 Nov 2026, 06:45 UK, before the 07:00 journal deadline.
 */

import { journalBy, maxLossPerDay, maxLossPerTrade, playbookMatch, scoreDay, stopLossMatch, streaks, type RuleOutcome } from "@chartemis/core";
import { PROGRESS_RULES, type RuleId } from "./progress-data";
import { FTMO_ACCOUNT, type AccountForm } from "./settings-data";

export const EMPTY_NOW = { year: 2026, month: 11, day: 23, hour: 6, minute: 45 } as const;
const NOW_HHMM = "06:45";

export const NEW_ACCOUNT: AccountForm = { ...FTMO_ACCOUNT, id: "new-account", startDate: "2026-11-23" };

/** No trades and no day entries yet. */
export const NEW_TRADES: readonly never[] = [];

/** Today's Progress Tracker outcomes for the new account, through the core rules. */
export const EMPTY_TODAY: readonly { readonly rule: RuleId; readonly title: string; readonly outcome: RuleOutcome }[] = PROGRESS_RULES.map((rule) => {
  const outcome: RuleOutcome =
    rule.id === "journal-by"
      ? journalBy(null, "07:00", NOW_HHMM)
      : rule.id === "playbook-match"
        ? playbookMatch([])
        : rule.id === "stop-loss-match"
          ? stopLossMatch([])
          : rule.id === "max-loss-trade"
            ? maxLossPerTrade([])
            : maxLossPerDay(null, false);
  return { rule: rule.id, title: rule.title, outcome };
});

export const emptyScore = () => scoreDay(EMPTY_TODAY.map((r) => r.outcome));
export const emptyStreak = () => streaks([emptyScore().perfect]);
