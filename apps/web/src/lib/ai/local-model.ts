/**
 * The debrief's call to Ollama on this PC. It runs in the browser, only after a click: the server can't
 * reach the PC, and nothing typed leaves it. Chrome asks once before a site may reach apps on the device.
 */
import { readDebrief, type DebriefRequest, type DebriefSuggestions } from "@chartemis/core";
import type { DebriefSettings } from "./debrief-settings";

export type DebriefFailure = "address" | "closed" | "not-allowed" | "blocked" | "no-model" | "slow" | "unusable" | "failed" | "cancelled";
export type DebriefAnswer = { readonly ok: true; readonly suggestions: DebriefSuggestions; readonly seconds: number } | { readonly ok: false; readonly reason: DebriefFailure };

/** The browser's own fetch and permission, replaceable in tests. */
export interface Net {
  readonly fetch: typeof fetch;
  readonly permission: () => Promise<PermissionState | null>;
}

const BROWSER: Net = {
  fetch: (input, init) => fetch(input, init),
  permission: async () => {
    try {
      return (await navigator.permissions.query({ name: "loopback-network" as PermissionName })).state;
    } catch {
      return null; // A browser without this permission.
    }
  },
};

/** A first answer also loads the model into memory. */
const TIMEOUT_MS = 120_000;
/** Chrome's sign that a secure page means to reach this device. */
const ON_THIS_PC = { targetAddressSpace: "loopback" } as RequestInit;

/** The address must be on this PC, so what you type stays on it. */
export function addressProblem(address: string): string | null {
  const problem = "Use an address on this PC, such as http://127.0.0.1:11434.";
  try {
    const url = new URL(address.trim());
    const local = url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost");
    return local && url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password ? null : problem;
  } catch {
    return problem;
  }
}

type Call = { readonly ok: true; readonly body: Readonly<Record<string, unknown>> } | { readonly ok: false; readonly reason: DebriefFailure };

async function call(settings: DebriefSettings, path: string, init: RequestInit, signal: AbortSignal | undefined, net: Net): Promise<Call> {
  if (addressProblem(settings.address)) return { ok: false, reason: "address" };
  const base = new URL(settings.address.trim()).origin;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const res = await net.fetch(base + path, { ...ON_THIS_PC, ...init, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    const body: unknown = await res.json().catch((e: unknown) => {
      if (e instanceof DOMException) throw e; // Stopped part way through the answer.
      return null;
    });
    if (res.status === 403) return { ok: false, reason: "not-allowed" };
    if (res.status === 404) return { ok: false, reason: "no-model" };
    if (!res.ok || typeof body !== "object" || body === null) return { ok: false, reason: "failed" };
    return { ok: true, body: body as Record<string, unknown> };
  } catch (e) {
    if (signal?.aborted) return { ok: false, reason: "cancelled" };
    if (e instanceof DOMException && e.name === "TimeoutError") return { ok: false, reason: "slow" };
    // The browser gives one error for every refusal. Ollama answers a request whose reply the page can't read
    // even when this page isn't on its list, so an answer there means it is running.
    const running = await net.fetch(`${base}/`, { ...ON_THIS_PC, mode: "no-cors", signal: AbortSignal.timeout(5000) }).then(
      () => true,
      () => false,
    );
    if (running) return { ok: false, reason: "not-allowed" };
    return { ok: false, reason: (await net.permission()) === "denied" ? "blocked" : "closed" };
  }
}

/** One debrief through the model, checked against your lists and your lines. */
export async function askLocalModel(settings: DebriefSettings, request: DebriefRequest, lines: string, signal?: AbortSignal, net: Net = BROWSER): Promise<DebriefAnswer> {
  const started = performance.now();
  const got = await call(
    settings,
    "/api/chat",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: settings.model.trim(),
        think: false,
        stream: false,
        keep_alive: "15m",
        format: request.schema,
        options: { temperature: 0, seed: 1, num_ctx: request.context, num_predict: 1500 },
        messages: [
          { role: "system", content: request.prompt },
          { role: "user", content: lines },
        ],
      }),
    },
    signal,
    net,
  );
  if (!got.ok) return got;
  const content = (got.body.message as { content?: unknown } | undefined)?.content;
  const suggestions = readDebrief(typeof content === "string" ? content : "", request, lines);
  return suggestions ? { ok: true, suggestions, seconds: (performance.now() - started) / 1000 } : { ok: false, reason: "unusable" };
}

/** Settings → Debrief → Test: is Ollama there, is the model downloaded, and does a sample come back usable? */
export async function testLocalModel(settings: DebriefSettings, sample: { readonly request: DebriefRequest; readonly lines: string }, net: Net = BROWSER): Promise<DebriefAnswer> {
  const got = await call(settings, "/api/tags", {}, undefined, net);
  if (!got.ok) return got.reason === "no-model" ? { ok: false, reason: "failed" } : got;
  const names = Array.isArray(got.body.models) ? got.body.models.map((m: unknown) => (m as { name?: unknown } | null)?.name) : [];
  const wanted = settings.model.trim();
  if (!names.includes(wanted) && !names.includes(`${wanted}:latest`)) return { ok: false, reason: "no-model" };
  return askLocalModel(settings, sample.request, sample.lines, undefined, net);
}
