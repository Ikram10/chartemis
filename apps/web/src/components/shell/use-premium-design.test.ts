import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LabRouteProvider } from "./lab-route";
import { isLabPremiumPreview, LiveShellProvider, useLabPremiumPreview, usePremiumDashboard, usePremiumDesign } from "./use-premium-design";

function Probe() {
  return createElement("span", null, `dashboard=${String(usePremiumDashboard())};premium=${String(usePremiumDesign())};labPreview=${String(useLabPremiumPreview())}`);
}

describe("useLabPremiumPreview isolation", () => {
  it("is true only when isLab is true, live is false, and preview is true", () => {
    expect(isLabPremiumPreview(true, false, true)).toBe(true);
    // Signed-in shell (live = true) is always excluded, even if preview or isLab were forced.
    expect(isLabPremiumPreview(false, true, true)).toBe(false);
    expect(isLabPremiumPreview(true, true, true)).toBe(false);
    expect(isLabPremiumPreview(false, true, false)).toBe(false);
    // Non-lab route is excluded even if live = false and preview = true.
    expect(isLabPremiumPreview(false, false, true)).toBe(false);
    // Lab route without the premium switch is excluded.
    expect(isLabPremiumPreview(true, false, false)).toBe(false);
  });

  it("stays false on SSR in signed-in LiveShell while usePremiumDesign activates", () => {
    const html = renderToStaticMarkup(createElement(LiveShellProvider, { value: true }, createElement(Probe)));
    expect(html).toContain("dashboard=true;premium=true");
    expect(html).toContain("labPreview=false");
  });

  it("stays false on SSR inside LabRouteProvider until the client premium switch activates", () => {
    const html = renderToStaticMarkup(createElement(LabRouteProvider, null, createElement(Probe)));
    expect(html).toContain("dashboard=false;premium=false");
    expect(html).toContain("labPreview=false");
  });
});
