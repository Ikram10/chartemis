/**
 * The news releases Chartemis can recognise on an economic calendar (3R-ii-a; Ikram, 26 Nov: users
 * pick releases from this list and choose what each does, with no pattern editing). Each matches a
 * calendar line item by its currency and name. The calendar's impact label is never used.
 *
 * The patterns are the ones Ikram's rules have used since 18 Nov (risk_management.md §4 and its
 * Warnings), moved here unchanged.
 */

export interface NewsCatalogueEntry {
  readonly key: string;
  /** Shown to the user, and named in a restriction. */
  readonly label: string;
  readonly currencies: readonly string[];
  /** Case-insensitive patterns on the line-item name. */
  readonly patterns: readonly string[];
  readonly src: string;
}

const RULES_SRC = "risk_management.md §4 (Ikram, 18 Nov 2026)";
const WARNINGS_SRC = "risk_management.md §4 Warnings (Ikram, 18 Nov 2026)";

export const NEWS_CATALOGUE: readonly NewsCatalogueEntry[] = [
  // Cleveland Fed median CPI is its own release, not CPI or Core CPI (handoff Q42).
  {
    key: "us-cpi",
    label: "CPI",
    currencies: ["USD"],
    patterns: ["^(?!.*\\bcleveland\\b).*\\bCPI\\b", "^(?!.*\\bcleveland\\b).*\\bconsumer\\s+price\\s+index\\b"],
    src: RULES_SRC,
  },
  // Payrolls only: ADP's private payrolls estimate is a different release.
  { key: "us-nfp", label: "NFP", currencies: ["USD"], patterns: ["\\bNFP\\b", "^(?!.*\\bADP\\b).*\\bnon[-\\s]?farm\\s+(employment\\s+change|payrolls)\\b"], src: RULES_SRC },
  {
    key: "us-fomc",
    label: "FOMC",
    currencies: ["USD"],
    patterns: ["\\bfederal\\s+funds\\s+rate\\b", "\\bfed\\s+interest\\s+rate\\s+decision\\b", "\\bFOMC\\s+statement\\b", "\\bFOMC\\s+press\\s+conference\\b"],
    src: RULES_SRC,
  },
  { key: "us-retail-sales", label: "Retail Sales", currencies: ["USD"], patterns: ["\\bretail\\s+sales\\b", "\\bretail\\s+control\\b"], src: RULES_SRC },
  // The monthly PCE release; GDP's quarterly PCE line items (q/q) are not it.
  {
    key: "us-pce",
    label: "Core PCE",
    currencies: ["USD"],
    // State-level PCE (BEA's "… Personal Consumption Expenditures by State") is not the monthly PCE release.
    patterns: [
      "^(?!.*\\bq/?q\\b)(?!.*\\bqoq\\b)(?!.*\\bby\\s+state\\b).*\\bPCE\\b",
      "^(?!.*\\bq/?q\\b)(?!.*\\bqoq\\b)(?!.*\\bby\\s+state\\b).*\\bpersonal\\s+consumption\\s+expenditures?\\b",
    ],
    src: RULES_SRC,
  },
  {
    key: "fomc-minutes-speeches",
    label: "FOMC minutes or Fed speech",
    currencies: ["USD"],
    patterns: ["\\bFOMC\\s+(meeting\\s+)?minutes\\b", "\\b(FOMC|Fed|Powell)\\b.*\\b(speaks|speech|testifies|testimony)\\b"],
    src: WARNINGS_SRC,
  },
  {
    key: "ecb-boc-rates",
    label: "ECB or BoC rate decision",
    currencies: ["EUR", "CAD"],
    patterns: [
      "\\bmain\\s+refinancing\\s+rate\\b",
      "\\bdeposit\\s+facility\\s+rate\\b",
      "\\bovernight\\s+rate\\b",
      "\\b(ECB|BoC)\\b.*\\b(press\\s+conference|rate\\s+statement|monetary\\s+policy\\s+statement)\\b",
      "\\binterest\\s+rate\\s+decision\\b",
    ],
    src: WARNINGS_SRC,
  },
  { key: "eu-ca-cpi", label: "Euro-area or Canadian CPI", currencies: ["EUR", "CAD"], patterns: ["\\bCPI\\b", "\\bHICP\\b"], src: WARNINGS_SRC },
  { key: "eu-ca-jobs", label: "Euro-area or Canadian jobs", currencies: ["EUR", "CAD"], patterns: ["\\bemployment\\s+change\\b", "\\bunemployment\\s+rate\\b"], src: WARNINGS_SRC },
];

export const newsCatalogueEntry = (key: string): NewsCatalogueEntry | undefined => NEWS_CATALOGUE.find((e) => e.key === key);
