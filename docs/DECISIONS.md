# Decision log — Vallure CRM

Format: **Date / version** · **Decision** · **Reasoning** · **Status**

Where a reason was not written down historically, status still records what shipped; reasoning says **reason not recorded**.

---

## Aug–Sep 2025 (from Suryaa’s notes)

| Date / version | Decision | Reasoning | Status |
| --- | --- | --- | --- |
| Aug 2025 | Ownership + manufacturing-oriented stages; **Deals → Opportunities** | Align language with BD/manufacturing process | **Accepted** — Opportunities + stage pipeline live |
| Aug 2025 | Cost left empty until costing is done | Avoid fake costs before costing completes | **Accepted** |
| 0.2.3 | Cost input added | Need a place to capture internal cost when ready | **Accepted** |
| Aug–Sep | Tasks with optional link to an opportunity | Track work not always tied to a deal | **Accepted** |
| ≤9 Sep | Service lines = dropdown + free text | Flexibility for non-standard lines | **Accepted / buggy** — still buggy as of 9 Sep note |
| 24 Aug | Approval step after costing, before quote (Dinesh & Gokul) | Gate commercials before customer quote | **Accepted** — quote approval flow live; later “flexible quoting” note conflicts (see 24 Nov) |
| Aug–Sep | Documents via SharePoint link + OneDrive connector | Single source for files in Microsoft tenant | **Accepted** |
| Aug–Sep | RFQ target price as a hidden field | Requested | **NOT POSSIBLE** — abandoned |
| Aug–Sep | Lead can exist without an account | Early BD before account hygiene | **Accepted** |
| Aug–Sep | Status-change timeline “like a production CRM” | Auditability of stage/approval changes | **Accepted** — Opportunity Log |
| Aug–Sep | Skip adding activities/tasks from account page; prefer 360 card | Focus interaction on opportunity 360 | **Accepted** |
| Aug–Sep | No self-approval | Segregation of duties | **Accepted** |
| Aug–Sep (Saravanan Sir) | Carry accounts/contacts from leads; dedupe contacts by email+mobile; filter contacts by account; Overview/Relationships/Sales/Work/Team menu | Usability / data quality | **Accepted** (menu live; dedupe/filter — verify depth in REGRESSIONS/ROADMAP) |
| Aug–Sep | Notifications and reminders | Keep BD responsive | **Accepted** — implemented; ordering/perf still open |
| Aug–Sep | Task-comments architecture | Need discussion model on tasks | **Open** |
| Aug–Sep | Costing-request copy must filter out Quotes, target price, PO | Don’t leak commercials into costing | **Accepted as intent** — **not verified** in current handover path |
| 0.2.3 / 0.3 | Won opportunities handed over to Projects by API; won-only | Hand execution to Projects cleanly | **Accepted** |
| 0.3; again 25 Nov; withdraw 26 Nov | Owner retrieve/cancel of approvals | Requester must be able to withdraw | **Accepted** — withdraw built 26 Nov; had to be re-done after regression |
| v0.4.1 (Prabhu) | Lost reasons: 12 predefined; details required only for Other; PO received / receipt / acceptance dates | Structured loss + PO tracking | **Accepted** |
| 24 Nov | Flexible quoting: only quotation + costing before approval; no rigid rules | Speed / pragmatism | **Accepted as direction** — **conflicts** with earlier “cost breakdown mandatory before quoting”; treat as unresolved product tension |

---

## Nov–Dec 2025/2026 (agent session history)

| Date / version | Decision | Reasoning | Status |
| --- | --- | --- | --- |
| Nov 2025 | SSR / TanStack Start migration for CRM shell | reason not recorded in full; platform direction | **Accepted** — drove hydration + polling cost issues |
| Nov 2025 | Shell badge polling floor raised after ~60s polling burned workflow runs | Cost control post-SSR | **Accepted** — **15 min floor** (`SHELL_BADGE_FLOOR_MS`); 60s approach **reversed** |
| ~Nov 2025 | Phone redesign snapshot **6652916** | Mobile UX push | **Rolled back** to `650eab71` via `0bc2f30b` |
| 25–26 Nov | Re-build approval withdraw for requesters | Needed again after prior “done” claim | **Accepted** |
| Late Nov / early Dec | Tablet UI optimization pass | Touch + mid-width layouts | **In progress / PR** — see CRM-Vallure tablet branches |
| Dec 2025 | Playwright CRM Test Agent login + draft verify harness | Stop mocked-only confidence | **Accepted** — GitHub `SuryaaKR/CRM-Vallure` |
| Dec 2025 | Phone SharePoint upload must send Content-Range; Document Type required on phone | Parity with desktop; Graph session rules | **Accepted** — Batch 1 fix in `vallure-crm-v0-3-copy` |
| Dec 2025 | Probability display helper shared (`formatProbability`) | Phone showed wrong % | **Accepted** — Batch 2 |
| 5 Dec 2026 | Handover writes Opportunity Log (`Field Changed=Handover`) with name + Projects link | Users couldn’t see who handed over | **Accepted** — live snapshot **6772029** / commit **c2dd2557** |
| 5 Dec 2026 | Backfill three historical handovers with Berlin time in New Value text | `Changed At` is write-time only | **Accepted** — three log rows written; idempotent |
| 5 Dec 2026 | Do not publish from agents without explicit yes; preview shares DB | Pilot data is real | **Accepted** — standing rule |
| 5 Dec 2026 | Regression safety net: smoke @ 390/820/1440, RELEASE_CHECKLIST, backup/rollback docs | Regressions too frequent | **Accepted** — merged PR #5 |
| 6 Dec 2026 | Proof-before-done process + FEATURE_MAP; independent reviewer before publish | Agents reporting “done” without evidence / self-grading | **Accepted** — see `DEVELOPMENT_PROCESS.md` |
| 10 Dec 2026 | Onboarding pack (`START_HERE`, `GOTCHAS`, `GLOSSARY`, `VALLURE_APPS_INDEX`) plus quote regression tests and a read-only published smoke at 390 and 1440 | Future agents were onboarding from stale notes and repeat quote bugs had no single gate | **Accepted** — docs and tests only; nothing published |

---

## Standing engineering decisions

| Decision | Reasoning | Status |
| --- | --- | --- |
| One helper per behaviour across phone/tablet/desktop | Duplicated phone logic caused repeated regressions | **Accepted** |
| No matchMedia/localStorage/window during render | React #418 hydration mismatches | **Accepted** |
| QA-TEST only + delete after; signed-in tests | Preview shares live DB | **Accepted** |
| Export DB before backfill/migration | Code rollback ≠ data rollback | **Accepted** |
| Done = typecheck/build + 390/820/1440 screenshots + flow + SELECT checks; separate reviewer before publish | Proof and independent grade | **Accepted** |
