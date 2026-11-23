import { describe, expect, it } from "vitest";
import { FOLDERS } from "./notebook-data";

describe("Notebook folders", () => {
  it("My notes is a built-in system folder of kind free (Ikram, 23 Nov 2026)", () => {
    const myNotes = FOLDERS.find((f) => f.id === "my-notes")!;
    expect(myNotes.kind).toBe("free");
    expect(myNotes.system).toBe(true);
  });
});
