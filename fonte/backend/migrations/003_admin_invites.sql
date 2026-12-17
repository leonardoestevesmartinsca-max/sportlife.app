BEGIN;
CREATE TABLE sportlife_admin.invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id),
  role text NOT NULL CHECK (role IN ('admin','operations','moderator','support','analyst','finance','marketing')),
  author_id uuid NOT NULL REFERENCES sportlife_admin.principals(id),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  closed_at timestamptz,
  enrollment_hash text UNIQUE,
  enrollment_seed text,
  enrollment_until timestamptz,
  attempts int NOT NULL DEFAULT 0
);
CREATE INDEX admin_invite_user ON sportlife_admin.invites(user_id,expires_at DESC);
GRANT SELECT,INSERT,UPDATE ON sportlife_admin.invites TO sportlife_admin_service;
COMMIT;
