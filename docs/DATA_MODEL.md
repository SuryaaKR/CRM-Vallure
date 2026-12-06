# Data model — Vallure CRM (base `ae4eaae599e2c4f2`)

Live schema dump used for this document. Field types are Zite/UI types.

## RFQ ID format

- Live format: `RFQ_VAE-NNNN` (zero-padded sequence; allocated by `getNextRfqId` / migration helpers).
- Multi-item suffixes such as `RFQ_VAE-0002-02` are a **roadmap** item, not a live schema field pattern.
- Opportunities also carry human **Name** plus optional Project URL after handover.

## Tables

### Accounts
- **Primary field:** Company Name
| Field | Type | Notes |
| --- | --- | --- |
| Company Name | single_line_text |  |
| Account ID | autonumber |  |
| Website Domain | single_line_text |  |
| Industry Segment | single_select | options: Automotive, Aerospace & Defence, Industrial Automation, Heavy Engineering, Energy, General Manufacturing, Other, Defence, Oil and gas, Mining, Marine / Offshore, Cement and minerals, Sourcing / Trading company, Chemicals, Electrical, Leisure / Theme parks, Industrial components, Marine / Luxury yachts, Automotive - public transport, Automotive - tourism buses, Marine / Offshore engineering, Electrical / Hi-tech cameras, Control valves and actuators, Automotive Tier-1 |
| Country | single_select | options: India, Germany, United Kingdom, France, Spain, Italy, Netherlands, Other Europe, Other, UAE, Australia, Canada, Latvia, Bahrain, Kuwait, Oman, Qatar, Saudi Arabia, United Arab Emirates |
| City | single_line_text |  |
| Source | single_select | options: Expo, Conference, LinkedIn, Cold Outreach, Inbound, Company Visit, Industry Association, Tender Portal, Existing Customer New Plant, Agent or Consultant, Personal Network, Referral, Personal network, Referral, Tender portal, Supplier portal, Exhibition / Trade Show, Inbound web, Website, Inbound Enquiry |
| Status | single_select | options: Identified, Contacted, Qualified, NDA, Registration, Audit, Approved Vendor, Active Customer, Dormant, Lost, RFQ received, Registration submitted |
| Owner | user |  |
| Last Activity Date | date |  |
| Next Action | single_line_text |  |
| Next Action Date | date |  |
| Notes | long_text |  |
| Created At | created_at |  |
| Updated At | updated_at |  |
| Contacts | linked_record | → `Contacts` |
| Leads | linked_record | → `Leads` |
| Activities | linked_record | → `Activities` |
| Opportunities | linked_record | → `Opportunities` |
| Parent Account | linked_record | → `Accounts` |
| Referred By | linked_record | → `Contacts` |
| Tasks | linked_record | → `Tasks` |
| Company Size | single_select | options: 1-10 employees, 11-50 employees, 50-100 employees (SME), 100-500 employees, 500-1000 employees, 1000+ employees |
| Documents | linked_record | → `Documents` |
| Company Email | single_line_text |  |
| Company Phone | single_line_text |  |
| Street Address | single_line_text |  |
| State/Region | single_line_text |  |
| Postal Code | single_line_text |  |
| Quotations | linked_record | → `Quotations` |
| Archived | checkbox |  |

### Contacts
- **Primary field:** Full Name
| Field | Type | Notes |
| --- | --- | --- |
| Full Name | single_line_text |  |
| Contact ID | autonumber |  |
| Designation | single_line_text |  |
| Account | linked_record | → `Accounts` |
| Contact Type | single_select | options: Customer, Referrer, Agent, Network, Customer contact, Agent or consultant |
| Buying Role | single_select | options: Economic Buyer, Technical, Quality SQE, Purchasing, Gatekeeper, Champion, User, Not Applicable |
| Email | email |  |
| Phone | phone_number |  |
| Owner | user |  |
| Next Action | single_line_text |  |
| Next Action Date | date |  |
| Notes | long_text |  |
| Created At | created_at |  |
| Leads | linked_record | → `Leads` |
| Leads (1) | linked_record | → `Leads` |
| Activities | linked_record | → `Activities` |
| Opportunities | linked_record | → `Opportunities` |
| Accounts | linked_record | → `Accounts` |
| Tasks | linked_record | → `Tasks` |
| Quotations | linked_record | → `Quotations` |

