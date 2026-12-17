CREATE SCHEMA IF NOT EXISTS kinetic;
CREATE TABLE kinetic.accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 username text NOT NULL UNIQUE,
 display_name text,
 password_hash text NOT NULL,
 recovery_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE kinetic.sessions (
 digest text PRIMARY KEY,
 owner uuid NOT NULL REFERENCES kinetic.accounts(id) ON DELETE CASCADE,
 expires timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON kinetic.sessions(expires);
CREATE TABLE kinetic.entries (
 owner uuid NOT NULL REFERENCES kinetic.accounts(id) ON DELETE CASCADE,
 id uuid NOT NULL,
 logged_at timestamptz NOT NULL,
 exercise text NOT NULL,
 reps int NOT NULL CHECK (reps > 0),
 kg double precision,
 source text NOT NULL,
 unit text,
 PRIMARY KEY(owner,id)
);
CREATE INDEX journal_order ON kinetic.entries(owner,logged_at DESC);
ALTER TABLE kinetic.entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_history ON kinetic.entries USING (owner::text = current_setting('kinetic.account', true)) WITH CHECK (owner::text = current_setting('kinetic.account', true));
GRANT USAGE ON SCHEMA kinetic TO kinetic_app;
GRANT SELECT,INSERT,UPDATE ON kinetic.accounts TO kinetic_app;
GRANT SELECT,INSERT,DELETE ON kinetic.sessions TO kinetic_app;
GRANT SELECT,INSERT ON kinetic.entries TO kinetic_app;
