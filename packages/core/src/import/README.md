# cTrader import and contract check

Only cTrader history CSV is supported. Generic CSV and MT5 need demand confirmation,
a sanitised export and format approval before parser work.

## File mapping

Use one closing deal per line with comma separators and decimal points. Quote
fields containing commas and double embedded quotes. All 18 headers below must
appear once, in any order. Each row must have the same width as the header.

| Headers | Meaning |
| --- | --- |
| Position ID | Groups partial closes within the selected account. |
| Symbol | Matches a unique configured instrument ignoring case, slash and trailing .raw. |
| Side, Volume | Buy or Sell and positive size closed in the configured unit. An explicit size increment applies to each close. |
| Open time, Close time | Server wall times, Europe/Athens unless specified. Skipped and ambiguous hours are rejected. |
| Open price, Close price | Positive entry and exit prices. |
| Profit, Commission, Swap, Net profit | Signed account cash. Charges are negative. Blank swap means zero. A net discrepancy is flagged and the components determine net. |
| Stop loss, Take profit | Values at close. Blank or zero means absent. A moved stop requires confirmation before it can supply initial risk. |
| Exit reason, Opened via, EA, Platform | Required headers with unused values. |

Position ID, UTC close instant and volume identify a close. In one file an
identical copy is skipped. Conflicting mapped values block the position.
Use previewImport for position blocking and pass keys only from the selected account.

## Onboarding handoff for #177

Pass a trader-confirmed instrument, including its price increment, value per
increment per unit, currency, size step and minimum, to checkContractMovement.
Supply direction, entry, exit, size and the trader's **gross** expected cash
movement in account currency. Use rates from the selected context only, keyed
by source currency in account units per source unit. A missing conversion
returns no figure. Quote-divided profit uses the exit rate.

Compare signed gross at cent precision before commission and swap. A mismatch
is a reason to check the mapping. Keep the export's P&L. For the net R preview
use importPayload with initial risk at entry and signed costs applied once.
Missing stop or conversion leaves R absent. Session rates take precedence over
live FX, even when the session lacks the needed rate.
