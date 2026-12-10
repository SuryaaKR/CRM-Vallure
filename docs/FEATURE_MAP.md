# Feature map — Vallure CRM (`9hmamrpcma`)

User’s-eye inventory of pages, chrome, dialogs, and workflows. **Update this file with every feature change.**

| | |
| --- | --- |
| App folder | `apps/vallure-crm-v0-3-copy` |
| Desktop pages | `src/pages/*` |
| Phone screens | `src/mobile/screens/*` (`pickScreen` swaps at `<768`) |
| Shell / nav | `src/components/Layout.tsx` (`NAV_GROUPS`) · phone uses same menu (`src/mobile/nav.ts`) |
| Draft date | 10 Dec 2026 (checked against current `vallure-crm-v0-3-copy` source) |

Tables are CRM base `ae4eaae599e2c4f2` unless noted. **R** = read, **W** = write.

---

## Global chrome (every signed-in page)

| UI | Component / route | Tables / services |
| --- | --- | --- |
| Sidebar / hamburger menu (6 groups, 13 destinations) | `Layout.tsx` · `mobile/nav.ts` | — |
| Collapse sidebar | `Layout.tsx` | localStorage (after mount) |
| Breadcrumb | `Layout.tsx` | — |
| Global search (Ctrl+K) | `GlobalSearch.tsx` · `globalSearch` | Accounts, Contacts, Leads, Opportunities, Tasks (**R**) |
| Notification bell | `NotificationBell.tsx` · `getMyNotifications` / mark-read / clear | Notifications (**R/W**) |
| Pending-approvals badge | `crmPollers` · `getMyPendingApprovalCount` | Quote Approvals (**R**) |
| Help launcher / tours | `help/HelpLauncher.tsx`, `HelpPanel.tsx`, `TourRunner.tsx` | — |
| Phone Quick Add FAB | `mobile/QuickAdd.tsx` | opens Log / New lead / New account / New opportunity |

---

## Overview

### Dashboard — `/`
| | |
| --- | --- |
| Desktop / phone | `pages/Dashboard.tsx` · `mobile/screens/Dashboard.tsx` |
| Route | `routes/_app/index.tsx` |
| Main UI | Pipeline totals, stage chart (`PipelineStageChart`), open pipeline / leads snippets |
| Data | `getDashboard` → Opportunities, Leads, Activities (**R**) |

### My Day — `/my-day`
| | |
| --- | --- |
| Desktop / phone | `pages/MyDay.tsx` · `mobile/screens/MyDay.tsx` |
| Main UI | Due / overdue next-actions and tasks for signed-in user |
| Data | `getMyDay` → Opportunities, Leads, Tasks, Accounts (**R**) |

---

## Relationships

### Leads — `/leads`, `/leads/$id`
| | |
| --- | --- |
| List | `pages/LeadsList.tsx` · `mobile/screens/Leads.tsx` |
| Detail / editor | phone `LeadEditor.tsx`; desktop list dialogs |
| Buttons / dialogs | **New Lead**, edit lead, **Convert Lead**, **Archive lead**, archived filter |
| Data | `getLeads` / `saveLead` / `convertLead` / `archiveRecord` → Leads, Accounts, Contacts, Activities (**R/W**) |

### Accounts — `/accounts`, `/accounts/$id`
| | |
| --- | --- |
| List | `pages/AccountsList.tsx` · `mobile/screens/Accounts.tsx` |
| Detail | `pages/AccountDetail.tsx` · `mobile/screens/AccountRecord.tsx` |
| Buttons / dialogs | **New Account** (`NewAccountDialog`), edit/save, **Add Contact**, **Archive account**, log activity, **New opp** (phone) |
| Data | `getAccounts` / `getAccount` / `saveAccount` / `saveContact` / `logActivity` → Accounts, Contacts, Opportunities, Activities, Documents (**R/W**) |

### Contacts — `/contacts`
| | |
| --- | --- |
| List | `pages/ContactsList.tsx` · `mobile/screens/Contacts.tsx` |
| Buttons / dialogs | **New Contact** / **Create Contact**, edit, filters |
| Data | `getContacts` / `saveContact` → Contacts, Accounts (**R/W**) |

---

## Sales

### Pipeline — `/pipeline`
| | |
| --- | --- |
| Desktop / phone | `pages/Pipeline.tsx` · `mobile/screens/Pipeline.tsx` |
| Main UI | Kanban/list by stage, search/filters (`FilterBar`), totals strip, archived opportunities, open Opportunity 360 |
| Buttons / dialogs | **New Opportunity** (`NewOpportunityDialog`), open card, archive filters |
| Data | `getPipeline` / `getPipelineFilterOptions` / `saveOpportunity` / `getNextRfqId` → Opportunities, Accounts, Contacts (**R/W**) |

