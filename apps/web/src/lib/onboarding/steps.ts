/**
 * Getting started (3R-iv, ux-review §4.6 O1): the setup steps a new user works through, each ticked
 * from their own saved data. Pure, so the lab and the app share it.
 *
 * - Time zone & sessions, instruments, first account, risk per trade, first model. Each step's link
 *   opens the page that completes it. The first-trade step shows where adding trades is built (the
 *   app since 4B; the lab keeps its approved five steps).
 * - The London/NY FX setup (on Models) fills every step but the account in one go, so the card
 *   offers it first while any of those steps is left (`SETUP_COVERS`).
 */
import type { Route } from "next";

export type SetupStepId = "sessions" | "instruments" | "account" | "risk" | "model" | "trade";

export interface SetupStep {
  readonly id: SetupStepId;
  readonly title: string;
  /** One plain line on what the step sets up. */
  readonly detail: string;
  readonly done: boolean;
  readonly href: Route;
}

export interface SetupInput {
  /** Active instruments saved. */
  readonly instruments: number;
  /** Sessions saved (0 when no trading settings are saved yet). */
  readonly sessions: number;
  /** Accounts, active or archived: archiving one doesn't undo the step. */
  readonly accounts: number;
  /** Risk per trade is set (Settings → Risk): buffers in R need it (D3). The other risk rules are optional. */
  readonly riskSet: boolean;
  /** Active models. */
  readonly models: number;
  /** Trades of any type, archived ones left out. */
  readonly trades?: number;
}

export interface SetupPaths {
  readonly sessions: Route;
  readonly instruments: Route;
  readonly addAccount: Route;
  readonly risk: Route;
  readonly models: Route;
  /** Add trade; without it the first-trade step is not shown. */
  readonly trade?: Route;
}

export const APP_SETUP_PATHS: SetupPaths = {
  sessions: "/settings/sessions",
  instruments: "/settings/instruments",
  addAccount: "/settings/accounts/add",
  risk: "/settings/risk",
  models: "/models",
  trade: "/add-trade",
};

export function setupSteps(input: SetupInput, paths: SetupPaths = APP_SETUP_PATHS): readonly SetupStep[] {
  return [
    {
      id: "sessions",
      title: "Your time zone and sessions",
      detail: "Your clock and the sessions you trade, with their execution windows.",
      done: input.sessions > 0,
      href: paths.sessions,
    },
    {
      id: "instruments",
      title: "Your instruments",
      detail: "What you trade, with each pip size and pip value.",
      done: input.instruments > 0,
      href: paths.instruments,
    },
    {
      id: "account",
      title: "Your first live account",
      detail: "Its size and your firm's loss limits, from a blueprint.",
      done: input.accounts > 0,
      href: paths.addAccount,
    },
    {
      id: "risk",
      title: "Your risk per trade",
      detail: "So what each account can still lose shows in R. Your daily stop and drawdown rules are on the same page.",
      done: input.riskSet,
      href: paths.risk,
    },
    {
      id: "model",
      title: "Your first model",
      detail: "The rules your trades are graded on: from a template or blank.",
      done: input.models > 0,
      href: paths.models,
    },
    ...(paths.trade
      ? [{ id: "trade" as const, title: "Your first live trade", detail: "Add one by hand, or import your cTrader history.", done: (input.trades ?? 0) > 0, href: paths.trade }]
      : []),
  ];
}

/** The steps the London/NY FX setup completes in one go (3 models + tags, its trading settings and instruments). */
export const SETUP_COVERS: readonly SetupStepId[] = ["sessions", "instruments", "risk", "model"];

/** Offer the setup while a step it covers is left. */
export const offerSetup = (steps: readonly SetupStep[]) => steps.some((s) => SETUP_COVERS.includes(s.id) && !s.done);

/** The card shows while a step is left, until it is dismissed. */
export const showGettingStarted = (steps: readonly SetupStep[], dismissed: boolean) => !dismissed && steps.some((s) => !s.done);

/** The cookie that hides the card once dismissed (no database write: 3R-iv adds no migration). */
export const GETTING_STARTED_COOKIE = "chartemis-getting-started";
