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
| `in \| date \| amount \| who \| chance` | Money you expect to receive. The optional chance weights it: 90% of 8,000 counts as 7,200. |
| `out \| date \| amount \| who` | A bill you will pay on that date. |
| `weekly in` / `weekly out` | Repeats every week. |
| `every N weeks in` / `out` | Repeats every N weeks, `from week K` (default week 1). |
| `once in` / `once out` | Happens once, in `week K`. |

Dates before the start count in week 1. Items after week 13 are summed in a note under the table. Lines the plugin cannot read are listed, never silently dropped.

## Privacy

Everything is calculated in your vault. The plugin makes no network requests, collects nothing, needs no account and is free.

## Related

- Break even point, margin and price what ifs: [Lowpoint Break Even](https://community.obsidian.md/plugins/lowpoint-break-even) (free plugin).
- Months of runway, burn rate and what if scenarios in a note: [Lowpoint Runway](https://community.obsidian.md/plugins/lowpoint-runway) (free plugin).
- The same forecast as a free web app: [Lowpoint](https://machinebout.github.io/lowpoint/)
- Paid, optional: [Lowpoint Pro](https://machinebout.gumroad.com/l/lowpoint-cash-flow-forecast), US$29 one time: an Excel workbook and an offline app with a stress test (late payers, lost customers). The plugin is complete without it.

## License

MIT