### Opportunity 360 (sheet / phone record)
| | |
| --- | --- |
| Desktop | `OpportunityDetailView.tsx` (+ lazy wrapper) |
| Phone | `mobile/screens/OpportunityRecord.tsx` |
| Tabs | Overview · **Activity & tasks** · **Documents** · **Quotations** · **Approvals** |
| Buttons / dialogs | Edit (`EditOpportunityDrawer`), **Rename**, stage change, **Log Activity**, **Add task**, comments (`CommentComposer`), watchers, **Submit for approval** / **Withdraw**, quotation create/revise/PDF (`QuotationFormDialog`, `QuotationsTab`), document upload/archive (`DocumentsTab`), SharePoint folder (`OpportunityFolderButton`), **Hand over to Projects** (multi-step dialog) |
| Quotation dialog | `QuotationFormDialog` + `QuotationDetailsFields`. Tax display: Itemised GST (default), GST applicable, GST not applicable. Line part number and label stay on that line (`quote-line-${id}-part`). Totals from `quotationTotals` / `presentQuotationTotals`. PDF via `generateQuotationPdf` prints `INR`, not ₹ |
| Approval bar | `PendingApprovalBar` (`data-testid="pending-approval-bar"`). Approve / Reject only when `canDecide`. Phone passes `sticky`, which fixes the bar over the call button. Requester cannot approve their own submission (`decideQuoteApproval`) |
| Data | `getOpportunityDetail`, `saveOpportunity`, `validateStageTransition`, `logOpportunityChange`, `logActivity`, `saveTask`, comments APIs, `startDocumentUpload` / `completeDocumentUpload`, quotation APIs, `submitQuoteForApproval` / `decideQuoteApproval` / `withdrawApproval`, `handoverOpportunity` → Opportunities, Opportunity Log, Activities, Tasks, Comments, Documents, Quotations, Quotation Items, Quote Approvals, Approval Authorities, Notifications; Projects base + SharePoint on handover (**R/W**) |

### Approvals — `/approvals`
| | |
| --- | --- |
| Desktop / phone | `pages/ApprovalsList.tsx` · `mobile/screens/Approvals.tsx` |
| Main UI | Pending / history queues; decide or open linked opportunity |
| Data | `getApprovals` / `decideQuoteApproval` / emails → Quote Approvals, Opportunities, Approval Authorities, Notifications (**R/W**) |

---

## Work

### Activities — `/activities`
| | |
| --- | --- |
| Desktop / phone | `pages/ActivitiesList.tsx` · `mobile/screens/Activities.tsx` |
| Buttons / dialogs | **Log activity** (`LogActivityDialog` / `LogSheet`), archive, filters |
| Data | `getActivities` / `logActivity` / archive → Activities, Accounts, Contacts, Opportunities, Leads, Documents (**R/W**) |

### Tasks — `/tasks`
| | |
| --- | --- |
| Desktop / phone | `pages/TasksList.tsx` · `mobile/screens/Tasks.tsx` |
| Buttons / dialogs | **New task** / inline add, `TaskDrawer` (edit, comments, attachments), archive |
| Data | `getTasks` / `saveTask` / task comments → Tasks, Accounts, Contacts, Opportunities, Comments, Documents (**R/W**) |

### Calendar — `/calendar`
| | |
| --- | --- |
| Desktop / phone | `pages/Calendar.tsx` · `mobile/screens/Calendar.tsx` |
| Main UI | Date-based activities / next actions |
| Data | `getCalendarEvents` → Activities, Opportunities, Leads, Tasks (**R**) |

---

## Team

### Team KPIs — `/team-kpis`
| | |
| --- | --- |
| Desktop / phone | `pages/TeamKpis.tsx` · `mobile/screens/Team.tsx` (shared team surface) |
| Data | `getTeamKpis` → Opportunities, Activities, Tasks, Leads (**R**) |

### Team Dashboard — `/team-dashboard`
| | |
| --- | --- |
| Desktop | `pages/TeamDashboard.tsx` (phone via Team screen / same route pick) |
| Data | `getTeamDashboard` → Opportunities, Activities, Approvals aggregates (**R**) |

---

## Insights

### Reports — `/reports`
| | |
| --- | --- |
| Desktop / phone | `pages/Reports.tsx` · `mobile/screens/Reports.tsx` |
| Data | `getReports` / `getReportsEnhanced` → Opportunities, Leads, Activities (**R**) |

---

## Cross-cutting workflows

| Workflow | Entry points | Primary tables / systems |
| --- | --- | --- |
| Create account | New Account dialog, Quick Add | Accounts (**W**) |
| Create / convert lead | Leads list, Quick Add, Convert | Leads, Accounts, Contacts (**W**) |
| Create opportunity + RFQ ID | Pipeline, Quick Add, account | Opportunities (**W**), `getNextRfqId` |
| Log activity | Lists, 360, Quick Add, account/lead | Activities (**W**) |
| Stage transition (incl. Lost fields) | Opportunity 360 / edit drawer | Opportunities, Opportunity Log (**W**); `LostTransitionFields` |
| Quote → approval → decide/withdraw | Quotations tab, Approvals page | Quotations, Quote Approvals, Notifications (**W**) |
| Document upload (Content-Range session) | Documents tab / phone upload | Documents (**W**), SharePoint Graph |
| Handover Won → Projects | Opportunity 360 | Opportunities, Opportunity Log, Documents; Projects API `c5b32f890dfebc3f`; Projects SharePoint |
| Watch / comments / mentions | Opportunity 360, Task drawer | Opportunities.Watchers, Comments, Notifications (**W**) |
| Archive / restore / delete | Record menus | `archiveRecord` / `restoreRecord` / `deleteRecord` (owner rules) |

---

## Maintenance note

When adding a page, sidebar item, button, dialog, or workflow: append a row here in the same PR, and exercise it under [`DEVELOPMENT_PROCESS.md`](./DEVELOPMENT_PROCESS.md).
