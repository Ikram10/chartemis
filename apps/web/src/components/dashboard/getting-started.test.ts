import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { setupSteps } from "@/lib/onboarding/steps";
import { GettingStarted } from "./getting-started";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

function renderSetup(sessions: number) {
  return renderToStaticMarkup(createElement(GettingStarted, {
    steps: setupSteps({ instruments: 1, sessions, accounts: 1, riskSet: true, models: 1, trades: 0 }),
    setupHref: "/models",
    onDismiss: vi.fn(),
    onApplySetup: vi.fn(),
    showMarketDetails: true,
  }));
}

it("offers both market presets and contract verification while sessions are missing", () => {
  const html = renderSetup(0);
  expect(html).toContain("Use London/NY FX");
  expect(html).toContain("Use US Indices / Futures");
  expect(html).toContain("Start blank");
  expect(html).toMatch(/href="\/settings\/instruments"[^>]*>Instruments<\/a>/);
});

it("keeps the first live trade prompt without offering to reapply a completed setup", () => {
  const html = renderSetup(1);
  expect(html).toContain("Your first live trade");
  expect(html).not.toContain("Starter setups");
  expect(html).not.toContain("Verify your broker");
});
