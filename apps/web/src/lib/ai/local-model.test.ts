import { debriefRequest, REVIEW_EMOTIONS, type TradingModel } from "@chartemis/core";
import { describe, expect, it, vi } from "vitest";
import { addressProblem, askLocalModel, testLocalModel, type Net } from "./local-model";

const model: TradingModel = {
  id: "m",
  name: "SLQ",
  description: "",
  passMark: null,
  minR: null,
  archived: false,
  groups: [{ id: "g", title: "Execution", graded: true, archived: false, rules: [{ id: "limit", text: "Limit order.", kind: "check", appliesTo: "always", mistakeTagId: null, archived: false }] }],
};
const request = debriefRequest({ model, categories: [] });
const settings = { on: true, model: "gemma4:12b", address: "http://127.0.0.1:11434" };
const answer = { note: "I chased it.", missed_rules: [{ rule: "R1", words: "market order" }], tags: [], emotion: "FOMO" };
const chat = (content: string) => Response.json({ message: { content } });
const net = (fetch: (url: string, init: RequestInit) => Promise<Response>, permission: PermissionState | null = null): Net => ({ fetch: vi.fn(fetch) as unknown as Net["fetch"], permission: async () => permission });
const refused = () => Promise.reject(new TypeError("Failed to fetch"));

describe("askLocalModel", () => {
  it("asks for an answer in the schema, with no thinking, and returns checked suggestions", async () => {
    const n = net(async () => chat(JSON.stringify(answer)));
    const got = await askLocalModel(settings, request, "chased it, market order", undefined, n);
    expect(got).toMatchObject({ ok: true, suggestions: { missed: [{ ruleId: "limit", words: "market order" }], emotion: REVIEW_EMOTIONS[7] } });
    const [url, init] = vi.mocked(n.fetch).mock.calls[0] as [string, RequestInit & { targetAddressSpace?: string }];
    expect(url).toBe("http://127.0.0.1:11434/api/chat");
    expect(init.targetAddressSpace).toBe("loopback");
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "gemma4:12b", think: false, stream: false, format: request.schema, messages: [{ role: "system" }, { role: "user", content: "chased it, market order" }] });
  });

  it("says the page isn't allowed when Ollama is running but refuses this address", async () => {
    const n = net((_, init) => (init.mode === "no-cors" ? Promise.resolve(new Response("")) : refused()));
    expect(await askLocalModel(settings, request, "x", undefined, n)).toEqual({ ok: false, reason: "not-allowed" });
  });

  it("says the browser blocked it when the permission was refused", async () => {
    expect(await askLocalModel(settings, request, "x", undefined, net(refused, "denied"))).toEqual({ ok: false, reason: "blocked" });
  });

  it("says Ollama is closed when nothing answers", async () => {
    expect(await askLocalModel(settings, request, "x", undefined, net(refused, "prompt"))).toEqual({ ok: false, reason: "closed" });
  });

  it("names a missing model, a slow answer, a cancelled one and an unusable one", async () => {
    const reasonFor = async (n: Net, signal?: AbortSignal) => {
      const r = await askLocalModel(settings, request, "x", signal, n);
      return r.ok ? "ok" : r.reason;
    };
    expect(await reasonFor(net(async () => Response.json({ error: "model 'gemma4:12b' not found" }, { status: 404 })))).toBe("no-model");
    expect(await reasonFor(net(() => Promise.reject(new DOMException("", "TimeoutError"))))).toBe("slow");
    expect(await reasonFor(net(async () => chat("sorry")))).toBe("unusable");
    expect(await reasonFor(net(async () => Response.json({ error: "out of memory" }, { status: 500 })))).toBe("failed");
    expect(await reasonFor(net(async () => new Response("<html>")))).toBe("failed");
    expect(await reasonFor(net(() => Promise.reject(new DOMException("", "AbortError"))), AbortSignal.abort())).toBe("cancelled");
  });

  it("never sends lines to an address off this PC", async () => {
    const n = net(async () => chat("{}"));
    expect(await askLocalModel({ ...settings, address: "https://example.com" }, request, "x", undefined, n)).toEqual({ ok: false, reason: "address" });
    expect(n.fetch).not.toHaveBeenCalled();
  });
});

describe("addressProblem", () => {
  it("accepts only an http address on this PC", () => {
    for (const ok of ["http://127.0.0.1:11434", "http://localhost:11434/"]) expect(addressProblem(ok)).toBeNull();
    for (const bad of ["", "localhost", "https://127.0.0.1:11434", "http://192.168.1.4:11434", "http://127.0.0.1.evil.com", "http://a:b@127.0.0.1:11434", "http://127.0.0.1:11434/v1"]) expect(addressProblem(bad)).not.toBeNull();
  });
});

describe("testLocalModel", () => {
  const sample = { request, lines: "chased it, market order" };
  it("passes each step and times the sample", async () => {
    const n = net(async (url) => (url.endsWith("/api/tags") ? Response.json({ models: [{ name: "gemma4:12b" }] }) : chat(JSON.stringify(answer))));
    expect(await testLocalModel(settings, sample, n)).toMatchObject({ ok: true });
  });
  it("stops at a missing model before running anything", async () => {
    const n = net(async () => Response.json({ models: [{ name: "llama3:latest" }] }));
    expect(await testLocalModel(settings, sample, n)).toEqual({ ok: false, reason: "no-model" });
    expect(n.fetch).toHaveBeenCalledTimes(1);
  });
  it("reads a name with no tag as latest", async () => {
    const n = net(async (url) => (url.endsWith("/api/tags") ? Response.json({ models: [{ name: "llama3:latest" }] }) : chat(JSON.stringify(answer))));
    expect(await testLocalModel({ ...settings, model: "llama3" }, sample, n)).toMatchObject({ ok: true });
  });
  it("reports an address that Ollama refuses", async () => {
    const n = net((_, init) => (init.mode === "no-cors" ? Promise.resolve(new Response("")) : refused()));
    expect(await testLocalModel(settings, sample, n)).toEqual({ ok: false, reason: "not-allowed" });
  });
});
