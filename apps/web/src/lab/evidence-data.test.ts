import { describe, expect, it } from "vitest";
import { LAB_FILTER_SOURCES } from "./filter-data";
import { LAB_MISTAKE_IDS, labEvidenceView } from "./evidence-data";
import { labEvidenceTrades } from "./reports-figures";

/** N05 review (Codex, 15 Dec): "Open in Trades" must keep the sheet's population, never widen it. */
const ids = (view: ReturnType<typeof labEvidenceView>) => view?.evidence.rows.map((r) => r.id) ?? [];
const destination = (href: string) => new URL(href, "https://lab.test").searchParams;
const RULES = (LAB_FILTER_SOURCES.rules ?? []).map((r) => r.id);
const TAGS = Object.values(LAB_MISTAKE_IDS);

describe("Open in Trades keeps the evidence's population", () => {
  it("adds the evidence itself and never a rule_missed or tag choice", () => {
    const rule = labEvidenceView(new URLSearchParams(`evidence=rule:${RULES[0]}&rule_missed=${RULES[1]}&range=all`));
    const p = destination(rule!.tradesHref);
    expect(p.getAll("rule_missed")).toEqual([RULES[1]]);
    expect(p.get("evidence")).toBe(`rule:${RULES[0]}`);
    expect(p.get("range")).toBe("all");

    const tag = labEvidenceView(new URLSearchParams(`evidence=tag:${TAGS[0]}&tag=${TAGS[1]}`));
    expect(destination(tag!.tradesHref).getAll("tag")).toEqual([TAGS[1]]);
  });

  it("lists exactly the sheet's trades, within the page's filters, for every rule and Mistakes tag", () => {
    const cases = [
      ...RULES.flatMap((r) => ["", `&rule_missed=${RULES.find((o) => o !== r)}`, "&side=long"].map((extra) => `evidence=rule:${r}${extra}`)),
      ...TAGS.flatMap((t) => ["", `&tag=${TAGS.find((o) => o !== t)}`, "&side=short"].map((extra) => `evidence=tag:${t}${extra}`)),
    ];
    for (const query of cases) {
      const params = new URLSearchParams(query);
      const view = labEvidenceView(params);
      expect(view, query).not.toBeNull();
      const there = labEvidenceView(destination(view!.tradesHref));
      expect(ids(there), query).toEqual(ids(view));
      const scope = new Set(labEvidenceTrades(params).map((t) => t.id));
      for (const id of ids(view)) expect(scope.has(id), query).toBe(true);
    }
  });

  it("a second Mistake on the page narrows, where appending it to tag= would have widened", () => {
    const chased = LAB_MISTAKE_IDS["market chased"];
    const preTarget = LAB_MISTAKE_IDS["pre-target exit"];
    expect(ids(labEvidenceView(new URLSearchParams(`evidence=tag:${chased}`)))).toEqual(["3-nov"]);
    expect(ids(labEvidenceView(new URLSearchParams(`evidence=tag:${chased}&tag=${preTarget}`)))).toEqual([]);
  });
});
