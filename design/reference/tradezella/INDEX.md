# TradeZella reference index

Maps every file in `raw/` to the screen it shows. Indexed 16 Nov 2026 by viewing each file.
Files keep their upload names (`<id>-image.png`); the ID below is the first 8 characters.
These are the layout authority for `docs/design/design-direction.md` §2. Never ship TradeZella images, logos, icons or copy.

- 58 files: 52 TradeZella screens, 4 exact duplicates, 2 files that are not TradeZella.
- All captures are the **light** theme. There is no dark-theme reference.
- Amounts are shown in **British Pound**: a display-currency selector sits in the page header. The FTMO account itself is USD. Prices carry a `$` prefix.
- Several captures include a Windows Snipping Tool toast in the bottom-right corner. Ignore it.

## Best reference per screen

| Screen (design-direction §) | Use first | Also |
|---|---|---|
| App shell, expanded sidebar (§2.1) | `f09e9ff4` | `145f16e4` |
| App shell, icon rail (§2.1) | `0a8b4fb9` | `6b170885`, `9ef29892` |
| Dashboard, top half (§2.2) | `f09e9ff4` | `887e1016` (whole page, small) |
| Dashboard, calendar and lower charts (§2.2) | `466852a4` | `ac0ff56c` |
| Dashboard, Filters panel (§2.2) | `089af181` | `67fd8c80` |
| Trades, Day view (§2.3) | `852fdc43` | `d4c4cd38` |
| Trades, Week view (§2.3) | `ce65907f` | `5d310cf2`, `73f3044b` |
| Trades, table ("All") view (§2.3) | not captured | trade tables inside `5d310cf2` and `852fdc43` |
| Trade page, Stats tab (§2.4) | `7536825a` | `246e9a06`, `bb94fef4` |
| Trade page, Strategy tab (§2.4) | `faa64806` | `63d0da23`, `02c50c06` |
| Trade page, Executions tab (§2.4) | `99cbf70b` | — |
| Trade page, Notes pane with a review (§2.4) | `4d16d825` | — |
| Trade page, Running P&L pane (§2.4) | `6b170885` | `c363a1bf` |
| Add trade, manual executions (§2.5) | `222a3bbd` | — |
| Import, file upload (§2.5) | `58269e56` | — |
| Start My Day, Plan & Trade (§2.6) | `9ef29892` | — |
| Start My Day, Review your day (§2.6) | `0a8b4fb9` | — |
| Notebook, trade note (§2.7) | `e93bf549` | — |
| Notebook, daily journal (§2.7) | `bb2df4dc` | `ddf9ffe3` |
| Reports, Performance (§2.8) | `bfdcd393` | `8ececff5` |
| Reports, Overview (§2.8) | `f85bfe22` | — |
| Reports, Tags (§2.8) | `145f16e4` | `1ef430e4`, `7bc4fa8c`, `7ccc672c`, `dab96591` |
| Reports, Compare (§2.8) | `39f1aaef` | — |
| Reports, Calendar (§2.8) | `8d223f09` | `5f76ea24` |
| Reports, Recaps & Insights (§2.8) | `c8b0c57b` | — |
| Strategies list (§2.9) | `e3695629` | `f48fed7f` |
| Strategy detail, Rules (§2.9) | `caa18fba` | — |
| Progress Tracker (§2.10) | `df9ef6e9` | — |
| Settings, Trading (§2.11) | `30e0efbd` | — |
| Settings, Rules & Fees (§2.11) | `2cbefd94` | `5a59f2ca` |
| Settings, Content → Tags (§2.11) | `82ee7871` | — |
| Trading accounts list | `3bd28bab` | — |

## Component references

