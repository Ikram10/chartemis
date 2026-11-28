import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { isCronAuthorised } from "./cron";

const SECRET = "a-long-enough-cron-secret";

describe("cron authorisation", () => {
  it("accepts only the exact Bearer secret", () => {
    expect(isCronAuthorised(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(isCronAuthorised(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isCronAuthorised(SECRET, SECRET)).toBe(false);
    expect(isCronAuthorised(null, SECRET)).toBe(false);
  });
  it("fails closed with no secret or a short one", () => {
    expect(isCronAuthorised("Bearer ", undefined)).toBe(false);
    expect(isCronAuthorised("Bearer ", "")).toBe(false);
    expect(isCronAuthorised("Bearer short", "short")).toBe(false);
  });
  it("every route under /api/cron/ checks it (the proxy lets those paths through without a session)", () => {
    const root = fileURLToPath(new URL("../../app/api/cron/", import.meta.url));
    const routes: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = path.join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/^route\.(ts|tsx|js)$/.test(name)) routes.push(p);
      }
    };
    walk(root);
    expect(routes.length).toBeGreaterThan(0);
    for (const r of routes) expect(readFileSync(r, "utf8"), r).toMatch(/isCronAuthorised\(/);
  });
});
