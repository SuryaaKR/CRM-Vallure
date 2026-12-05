# Roadmap — open items (Vallure CRM)

Priorities: **P0** rollout blockers · **P1** near-term product · **P2** polish / later.

## P0 — Rollout blockers (from 4 Sep)

- [ ] Duplicate **RFQ ID** test under simultaneous creation
- [ ] Real-role permission tests (BD, costing, management)
- [ ] Approvals, notifications, and archive tested end-to-end (signed-in)
- [ ] Backup and rollback (in progress — this safety-net work)

## P1 — Costing

- [ ] Costing requests aren’t logged in the timeline
- [ ] Cost-request window “view opportunity” goes to the pipeline (should open the card)
- [ ] Cost-request window has no access to the opportunity’s documents

## P1 — Approvals

- [ ] Cost revision after approval
- [ ] Second approval from Negotiation and Quote Sent stages
- [ ] Won amount separate from quote amount (asked twice)
- [ ] Two-person approval above a threshold

## P1 — Handover

- [ ] Verify commercials filter on handover package
- [ ] Finalise what a handover includes (document set + fields)

## P1 — Quoting and RFQs

- [ ] Quote PDF generator (harden / complete)
- [ ] Multi-item RFQ IDs (e.g. `RFQ_VAE-0002-02`)

## P1 — Pipeline

- [ ] Shorter pipeline status labels
- [ ] Moving back from Quote Sent to Quote Prepared (product rules + UI)
- [ ] All cards visible (pagination / virtualization issues)
- [ ] Pipeline search for account names like LMW and for RFQ IDs (harden)
- [ ] Won metric on pipeline / dashboard

## P1 — Leads, accounts, contacts

- [ ] Contact designation on leads
- [ ] “Create opportunity” from an account should open the new card
- [ ] Account status auto-updates through lead → qualified → won
- [ ] Leads linked to accounts (clearer lifecycle)
- [ ] Custom service lines
- [ ] Probability editable by anyone (policy decision + UI)

## P2 — Dashboard and calendar

- [ ] More dashboard charts
- [ ] Simpler Team KPIs
- [ ] Agenda-style calendar

## P2 — Tasks and activities

- [ ] “Mark done” is broken
- [ ] Drag-and-drop images
- [ ] Attachments on tasks
- [ ] Archive activities after 20–30 days

## P2 — Performance and notifications

- [ ] Activity counts flicker
- [ ] Approvals page is slow
- [ ] Archiving reloads the pipeline heavily
- [ ] Notifications aren’t newest-first

## Later

- [ ] In-app how-to guide
- [ ] Custom subdomain
- [ ] Fillout document templates (quote, costing, proforma, invoice, PO, debit note) sent from the BD mailbox

## Projects app

- [ ] Architecture TBD with Gokul and Prabhu (**TODO**)

## Related docs

- Testing: [`TESTING.md`](./TESTING.md)
- Pre-publish: [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md)
- Rollback: [`ROLLBACK.md`](./ROLLBACK.md)