### Leads
- **Primary field:** Company Name
| Field | Type | Notes |
| --- | --- | --- |
| Company Name | single_line_text |  |
| Lead ID | autonumber |  |
| Country | single_line_text |  |
| Contact Name | single_line_text |  |
| Contact Email | email |  |
| Contact Phone | phone_number |  |
| Source | single_select | options: Referral, Website, Exhibition / Trade Show, Cold Outreach, Inbound Enquiry, Existing Customer, Expo, Agent or consultant, Personal network, Inbound web, Company visit |
| Account | linked_record | → `Accounts` |
| Contact | linked_record | → `Contacts` |
| Referred By | linked_record | → `Contacts` |
| Status | single_select | options: New, Contacted, Qualified, Converted, Disqualified |
| Disqualify Reason | single_select | options: Not Our Segment, No Requirement, Competitor Owned, Wrong Geography, Company Too Small, No Contact Reachable, Bad Data |
| Owner | user |  |
| Next Action | single_line_text |  |
| Next Action Date | date |  |
| Notes | long_text |  |
| Created At | created_at |  |
| Activities | linked_record | → `Activities` |
| Archived | checkbox |  |
| Designation | single_line_text |  |
| Buying Role | single_select | options: Economic Buyer, Technical, Quality SQE, Purchasing, Gatekeeper, Champion, User, Not Applicable |
| Website Domain | single_line_text |  |
| Industry Segment | single_select | options: Automotive, Aerospace & Defence, Industrial Automation, Heavy Engineering, Energy, General Manufacturing, Other, Defence, Oil and gas, Mining, Marine / Offshore, Cement and minerals, Sourcing / Trading company, Chemicals, Electrical, Leisure / Theme parks, Industrial components, Marine / Luxury yachts, Automotive - public transport, Automotive - tourism buses, Marine / Offshore engineering, Electrical / Hi-tech cameras, Control valves and actuators, Automotive Tier-1 |
| City | single_line_text |  |
| Company Size | single_select | options: 1-10 employees, 11-50 employees, 50-100 employees (SME), 100-500 employees, 500-1000 employees, 1000+ employees |

### Activities
- **Primary field:** Subject
| Field | Type | Notes |
| --- | --- | --- |
| Subject | single_line_text |  |
| Activity ID | autonumber |  |
| Type | single_select | options: Call, Email, Visit, Meeting, WhatsApp, Note, Internal note, Site Visit |
| Date | date |  |
| Account | linked_record | → `Accounts` |
| Contact | linked_record | → `Contacts` |
| Outcome | single_select | options: Positive, Neutral, Negative, No Response |
| Summary | long_text |  |
| Logged By | user |  |
| Next Action | single_line_text |  |
| Next Action Date | date |  |
| Created At | created_at |  |
| Opportunity | linked_record | → `Opportunities` |
| Status | single_select | options: Pending, Completed, Cancelled |
| Attachments | attachments |  |
| Lead | linked_record | → `Leads` |
| Archived | checkbox |  |
| Owner | user |  |

