/**
 * Sample screenshot previews for `/lab/trade/[day]?tab=attachments` and `/lab/review/*` spotlight
 * counts (single source of truth for fixture screenshot previews, using plain SVG data URIs with
 * named SVG colours so nothing touches tokens or Storage).
 */
export interface LabTradeScreenshot {
  readonly id: string;
  readonly label: string;
  readonly url: string;
}

const sampleSvg = (label: string, hue: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="black"/><polyline fill="none" stroke="${hue}" stroke-width="6" points="0,520 160,470 320,500 480,360 640,400 800,250 960,300 1120,180 1280,220"/><text x="40" y="80" font-family="sans-serif" font-size="64" fill="whitesmoke">Sample · ${label}</text></svg>`,
  )}`;

const SAMPLES: Readonly<Record<string, readonly { readonly label: string; readonly hue: string }[]>> = {
  "16-nov": [
    { label: "16 Nov, M15", hue: "lightsteelblue" },
    { label: "16 Nov, M1 entry", hue: "silver" },
  ],
  "17-nov": [{ label: "17 Nov, M15 setup", hue: "lightsteelblue" }],
  "18-nov": [{ label: "18 Nov, M5 entry", hue: "silver" }],
  "19-nov": [
    { label: "19 Nov, M15 sweep", hue: "lightsteelblue" },
    { label: "19 Nov, M1 entry", hue: "silver" },
  ],
};

/** Sample screenshot previews for a lab trade slug (empty when the trade has no sample screenshots). */
export function labTradeScreenshots(slug: string): readonly LabTradeScreenshot[] {
  const specs = SAMPLES[slug];
  if (!specs) return [];
  return specs.map((s, i) => ({
    id: `${slug}-sample-${i + 1}`,
    label: s.label,
    url: sampleSvg(s.label, s.hue),
  }));
}
