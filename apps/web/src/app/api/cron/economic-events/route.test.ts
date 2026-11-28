import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const run = vi.fn();
const end = vi.fn(async () => {});
const writerFactory = vi.fn((url: string) => ({ url, write: vi.fn(), end }));
vi.mock("@/lib/calendar/job", () => ({ runCalendarJob: (...a: unknown[]) => run(...a) }));
vi.mock("@/lib/calendar/sources", () => ({ fetchSource: vi.fn() }));
vi.mock("@/lib/calendar/writer", () => ({ calendarWriter: (url: string) => writerFactory(url) }));

const SECRET = "a-long-enough-cron-secret";
const call = async (auth?: string) => {
  const { GET } = await import("./route");
  return GET(new Request("https://example.test/api/cron/economic-events", { headers: auth ? { authorization: auth } : {} }));
};

describe("GET /api/cron/economic-events", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("CALENDAR_DB_URL", "postgres://calendar_writer:pw@pooler.test:6543/postgres");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    run.mockReset();
    end.mockClear();
    writerFactory.mockClear();
  });

  it("401 without the secret, and the job never runs", async () => {
    for (const auth of [undefined, "Bearer wrong", SECRET]) {
      const res = await call(auth);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorised" });
    }
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("500 when the database URL is missing or unreadable, without echoing it", async () => {
    vi.stubEnv("CALENDAR_DB_URL", "");
    let res = await call(`Bearer ${SECRET}`);
    expect([res.status, await res.json()]).toEqual([500, { error: "Database not configured" }]);
    vi.stubEnv("CALENDAR_DB_URL", "postgres://calendar_writer:secretpw@");
    writerFactory.mockImplementationOnce(() => {
      throw new Error("Invalid URL postgres://calendar_writer:secretpw@");
    });
    res = await call(`Bearer ${SECRET}`);
    const body = JSON.stringify(await res.json());
    expect(res.status).toBe(500);
    expect(body).not.toMatch(/secretpw/);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/secretpw/);
  });

  it("200 when every source refreshed, 502 with the report otherwise; the connection is always closed", async () => {
    run.mockResolvedValueOnce([{ source: "bls", ok: true, events: 3, stored: 3, skipped: [], error: null }]);
    let res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    run.mockResolvedValueOnce([
      { source: "bls", ok: false, events: 0, stored: null, skipped: [], error: "www.bls.gov answered 403" },
      { source: "bea", ok: true, events: 4, stored: 4, skipped: [{ reason: "x", text: "y" }], error: null },
    ]);
    res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(502);
    expect((await res.json()).sources).toEqual([
      { source: "bls", ok: false, events: 0, stored: null, skipped: 0, error: "www.bls.gov answered 403" },
      { source: "bea", ok: true, events: 4, stored: 4, skipped: 1, error: null },
    ]);
    expect(end).toHaveBeenCalledTimes(2);
  });
});