| Component | File | Where in the image |
|---|---|---|
| KPI widgets (gauge, ring, two-bar) | `f09e9ff4` | top row |
| Health-score radar and score bar | `f09e9ff4` | left, second row |
| Progress heat map | `f09e9ff4`, `df9ef6e9` | centre, second row · top right |
| Cumulative P&L area chart | `f09e9ff4`, `bfdcd393` | right, second row · top left |
| Daily P&L bars | `f09e9ff4`, `f85bfe22` | left, third row · bottom right |
| Month calendar with weekly totals | `466852a4`, `089af181` | centre |
| Scatter plots (time, duration) | `ac0ff56c` | right and bottom |
| Filter panel | `089af181`, `67fd8c80` | top right |
| Trade table | `5d310cf2`, `852fdc43` | centre |
| Tag selectors on a trade | `bb94fef4`, `4d16d825` | left column |
| Star rating (TradeZella's 5-point) | `4d16d825` | left column, "Trade Rating" |
| Review note with star table | `e93bf549` | editor |
| Rich-text toolbar | `0a8b4fb9`, `e93bf549` | above the editor |
| Tag report cards and cross-analysis grid | `7ccc672c` | top row · bottom |
| Empty state | `50dbbd39`, `2cbefd94` | centre |
| Loading state | `f48fed7f` | centre |
| Dialog with form validation | `5a59f2ca` | centre |

## Every file

| ID | Screen | Notes |
|---|---|---|
| `02c50c06` | Trade page, Strategy tab | Strategy library picker open. 28 Oct EUR/USD |
| `089af181` | Dashboard | Filters panel open, General category (Instrument … Status). Full page |
| `0936b111` | **Not TradeZella** | PowerShell window from the old Firebase setup. Shows an email address. Candidate for removal |
| `0a8b4fb9` | Start My Day, Review your day | Icon rail. Five-face mood picker, AI panels |
| `145f16e4` | Reports, Tags | Execution Window tab |
| `1ef430e4` | Reports, Tags | Point of Interest tab |
| `222a3bbd` | Add trade | Manual entry: asset-type tabs, executions table |
| `24033b9d` | **Not TradeZella** | Firebase console, "Start a collection". Candidate for removal |
| `246e9a06` | Trade page, Stats tab | Scrolled to targets, risk and tag categories. 28 Oct |
| `2cbefd94` | Settings, Rules & Fees | Take profit / stop loss tab, empty. Settings icon rail |
| `30e0efbd` | Settings, Trading | Breakeven offset (% or £, from/to) |
| `39f1aaef` | Reports, Compare | Two filter groups |
| `3bd28bab` | Trading accounts | One-row table |
| `466852a4` | Dashboard | Lower half: daily P&L, recent trades, balance, October calendar, drawdown, scatter plots |
| `4d16d825` | Trade page, Stats + Notes | 12 Oct trade with the full review note; stop field equals entry, R shows "--" |
| `50dbbd39` | Reports, Tags | Empty state ("No data to analyze") |
| `58269e56` | Import | Time zone and file currency selectors, drop zone |
| `5a59f2ca` | Settings, Rules & Fees | Commissions tab, "Add rule" dialog with validation errors |
| `5d310cf2` | Trades, Week view | First week expanded with its trade table. Wide capture |
| `5f76ea24` | Reports, Calendar | Lower part: month grid, P&L per week, overall evaluation, statistics (empty month) |
| `63d0da23` | Trade page, Strategy tab | Rule groups with "Check all". No top bar |
| `67fd8c80` | Dashboard | Filters panel, General category scrolled (Status … Volume) |
| `6b170885` | Trade page, Notes + Running P&L | 12 Oct trade, icon rail. Running P&L starts near −£1,000 |
| `73f3044b` | Trades, Week view | Same as `5d310cf2` without the Day column. Wide capture |
| `7536825a` | Trade page, Stats tab | Top of the stats: Net P&L, side, lots, pips, costs, MAE/MFE. 28 Oct. Best Stats reference |
| `7bc4fa8c` | Reports, Tags | Mistakes tab |
| `7ccc672c` | Reports, Tags | Trend tab, with the cross-analysis grid in view |
| `80e83929` | duplicate of `02c50c06` | — |
| `82ee7871` | Settings, Content → Tags | Tag table with descriptions and Used counts. Expanded settings menu |
| `852fdc43` | Trades, Day view | First day expanded with its trades. Wide capture |
| `887e1016` | Dashboard | Whole page in one wide capture; November calendar is empty |
| `8d223f09` | Reports, Calendar | Year grid, then the month grid |
| `8ececff5` | Reports, Performance | Charts still loading. Wide capture |
| `99cbf70b` | Trade page, Executions tab | Two executions with locate buttons |
| `9cb73324` | duplicate of `63d0da23` | — |
| `9ef29892` | Start My Day, Plan & Trade | Icon rail. Import banner, notes editor, screenshots drop zone, event calendar |
| `a0e88391` | TradeZella home | Product landing with a product-level menu. Not a Chartemis screen |
| `ac0ff56c` | Dashboard | Bottom: November calendar, drawdown, scatter plots |
| `b5ac8fea` | TradeZella home | Same landing without the menu. Not a Chartemis screen |
| `bb2df4dc` | Notebook, daily journal | Empty note; folder list with counts |
| `bb94fef4` | Trade page, Stats tab | Scrolled to the tag categories and "Manage tags" |
| `bfdcd393` | Reports, Performance | Two charts with metric pickers, Summary / Days / Trades. Best Performance reference |
| `c363a1bf` | Trade page, Notes + Running P&L | 12 Oct trade, expanded sidebar |
| `c8b0c57b` | Reports, Recaps & Insights | First Import Analysis pill; one row |
| `caa18fba` | Strategy detail, Rules tab | Header stats, tabs, rule table with follow rate |
| `ce65907f` | Trades, Week view | Zoomed: week cards, daily strip, stats grid, mini calendar. Best Week reference |
| `cf1b8c3e` | duplicate of `7bc4fa8c` | — |
| `d4c4cd38` | Trades, Day view | Day cards collapsed, sparkline and stats per day |
| `dab96591` | Reports, Tags | Setups tab |
| `ddeb14ee` | duplicate of `c8b0c57b` | — |
| `ddf9ffe3` | Notebook, daily journal | TradeZella's default trade-review template |
| `df9ef6e9` | Progress Tracker | Streak, period score, heat map, current rules with follow rate |
| `e3695629` | Strategies list | Headline cards, then the table view |
| `e93bf549` | Notebook, trade note | Stats strip, "View trade details", review with the Star / Result / Reason table |
| `f09e9ff4` | Dashboard | Top half at readable size. Best Dashboard reference |
| `f48fed7f` | Strategies list | Loading state |
| `f85bfe22` | Reports, Overview | Two-column stats table, then two charts |
| `faa64806` | Trade page, Strategy tab | Progress ring ("0 of 7 rules followed"), rule groups. Best Strategy-tab reference |

## Not captured

- Any screen in the dark theme.
- Trades, table ("All") view, and its column chooser.
- Dashboard Filters: the Tags, Day & Time, Strategy and Insights categories.
- Reports ▾ dropdown list; the News, Premium/Discount and Session tag tabs; the First Import report body.
- Start My Day template picker.
- Progress Tracker with rules grouped Prepare / Trade / Reflect.
- Strategies as a card grid; strategy Stats, Trades and Notes tabs.
- Settings: Profile, Notifications, Accounts, Notebook, Logs, Connections.
- The main sidebar collapsed on an ordinary page (the icon rail is only seen on Start My Day and Settings).
- Sign-in.
