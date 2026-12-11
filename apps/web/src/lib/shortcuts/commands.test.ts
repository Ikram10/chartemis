import { describe, expect, it } from "vitest";
import { CHORD_KEYS, commandsFor, matchCommands, SINGLE_KEYS, shortcutAllowed } from "./commands";

const plain = { ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false };

describe("commands", () => {
  it("gives each variant its own links", () => {
    expect(commandsFor("app").find((c) => c.id === "dashboard")!.href).toBe("/");
    expect(commandsFor("lab").every((c) => c.href.startsWith("/lab/"))).toBe(true);
  });

  it("maps every shortcut to a command, and shows its keys", () => {
    const list = commandsFor("app");
    for (const [key, id] of Object.entries(SINGLE_KEYS)) expect(list.find((c) => c.id === id)!.keys).toBe(key.toUpperCase());
    for (const [key, id] of Object.entries(CHORD_KEYS)) expect(list.find((c) => c.id === id)!.keys).toBe(`G ${key.toUpperCase()}`);
  });

  it("finds by any word, in any order", () => {
    const list = commandsFor("app");
    expect(matchCommands(list, "stop daily").map((c) => c.id)).toEqual(["risk"]);
    expect(matchCommands(list, "").length).toBe(list.length);
    expect(matchCommands(list, "zzz")).toEqual([]);
  });

  it("registers all core live routes including Weekly review (G W), Tags, bucket reports, tools, and Backtest sub-routes (P1-1)", () => {
    const hrefs = new Set(commandsFor("app").map((c) => c.href));
    for (const expected of [
      "/review",
      "/today/close",
      "/trades/day",
      "/trades/week",
      "/models/new",
      "/notebook/templates",
      "/progress/edit",
      "/reports/tags",
      "/reports/day-time",
      "/reports/symbols",
      "/reports/grades",
      "/reports/risk",
      "/reports/wins-losses",
      "/reports/psychology",
      "/reports/compare",
      "/reports/what-if",
      "/reports/pivot",
      "/reports/custom-stats",
      "/backtest/new",
      "/backtest/compare",
      "/backtest/stats",
      "/settings/accounts/add",
    ]) {
      expect(hrefs.has(expected), `missing ${expected}`).toBe(true);
    }
    expect(CHORD_KEYS.w).toBe("review");
  });

  it("pauses letter shortcuts in fields, with modifiers and on pages with their own keys", () => {
    expect(shortcutAllowed(plain, null, false)).toBe(true);
    expect(shortcutAllowed({ ...plain, ctrlKey: true }, null, false)).toBe(false);
    expect(shortcutAllowed(plain, null, true)).toBe(false);
    const field = { isContentEditable: false, closest: (s: string) => (s.includes("input") ? {} : null) };
    expect(shortcutAllowed(plain, field as unknown as EventTarget, false)).toBe(false);
  });
});
