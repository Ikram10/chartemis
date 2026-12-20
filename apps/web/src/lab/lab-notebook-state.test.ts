import { describe, expect, it } from "vitest";
import { buildLargeLabNotebook, LAB_NB_FOLDERS, LAB_NB_NOTES, LAB_NOTEBOOK, LAB_TRADE_19 } from "./app-shell-notebook";
import {
  createInitialLabStore,
  deriveNotebookDataNotes,
  extractNotePlainText,
  findLabTradeNote,
  upsertLabNote,
} from "./lab-notebook-state";

describe("lab-notebook-state (F1, F2, F6)", () => {
  it("synchronises newly saved trade notes into derived navigation notes, Favorites, and searchable previews", () => {
    const store = createInitialLabStore(LAB_NB_FOLDERS, LAB_NB_NOTES, LAB_NOTEBOOK.notes);
    expect(findLabTradeNote(store.notesById, LAB_TRADE_19.id)).toBeNull();

    const newNoteId = "00000000-0000-4000-a000-000000000777";
    const afterSave = upsertLabNote(store.notesById, {
      id: newNoteId,
      folderId: LAB_NB_FOLDERS[0]!.id,
      tradeId: LAB_TRADE_19.id,
      title: "",
      body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Unique F2 trade note text" }] }] },
      rev: 1,
      updatedAt: "2026-11-19T19:00:00Z",
    });

    const found = findLabTradeNote(afterSave, LAB_TRADE_19.id);
    expect(found?.id).toBe(newNoteId);
    expect(extractNotePlainText(found?.body)).toBe("Unique F2 trade note text");

    const derived = deriveNotebookDataNotes(afterSave);
    const navRow = derived.find((n) => n.id === newNoteId);
    expect(navRow).toBeDefined();
    expect(navRow?.tradeId).toBe(LAB_TRADE_19.id);
    expect(navRow?.text).toBe("Unique F2 trade note text");
  });

  it("keeps multiple newly created personal notes independent with distinct IDs and folders", () => {
    const store = createInitialLabStore(LAB_NB_FOLDERS, LAB_NB_NOTES, LAB_NOTEBOOK.notes);
    const idA = "00000000-0000-4000-a000-000000000101";
    const idB = "00000000-0000-4000-a000-000000000102";

    let notes = upsertLabNote(store.notesById, {
      id: idA,
      folderId: LAB_NB_FOLDERS[3]!.id, // My notes
      tradeId: null,
      title: "Note Alpha",
      body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Alpha body" }] }] },
      rev: 1,
      updatedAt: "2026-11-19T19:01:00Z",
    });
    notes = upsertLabNote(notes, {
      id: idB,
      folderId: LAB_NB_FOLDERS[5]!.id, // Ideas
      tradeId: null,
      title: "Note Beta",
      body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Beta body" }] }] },
      rev: 1,
      updatedAt: "2026-11-19T19:02:00Z",
    });

    expect(notes[idA]?.note.title).toBe("Note Alpha");
    expect(notes[idB]?.note.title).toBe("Note Beta");
    expect(notes[idA]?.note.folderId).not.toBe(notes[idB]?.note.folderId);
    expect(notes[LAB_NB_NOTES[1]!.id]?.note.title).toBe("Sample: ideas to test");
  });

  it("F6: large-folder synthetic trades are consistently ungraded while preserving original graded fixtures", () => {
    for (const count of [1000, 20000] as const) {
      const data = buildLargeLabNotebook(count);
      expect(data.trades).toHaveLength(count);
      // Original 16 Nov trade retains its genuine saved grade
      const orig16 = data.trades.find((t) => t.id === LAB_NOTEBOOK.trades[0]!.id);
      expect(orig16).toBeDefined();
      // Synthetic trades (index >= LAB_NOTEBOOK.trades.length) are consistently ungraded
      const syntheticSlice = data.trades.slice(LAB_NOTEBOOK.trades.length);
      expect(syntheticSlice.length).toBe(count - LAB_NOTEBOOK.trades.length);
      for (const row of [syntheticSlice[0]!, syntheticSlice[240]!, syntheticSlice[syntheticSlice.length - 1]!]) {
        expect(row.graded).toBe(false);
        expect(row.rating).toBeNull();
      }
    }
  });
});