### Opportunities
- **Primary field:** Name
| Field | Type | Notes |
| --- | --- | --- |
| Name | single_line_text |  |
| Opportunity ID | autonumber |  |
| Account | linked_record | → `Accounts` |
| Contact | linked_record | → `Contacts` |
| Stage | single_select | options: Scope Identified, RFQ Received, Feasibility Check, Costing In Progress, Quote Prepared, Quote Sent, Negotiation, Nomination Expected, Won, Lost, No-Quote, Dormant |
| Value | number |  |
| Currency | single_select | options: INR, EUR, USD |
| Value In INR | number |  |
| Probability | percent |  |
| Weighted Value | formula |  |
| RFQ Received Date | date |  |
| Expected Close Date | date |  |
| Stage Changed At | datetime |  |
| Service Line | multiple_select | options: High Pressure Die Casting, CNC Machining, Tool Room, Automation, Engine Testing, Sheet metal, Fabrication, Reverse engineering, Machining, Die casting |
| Loss Reason | single_select | options: Price Too High, Lead Time Too Long, Capacity or Capability Gap, Missing Certification, Incumbent Retained, Tooling Cost, Payment Terms, Logistics Cost, Geography Preference, Programme Cancelled, Non-Responsive, Other |
| No-Quote Reason | single_select | options: Capacity Constraint, Capability Gap, Certification Missing, Timeline Too Tight, Commercially Unviable, Low Volume, Non-Standard Specification, Other, Outside process capability, Tonnage or envelope mismatch, Volume too low |
| Owner | user |  |
| Next Action | single_line_text |  |
| Next Action Date | date |  |
| Notes | long_text |  |
| Created At | created_at |  |
| Updated At | updated_at |  |
| Activities | linked_record | → `Activities` |
| Tasks | linked_record | → `Tasks` |
| Quote Approvals | linked_record | → `Quote Approvals` |
| Current Approval Request | linked_record | → `Quote Approvals` |
| Quote Sent At | datetime |  |
| Quote Sent By Email | email |  |
| Approval Status | single_select | options: Not Submitted, Pending, Approved, Changes Requested, Rejected, Withdrawn |
| Quote Revision | number |  |
| Archived | checkbox |  |
| Comments | linked_record | → `Comments` |
| Opportunity Log | linked_record | → `Opportunity Log` |
| Exchange Rate to INR | number |  |
| Exchange Rate Date | date |  |
| Exchange Rate Source | single_line_text |  |
| Documents | linked_record | → `Documents` |
| Internal Cost INR | currency |  |
| Internal Cost Received On | date |  |
| Internal Cost Notes | long_text |  |
| Handed Over | checkbox |  |
| Handed Over At | datetime |  |
| RFQ ID | single_line_text |  |
| Project Record ID | single_line_text |  |
| Project URL | url |  |
| PO Number | single_line_text |  |
| PO Date | date |  |
| Committed Delivery Date | date |  |
| Execution Scope | long_text |  |
| Approved Execution Budget INR | currency |  |
| Execution Folder URL | url |  |
| Handover Missing Information | long_text |  |
| Handover Requester | user |  |
| Handover Timestamp | datetime |  |
| Lead Time | single_line_text |  |
| Handover Status | single_select | options: Not Handed Over, Preparing, Copying Documents, Incomplete, Handed Over |
| Handover Manifest | long_text |  |
| Destination Folder URL | url |  |
| PO Received Date | date |  |
| Loss Reason Details | long_text |  |
| Acceptance Date | date |  |
| Quotations | linked_record | → `Quotations` |
| CRM Folder Item ID | single_line_text |  |
| CRM Folder Drive ID | single_line_text |  |
| CRM Folder URL | url |  |
| Watchers | user |  |
| Watchers Customized | checkbox |  |

### Tasks
- **Primary field:** Title
| Field | Type | Notes |
| --- | --- | --- |
| Title | single_line_text |  |
| Task ID | autonumber |  |
| Description | long_text |  |
| Account | linked_record | → `Accounts` |
| Contact | linked_record | → `Contacts` |
| Opportunity | linked_record | → `Opportunities` |
| Due Date | date |  |
| Status | single_select | options: To Do, In Progress, Done, Cancelled |
| Priority | single_select | options: Low, Medium, High, Urgent |
| Created At | created_at |  |
| Updated At | updated_at |  |
| Assigned To | user |  |
| Archived | checkbox |  |
| Documents | linked_record | → `Documents` |
| Comments | linked_record | → `Comments` |

### Approval Authorities
- **Primary field:** Name
| Field | Type | Notes |
| --- | --- | --- |
| Name | single_line_text |  |
| Email | email |  |
| Management Role | single_line_text |  |
| Can Approve Quotations | checkbox |  |
| Approval Limit INR | number |  |
| Active | checkbox |  |
| Quote Approvals | linked_record | → `Quote Approvals` |
| User | user |  |

### Quote Approvals
- **Primary field:** Approval Request
| Field | Type | Notes |
| --- | --- | --- |
| Approval Request | single_line_text |  |
| Opportunity | linked_record | → `Opportunities` |
| Quote Revision | number |  |
| Quote Value | number |  |
| Currency | single_select | options: INR, EUR, USD |
| Status | single_select | options: Pending, Approved, Changes Requested, Rejected, Superseded, Withdrawn |
| Requested By Email | email |  |
| Requested At | datetime |  |
| Assigned Approver | linked_record | → `Approval Authorities` |
| Decision By Email | email |  |
| Decision At | datetime |  |
| Decision Comments | long_text |  |
| Quote Attachment | attachments |  |
| Created At | created_at |  |
| Opportunities | linked_record | → `Opportunities` |
| Quotation | linked_record | → `Quotations` |

