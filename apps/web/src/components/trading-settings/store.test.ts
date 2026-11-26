import { INSTRUMENTS_TEMPLATE_LONDON_NY, TRADING_TEMPLATE_LONDON_NY as T, emptyTradingSettings } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { createSettingsStore, pageOf, type SettingsBackend } from "./store";

const backend: SettingsBackend = {
  local: true,
  basePath: "/lab/settings",
  saveSettings: async () => ({ ok: true, rev: 2 }),
  saveInstruments: async () => ({ ok: true, rev: 2 }),
};
const template = { key: "london-ny-fx", label: "London/NY FX", settings: T, instruments: INSTRUMENTS_TEMPLATE_LONDON_NY };
const store = (settings = T, instruments = INSTRUMENTS_TEMPLATE_LONDON_NY.map((i) => ({ ...i, archived: false }))) =>
  createSettingsStore({ settings, instruments, revs: { settings: 1, instruments: 1 }, template }, backend);

describe("trading settings store", () => {
  it("removing a session turns off a late-release rule that used it, and Undo brings both back", () => {
    const s = store();
    s.getState().change("sessions", (x) => ({ ...x, sessions: x.sessions.filter((y) => y.id !== "lull") }), "London Lull removed.");
    expect(s.getState().settings.news.lateRelease).toBeNull();
    expect(s.getState().announcement).toContain("late-release rule on News");
    s.getState().undoLast("sessions");
    expect(s.getState().settings.sessions.some((y) => y.id === "lull")).toBe(true);
    expect(s.getState().settings.news.lateRelease).toEqual(T.news.lateRelease);
  });

  it("turning off entries on the blocked session turns the late-release rule off too, so saving never stops", () => {
    const s = store();
    s.getState().change("sessions", (x) => ({ ...x, sessions: x.sessions.map((y) => (y.id === "newYork" ? { ...y, entriesAllowed: false } : y)) }), "No entries in New York.");
    expect(s.getState().settings.news.lateRelease).toBeNull();
    expect(s.getState().status.settings).not.toBe("invalid");
  });

  it("the Sessions template on a new user leaves no broken late-release rule", () => {
    const s = store({ ...emptyTradingSettings("Europe/London"), news: { ...T.news, lateRelease: { fromSessionId: "a", blocksSessionId: "b" } } });
    s.getState().applyTemplate("sessions");
    expect(s.getState().settings.sessions).toEqual(T.sessions);
    expect(s.getState().settings.news.lateRelease).toBeNull();
  });

  it("the instruments template merges: same symbol keeps your id, yours it lacks are archived, never deleted", () => {
    const s = store(T, [
      { ...INSTRUMENTS_TEMPLATE_LONDON_NY[0]!, id: "mine-eurusd", pipSize: 0.001, archived: false },
      { id: "xau", symbol: "XAUUSD", label: "Gold", assetClass: "commodity", pipSize: 0.1, pipValue: { kind: "fixed", amount: 10 }, archived: false },
    ]);
    s.getState().applyTemplate("instruments");
    const rows = s.getState().instruments;
    expect(rows.find((r) => r.symbol === "EURUSD")).toMatchObject({ id: "mine-eurusd", pipSize: 0.0001, archived: false });
    expect(rows.find((r) => r.symbol === "USDCAD")?.archived).toBe(false);
    expect(rows.find((r) => r.symbol === "XAUUSD")?.archived).toBe(true);
  });

  it("starting from the template when it already matches changes nothing and adds no Undo", () => {
    const s = store();
    s.getState().applyTemplate("risk");
    expect(s.getState().undo.risk).toEqual([]);
  });

  it("each problem field belongs to its page", () => {
    expect(["risk.maxRiskPct", "risk.drawdown.trigger", "session:x", "window:y", "timeZone", "anchorZone", "news:us-cpi", "news.late", "instrument:a:pipSize"].map(pageOf)).toEqual([
      "risk",
      "risk",
      "sessions",
      "sessions",
      "sessions",
      "sessions",
      "news",
      "news",
      "instruments",
    ]);
  });
});
