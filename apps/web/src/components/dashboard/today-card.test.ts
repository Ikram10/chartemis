import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { TodayCard } from "./today-card";

const card = (newsUnchecked: boolean) =>
  renderToStaticMarkup(
    createElement(TodayCard, {
      settings: null,
      accounts: [],
      links: { accounts: "/settings/accounts" },
      now: { year: 2026, month: 12, day: 22, hour: 9, minute: 0 },
      sections: true,
      newsUnchecked,
    }),
  );

it("says the news is unchecked even with nothing else to show, so silence never reads as no news", () => {
  expect(card(true)).toContain("check today&#x27;s news yourself");
  expect(card(false)).toBe("");
});
