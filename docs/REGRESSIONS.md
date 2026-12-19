# Known regressions — Vallure CRM

Each entry: **symptom → cause → lesson**. Prefer prevention via shared helpers + smoke suite.

| When | Symptom | Cause | Lesson |
| --- | --- | --- | --- |
| Nov 2025 | React hydration **#418** / text mismatches on phone | `matchMedia` / viewport read during first render disagreed with SSR | Never read `window`/`matchMedia`/`localStorage` during render; defer to `useEffect` |
| Nov 2025 | Workflow-run cost spike; badges thrashing | SSR `/_app` loader + ~**60s** polling re-fetched notifications/approvals constantly | Keep **15-minute** floor + fetch-on-focus; don’t “fix” with tighter polls |
| Nov 2025 | Phone UX broken after redesign publish | Snapshot **6652916** phone redesign regressing core flows | **Rolled back** to `650eab71` via `0bc2f30b`; don’t publish large phone rewrites without field-parity + smoke @ 390 |
| 25 Nov | Requester could not withdraw approval | Prior “done” withdraw path missing/regressed after later changes | Owner/requester cancel must be covered by signed-in smoke; “done” without test is not done |
| Dec 2025 | Phone SharePoint upload failed | Upload session PUT missing **Content-Range** / incomplete parity with desktop | One shared upload-session helper; smoke upload on 390/820/1440 |
| Dec 2025 | Phone docs lacked Document Type | Phone UI omitted required type picker | Shared behaviour; required picker on all layouts |
| Dec 2025 | Probability showed wrong (e.g. 0.5% style) | Phone duplicated/incorrect formatting vs desktop | Shared `formatProbability` (or equivalent) only |
| Dec 2025 | Global “fixes” broke other surfaces | Change without visual diff on untouched views | Pre-publish visual-diff gate |
| Dec 2025 | Rewrites shipped without field parity | Screen rebuild dropped fields/actions | Field-parity checklist whenever a screen is rewritten |
| Dec 2025 | Confidence from mocked unit tests only | Mocks didn’t catch Graph/UI/auth issues | Real CRM Test Agent Playwright against draft/preview |
| 5 Dec 2026 | Handover invisible on opportunity card | `handoverOpportunity` updated opp fields but wrote **no Opportunity Log** | Log every meaningful state change users need to audit; backfill carefully with Berlin time in text when `Changed At` ≠ event time |
| Ongoing | Phone screens drift from desktop rules | Logic copied into `mobile/` instead of shared `lib/` | **One helper per behaviour** across phone/tablet/desktop |
| Ongoing | Preview testing corrupted mental model of “safe writes” | Preview and live share one DB | QA-TEST only + delete; never assume draft is isolated |
| Dec 2026 | Quote tax used the editor percent instead of the stored fraction, or GST-applicable mode still added tax | `tax` is 0.18; `presentQuotationTotals('applicable')` zeros tax and sets grand total to the subtotal | `tests/quotationRegressions.test.mjs` |
| Dec 2026 | Editing one quote line overwrote another line’s part number | Row updates keyed poorly, and labels were filled from a neighbour’s part number | `quotationItemRecords` keeps each line’s own part number and label; same test file |
| Dec 2026 | PDF showed a missing glyph for ₹ | Standard PDF font has no rupee sign | `pdfMoney` prints `INR`; `tests/quotationPdfText.test.mjs` |

## Prevention map

| Lesson | Gate |
| --- | --- |
| Layout / hydration | Smoke @ 390/820/1440; no window-in-render rule in AGENTS.md |
| Upload / Graph | Smoke document upload all viewports |
| Untouched views | `npm run visual-diff` |
| Rewrites | `npm run parity` + DATA_MODEL field list |
| Data migrations | Backup export before backfill; ROLLBACK.md |
| Publish | RELEASE_CHECKLIST.md must be green |
