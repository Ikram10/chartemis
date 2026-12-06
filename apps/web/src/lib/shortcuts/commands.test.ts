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

  it("pauses letter shortcuts in fields, with modifiers and on pages with their own keys", () => {
    expect(shortcutAllowed(plain, null, false)).toBe(true);
    expect(shortcutAllowed({ ...plain, ctrlKey: true }, null, false)).toBe(false);
    expect(shortcutAllowed(plain, null, true)).toBe(false);
    const field = { isContentEditable: false, closest: (s: string) => (s.includes("input") ? {} : null) };
    expect(shortcutAllowed(plain, field as unknown as EventTarget, false)).toBe(false);
  });
});
