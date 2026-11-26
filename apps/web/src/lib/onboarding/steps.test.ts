import { describe, expect, it } from "vitest";
import { APP_SETUP_PATHS, offerSetup, setupSteps, showGettingStarted } from "./steps";

const none = { instruments: 0, sessions: 0, accounts: 0, riskSet: false, models: 0 };

describe("Getting started steps (3R-iv)", () => {
  it("lists sessions, instruments, account, risk and model in order, each on the page that completes it; no first-trade step until Phase 4", () => {
    const steps = setupSteps(none);
    expect(steps.map((s) => s.id)).toEqual(["sessions", "instruments", "account", "risk", "model"]);
    expect(steps.map((s) => s.href)).toEqual([APP_SETUP_PATHS.sessions, APP_SETUP_PATHS.instruments, APP_SETUP_PATHS.addAccount, APP_SETUP_PATHS.risk, APP_SETUP_PATHS.models]);
    expect(steps.every((s) => !s.done)).toBe(true);
  });

  it("ticks each step from its own data", () => {
    const done = (patch: Partial<typeof none>) => setupSteps({ ...none, ...patch }).filter((s) => s.done).map((s) => s.id);
    expect(done({ sessions: 5 })).toEqual(["sessions"]);
    expect(done({ instruments: 2 })).toEqual(["instruments"]);
    expect(done({ accounts: 1 })).toEqual(["account"]);
    expect(done({ riskSet: true })).toEqual(["risk"]);
    expect(done({ models: 1 })).toEqual(["model"]);
  });

  it("the London/NY FX setup fills everything but the account; it's offered while a step it covers is left", () => {
    const steps = setupSteps({ instruments: 2, sessions: 5, accounts: 0, riskSet: true, models: 3 });
    expect(steps.filter((s) => !s.done).map((s) => s.id)).toEqual(["account"]);
    expect(offerSetup(steps)).toBe(false);
    expect(offerSetup(setupSteps(none))).toBe(true);
    expect(offerSetup(setupSteps({ ...none, instruments: 2, sessions: 5, riskSet: true }))).toBe(true);
  });

  it("shows while any step is left and it isn't dismissed", () => {
    expect(showGettingStarted(setupSteps(none), false)).toBe(true);
    expect(showGettingStarted(setupSteps(none), true)).toBe(false);
    expect(showGettingStarted(setupSteps({ instruments: 1, sessions: 1, accounts: 1, riskSet: true, models: 1 }), false)).toBe(false);
  });
});
