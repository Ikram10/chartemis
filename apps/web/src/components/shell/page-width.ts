/**
 * How wide a page's content may grow on a wide screen (design-direction §2.1; Ikram, 24 Dec 2026).
 * The signed-in shell applies it to every page, so a new page has it too; the lab previews of the
 * Dashboard and Trades use the same values.
 */
export const PAGE_GUTTER = "min-[2560px]:px-2";
export const PAGE_WIDTH = {
  /** Charts, tables and everything read side by side. */
  data: "mx-auto w-full max-w-[2880px]",
  /** One form to fill in: Add trade, Edit trade, Import. */
  form: "mx-auto w-full max-w-[1600px]",
} as const;
