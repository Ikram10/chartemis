import { describe, expect, it } from "vitest";
import { isOnAllowlist } from "./allowlist-match";
import { normaliseEmail, sameMailbox } from "./email";

/** Keep these cases in step with supabase/tests/allowlist_email.sql. */
describe("normaliseEmail", () => {
  it("treats googlemail.com as gmail.com, in lower case", () => {
    expect(normaliseEmail("Name@GoogleMail.com")).toBe("name@gmail.com");
  });

  it("trims and lower-cases", () => {
    expect(normaliseEmail("  NAME@Gmail.com ")).toBe("name@gmail.com");
  });

  it("leaves other domains alone", () => {
    expect(normaliseEmail("name@example.com")).toBe("name@example.com");
    expect(normaliseEmail("name@mail.googlemail.com")).toBe("name@mail.googlemail.com");
    expect(normaliseEmail("googlemail.com@example.com")).toBe("googlemail.com@example.com");
  });

  it("rewrites only an address with exactly one @ and a name", () => {
    expect(normaliseEmail("a@googlemail.com@other.example")).toBe("a@googlemail.com@other.example");
    expect(normaliseEmail("@googlemail.com")).toBe("@googlemail.com");
    expect(normaliseEmail("Not-An-Email")).toBe("not-an-email");
    expect(normaliseEmail("")).toBe("");
  });

  it("trims tabs, line breaks and non-breaking spaces", () => {
    expect(normaliseEmail("\tname@googlemail.com\n")).toBe("name@gmail.com");
    expect(normaliseEmail("name@gmail.com\u00a0")).toBe("name@gmail.com");
  });

  it("keeps dots in the name", () => {
    expect(normaliseEmail("first.last@gmail.com")).toBe("first.last@gmail.com");
  });
});

describe("sameMailbox", () => {
  it("matches gmail and googlemail spellings in any case", () => {
    expect(sameMailbox("name@googlemail.com", "name@gmail.com")).toBe(true);
    expect(sameMailbox("NAME@GMAIL.COM", "name@googlemail.com")).toBe(true);
  });

  it("does not match different people or different providers", () => {
    expect(sameMailbox("name@gmail.com", "other@gmail.com")).toBe(false);
    expect(sameMailbox("name@gmail.com", "name@example.com")).toBe(false);
  });

  it("never matches a missing address", () => {
    expect(sameMailbox(null, null)).toBe(false);
    expect(sameMailbox("", "")).toBe(false);
    expect(sameMailbox("name@gmail.com", undefined)).toBe(false);
  });
});

describe("isOnAllowlist — the callback's check", () => {
  it("accepts a googlemail sign-in when the list holds the gmail spelling, and the reverse", () => {
    expect(isOnAllowlist("name@googlemail.com", [{ email: "name@gmail.com" }])).toBe(true);
    expect(isOnAllowlist("Name@Gmail.com", [{ email: "name@googlemail.com" }])).toBe(true);
  });

  it("accepts when both spellings are on the list (two rows come back)", () => {
    expect(isOnAllowlist("name@googlemail.com", [{ email: "name@gmail.com" }, { email: "name@googlemail.com" }])).toBe(
      true,
    );
  });

  it("refuses when no row comes back, or the row belongs to someone else", () => {
    expect(isOnAllowlist("name@gmail.com", [])).toBe(false);
    expect(isOnAllowlist("name@gmail.com", null)).toBe(false);
    expect(isOnAllowlist("name@gmail.com", [{ email: "other@gmail.com" }])).toBe(false);
  });

  it("refuses a look-alike with a second @", () => {
    expect(isOnAllowlist("name@googlemail.com@other.example", [{ email: "name@gmail.com" }])).toBe(false);
  });

  it("refuses a session without an email", () => {
    expect(isOnAllowlist(null, [{ email: "name@gmail.com" }])).toBe(false);
  });
});