### Comments
- **Primary field:** Comment ID
| Field | Type | Notes |
| --- | --- | --- |
| Comment ID | autonumber |  |
| Opportunity | linked_record | → `Opportunities` |
| Body | long_text |  |
| Author | user |  |
| Created At | created_at |  |
| Edited At | datetime |  |
| Mentioned Users | user |  |
| Attachments | attachments |  |
| Removed | checkbox |  |
| Parent Comment | linked_record | → `Comments` |
| Task | linked_record | → `Tasks` |
| Documents | linked_record | → `Documents` |
| Client Request ID | single_line_text |  |

### Opportunity Log
- **Primary field:** Log ID
| Field | Type | Notes |
| --- | --- | --- |
| Log ID | autonumber |  |
| Opportunity | linked_record | → `Opportunities` |
| Field Changed | single_select | options: Stage, Value, Owner, Approval Status, Probability, Handover |
| Old Value | single_line_text |  |
| New Value | single_line_text |  |
| Changed By | user |  |
| Changed At | created_at |  |

### Documents
- **Primary field:** Document ID
| Field | Type | Notes |
| --- | --- | --- |
| Document ID | autonumber |  |
| File Name | single_line_text |  |
| Document Type | single_select | options: Drawing, Quotation, Quote, Purchase Order, Specification, Certificate, NDA, Photo, 3D Model, RFQ, Costing, Other, 3dModel, purchaseOrder |
| Revision | single_line_text |  |
| Account | linked_record | → `Accounts` |
| Opportunity | linked_record | → `Opportunities` |
| Task | linked_record | → `Tasks` |
| SharePoint Item ID | single_line_text |  |
| SharePoint Drive ID | single_line_text |  |
| Web URL | url |  |
| MIME Type | single_line_text |  |
| File Size | number |  |
| Uploaded By | user |  |
| Uploaded At | created_at |  |
| Archived | checkbox |  |
| Quotations | linked_record | → `Quotations` |
| Comment | linked_record | → `Comments` |

### Notifications
- **Primary field:** Title
| Field | Type | Notes |
| --- | --- | --- |
| Title | single_line_text |  |
| Message | long_text |  |
| Recipient | user |  |
| Event Type | single_line_text |  |
| Source Type | single_line_text |  |
| Source Record ID | single_line_text |  |
| Route | single_line_text |  |
| Read | checkbox |  |
| Event Key | single_line_text |  |
| Created At | created_at |  |

### Projects
- **Primary field:** Project Name
| Field | Type | Notes |
| --- | --- | --- |
| Project Name | single_line_text |  |
| Customer | single_line_text |  |
| Source Opportunity Ref | single_line_text |  |
| Budget INR | currency |  |
| Scope | single_line_text |  |
| Project Owner | single_line_text |  |
| Status | single_select | options: Not started, In progress, On hold, Completed, Cancelled |
| Health | single_select | options: On track, At risk, Off track |
| Start Date | date |  |
| Target Completion | date |  |
| Documents Link | url |  |
| Latest Update | single_line_text |  |
| Latest Update At | datetime |  |

### Quotations
- **Primary field:** Quotation Number
| Field | Type | Notes |
| --- | --- | --- |
| Quotation Number | single_line_text |  |
| Opportunity | linked_record | → `Opportunities` |
| Customer | linked_record | → `Accounts` |
| Contact | linked_record | → `Contacts` |
| RFQ Reference | single_line_text |  |
| Quotation Date | date |  |
| Valid Until | date |  |
| Currency | single_select | options: INR, EUR, USD |
| Revision | number |  |
| Payment Terms | long_text |  |
| Delivery Terms | long_text |  |
| Subtotal | number |  |
| Discount | number |  |
| Tax | number |  |
| Rounding | number |  |
| Grand Total | number |  |
| Total in Words | single_line_text |  |
| Status | single_select | options: Draft, Ready, Sent, Accepted, Rejected, Deleted |
| PDF Document | linked_record | → `Documents` |
| Created At | created_at |  |
| Created By | created_by |  |
| Updated At | updated_at |  |
| Updated By | updated_by |  |
| Quotation Items | linked_record | → `Quotation Items` |
| Document Details | long_text |  |
| Quote Approvals | linked_record | → `Quote Approvals` |

