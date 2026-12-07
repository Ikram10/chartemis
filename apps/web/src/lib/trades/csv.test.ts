import { describe, expect, it } from "vitest";
import { LAB_LIST_ROWS } from "@/lab/app-shell-trades-list";
import { csvField, csvFileName, tradesCsv } from "./csv";
import type { TradeListRow } from "./mapping";

const parse = (csv: string) => csv.trimEnd().split("\r\n").map((l) => l.split(","));
const opts = { timeZone: "Europe/London", currencyOf: Object.fromEntries(LAB_LIST_ROWS.map((t) => [t.accountId, "USD"])), privacy: false };

describe("tradesCsv (V1.1 P1-12, F13)", () => {
  it("writes one line per trade under a header, in your zone, with stored grades", () => {
    const rows = parse(tradesCsv(LAB_LIST_ROWS, opts));
    const [header, ...body] = rows;
    expect(body).toHaveLength(LAB_LIST_ROWS.length);
    expect(header![0]).toBe("Opened (Europe/London)");
    const col = (name: string) => header!.indexOf(name);
    const netR = body.reduce((s, r) => s + Number(r[col("Net R")] || 0), 0);
    expect(netR).toBeCloseTo(10.57, 2);
    // Graded trades carry their stored verdict and score; the ungraded one has none.
    const ungraded = body.filter((r) => r[col("Graded")] === "No");
    expect(ungraded.length).toBe(LAB_LIST_ROWS.filter((t) => !t.graded).length);
    for (const r of ungraded) expect(r[col("Verdict")]).toBe("");
    expect(body.filter((r) => r[col("A+")] === "Yes")).toHaveLength(7);
    expect(body.every((r) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r[0]!))).toBe(true);
    // V1.2 P0-2: every size names its unit and every pip figure its step.
    expect(body.every((r) => r[col("Unit")] === "lot" && r[col("Step")] === "pip")).toBe(true);
  });

  it("leaves money and size out in privacy mode", () => {
    const [header] = parse(tradesCsv(LAB_LIST_ROWS, { ...opts, privacy: true }));
    for (const h of ["Currency", "Size", "Unit", "Gross", "Commission", "Swap", "Net"]) expect(header).not.toContain(h);
    expect(header).toContain("Net R");
  });

  it("never writes 0R for a trade with no R, and says why", () => {
    const t: TradeListRow = { ...LAB_LIST_ROWS[0]!, r: null, rStatus: "no-stop", result: null };
    const [header, row] = parse(tradesCsv([t], opts));
    expect(row![header!.indexOf("Net R")]).toBe("");
    expect(row![header!.indexOf("No R because")]).toBe("No stop");
  });

  it("quotes commas and quotes, and defuses formulas in text but not negative numbers", () => {
    expect(csvField('a,"b"')).toBe('"a,""b"""');
    expect(csvField("=HYPERLINK(1)", true)).toBe("'=HYPERLINK(1)");
    expect(csvField(-1.05)).toBe("-1.05");
    expect(csvField(Number.NaN)).toBe("");
    expect(csvField(null)).toBe("");
  });

  it("names the file by today's date in your zone", () => {
    expect(csvFileName(new Date("2026-12-05T23:30:00Z"), "Europe/London")).toBe("chartemis-trades-2026-12-05.csv");
    expect(csvFileName(new Date("2026-12-05T23:30:00Z"), "Asia/Tokyo")).toBe("chartemis-trades-2026-12-06.csv");
  });
});
