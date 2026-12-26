# Gotchas — Vallure CRM

Pitfalls that have already caused repeat bugs. The regression tests named here must stay green. See also [`REGRESSIONS.md`](./REGRESSIONS.md) and [`DECISIONS.md`](./DECISIONS.md).

## Quote tax is a fraction on `tax`

Quotation Items stores “Tax %” on the field **`tax`** as a fraction: `0.18` means 18%. The editor’s `taxPercent` is a 0–100 number. `lineTaxInput` in `src/lib/quotationTotals.ts` uses **`tax` when both are present**. A blank rate is 0. `taxPercentToUi` also treats a stored value with absolute value ≤ 1 as a fraction, so a lone `0.18` still displays as 18. Do not multiply `tax` by 100 a second time, and do not compute the line from `taxPercent` when `tax` is set.

`calculateQuotationTotals` turns that rate into money: line amount × rate. `quotationTaxRows` prints the breakup the quoter typed (`taxComponents`, for example `CGST 9%, SGST 9%`). Each row is that share of the **taxable** amount. The last row takes the remainder so the rows add up to the quote tax. The app does not infer CGST vs IGST.

Locked by `tests/quotationRegressions.test.mjs` and `tests/quotationTaxSplit.test.mjs`.

## Document Details JSON and tax mode

`Quotations.documentDetails` is JSON (`src/lib/quotationDetails.ts`). It holds `taxLabel`, `taxComponents`, `notes`, and `taxMode`, plus customer, delivery, and bank text. Default `taxMode` is **`itemised`** (UI label **Itemised GST**).

| `taxMode` | UI label | What the customer sees |
| --- | --- | --- |
| `itemised` (default, also any unknown value) | Itemised GST | Calculated tax, optional CGST/SGST or IGST rows, grand total includes tax |
| `applicable` | GST applicable (domestic, no amount shown) | Label only. **Tax 0. Grand total = subtotal.** Rounding is cleared. Amount in words uses that subtotal, not the itemised grand total |
| `not_applicable` | GST not applicable (international) | Tax 0. Grand total stays taxable + rounding (discounts remain) |

`presentQuotationTotals` applies this after `calculateQuotationTotals`. PDF rendering in `src/lib/quotationPdf.ts` follows the same split.

## PDF prints `INR`, not ₹

`pdfSafeText` / `pdfMoney` in `src/lib/quotationPdfText.ts` replace U+20B9 with the ASCII letters `INR`. Standard fonts used by the PDF library do not draw the rupee sign. Do not “fix” a quote PDF by putting ₹ back into the draw string.

## Each quote line keeps its own part number

`quotationItemRecords` (`src/lib/quotationService.ts`) writes `partNumber` from **that** line. A blank part number stays blank. `itemLabel` stays that line’s own label, or `${quotationNumber}-01` for line 1 when the label is empty. It must never copy another line’s part number into the label or the part field.

The editor updates a row by line id (`updateItem` in `QuotationFormDialog.tsx`), with the index only when the line has no id yet. Inputs are named `quote-line-${id}-part` so the browser does not reuse one part number across rows.

## Approval bar, own requests, phone

`decideQuoteApproval` rejects the requester: “You cannot approve your own quotation submission”. `getOpportunityApprovalDetails` sets `canDecide` only for the assigned authority, and only when they are not the requester. `PendingApprovalBar` renders **Approve** and **Reject** only when `canDecide` is true. Everyone else sees “Awaiting approval from …”.

On the phone opportunity screen the bar is `sticky` (`fixed` to the bottom). It covers the bottom action row, including the **phone / call** button. It also bumps `SheetGate`, which hides Quick Add while the bar is up. Desktop uses the same component without `sticky`, under the header.

## Folder names and Zite tools

- Live CRM code is `apps/vallure-crm-v0-3-copy` even though the product version is v0.4.1. Renaming the folder breaks the Zite / `crm-pilot` sync.
- `grep` and every other sandbox file tool need the `sandboxId` from `create_sandbox`. A workspace-wide grep with no sandbox id does not run.
- Handover builds Project URL as `https://projects.valluregroup.com/project/:id`. Stored links that still name `edwauzm53d`, `8xahmasxxj`, or `snapaewdvp.zite.so` are rewritten on display (`liveProjectsUrl` / `liveProjectsText`). The Projects app’s own `buildProjectsV02Url` may still hardcode `snapaewdvp.zite.so` — align that on Projects cutover ([`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md)).
- No `window` / `matchMedia` / `localStorage` during render (hydration #418).
- Shell badges poll no faster than 15 minutes (`SHELL_BADGE_FLOOR_MS`), plus fetch on focus.
- One helper per behaviour. Phone screens call `src/lib/*`; they do not reimplement tax, upload, probability, or handover.

## Workspace display name

Zite currently names workspace `ae4eaae599e2c4f2` **Vallure Sales**. Docs and the GitHub mirror sometimes say CRM Pilot. Use the id when a tool asks for `workspaceId`.
