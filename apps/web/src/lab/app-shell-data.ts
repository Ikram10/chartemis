/**
 * The signed-in Dashboard's Getting started and Today card in the lab (3R-iv): three moments of a
 * new user's setup, on fixtures, with the same "before any trade" inputs the real page uses (the
 * base balance, no trading days). Nothing is saved.
 */
import { challengeView } from "@/lib/accounts/challenge";
import { setupSteps, type SetupPaths } from "@/lib/onboarding/steps";
import type { TodayAccount } from "@/lib/today/today";
import { LAB_INSTANT } from "./challenge-data";
import { FTMO_ACCOUNT } from "./settings-data";
import { LAB_INSTRUMENTS, LAB_SETTINGS } from "./trading-settings";

export const LAB_SETUP_PATHS: SetupPaths = {
  sessions: "/lab/settings/sessions",
  instruments: "/lab/settings/instruments",
  addAccount: "/lab/settings/accounts/add",
  risk: "/lab/settings/risk",
  models: "/lab/models",
};

export const LAB_TODAY_LINKS = { accounts: "/lab/settings/accounts" } as const;

/** The FTMO account before its first trade, with or without a Risk per trade for buffers in R. */
const ftmoDayOne = (maxRiskPct: number | null): TodayAccount => ({
  id: FTMO_ACCOUNT.id,
  name: FTMO_ACCOUNT.name,
  currency: FTMO_ACCOUNT.currency,
  active: true,
  view: challengeView({
    account: FTMO_ACCOUNT,
    balance: FTMO_ACCOUNT.baseBalance,
    equity: FTMO_ACCOUNT.baseBalance,
    dayStartBalance: FTMO_ACCOUNT.baseBalance,
    highestBalance: FTMO_ACCOUNT.baseBalance,
    tradingDays: 0,
    now: LAB_INSTANT,
    maxRiskPct,
  }),
});

export const SETUP_STATES = {
  /** Day one: nothing set up. */
  dayOne: {
    steps: setupSteps({ instruments: 0, sessions: 0, accounts: 0, riskSet: false, models: 0 }, LAB_SETUP_PATHS),
    settings: null,
    accounts: [] as TodayAccount[],
  },
  /** The first account added from a blueprint; no trading rules yet, so buffers are in money only. */
  firstAccount: {
    steps: setupSteps({ instruments: 0, sessions: 0, accounts: 1, riskSet: false, models: 0 }, LAB_SETUP_PATHS),
    settings: null,
    accounts: [ftmoDayOne(null)],
  },
  /** The London/NY FX setup applied and the FTMO account added: every step done, so Getting started is gone. */
  setUp: {
    steps: setupSteps(
      { instruments: LAB_INSTRUMENTS.length, sessions: LAB_SETTINGS.sessions.length, accounts: 1, riskSet: LAB_SETTINGS.risk.maxRiskPct !== null, models: 3 },
      LAB_SETUP_PATHS,
    ),
    settings: LAB_SETTINGS,
    accounts: [ftmoDayOne(LAB_SETTINGS.risk.maxRiskPct)],
  },
} as const;
