import { describe, expect, it } from "vitest";
import { accountDisplayMeta, formatCompactSize, type SelectorAccountMeta } from "./account-meta";

const FTMO: SelectorAccountMeta = {
  id: "ftmo-100k",
  name: "FTMO 100k · Challenge",
  currency: "USD",
  status: "active",
  stage: "Challenge",
  typeId: "Evaluation",
  typeLabel: "Evaluation",
  initialBalance: 100_000,
  baseBalance: 100_000,
};

const PERSONAL: SelectorAccountMeta = {
  id: "personal-gbp",
  name: "Personal · Sample",
  currency: "GBP",
  status: "active",
  stage: "",
  typeId: "Personal",
  typeLabel: "Personal",
  initialBalance: 10_000,
  baseBalance: 10_000,
};

const SCALED: SelectorAccountMeta = {
  id: "ftmo-funded",
  name: "FTMO Funded",
  currency: "USD",
  status: "active",
  stage: "Funded",
  typeId: "Funded",
  typeLabel: "Funded",
  initialBalance: 100_000,
  baseBalance: 125_000,
};

const MINIMAL: SelectorAccountMeta = {
  id: "minimal",
  name: "Broker Account",
  currency: "EUR",
  status: "archived",
};

describe("accountDisplayMeta", () => {
  it("formats compact monetary sizes cleanly", () => {
    expect(formatCompactSize(100_000, "USD")).toBe("$100k");
    expect(formatCompactSize(10_000, "GBP")).toBe("£10k");
    expect(formatCompactSize(2500, "EUR")).toBe("€2.5k");
    expect(formatCompactSize(500, "USD")).toBe("$500");
  });

  it("avoids duplicating stage or size already present in the account name", () => {
    const meta = accountDisplayMeta(FTMO, false);
    // "Challenge" and "100k" are already in "FTMO 100k · Challenge"; falls back to typeLabel "Evaluation".
    expect(meta.stageOrType).toBe("Evaluation");
    expect(meta.sizeText).toBeNull();
    expect(meta.scaledText).toBeNull();
    expect(meta.summary).toBe("FTMO 100k · Challenge · Evaluation · USD");
  });

  it("shows original initialBalance when not in name and distinguishes scaled baseBalance", () => {
    const personal = accountDisplayMeta(PERSONAL, false);
    expect(personal.stageOrType).toBeNull(); // "Personal" already in name
    expect(personal.sizeText).toBe("£10k");
    expect(personal.scaledText).toBeNull();
    expect(personal.summary).toBe("Personal · Sample · £10k · GBP");

    const scaled = accountDisplayMeta(SCALED, false);
    expect(scaled.stageOrType).toBeNull(); // "Funded" already in name
    expect(scaled.sizeText).toBe("$100k");
    expect(scaled.scaledText).toBe("Scaled $125k");
    expect(scaled.summary).toBe("FTMO Funded · $100k · Scaled $125k · USD");
  });

  it("masks all monetary metadata under Privacy, including accessible summary text", () => {
    const scaledPrivate = accountDisplayMeta(SCALED, true);
    expect(scaledPrivate.sizeText).toBeNull();
    expect(scaledPrivate.scaledText).toBeNull();
    expect(scaledPrivate.summary).toBe("FTMO Funded · USD");
    expect(scaledPrivate.summary).not.toContain("$100k");
    expect(scaledPrivate.summary).not.toContain("$125k");

    const personalPrivate = accountDisplayMeta(PERSONAL, true);
    expect(personalPrivate.sizeText).toBeNull();
    expect(personalPrivate.summary).toBe("Personal · Sample · GBP");
    expect(personalPrivate.summary).not.toContain("£10k");
  });

  it("handles missing optional metadata and archived status gracefully", () => {
    const meta = accountDisplayMeta(MINIMAL, false);
    expect(meta.stageOrType).toBeNull();
    expect(meta.sizeText).toBeNull();
    expect(meta.scaledText).toBeNull();
    expect(meta.summary).toBe("Broker Account · Archived · EUR");
  });
});
