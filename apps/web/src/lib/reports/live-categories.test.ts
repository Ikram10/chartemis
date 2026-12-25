import { describe, expect, it } from "vitest";
import type { LibraryCategory } from "@chartemis/core";
import { FIELD_REPORTS, reportCategories, tagDescriptions } from "./live-categories";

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
  it("your categories in order, then Mistakes ranked by cost; archived ones left out", () => {
    const c = reportCategories(library);
    expect(c.map((x) => x.label)).toEqual(["Setups", "News", "Mistakes"]);
    expect(c.map((x) => x.mistakes)).toEqual([undefined, undefined, true]);
  });

  it("Model, window and session lead to the reports that already cover them", () => {
    expect(FIELD_REPORTS).toEqual({ model: "models", window: "day-time", session: "day-time" });
  });

  it("descriptions by category and value, archived categories included (a past trade keeps its tags)", () => {
    expect(tagDescriptions(library)).toMatchObject({ "c-old:Old tag": "About Old", "c-mis:Mistakes tag": "About Mistakes" });
  });
});
