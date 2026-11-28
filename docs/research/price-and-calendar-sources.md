# Price data and economic calendar sources (Phase 4 research)

26 Nov 2026 · For Ikram's decision before the Phase 4 spec (master-plan §1 "Price data"; handoff "Next actions").

**Why Phase 4 needs these:**
- **M1 prices:** MAE/MFE, the excursion check (Q6), running P&L between fills (design-direction §3), DXY confirmation context, and later the trade chart.
- **Calendar:** the Today card's events, your news rules (risk_management §4: US releases only, time-based windows), and the Q33 non-US warnings.

Prices and terms below are from vendor pages found on 26 Nov. **Confirm each on the vendor's own pricing and licence page before subscribing.**

## 1. M1 price data

**Needs:**
- 1-minute bars for EUR/USD and USD/CAD, and later any instrument a user adds;
- DXY;
- several years of history;
- an API;
- terms that allow showing derived figures to paying users once Chartemis has outside users (Q112).

| Option | Cost | Strengths | Limits |
|---|---|---|---|
| **cTrader Open API trendbars** (the user's own broker) | Free with the user's cTrader account | Prices from the broker the trade ran on, so MAE/MFE match the user's own chart (spreads and feed). The licence comes through the user's own account. Every symbol the broker lists. | Needs a Spotware Open API app and OAuth per user, which is most of V2's "cTrader API sync". M1 requests are capped per call (a 2020 staff reply: about 2 weeks and 14,000 bars per request; page backwards). 5 history requests a second. No bars for minutes with no trades. cTrader users only. DXY only where the broker lists a dollar-index CFD. |
| **Massive (formerly Polygon.io) Currencies Starter** | $49/month | Minute aggregates on every FX pair, 10+ years of history, flat files and an API, unlimited calls. | Starter reads as an individual plan. Massive's business currencies tier, for showing data in a product, is listed at $999/month (startups may get up to 50% off in year one). Prices are an aggregated feed, not the user's broker. |
| **SiftingIO** | Builder from $99/month (individual and internal use); Pro $299/month (commercial and customer-facing display, per its plan terms) | Commercial display on the $299 tier. A free 90-day sample of the seven USD majors' M1 bars. | A smaller vendor, and its history depth wasn't checked. |
| **FinzData** | $49 per pair, one-time, full history | Cheap for a fixed backfill (tests, the fixture month). | One-off files: nothing for new days unless bought again. Licence for product use not checked. |
| **Financial Modeling Prep, Tiingo, FCS API** | Various | 1-minute forex endpoints. | Intraday history depth and commercial terms are unclear or plan-dependent. Not shortlisted. |

**DXY:** no vendor found offers the ICE index itself at 1-minute for a sensible price. ICE licenses the index. The workable route is to **compute a USD index** from six M1 pairs with ICE's published DXY weights (EUR, JPY, GBP, CAD, SEK, CHF), labelled "USD index (computed)" and never "DXY", to avoid implying an ICE licence. This needs M1 for USDJPY, GBPUSD, USDSEK and USDCHF too, which any all-pairs feed (Massive, SiftingIO) has.

## 2. Economic calendar

**Needs:**
- exact release times for the US releases your news rules name (CPI, NFP, FOMC, PCE, Retail Sales …: risk_management §4);
- the Q33 warnings (ECB and BoC decisions, euro-area and Canadian CPI and jobs);
- forecasts and actuals are **not** needed, because the rules are time-based.

| Option | Cost | Strengths | Limits |
|---|---|---|---|
| **Official agency schedules** | Free | BLS publishes an ICS calendar of all its releases (CPI, Employment Situation) with exact Eastern times, updated ahead of each release. BEA (PCE, GDP), Census (Retail Sales) and the Fed (the FOMC calendar) publish their own schedules. US government works are generally public domain. ECB, Statistics Canada and Eurostat publish release calendars for the warnings. | Several sources to read and keep in step, with no single API. Each source's format can change. No forecasts (not needed). Other markets' releases (for future non-FX users) would need more sources. |
| **Trading Economics API** | From roughly $149–$199/month in third-party listings. The calendar may need a higher tier or a quote, and redistribution is priced separately. | One API for every country, with forecasts and actuals. | Cost, and redistribution terms on quote. |
| **Finnhub economic calendar** | Premium only. One listing quotes its all-in-one plan at $3,500/month. | One API. | Price. |
| **Scrapers on Apify and similar** | Per-event pricing | Cheap. | Scraped data with unclear rights. Not suitable for a commercial product. |

## 3. Recommendation

**Calendar: the official schedules (free).** They are the authoritative times your rules depend on, they cost nothing, and their terms allow it. Phase 4 would:
- add a small server job that reads BLS (ICS), BEA, Census and the Fed's FOMC calendar, plus ECB, Statistics Canada and Eurostat for the warnings;
- map each event to the news catalogue's release keys (`groupReleases` already does the matching);
- store them in an `economic_events` table, refreshed daily;
- add a test that each source still parses.

A paid all-countries API (Trading Economics) can be added later, when users trade other markets.

**Price data: start with Massive Currencies Starter ($49/month) while Chartemis is personal, and decide the commercial source with Q112.**
- It covers EUR/USD, USD/CAD and the six pairs for a computed USD index, with years of history, today.
- Before the first outside user, choose one of:
  - (a) **cTrader Open API**: broker-exact and free. It brings V2's sync forward, and it is the better long-term fit for a cTrader-first product;
  - (b) a vendor commercial tier (SiftingIO Pro $299/month, or Massive Business).
- Keep the price layer behind one interface (`price_bars` per symbol and minute), so the source can change without touching the analytics.

If you'd rather not pay before outside users exist, Phase 4 can ship without M1 prices. MAE/MFE stay as entered, and the running P&L stays fills-only, as it is now. Price data then moves to Phase 5 or V2.

## Decided (Ikram, 26 Nov 2026)
*28 Nov 2026 (4D-ii): the Bank of Canada's schedule was added; Eurostat has no readable feed (the page builds itself in the browser) and is left out for now; the Fed's FOMC data comes from the Fed Board's calendar JSON; BLS needs a contact User-Agent.*

1. **Calendar: the official schedules.** BLS (ICS), BEA, Census and the Fed's FOMC calendar, plus ECB, Statistics Canada and Eurostat for the Q33 warnings. A daily server job, an `economic_events` table, no forecasts.
2. **Prices: none in Phase 4.** MAE/MFE are entered by hand (checked by the excursion rule, Q6). The running P&L stays fills-only and labelled as such. Price data moves to Phase 5 or V2, and the commercial source is chosen with Q112.
3. **No dollar index for now.** The DXY rules stay graded by hand from the trader's own chart.

## 4. Questions for Ikram (answered above)
1. **Calendar:** use the official agency schedules (recommended), or a paid API?
2. **Prices in Phase 4:** Massive Starter at $49/month now (recommended), cTrader Open API now (bigger build), or no price data until later?
3. **USD index:** compute it from six pairs, labelled "USD index (computed)"? Your DXY checks would then read this index rather than ICE's DXY. It tracks DXY closely but can differ by a few points intraday.

## Sources
- [cTrader Open API: historical data](https://help.ctrader.com/open-api/symbol-data) · [Spotware FAQ](https://spotware-open-api.readthedocs.io/en/latest/faq/) · [cTrader forum: M1 request cap](https://community.ctrader.com/forum/connect-api-support/24731/)
- [Massive currencies](https://massive.com/currencies) · [Massive forex minute aggregates](https://massive.com/docs/flat-files/forex/minute-aggregates) · [Massive business currencies](https://massive.com/business-currencies)
- [SiftingIO forex](https://sifting.io/product/forex) · [FinzData FX data](https://finzdata.com/fx-data) · [Financial Modeling Prep forex](https://site.financialmodelingprep.com/datasets/forex) · [Tiingo forex](https://www.tiingo.com/products/forex-api)
- [ICE currency indices](https://developer.ice.com/fixed-income-data-services/catalog/ice-data-indices-currency-indices)
- [BLS release schedule](https://www.bls.gov/schedule/2026/10_sched_list.htm) and its ICS feed (`bls.gov/schedule/news_release/bls.ics`)
- [Trading Economics API](https://tradingeconomics.com/api) · [Trading Economics pricing (third-party listing)](https://apis.io/plans/tradingeconomics/tradingeconomics-plans-pricing/)
- [Apify economic calendar actors](https://apify.com/ochinimus/us-macro-calendar)