### Quotation Items
- **Primary field:** Item Label
| Field | Type | Notes |
| --- | --- | --- |
| Item Label | single_line_text |  |
| Quotation | linked_record | → `Quotations` |
| Part Number | single_line_text |  |
| Description | long_text |  |
| HSN/SAC | single_line_text |  |
| Quantity | number |  |
| Unit | single_line_text |  |
| Unit Price | number |  |
| Discount | number |  |
| Tax % | percent |  |
| Amount | number |  |
| Line Order | number |  |

### Quotation Templates
- **Primary field:** Name
| Field | Type | Notes |
| --- | --- | --- |
| Name | single_line_text |  |
| Payload | long_text |  |
| Active | checkbox |  |

### Zite Users
- **Primary field:** Name
| Field | Type | Notes |
| --- | --- | --- |
| Name | single_line_text |  |
| Email | email |  |
| First Name | single_line_text |  |
| Last Name | single_line_text |  |
| Image | single_line_text |  |

## Link tables (M2M)

| Link table | Joins | Source id col | Target id col |
| --- | --- | --- | --- |
| Accounts__Contacts | Contacts, Accounts | `contactsId` | `accountsId` |
| Accounts__Leads | Leads, Accounts | `leadsId` | `accountsId` |
| Accounts__Activities | Activities, Accounts | `activitiesId` | `accountsId` |
| Accounts__Opportunities | Opportunities, Accounts | `opportunitiesId` | `accountsId` |
| Accounts__Accounts | Accounts, Accounts | `sourceAccountsId` | `targetAccountsId` |
| Accounts__Tasks | Tasks, Accounts | `tasksId` | `accountsId` |
| Accounts__Documents | Documents, Accounts | `documentsId` | `accountsId` |
| Accounts__Quotations | Quotations, Accounts | `quotationsId` | `accountsId` |
| Contacts__Leads | Leads, Contacts | `leadsId` | `contactsId` |
| Activities__Contacts | Activities, Contacts | `activitiesId` | `contactsId` |
| Contacts__Opportunities | Opportunities, Contacts | `opportunitiesId` | `contactsId` |
| Contacts__Tasks | Tasks, Contacts | `tasksId` | `contactsId` |
| Contacts__Quotations | Quotations, Contacts | `quotationsId` | `contactsId` |
| Activities__Leads | Activities, Leads | `activitiesId` | `leadsId` |
| Activities__Opportunities | Activities, Opportunities | `activitiesId` | `opportunitiesId` |
| Opportunities__Tasks | Tasks, Opportunities | `tasksId` | `opportunitiesId` |
| Opportunities__Quote Approvals | Quote Approvals, Opportunities | `quote ApprovalsId` | `opportunitiesId` |
| Comments__Opportunities | Comments, Opportunities | `commentsId` | `opportunitiesId` |
| Opportunities__Opportunity Log | Opportunity Log, Opportunities | `opportunity LogId` | `opportunitiesId` |
| Documents__Opportunities | Documents, Opportunities | `documentsId` | `opportunitiesId` |
| Opportunities__Quotations | Quotations, Opportunities | `quotationsId` | `opportunitiesId` |
| Documents__Tasks | Documents, Tasks | `documentsId` | `tasksId` |
| Comments__Tasks | Comments, Tasks | `commentsId` | `tasksId` |
| Approval Authorities__Quote Approvals | Quote Approvals, Approval Authorities | `quote ApprovalsId` | `approval AuthoritiesId` |
| Quotations__Quote Approvals | Quote Approvals, Quotations | `quote ApprovalsId` | `quotationsId` |
| Comments__Comments | Comments, Comments | `sourceCommentsId` | `targetCommentsId` |
| Comments__Documents | Documents, Comments | `documentsId` | `commentsId` |
| Documents__Quotations | Quotations, Documents | `quotationsId` | `documentsId` |
| Quotation Items__Quotations | Quotation Items, Quotations | `quotation ItemsId` | `quotationsId` |
