# Glossary — Vallure CRM

Domain words as the CRM uses them. Cross-app words (gate pass, on duty) are included so an agent moving between apps does not invent a second meaning. The full app list is [`VALLURE_APPS_INDEX.md`](./VALLURE_APPS_INDEX.md).

| Term | Meaning here |
| --- | --- |
| Account | Customer or prospect company (`Accounts`). Contacts, leads, opportunities, and documents link to it. |
| Lead | Early enquiry. Can exist before an account. **Convert** creates or links an account and contact. |
| Opportunity | A sales pursuit. Replaced the older word “deal”. Identified by a record UUID. The human key is the RFQ id, which is not unique enough to route on. |
| RFQ id | `RFQ_VAE-####` style id from `getNextRfqId`. Shown in pipeline search and on the opportunity. Links and notifications use the UUID (`opportunityPath`), never the RFQ string alone. |
| Pipeline | Open opportunities by stage. Totals and the stage chart read Opportunities. Closed search can still find won/lost rows. |
| Stage | Manufacturing-oriented sales stage on the opportunity (through Quote Prepared, Won, Lost, and the stages between). Lost uses a fixed reason list; “Other” needs details. |
| Quotation | Customer commercial offer. Number series `VAE-PJ-105` upward (`formatQuotationNumber`). Statuses: Draft, Ready, Sent, Accepted, Rejected. |
| Quotation revision | A new quotation row copied from a prior one (`reviseQuotation`), with its own revision number. Approval is per quotation, not one approval for the whole opportunity. |
| Quotation item | One line: part number, description, HSN/SAC, quantity, unit, unit price, discount, `tax` fraction, amount. Identity is per line (see GOTCHAS). |
| Tax mode | How GST is printed. Itemised GST (default), GST applicable (no tax amount; grand total = subtotal), or GST not applicable. Stored as `taxMode` on Document Details. |
| Document Details | JSON on the quotation: customer and delivery text, `notes`, `taxLabel`, `taxComponents`, `taxMode`. |
| Tax components | Quoter-typed breakup such as `CGST 9%, SGST 9%` or `IGST 18%`. A split of tax already computed, not a tax decision the software invents. |
| Amount in words | Indian numbering (crore / lakh) from `amountInWords`. In GST-applicable mode the words follow the subtotal. |
| Approval authority | A row in **Approval Authorities**: a person, active flag, whether they can approve quotations, and the value they may approve. Not an IdP role. |
| Quote approval | A **Quote Approvals** row for one quotation revision. The owner submits; the assigned authority approves or rejects; the requester may withdraw. No self-approval. |
| Approval bar | `PendingApprovalBar` on the opportunity. Approve / Reject only when `canDecide`. On the phone it is fixed to the bottom and covers the call button. |
| Handover | Won opportunity copied into the Projects base, with selected SharePoint files. Writes an Opportunity Log row `Field Changed = Handover`. Do not run it from QA. |
| Project URL | Link stored on the opportunity after handover. New handovers write `https://projects.valluregroup.com/project/:id`. Older stored `.zite.so` hosts are rewritten when displayed. |
| CRM Test Agent | Signed-in test member `4vx5br79@mail.grokbot.com`. Use access on the published CRM. Env var names only in docs. |
| QA-TEST | Required prefix on any row or file an agent creates. Delete it afterwards. |
| Gate pass | Workplace **Visits** row: visitor request, approval, pass code, check-in and check-out. Portal creates them; Desk approves and runs the gate. |
| On duty | A **Staff Requests** type (with Leave) on Vallure Desk. Place is required for on duty. Approver cannot approve their own request. Security cannot approve. |
| IST | `Asia/Kolkata`. Every Desk and Portal date and time. A `YYYY-MM-DD` string is that calendar day and is not shifted through UTC. |
