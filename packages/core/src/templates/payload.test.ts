import { describe, expect, it } from "vitest";
import { MODEL_TEMPLATES } from "./models";
import { setupPayload, SETUP_TEMPLATES, templatePayload } from "./payload";
import { TAG_LIBRARY_TEMPLATE } from "./tags";
import { INSTRUMENTS_TEMPLATE_LONDON_NY, INSTRUMENTS_TEMPLATE_US_INDICES, TRADING_TEMPLATE_LONDON_NY, TRADING_TEMPLATE_US_INDICES } from "./trading";
import { instrumentIssues, settingsIssues } from "../settings/problems";

describe("templatePayload", () => {
  it("keeps every active group and rule of the template, in order", () => {
    for (const t of MODEL_TEMPLATES) {
      const p = templatePayload(t.key);
      expect(p.name).toBe(t.name);
      expect(p.passMark).toBe(t.passMark);
      expect(p.description).toBe(t.description);
      expect(p.minR).toBe(t.minR);
      expect(p.groups.map((g) => [g.key, g.title, g.graded])).toEqual(t.groups.map((g) => [g.id, g.title, g.graded]));
      expect(p.groups.flatMap((g) => g.rules.map((r) => r.detail ?? null))).toEqual(t.groups.flatMap((g) => g.rules.map((r) => r.detail ?? null)));
      expect(p.groups.flatMap((g) => g.rules.map((r) => [r.key, r.text, r.kind, r.appliesTo, r.mistakeTag]))).toEqual(
        t.groups.flatMap((g) => g.rules.map((r) => [r.id, r.text, r.kind, r.appliesTo, r.mistakeTagId])),
      );
    }
  });

  it("brings only the tags that apply to the model", () => {
    const smc = templatePayload("smc");
    const mistakes = smc.categories.find((c) => c.key === "mistakes")!;
    expect(mistakes.tags.map((t) => t.value)).not.toContain("dual sweep violation");
    expect(smc.categories.map((c) => c.key)).not.toContain("slq-trend");
    const slq = templatePayload("slq");
    expect(slq.categories.map((c) => c.key)).toContain("slq-trend");
    expect(slq.categories.map((c) => c.key)).not.toContain("trend");
  });

  it("every rule's Mistakes tag comes with the model", () => {
    for (const t of MODEL_TEMPLATES) {
      const p = templatePayload(t.key);
      const keys = new Set(p.categories.filter((c) => c.kind === "mistakes").flatMap((c) => c.tags.map((tag) => tag.key)));
      for (const r of p.groups.flatMap((g) => g.rules)) if (r.mistakeTag) expect(keys.has(r.mistakeTag), `${t.key} ${r.key}`).toBe(true);
    }
  });
});

describe("setupPayload", () => {
  it("London/NY FX has the three models and, between them, the whole tag library", () => {
    const setup = setupPayload("london-ny-fx");
    expect(setup.models.map((m) => m.templateKey)).toEqual(["slq", "smc", "smc-2-0"]);
    const tags = new Set(setup.models.flatMap((m) => m.categories.flatMap((c) => c.tags.map((t) => t.key))));
    expect([...tags].sort()).toEqual(TAG_LIBRARY_TEMPLATE.flatMap((c) => c.tags.map((t) => t.id)).sort());
    expect(SETUP_TEMPLATES[0]!.label).not.toMatch(/ikram/i);
  });

  it("London/NY FX brings the trading template and its instruments, without sources", () => {
    const { trading } = setupPayload("london-ny-fx");
    expect(trading.templateKey).toBe("london-ny-fx");
    expect(JSON.stringify(trading)).not.toMatch(/"src"/);
    expect(settingsIssues(trading.settings)).toEqual([]);
    expect(trading.settings.risk).toEqual(TRADING_TEMPLATE_LONDON_NY.risk);
    expect(trading.settings.sessions.map((s) => [s.id, s.start, s.end, s.entriesAllowed])).toEqual(
      TRADING_TEMPLATE_LONDON_NY.sessions.map((s) => [s.id, s.start, s.end, s.entriesAllowed]),
    );
    expect(trading.settings.news).toEqual(TRADING_TEMPLATE_LONDON_NY.news);
    expect(trading.instruments.map((i) => i.symbol)).toEqual(INSTRUMENTS_TEMPLATE_LONDON_NY.map((i) => i.symbol));
    expect(SETUP_TEMPLATES[0]!.description).not.toMatch(/later update/);
  });

  it("US Indices / Futures brings valid CME futures specs & NY RTH sessions with zero invented models (P1-7 / C7)", () => {
    const setup = setupPayload("us-indices-futures");
    expect(setup.models).toEqual([]);
    expect(setup.trading.templateKey).toBe("us-indices-futures");
    expect(settingsIssues(setup.trading.settings)).toEqual([]);
    expect(instrumentIssues(INSTRUMENTS_TEMPLATE_US_INDICES)).toEqual([]);
    expect(setup.trading.settings.timeZone).toBe("America/New_York");
    expect(setup.trading.settings.risk).toEqual(TRADING_TEMPLATE_US_INDICES.risk);
    // Ikram, 11 Dec 2026: specs and sessions only, no risk or news rule (non-negotiable 1).
    const { orderType, stopNeverWidened, ...numeric } = TRADING_TEMPLATE_US_INDICES.risk;
    expect(Object.values(numeric).every((v) => v === null)).toBe(true);
    expect([orderType, stopNeverWidened]).toEqual(["any", false]);
    expect(TRADING_TEMPLATE_US_INDICES.news.releases).toEqual([]);
    expect(TRADING_TEMPLATE_US_INDICES.news.cancelPendingMinutesBefore).toBeNull();
    expect(setup.trading.instruments.map((i) => i.symbol)).toEqual(["MES", "MNQ", "ES", "NQ"]);
  });
});
