import { EMPTY_NOTE } from "@chartemis/core";
import { beforeEach, expect, it, vi } from "vitest";
import { saveNotebookDay } from "@/lib/journal/actions";
import { findTradeNote, saveNote } from "./actions";

const rpc = vi.fn();
const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select }));
const user = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/user", () => ({ requireUser: () => user() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, from }) }));

const tradeId = "11111111-1111-4111-8111-111111111111";
const noteId = "22222222-2222-4222-8222-222222222222";
const day = { plan: "draft", mood: null, sleep: null, confidence: null, note: null };

beforeEach(() => {
  vi.clearAllMocks();
  user.mockResolvedValue({ id: "B" });
});

it.each([0, 3])("rejects stale-tab journal and note saves even when rev %i matches", async (rev) => {
  expect(await saveNotebookDay("A", "2026-12-21", rev, day)).toMatchObject({ ok: false });
  expect(await saveNote("A", noteId, rev, { folderId: noteId, tradeId, title: "", body: EMPTY_NOTE })).toMatchObject({ ok: false });
  expect(rpc).not.toHaveBeenCalled();
});

it("saves a matching owner's daily entry", async () => {
  rpc.mockResolvedValueOnce({ data: 1, error: null });
  expect(await saveNotebookDay("B", "2026-12-21", 0, day)).toEqual({ ok: true, rev: 1 });
  expect(rpc).toHaveBeenCalledWith("save_daily_entry", { p_day: "2026-12-21", p_rev: 0, p: day });
});

it("requires a session and valid ID before reading a trade association", async () => {
  user.mockRejectedValueOnce(new Error("signed out"));
  await expect(findTradeNote(tradeId)).rejects.toThrow("signed out");
  expect(await findTradeNote("invalid")).toMatchObject({ ok: false });
  expect(from).not.toHaveBeenCalled();
});

it("only returns identity and trash status and never exposes database errors", async () => {
  maybeSingle.mockResolvedValueOnce({ data: { id: noteId, rev: 3, trashed_at: "2026-12-21", body: "private" }, error: null });
  expect(await findTradeNote(tradeId)).toEqual({ ok: true, note: { id: noteId, rev: 3, trashed: true } });
  expect(select).toHaveBeenCalledWith("id, rev, trashed_at");
  expect(eq).toHaveBeenCalledWith("trade_id", tradeId);
  maybeSingle.mockResolvedValueOnce({ error: { message: "private" } });
  const failure = await findTradeNote(tradeId);
  expect(failure.ok).toBe(false);
  expect(JSON.stringify(failure)).not.toContain("private");
});
