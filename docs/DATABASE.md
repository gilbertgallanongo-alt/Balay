# PostgreSQL schema

[`schema.sql`](../schema.sql) defines nine tables and eleven foreign keys. The editable Graphviz ERD is in [erd.dot](erd.dot).

```mermaid
erDiagram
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
| rents | Listing and student FKs, positive amount, unique listing/student/due date |
| rent_plans | Listing and student FKs, unique listing/student/start date, ordered date range, positive amount |
| payments | Unique rent FK and external reference, optional unique invoice reference, latest status |
| payment_attempts | Bigserial ID, rent FK, unique reference, positive amount, checked outcome, index on rent and ID |

Primary keys and unique constraints have PostgreSQL indexes. Historical attempt backfills keep unknown event times null and record the import time separately. The same reference prevents a repeated migration from importing a snapshot twice. The payment transaction locks the rent before changing its snapshot, appending history and setting the paid timestamp.
