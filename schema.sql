CREATE TABLE IF NOT EXISTS users (
 id SERIAL PRIMARY KEY,
 name VARCHAR(100) NOT NULL,
 email VARCHAR(190) UNIQUE NOT NULL,
 password VARCHAR(255) NOT NULL,
 role VARCHAR(20) NOT NULL CHECK (role IN ('student', 'landlord'))
);

CREATE TABLE IF NOT EXISTS sessions (
 token CHAR(64) PRIMARY KEY,
 user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS listings (
 id SERIAL PRIMARY KEY,
 landlord_id INT NOT NULL REFERENCES users(id),
 name VARCHAR(120) NOT NULL,
 address VARCHAR(255) NOT NULL,
 price NUMERIC(10,2) NOT NULL CHECK (price > 0),
 amenities VARCHAR(500) NOT NULL,
 description TEXT NOT NULL,
 available INT NOT NULL CHECK (available >= 0),
 lat NUMERIC(9,6),
 lon NUMERIC(9,6),
 google_maps_url TEXT,
 google_maps_embed TEXT,
 archived BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS inquiries (
 id SERIAL PRIMARY KEY,
 listing_id INT NOT NULL REFERENCES listings(id),
 student_id INT NOT NULL REFERENCES users(id),
 message VARCHAR(2000) NOT NULL,
 reply VARCHAR(2000),
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rents (
 id SERIAL PRIMARY KEY,
 listing_id INT NOT NULL REFERENCES listings(id),
 student_id INT NOT NULL REFERENCES users(id),
 due DATE NOT NULL,
 amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
 paid_at TIMESTAMP,
 UNIQUE(listing_id, student_id, due)
);

CREATE TABLE IF NOT EXISTS payments (
 id SERIAL PRIMARY KEY,
 rent_id INT NOT NULL UNIQUE REFERENCES rents(id),
 external_id VARCHAR(100) NOT NULL UNIQUE,
 invoice_id VARCHAR(100) UNIQUE,
 checkout_url VARCHAR(1000),
 status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
);

CREATE TABLE IF NOT EXISTS rent_plans (
 id SERIAL PRIMARY KEY,
 listing_id INT NOT NULL REFERENCES listings(id),
 student_id INT NOT NULL REFERENCES users(id),
 start_due DATE NOT NULL,
 end_due DATE NOT NULL CHECK (end_due >= start_due),
 amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
 active BOOLEAN NOT NULL DEFAULT TRUE,
 UNIQUE(listing_id, student_id, start_due)
);

CREATE TABLE IF NOT EXISTS listing_photos (
 id SERIAL PRIMARY KEY,
 listing_id INT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
 label VARCHAR(80) NOT NULL DEFAULT 'Property photo',
 mime VARCHAR(32) NOT NULL,
 data BYTEA NOT NULL,
 cover BOOLEAN NOT NULL DEFAULT FALSE
);

-- Append-only academic payment attempts; existing payment snapshots are preserved.
CREATE TABLE IF NOT EXISTS payment_attempts (
 id BIGSERIAL PRIMARY KEY,
 rent_id INT NOT NULL REFERENCES rents(id),
 reference VARCHAR(100) NOT NULL UNIQUE,
 status VARCHAR(20) NOT NULL CHECK (status IN ('SIMULATED','FAILED','CANCELLED')),
 amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
 created_at TIMESTAMPTZ,
 recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS payment_attempts_rent_idx ON payment_attempts(rent_id,id);
-- Import only the surviving historical snapshot; unknown attempt dates remain NULL.
INSERT INTO payment_attempts(rent_id,reference,status,amount,created_at)
SELECT p.rent_id,p.external_id,p.status,r.amount,NULL
FROM payments p JOIN rents r ON r.id=p.rent_id
WHERE p.status IN ('SIMULATED','FAILED','CANCELLED')
AND (p.external_id LIKE 'sandbox-%' OR p.external_id LIKE 'demo-history-%')
ON CONFLICT (reference) DO NOTHING;

ALTER TABLE listings ADD COLUMN IF NOT EXISTS auto_reply boolean NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS listing_faqs (
 id serial PRIMARY KEY, listing_id int NOT NULL REFERENCES listings(id),
 question varchar(250) NOT NULL, answer varchar(2000) NOT NULL,
 active boolean NOT NULL DEFAULT true, UNIQUE(listing_id,question)
);
CREATE TABLE IF NOT EXISTS conversations (
 id serial PRIMARY KEY, listing_id int NOT NULL REFERENCES listings(id),
 student_id int NOT NULL REFERENCES users(id), UNIQUE(listing_id,student_id),
 inquiry_id int REFERENCES inquiries(id), applied_at timestamptz, accepted_at timestamptz,
 CHECK (accepted_at IS NULL OR applied_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS student_threads ON conversations(student_id);
CREATE TABLE IF NOT EXISTS messages (
 id serial PRIMARY KEY, conversation_id int NOT NULL REFERENCES conversations(id),
 sender_id int REFERENCES users(id), recipient_id int NOT NULL REFERENCES users(id),
 kind text NOT NULL CHECK(kind IN ('manual','automated','application')),
 body varchar(2000) NOT NULL, sent_at timestamptz DEFAULT clock_timestamp(),
 read_at timestamptz, request_key text, UNIQUE(conversation_id,sender_id,request_key)
);
CREATE INDEX IF NOT EXISTS thread_history ON messages(conversation_id,id);
CREATE INDEX IF NOT EXISTS unread_messages ON messages(recipient_id,conversation_id) WHERE read_at IS NULL;
CREATE TABLE IF NOT EXISTS acceptance_mail (
 conversation_id int PRIMARY KEY REFERENCES conversations(id),
 payload jsonb NOT NULL, status text NOT NULL DEFAULT 'queued'
 CHECK(status IN ('queued','sending','sent','failed','uncertain')),
 attempts int NOT NULL DEFAULT 0, next_try timestamptz DEFAULT now(), sent_at timestamptz
);

-- Import once. Old replies have no recorded send time.
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS imported boolean NOT NULL DEFAULT false;
INSERT INTO conversations(listing_id,student_id,inquiry_id)
 SELECT listing_id,student_id,max(id) FROM inquiries WHERE NOT imported GROUP BY listing_id,student_id
 ON CONFLICT DO NOTHING;
INSERT INTO messages(conversation_id,sender_id,recipient_id,kind,body,sent_at,read_at)
 SELECT c.id,m.sender,m.recipient,'manual',m.body,m.stamp,now()
 FROM inquiries i JOIN conversations c USING(listing_id,student_id)
 JOIN listings l ON l.id=i.listing_id
 CROSS JOIN LATERAL (VALUES
 (1,i.student_id,l.landlord_id,i.message,i.created_at),
 (2,l.landlord_id,i.student_id,i.reply,NULL)) m(seq,sender,recipient,body,stamp)
 WHERE NOT i.imported AND m.body IS NOT NULL ORDER BY i.created_at,i.id,m.seq;
UPDATE inquiries SET imported=true WHERE NOT imported;
