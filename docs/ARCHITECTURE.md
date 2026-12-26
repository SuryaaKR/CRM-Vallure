# Architecture — Vallure CRM (`9hmamrpcma`)

**Folder note:** `apps/vallure-crm-v0-3-copy` is the live production app **Vallure CRM v0.4.1** (`9hmamrpcma`) in workspace **Vallure Sales** (`ae4eaae599e2c4f2`; older notes say CRM Pilot). Do **not** rename or move it (Zite + `SuryaaKR/crm-pilot` two-way sync key off that path). Do not build on `apps/vallure-crm-v0-3` (`txwvpsed2h`), `apps/vallure-crm-v0-4` (`39jzfr8vyg`), or `apps/vallure-crm-v0-4-2` (`hvsv9jxbzy`). App-code mirror: `SuryaaKR/crm-pilot`. Agent PRs/docs: `SuryaaKR/CRM-Vallure`. All apps: [`VALLURE_APPS_INDEX.md`](./VALLURE_APPS_INDEX.md).

## External IDs

| Resource | ID |
| --- | --- |
| Zite app (CRM) | `9hmamrpcma` (“Vallure CRM v0.4.1”) |
| CRM workspace / database base | Vallure Sales · `ae4eaae599e2c4f2` |
| App source folder | `apps/vallure-crm-v0-3-copy` (**do not rename**) |
| Other CRM folders (do not build on) | Removed 26 Dec 2026 (`bc967b6…`); former ids `txwvpsed2h`, `39jzfr8vyg`, `hvsv9jxbzy` |
| Live URL | `https://9hmamrpcma.zite.so` · custom `https://crm.valluregroup.com` |
| GitHub app-code mirror | `SuryaaKR/crm-pilot` (two-way with Zite workspace) |
| GitHub agent tools / docs | `SuryaaKR/CRM-Vallure` |
| Projects API base | `c5b32f890dfebc3f` |
| Projects table | `tnSj1Chj9vf` |
| Projects app URL (records) | `https://projects.valluregroup.com` (used in Project URL links) |
| CRM SharePoint site / drive | see `src/lib/sharePointConfig.ts` (`SHAREPOINT_CONFIG`) |
| Projects SharePoint drive | `PROJECTS_SHAREPOINT_CONFIG` in the same file |

**Auth:** Internal app; Google sign-in; `@valluregroup.com` domain. Session ~14 days (`zite.config.json`). CRM Test Agent is a dedicated Member used for signed-in automation.

**Secrets (names only):** CRM `ZITE_PROJECTS_API_KEY`, `ZITE_ONEDRIVE_ACCESS_TOKEN`, `ZITE_APP_URL`. Projects side uses `ZITE_CRM_TABLES_API_KEY` for Account lookup. Full cutover list: [`NEW_APP_CUTOVER.md`](./NEW_APP_CUTOVER.md). Never commit or print values.

Preview/draft UI and live UI share **one** database. Writes from unpublished previews still hit production data.

---

## App structure

```
apps/vallure-crm-v0-3-copy/
  src/
    routes/          # TanStack Router (_app shell, pages, api/$endpoint)
    pages/           # Desktop screens
    mobile/          # Phone shell + screens (<768)
    components/      # Shared UI (Opportunity 360, docs, quotes, notifications, …)
    functions/       # Server endpoints (*.functions.ts)
    lib/             # Shared helpers (formatting, Graph, polling, handover, …)
  tests/             # Node unit tests (loadAppCode + stubbed db)
  qa/                # In-app QA notes / older checklist
  scripts/           # One-off backfills (e.g. handover log)
```

Routing uses `pickScreen(Desktop, Mobile)` so phone and desktop share the same URL. Tablet (768–1279) currently rides the **desktop** page tree with responsive layout; phone is `<768` (`MOBILE_BREAKPOINT` in `src/mobile/useMobile.ts`).

### Main screens

| Nav group | Screens |
| --- | --- |
| Overview | Dashboard, My Day |
| Relationships | Leads, Accounts (+ detail), Contacts |
| Sales | Pipeline (+ Opportunity 360 sheet/card), Approvals |
| Work | Activities, Tasks, Calendar |
| Team | Team KPIs, Team Dashboard |
| Insights | Reports |

**Opportunity 360** (`OpportunityDetailView` / mobile `OpportunityRecord`): overview, activity & tasks, documents, quotations, approvals, handover controls, watchers, comments.

---

## Layouts

| Band | Width | Shell |
| --- | --- | --- |
| Phone | `< 768` | Mobile bottom/top shell (`mobile/Shell.tsx`), list → record sheets |
| Tablet | `768–1279` | Desktop chrome, denser responsive columns (no separate tablet router) |
| Desktop | `≥ 1280` (tested at 1440) | Navy sidebar + content |

