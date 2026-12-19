# Backlog — Vallure CRM

Open work for Vallure CRM v0.4.1 (`9hmamrpcma`). Nothing here is approved to build or publish until Suryaa says yes.
Older open product items from the 4 Sep review are kept in [`ROADMAP.md`](./ROADMAP.md). Shipped work is in [`CHANGELOG.md`](./CHANGELOG.md).

Last updated: 2026-12-19 (IST)

## Planned features

- [ ] **Role-based access control (after Projects roles).** Bring Vallure Desk's **Staff Roles** + server-side guard pattern into CRM.
  - Finance: viewer, and can leave comments. *To confirm with Suryaa:* whether comment attachments are allowed.
  - Production: restricted view. *To confirm with Suryaa:* allowed menus, stages, and which commercial fields are hidden.
  - Order: Projects roles first, then CRM.

## Improvements and tech debt

- [ ] **Mobile approval shortcut — header chip lag.** After Approve, the header status chip can briefly show `Pending` until the page is refreshed.
- [ ] **Approval-bar smoke test.** Add an approval-bar smoke test using a `QA-TEST` setup. Today 2 approval-bar smoke checks are quarantined because **CRM Test Agent** has no pending quote assigned.
- [ ] **Optional Step 3 code cleanup.** Deferred. Needs Suryaa's explicit approval before starting.
- [ ] **Optional test access.** Grant **CRM Test Agent** (`4vx5br79@mail.grokbot.com`) workspace edit access on the CRM workspace if unpublished draft testing is needed. Needs Suryaa's decision.

## Related docs

- Roadmap (older items): [`ROADMAP.md`](./ROADMAP.md)
- Changelog: [`CHANGELOG.md`](./CHANGELOG.md)
- Start here: [`START_HERE.md`](./START_HERE.md)
