import { describe, expect, it } from "vitest";
import { ecbCovers, ecbCross, ecbRateFor, parseEcbXml } from "./ecb";

// The shape of eurofxref-hist-90d.xml (figures made up for the test, not real rates).
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
  <gesmes:subject>Reference rates</gesmes:subject>
  <Cube>
    <Cube time="2026-12-11">
      <Cube currency="USD" rate="1.2500"/>
      <Cube currency="GBP" rate="0.8000"/>
      <Cube currency="CAD" rate="1.7500"/>
    </Cube>
    <Cube time="2026-12-10">
      <Cube currency="USD" rate="1.2000"/>
      <Cube currency="GBP" rate="0.8000"/>
    </Cube>
  </Cube>
</gesmes:Envelope>`;

describe("ECB reference rates (Q115)", () => {
  const days = parseEcbXml(XML);
  it("reads every day, newest first", () => {
    expect(days.map((d) => d.date)).toEqual(["2026-12-11", "2026-12-10"]);
    expect(days[0]!.rates).toEqual({ USD: 1.25, GBP: 0.8, CAD: 1.75 });
  });
  it("crosses through the euro", () => {
    expect(ecbCross(days[0]!, "USD", "GBP")).toBe(0.64);
    expect(ecbCross(days[0]!, "EUR", "USD")).toBe(1.25);
    expect(ecbCross(days[0]!, "GBP", "EUR")).toBe(1.25);
    expect(ecbCross(days[0]!, "USD", "USD")).toBe(1);
    expect(ecbCross(days[1]!, "CAD", "GBP")).toBeNull();
  });
  it("uses the last reference day before the trade's opening day in Frankfurt, never the same day", () => {
    // Opened Sat 12 Dec: Friday's rate.
    expect(ecbRateFor(days, "USD", "GBP", new Date("2026-12-12T09:00:00Z"))).toEqual({ from: "USD", rate: 0.64, date: "2026-12-11", source: "ecb" });
    // Opened Fri 11 Dec at 17:00 Frankfurt, after that day's publication: still Thursday's.
    expect(ecbRateFor(days, "USD", "GBP", new Date("2026-12-11T16:00:00Z"))!.date).toBe("2026-12-10");
    // 23:30 UTC on 11 Dec is already 12 Dec in Frankfurt: Friday's.
    expect(ecbRateFor(days, "USD", "GBP", new Date("2026-12-11T23:30:00Z"))!.date).toBe("2026-12-11");
  });
  it("refuses a gap longer than a week, an unknown currency and a bad time", () => {
    expect(ecbRateFor(days, "USD", "GBP", new Date("2026-12-30T09:00:00Z"))).toBeNull();
    expect(ecbRateFor(days, "XYZ", "GBP", new Date("2026-12-12T09:00:00Z"))).toBeNull();
    expect(ecbRateFor(days, "USD", "GBP", new Date("nope"))).toBeNull();
    expect(ecbRateFor(days, "gbp", "GBP", new Date("2026-12-12T09:00:00Z"))).toBeNull();
    expect(ecbRateFor(days, "USD", "GBP", new Date("2026-12-10T09:00:00Z"))).toBeNull();
  });
  it("says when a file is too short for a trade", () => {
    expect(ecbCovers(days, new Date("2026-12-11T09:00:00Z"))).toBe(true);
    expect(ecbCovers(days, new Date("2026-12-10T09:00:00Z"))).toBe(false);
  });
});
