# PostgreSQL schema

[`schema.sql`](../schema.sql) defines thirteen tables. The editable Graphviz ERD is in [erd.dot](erd.dot).

```mermaid
erDiagram
    LISTINGS ||--o{ LISTING_FAQS : configures
    LISTINGS ||--o{ CONVERSATIONS : receives
    USERS ||--o{ CONVERSATIONS : starts
    INQUIRIES o|--o{ CONVERSATIONS : anchors
    CONVERSATIONS ||--o{ MESSAGES : contains
    USERS o|--o{ MESSAGES : sends
    USERS ||--o{ MESSAGES : receives
    CONVERSATIONS ||--o| ACCEPTANCE_MAIL : queues
    USERS ||--o{ SESSIONS : authenticates
    USERS ||--o{ LISTINGS : owns
    USERS ||--o{ INQUIRIES : sends
    USERS ||--o{ RENTS : owes
    USERS ||--o{ RENT_PLANS : follows
    LISTINGS ||--o{ INQUIRIES : receives
    LISTINGS ||--o{ RENTS : bills
    LISTINGS ||--o{ RENT_PLANS : schedules
    LISTINGS ||--o{ LISTING_PHOTOS : displays
    RENTS ||--o| PAYMENTS : summarizes
    RENTS ||--o{ PAYMENT_ATTEMPTS : records
```

| Table | Keys and integrity rules |
| --- | --- |
| users | Serial ID, unique email, bcrypt password hash, student or landlord role |
| sessions | SHA-256 token digest as primary key, user FK with cascading deletion, expiry |
| listings | Owner FK, positive price, nonnegative availability, archival flag |
| listing_photos | Listing FK with cascading deletion, byte data, MIME, label and cover flag |
| inquiries | Listing and student FKs, message, optional reply and creation date |
| conversations | Unique listing and student, owner via listing, inquiry FK for rent, applied and accepted timestamps |
| messages | Thread and user FKs, optional sender for automation, kind, body, send/read times, unique per-sender thread request key, unread and history indexes |
| listing_faqs | Listing FK, question, answer, active flag. listings.auto_reply controls all automation |
| acceptance_mail | Conversation FK as primary key, private JSON recipient and event snapshot, status, attempts, next try and SMTP acceptance time |
| rents | Listing and student FKs, positive amount, unique listing/student/due date |
| rent_plans | Listing and student FKs, unique listing/student/start date, ordered date range, positive amount |
| payments | Unique rent FK and external reference, optional unique invoice reference, latest status |
| payment_attempts | Bigserial ID, rent FK, unique reference, positive amount, checked outcome, index on rent and ID |

Primary keys and unique constraints have PostgreSQL indexes. Historical attempt backfills keep unknown event times null and record the import time separately. The same reference prevents a repeated migration from importing a snapshot twice. The payment transaction locks the rent before changing its snapshot, appending history and setting the paid timestamp.
