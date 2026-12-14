import { beforeEach, expect, it, vi } from "vitest";
import { listAttachments, registerAttachment } from "./actions";

const owner = { kind: "trade", id: "00000000-0000-4000-8000-000000000001" };
const id = "00000000-0000-4000-8000-000000000002";
const user = "00000000-0000-4000-8000-000000000003";
const row = { id, path: `${user}/${id}.png`, mime: "image/png", size_bytes: 81, created_at: "2026-12-14T10:00:00Z" };
const rpc = vi.fn(async () => ({ error: null }));
const createSignedUrl = vi.fn(async () => ({ data: { signedUrl: "preview" } }));
const createSignedUrls = vi.fn(async () => ({ data: [{ path: row.path, signedUrl: "listed" }] }));
const query = {
  select: () => query,
  eq: () => query,
  order: () => query,
  limit: async () => ({ data: [row] }),
  maybeSingle: async () => ({ data: row }),
};
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/user", () => ({ requireUser: async () => ({ id: user }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc, from: () => query, storage: { from: () => ({ createSignedUrl, createSignedUrls }) } }),
}));

beforeEach(() => { vi.clearAllMocks(); });

it("registers the veiled upload without signing anything until the gallery requests the list", async () => {
  expect(await registerAttachment(id, row.mime, owner, { veiled: true })).toEqual({
    ok: true, item: { id, url: null, size: 81, mime: row.mime, createdAt: row.created_at },
  });
  expect(rpc).toHaveBeenCalledWith("register_attachment", { p_id: id, p_ext: "png", p_owner: owner });
  expect(createSignedUrl).not.toHaveBeenCalled();
  expect(createSignedUrls).not.toHaveBeenCalled();
  expect(await listAttachments(owner)).toMatchObject({ ok: true, items: [{ id, url: "listed" }] });
  expect(createSignedUrls).toHaveBeenCalledWith([row.path], 3600);
});

it("continues to sign ordinary uploads immediately", async () => {
  expect(await registerAttachment(id, row.mime, owner)).toMatchObject({ ok: true, item: { id, url: "preview" } });
  expect(createSignedUrl).toHaveBeenCalledWith(row.path, 3600);
});
