BEGIN;

ALTER TABLE sportlife.accounts
  ALTER COLUMN password_digest DROP NOT NULL,
  ADD COLUMN email_verified_at timestamptz,
  ADD COLUMN google_subject text UNIQUE CHECK (char_length(google_subject) BETWEEN 1 AND 255),
  ADD CONSTRAINT athlete_account_has_identity CHECK (password_digest IS NOT NULL OR google_subject IS NOT NULL);

ALTER TABLE sportlife.profiles
  ADD COLUMN sex text CHECK (sex IN ('feminino','masculino','intersexo','prefiro_nao_informar')),
  ADD COLUMN height_cm double precision CHECK (height_cm BETWEEN 90 AND 250),
  ADD COLUMN discovery_source text CHECK (discovery_source IN ('site','propaganda','influenciador','outro')),
  ADD COLUMN discovery_other text,
  ADD CONSTRAINT athlete_discovery_detail CHECK (
    (discovery_source IS DISTINCT FROM 'outro' AND discovery_other IS NULL)
    OR (discovery_source = 'outro' AND discovery_other IS NOT NULL AND char_length(btrim(discovery_other)) BETWEEN 1 AND 120)
  );

CREATE TABLE sportlife.pending_registrations (
  hash text PRIMARY KEY,
  email text NOT NULL CHECK (email = lower(email)),
  password_digest text NOT NULL,
  profile jsonb NOT NULL CHECK (jsonb_typeof(profile) = 'object'),
  expires_at timestamptz NOT NULL
);
CREATE INDEX pending_registrations_expiry ON sportlife.pending_registrations (expires_at);

CREATE TABLE sportlife.password_actions (
  hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX password_actions_expiry ON sportlife.password_actions (expires_at);
CREATE INDEX password_actions_user ON sportlife.password_actions (user_id);

CREATE TABLE sportlife.google_auth_flows (
  state_hash text PRIMARY KEY,
  verifier text NOT NULL,
  nonce text NOT NULL,
  previous_session_hash text,
  expires_at timestamptz NOT NULL
);
CREATE INDEX google_auth_flows_expiry ON sportlife.google_auth_flows (expires_at);

REVOKE ALL ON sportlife.pending_registrations, sportlife.password_actions, sportlife.google_auth_flows FROM PUBLIC, sportlife_data, sportlife_admin_service;
GRANT SELECT, INSERT, DELETE ON sportlife.pending_registrations, sportlife.password_actions, sportlife.google_auth_flows TO sportlife_auth_service;
GRANT SELECT(email_verified_at,google_subject), INSERT(email_verified_at,google_subject), UPDATE(email_verified_at) ON sportlife.accounts TO sportlife_auth_service;
GRANT INSERT(sex,height_cm,weight_kg,discovery_source,discovery_other,onboarded,timezone) ON sportlife.profiles TO sportlife_auth_service;

COMMIT;
