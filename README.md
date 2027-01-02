# Lowpoint Cash Flow

Forecast your cash for the next 13 weeks right inside a note, and see the week your cash runs lowest before it happens.

Write what you expect to receive and pay in a `lowpoint` code block. The plugin turns it into a week by week table, a chart of your closing cash, and one clear line: the lowest point, the week it happens, and how much you would need to stay above your safety buffer.

![Forecast in a note](https://raw.githubusercontent.com/machinebout/lowpoint-cash-flow/main/images/forecast.png)

## Quick start

Run **Lowpoint Cash Flow: Insert a 13 week cash flow forecast** from the command palette. It inserts an example block dated from this week. Change the numbers to yours.

## Block format

One item per line. Fields are separated by `|`. Lines starting with `#` are comments.

````
```lowpoint
start: 2027-01-04
opening: 25000
buffer: 10000
currency: USD
in | 2027-01-13 | 8000 | Client A invoice | 90%
out | 2027-01-08 | 6500 | Supplier bill
weekly in | 2500 | Card sales
every 4 weeks out | 14000 | Payroll | from week 4
once out | 7500 | Rent | week 2
```
````

| Line | Meaning |
| --- | --- |
| `start:` | First day of week 1 (YYYY-MM-DD). If missing, the Monday of the current week. |
| `opening:` | Cash in the bank at the start. |
| `buffer:` | The lowest balance you are comfortable with. Weeks under it are marked BELOW BUFFER, weeks under zero OVERDRAWN. |
| `currency:` | Optional label shown next to amounts. |
| `late:` | Optional. Weeks of delay used by the Late payment test (1 to 12, default 2). |
| `in \| date \| amount \| who \| chance` | Money you expect to receive. The optional chance weights it: 90% of 8,000 counts as 7,200. |
| `out \| date \| amount \| who` | A bill you will pay on that date. |
| `weekly in` / `weekly out` | Repeats every week. |
| `every N weeks in` / `out` | Repeats every N weeks, `from week K` (default week 1). |
| `once in` / `once out` | Happens once, in `week K`. |

Dates before the start count in week 1. Items after week 13 are summed in a note under the table. Lines the plugin cannot read are listed, never silently dropped.

## Late payment test

Under the table, Lowpoint moves each expected payment (each `in` line) `late:` weeks later, one at a time, and recomputes the forecast. The free headline tells you how low your cash can fall if one payment is late and how many payments would push you below your buffer. With Lowpoint Pro you also see which payments they are (worst first, with the lowest cash and week for each) and the case where every expected payment is late.

## Lowpoint Pro (optional, paid)

The forecast is free and complete. [Lowpoint Pro](https://machinebout.gumroad.com/l/lowpoint-pro-obsidian) (US$12, one time) adds the full **Late payment test** (see above) and two buttons under each block: **Copy as Markdown** (summary and 13 week table, ready to paste into a bank or investor update, a weekly review or an email) and **Export CSV** (saves the weekly table next to your note for Excel or Google Sheets). It also includes 6 ready money notes for common business types. The same key works in Lowpoint Runway, Lowpoint Break Even, Lowpoint MRR, Lowpoint Rate and Lowpoint Hire. Without a key the buttons only explain Pro, and the Late payment test shows its headline only.

To turn Pro on, paste your key in Settings > Lowpoint Cash Flow and press Verify.

## Privacy and network use

Everything is calculated in your vault. The plugin collects nothing, has no telemetry and needs no account. It makes exactly one kind of network request: when YOU press Verify for a Lowpoint Pro license key, the key and the product id are sent to Gumroad's license API (`https://api.gumroad.com/v2/licenses/verify`) to confirm the purchase. Nothing else is ever sent.

## Related

New: [Lowpoint Price](https://community.obsidian.md/plugins/lowpoint-price) (what a price increase or a discount does to profit), [Lowpoint Sales Goal](https://community.obsidian.md/plugins/lowpoint-sales-goal) (leads and deals needed for a revenue goal) and [Lowpoint Cash Cycle](https://community.obsidian.md/plugins/lowpoint-cash-cycle) (cash tied up in unpaid invoices and stock). The same Lowpoint Pro key works in all of them.

- Break even point, margin and price what ifs: [Lowpoint Break Even](https://community.obsidian.md/plugins/lowpoint-break-even) (free plugin).
- Subscription revenue, churn, LTV and CAC payback: [Lowpoint MRR](https://community.obsidian.md/plugins/lowpoint-mrr) (free plugin).
- What hourly and day rate to charge as a freelancer: [Lowpoint Rate](https://community.obsidian.md/plugins/lowpoint-rate) (free plugin).
- True cost of a new hire, payback month and cash needed: [Lowpoint Hire](https://community.obsidian.md/plugins/lowpoint-hire) (free plugin).
- Months of runway, burn rate and what if scenarios in a note: [Lowpoint Runway](https://community.obsidian.md/plugins/lowpoint-runway) (free plugin).
- The same forecast as a free web app: [Lowpoint](https://machinebout.github.io/lowpoint/)
- Paid, optional: [Lowpoint Pro](https://machinebout.gumroad.com/l/lowpoint-cash-flow-forecast), US$29 one time: an Excel workbook and an offline app with a stress test (late payers, lost customers). The plugin is complete without it.

## License

MIT

## Support

This plugin is free and stays free. If it saves you time, you can leave a tip of any amount here: https://machinebout.gumroad.com/l/support-obsidian-plugins . A tip unlocks nothing; it helps pay for fixes and new features.
