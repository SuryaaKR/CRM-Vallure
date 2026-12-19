# Development process — proof before done

Applies to every agent or developer working on **Vallure CRM v0.4.1** (`9hmamrpcma`, folder `apps/vallure-crm-v0-3-copy`). Binding summary lives in [`AGENTS.md`](../AGENTS.md). This page is the fuller form.

---

## 1. Done means proven

A change is **not finished** until evidence is attached to the final report **and** the PR body:

| Evidence | Requirement |
| --- | --- |
| Type-check + build | `check_app` / verify green on the draft tip |
| Screenshots | Changed screens at **390**, **820**, and **1440** px |
| User flow | Exact clicks taken (signed-in preview), step by step |
| Data check | Numbers/records verified with **SELECT-only** SQL (or equivalent read) against the live shared DB |
| Report | List each artifact path / query result in the handoff |

“Looks good locally” or “build passed alone” is **not** done. “Not tested” is a valid line item; unqualified “done” is not.

---

## 2. Use it like a real user

1. Exercise the change in the **Zite sandbox / unpublished preview**, signed in as the CRM test account (`4vx5br79@mail.grokbot.com`). **Never** put passwords, JWTs, or usage tokens in the repo or chat.
2. Create only **`QA-TEST*`** (or `QA-TEST-` prefixed) disposable data; **delete it afterwards** (CRM + SharePoint when present). Confirm **0 leftovers** and unchanged pipeline totals when the flow touched pipeline.
3. Prefer real signed-in Playwright / browser flows over mocked-only confidence for release gates.
4. Maintain [`FEATURE_MAP.md`](./FEATURE_MAP.md): a user’s-eye inventory of every page, sidebar item, button, dialog, and workflow, with file/component and tables read/written. **Update it with every feature change.**

---

## 3. The builder does not grade itself

Before asking Suryaa to **publish**:

1. A **separate reviewer** (Tester bot, or a fresh agent that did **not** write the code) checks the change against [`FEATURE_MAP.md`](./FEATURE_MAP.md) and the evidence pack.
2. Record the reviewer’s pass/fail + notes in the **PR body**.
3. Only then run [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md) and ask for publish approval.

Self-attestation without an independent check is insufficient for publish.

---

## 4. Human approval only for one-way actions

| Needs Suryaa’s **explicit yes** | Proceed without asking |
| --- | --- |
| Publishing the app | Sandbox edits, `check_app`, unpublished commits |
| Destructive schema delete/alter | Branches, PRs, draft snapshots |
| Writing to live **business** data (non–QA-TEST) | Creating/deleting **QA-TEST*** data (then cleanup) |

Preview and live share **one** database — QA-TEST discipline still applies. When in doubt on irreversible data, stop and ask.

---

## 5. Repeated corrections become checks

If the same bug or correction appears **twice**:

1. Add a **deterministic** check (Playwright smoke assertion or Node unit test against real app code) so it cannot regress silently.
2. Record the decision in [`DECISIONS.md`](./DECISIONS.md) and/or a [`CHANGELOG.md`](./CHANGELOG.md) line.
3. Prefer shared helpers over duplicating phone/desktop logic (see AGENTS hard rules).

---

## 6. Regression gate (required before publish)

These checks lock bugs that already came back once. They do not replace the signed-in flow in section 2. A failure is a regression: do not publish, and do not weaken the assertion to go green.

### Quote arithmetic (no network)

Run inside the Zite sandbox for workspace `ae4eaae599e2c4f2`, from the workspace root. The tests import the live helpers with esbuild (`tests/helpers/loadAppCode.mjs`). They do not call the database.

```bash
node --test \
  apps/vallure-crm-v0-3-copy/tests/quotationRegressions.test.mjs \
  apps/vallure-crm-v0-3-copy/tests/quotationTotals.test.mjs \
  apps/vallure-crm-v0-3-copy/tests/quotationTaxSplit.test.mjs \
  apps/vallure-crm-v0-3-copy/tests/quotationPdfText.test.mjs
```

Covers: line tax from the stored `tax` fraction (not `taxPercent` when both are set); CGST/SGST rows from `quotationTaxRows`; GST applicable → tax 0 and grand total = subtotal, with amount-in-words from that subtotal; each line keeps its own part number and label.

### Published smoke, read-only, 390 and 1440

From this repo (`SuryaaKR/CRM-Vallure`), signed in as CRM Test Agent. Hits `https://9hmamrpcma.zite.so` only. Does not create rows. A `QUARANTINE` line is not a pass: it means the check could not be exercised without a write (today: the approval bar, because this account is not sitting on a pending quotation). Report it. Do not turn it into a silent skip.

```bash
set -a && source /cursor/stores/self/secrets/zite-crm-test-login.env && set +a
npm install
npm run smoke:published
```

Dashboard, pipeline search, opportunity documents, quotation surface (PDF preview is **not** generated, because generate writes), approval bar when the account can decide.

The older `npm run smoke` suite still creates `QA-TEST*` rows and must delete them. It is the broader gate in [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md). Any FAIL there is a real bug.

### Other Vallure apps

Projects offline checks (sandbox `c5b32f890dfebc3f`):

```bash
node apps/vallure-projects-v-0-3/qa/pm-regression.mjs
node apps/vallure-projects-v-0-3/qa/gantt-hierarchy-regression.mjs
node apps/vallure-projects-v-0-3/qa/gantt-markers-regression.mjs
node apps/vallure-projects-v-0-3/qa/simulation-findings-regression.mjs
```

Desk (sandbox `be5bc5d4db3b6674`):

```bash
node --test apps/vallure-desk/qa/desk-regressions.test.mjs
```

IST formatting, Security excluded from approver roles, and the “can’t approve your own request” guard.

---

## Related

- [`FEATURE_MAP.md`](./FEATURE_MAP.md) — UI inventory
- [`TESTING.md`](./TESTING.md) — smoke / parity / visual-diff
- [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md) — pre-publish gate
- [`ROLLBACK.md`](./ROLLBACK.md) — backup before migrations