**Rule:** one shared helper per behaviour (probability format, Content-Range upload, handover log labels, money, stage validation). Phone screens must call shared `src/lib/*` — do not fork business rules into `mobile/`.

**Hydration:** first client render must match SSR. No `window` / `matchMedia` / `localStorage` in render path (`useIsMobile` initializes `false` then reads in `useEffect`).

---

## Server functions

Endpoints live under `src/functions/*.functions.ts` and are reached via `src/routes/api/$endpoint.ts`. Important groups:

- **CRM CRUD / lists:** accounts, contacts, leads, pipeline, opportunities, activities, tasks, calendar, reports, team KPIs
- **Opportunity 360:** `getOpportunityDetail`, `saveOpportunity`, `validateStageTransition`, `logOpportunityChange`
- **Quotations / approvals:** create/revise/delete quotation, PDF generate, `submitQuoteForApproval`, `decideQuoteApproval`, `withdrawApproval`, `resolveApprovalAuthority`
- **Documents:** `startDocumentUpload`, `completeDocumentUpload`, `uploadDocument`, preview/thumbnail, link, archive, CRM folder helpers
- **Handover:** `handoverOpportunity`, `getHandoverDocuments`, `getHandoverStatus`
- **Notifications:** create/list/mark read/clear; reminder sweep
- **Search:** `globalSearch`

Access control helpers: `src/lib/accessControl.ts` (archive vs permanent delete ownership rules).

---

## SharePoint / Graph uploads

1. Ensure CRM opportunity folder under account folder (`crmOpportunityFolder` / `opportunityDocumentFolder`).
2. `startDocumentUpload` creates a Graph **upload session**.
3. Browser PUTs chunks with **`Content-Range`** (`sharePointUploadSession.ts`).
4. `completeDocumentUpload` registers the Documents row (`sharePointItemId`, drive id, webUrl, type).

Max file size and drive ids: `sharePointConfig.ts`. Handover **copies** eligible types to the Projects SharePoint drive and creates/updates a Projects record via Tables API.

---

## Notifications & polling / SSR

- Shell badges (notifications + pending approvals) use `crmPollers` → `polledResource` with **`SHELL_BADGE_FLOOR_MS = 15 minutes`** (`shellBadgeGate.ts`).
- Automatic fetches respect the floor, skip when `document.hidden`, coordinate across tabs via `localStorage` timestamps.
- Bell open may refresh more often (1-minute floor).
- `/_app` loader historically re-ran badge endpoints too aggressively after SSR migration; the floor exists specifically to control **workflow-run cost**. Prefer fetch-on-focus + floor over sub-minute polling.

---

## Projects handover

- **Won-only** opportunities; any signed-in member may request (permission evolved Nov/Dec 2026).
- Validates required commercial/execution fields + selected documents (eligible types only).
- Creates/updates Projects row; copies files; sets CRM `Handover Status`, requester, timestamp, `Project URL`.
- Writes **Opportunity Log** `Field Changed = Handover` (name resolved via auth users on read).
- Never run a real handover from QA unless Suryaa asks; smoke tests assert log UI on **existing** handed-over cards.

---

## Quotations (money, tax, PDF)

Commercial arithmetic is `src/lib/quotationTotals.ts`, shared by the form, `quotationService`, the PDF, and approval value checks.

- Line **Tax %** is stored on Quotation Items.`tax` as a fraction (`0.18` = 18%). `lineTaxInput` prefers `tax` over the editor’s 0–100 `taxPercent`.
- `presentQuotationTotals` applies Document Details `taxMode`: `itemised` (default), `applicable` (tax 0, grand total = subtotal, words from that subtotal), `not_applicable` (tax 0, grand total = taxable + rounding).
- `taxComponents` / `taxLabel` / `notes` live in the Document Details JSON. PDF tax rows come from `quotationTaxRows` (typed shares of the taxable amount). CGST/SGST is not inferred.
- `pdfMoney` prints `INR 20,000.00`, never the rupee sign.
- `quotationItemRecords` keeps each line’s own `partNumber` and `itemLabel`.

Tables: **Quotations**, **Quotation Items**, **Quotation Templates**, **Quote Approvals**, **Approval Authorities**.

---

## Auth / roles

- Google SSO members of `valluregroup.com`.
- Approval authorities are rows in **Approval Authorities** (linked user, limits, active flag) — not a separate IdP role system.
- Owner-gated permanent delete; archive is wider (team). Exact matrices: still a rollout test gap (see ROADMAP).
