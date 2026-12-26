# Changelog — Vallure CRM

Snapshot/commit ids are recorded when known. Gaps say **reason not recorded** / **id not recorded**. Times are Europe/Berlin unless noted.

## December 2026 (newest first)

| Date | Live snapshot / commit | Change |
| --- | --- | --- |
| 2026-12-26 | CRM-Vallure docs/tests PR | Added `NEW_APP_CUTOVER.md`, `ONBOARDING_DEV.md`, `KNOWN_WIRING.json`, `npm run test:preflight` / `test:contracts` / `test:cutover-contract` / `test:functional`. Corrected stale “still writes edwauzm53d” docs. Noted orphan CRM folders removed in Zite commit `bc967b640a4234d781164b198f89b8918a8a2a26` (unpublished). |
| 2026-12-19 | `7478011` (commit `3f1a9f9`) | Switched CRM Projects links and handover URLs to `https://projects.valluregroup.com`. The rewriter maps `edwauzm53d.zite.so`, `8xahmasxxj.zite.so`, and `snapaewdvp.zite.so` across logs, notes, activities, and comments. Updated all 8 stored CRM DB links (4 **Opportunities**, 4 **Opportunity Log**). |
| 2026-12-19 | `7477634` (commit `165cc60`) | Added backend payload rewriting for legacy Zite Projects URLs in `getOpportunityDetail`, activities, and comments. |
| 2026-12-19 | `7477263` (commits `f18e80d`, `2dd135b`) | Team KPIs, Reports, Account totals, and Dashboard recent deals now compute INR values dynamically instead of summing stale stored **Value In INR** (Team open pipeline ₹17.91 Cr → ₹20.73 Cr). Fixed mobile left navigation drawer scrolling (`h-dvh` flex column with `overflow-y-auto` and safe-area padding). Moved the handover Projects base URL off retired `edwauzm53d.zite.so`. |
| 2026-12-19 | `7477106` (commit `ffb854d`) | Fixed the open pipeline total when stored **Value In INR** had a stale FX rate of 1 (e.g. USD deal `P1430`): open pipeline ₹17.91 Cr → ₹20.73 Cr, weighted ₹7.94 Cr → ₹8.50 Cr, Lost ₹1.11 Cr → ₹1.19 Cr. |
| 2026-12-14 | `7205110` (commit `5881c70`) | Fixed tablet/iPad quotation PDF preview not showing page 2: touch screens render stacked `pdfjs-dist` canvases plus an **Open PDF** link; desktop keeps the iframe. |
| 2026-12-14 | `7203322` (commit `2740807`) | Quotation PDF `amountInWords` now keeps exact cents (USD) / paise (INR) instead of rounding; duplicate or blank Delivery & Packing wording is omitted. |
| 2026-12-10 – 2026-12-11 | `7060443`, `7069300` | Added the mobile approval shortcut (Approve/Reject bar pinned on opportunity and quote review screens) and fixed the `+` button issue. |
| 2026-12-10 | docs: Zite `50d5d1c`, GitHub PR #8 | Onboarding docs and CRM regression checks committed (docs and tests only). PR #8 merged into `main` on 2026-12-19. |
| 2026-12-08 | published | Added per-quote tax option for domestic sales ("GST applicable" mode where total equals subtotal alongside itemised CGST/SGST). |

## 2025 — early product line

| Version | Approx date | Notes |
| --- | --- | --- |
| **Beta** | 23 Aug | Initial BD CRM beta |
| **Demo** | Aug | Demo build for stakeholders — detail not recorded |
| **Pilot** | 25 Aug | Pilot with live BD users |
| **Dev 0.1** | 27 Aug | Handover of build ownership to Prabhu |
| **0.2** | Aug–Sep | Pipeline / CRM hardening — detail not fully recorded |
| **0.2.2** | Sep | Incremental — id not recorded |
| **0.2.3** | Sep | Cost input; Projects handover API (won-only) direction |
| **0.3** | Sep | Approvals maturity; owner cancel/retrieve marked done (later reworked) |
| **0.4 / 0.4.1** | 11 Sep | Lost reasons + PO dates (Prabhu); quoting flexibility evolving |

## Late 2025 — platform & mobile (pre–publish timeline)

| When | Snapshot / commit | Notes |
| --- | --- | --- |
| Pre-Nov (QA era) | live `4374814` / preview `4375302` | Quotation-template QA checkpoint |
| Nov | SSR migration (ids not fully recorded) | TanStack Start shell; hydration + polling fallout |
| Nov | ~60s badge polling | Reversed — too expensive on workflow runs |
| 24 Nov | product note | Flexible quoting decision (see DECISIONS) |
| 25 Nov | id not recorded | Approval withdraw needed again |
| 26 Nov | id not recorded | Withdraw flow rebuilt |

## Known live publishes (Nov–Dec)

| When (Berlin) | Snapshot | Commit | Notes |
| --- | --- | --- | --- |
| 23 Nov (night) | **`5983858`** | **`79b2efd`** | Polling 60s + idle pause |
| 24 Nov ~00:04 | **`6315705`** | **`1d632e41`** | Workflow-run cost cuts |
| 24 Nov ~14:37 | **`6332887`** | **`f5cbf6a9` / `7a7090a8`** | Money format + draft quote delete |
| 25 Nov ~17:30 | **`6372886`** | **`f9aa781`** | Live for 26 Nov full QA |
| 26 Nov ~13:28 | **`6396381`** | **`faa805dc`** | Live during workflow-run diagnosis |
| ~27 Nov | **`6426879`** | **`6f3f6a66`** | Poller kill landed live |
| 2 Dec ~18:39 | **`6620699`** | **`9537fbe`** | SSR / load-faster base (published outside agent) |
| Early Dec | **`6633573`** | tip around `c1abd521` / `8c1e2d2b` | Observed live after badge-floor work; publisher not named in notes |
| Early Dec | **`6634131`** | **`650eab71`** | Hydration-safe / Ctrl+K; good baseline before phone redesign |
| ~3 Dec | **`6652916`** | **`a8a4294`** | Phone redesign — **later rolled back** |
| ~3 Dec (rollback) | **`6654035`** | **`0bc2f30b`** | Rollback publish restoring `650eab71` tree |
| Early Dec | **`6658392`** | id not recorded | Live while lead-open fix draft was `6659679` |
| Early Dec | **`6659679`** | tip around `d5bd291` / `6d5eb6bd` | Observed as live after earlier draft use |
| ~5 Dec morning | **`6719421`** | id not recorded | Tablet fixes observed live |
| **5 Dec** | **`6772029` (current live)** | **`c2dd2557`** | Handover Opportunity Log helpers; published by Suryaa |

## Drafts / unpublished (not live)

| Snapshot | Commit | Notes |
| --- | --- | --- |
| `6654153` | `70cb7af` | Draft/preview while live stayed `6654035` |
| Various (`6332364`, `6428246`, `6621603`, `6631592`, `6635458`, `6636259`, `6653098`, `6653176`, `6653878`, `6660042`, `6669995`, `6770826`, …) | various | Draft checkpoints — do not treat as live |
| 5 Dec 2026 docs tip | `5e097858…` (Zite) / PR #5 | Safety-net + folder-name docs — unpublished as deliverable |
| **6 Dec 2026** | this tip | Proof-before-done + `FEATURE_MAP.md` — docs-only, **do not publish** |

## How to extend

On every publish, append a row: Berlin local date, live snapshot id, app commit sha, one-line summary. Update `docs/ROLLBACK.md` “Last publish” table in the same change.
