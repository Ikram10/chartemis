import { describe, expect, it } from "vitest";
import type { LibraryCategory } from "@chartemis/core";
import type { LiveTrade } from "@/lib/analytics/dataset";
import { reportCategories, tagDescriptions } from "./live-categories";

const category = (id: string, label: string, kind: LibraryCategory["kind"], extra: Partial<LibraryCategory> = {}): LibraryCategory => ({
  id,
  label,
  kind,
  pickOne: false,
  required: false,
  archived: false,
  models: [],
  noModel: true,
  tags: [{ id: `${id}-t`, value: `${label} tag`, description: `About ${label}`, archived: false, models: [], noModel: true }],
  ...extra,
});

const library = [category("c-mis", "Mistakes", "mistakes"), category("c-set", "Setups", "setups"), category("c-old", "Old", "custom", { archived: true }), category("c-news", "News", "custom")];

describe("the live Reports menu's tag reports (5C-ii)", () => {
  it("Model first, your categories in order, window and session, then Mistakes; archived ones left out", () => {
    expect(reportCategories(library, []).map((c) => c.label)).toEqual(["Model", "Setups", "News", "Execution window", "Session", "Mistakes"]);
  });

  it("Mistakes rank by cost; the fields have their none bucket", () => {
    const c = reportCategories(library, []);
    expect(c.find((x) => x.id === "c-mis")!.mistakes).toBe(true);
    expect(c.find((x) => x.id === "c-set")!.mistakes).toBeUndefined();
    expect(c.find((x) => x.id === "model")!.noneLabel).toBe("No model");
    expect(c.find((x) => x.id === "window")!.noneLabel).toBe("No window");
    expect(c.find((x) => x.id === "session")!.noneLabel).toBe("No session");
  });

  it("reads a model's name, and a field's value, from the trade", () => {
    const c = reportCategories(library, [{ id: "m1", name: "SLQ" }]);
    const model = c.find((x) => x.id === "model")!;
    const t = { model: "m1", session: "london", window: null } as unknown as LiveTrade;
    expect(model.valuesOf!(t)).toEqual(["m1"]);
    expect(model.labelOf!("m1")).toBe("SLQ");
    expect(model.labelOf!("gone")).toBe("Deleted model");
    expect(c.find((x) => x.id === "session")!.valuesOf!(t)).toEqual(["london"]);
    expect(c.find((x) => x.id === "window")!.valuesOf!(t)).toEqual([]);
  });

  it("descriptions by category and value, archived categories included (a past trade keeps its tags)", () => {
    expect(tagDescriptions(library)).toMatchObject({ "c-old:Old tag": "About Old", "c-mis:Mistakes tag": "About Mistakes" });
  });
});
