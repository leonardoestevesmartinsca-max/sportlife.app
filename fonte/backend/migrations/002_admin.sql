BEGIN;
CREATE SCHEMA sportlife_admin;
REVOKE ALL ON SCHEMA sportlife_admin FROM PUBLIC;
DO $role$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='sportlife_admin_service') THEN
    CREATE ROLE sportlife_admin_service NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  EXECUTE format('GRANT sportlife_admin_service TO %I', current_user);
END
$role$;
GRANT USAGE ON SCHEMA sportlife_admin,sportlife TO sportlife_admin_service;

ALTER TABLE sportlife.accounts
  ADD COLUMN access_status text NOT NULL DEFAULT 'active' CHECK (access_status IN ('active','suspended','blocked')),
  ADD COLUMN suspended_until timestamptz,
  ADD COLUMN admin_version int NOT NULL DEFAULT 1,
  ADD CONSTRAINT accounts_suspension_expiry CHECK ((access_status='suspended')=(suspended_until IS NOT NULL));
CREATE INDEX accounts_admin_cursor ON sportlife.accounts (created_at DESC,id DESC);

CREATE TABLE sportlife_admin.principals (
  id uuid PRIMARY KEY REFERENCES sportlife.accounts(id),
  role text NOT NULL CHECK (role IN ('super_admin','admin','operations','moderator','support','analyst','finance','marketing')),
  totp_secret text NOT NULL,
  last_totp_step bigint NOT NULL DEFAULT -1,
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sportlife_admin.challenges (
  token_hash text PRIMARY KEY,
  principal_id uuid NOT NULL REFERENCES sportlife_admin.principals(id),
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0
);
CREATE TABLE sportlife_admin.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  principal_id uuid NOT NULL REFERENCES sportlife_admin.principals(id),
  access_hash text UNIQUE NOT NULL,
  access_until timestamptz NOT NULL,
  idle_until timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  step_up_until timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_sessions_principal ON sportlife_admin.sessions (principal_id);
CREATE TABLE sportlife_admin.refresh_tokens (
  token_hash text PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sportlife_admin.sessions(id) ON DELETE CASCADE,
  used_at timestamptz
);
CREATE TABLE sportlife_admin.audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid,
  actor_role text,
  actor_ip text,
  user_agent text,
  action text NOT NULL,
  resource_id text,
  before_state jsonb,
  after_state jsonb,
  reason text,
  result text NOT NULL CHECK (result IN ('success','denied','error')),
  request_id text NOT NULL
);
CREATE INDEX admin_audit_cursor ON sportlife_admin.audit(occurred_at DESC,id DESC);
CREATE INDEX admin_audit_resource ON sportlife_admin.audit(resource_id,occurred_at DESC);
CREATE FUNCTION sportlife_admin.reject_audit_change() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Administrative audit is append-only' USING ERRCODE='42501';
END $$;
CREATE TRIGGER no_audit_changes BEFORE UPDATE OR DELETE OR TRUNCATE ON sportlife_admin.audit
FOR EACH STATEMENT EXECUTE FUNCTION sportlife_admin.reject_audit_change();

CREATE TABLE sportlife_admin.idempotency (
  actor_id uuid NOT NULL REFERENCES sportlife_admin.principals(id),
  request_key uuid NOT NULL,
  fingerprint text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(actor_id,request_key)
);
CREATE TABLE sportlife_admin.flags (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{1,47}$'),
  description text NOT NULL,
  enabled boolean NOT NULL,
  rollout int NOT NULL CHECK (rollout BETWEEN 0 AND 100),
  version int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sportlife_admin.flags(key,description,enabled,rollout)
VALUES('manual_workout','Permite registrar atividades manualmente pela conta autenticada.',true,100);
CREATE TABLE sportlife_admin.settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  version int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sportlife_admin.settings(key,value) VALUES('active_days','30'),('maintenance_message','""');
CREATE TABLE sportlife_admin.plans (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{1,47}$'),
  name text NOT NULL,
  amount_cents int CHECK (amount_cents>=0),
  promo_cents int CHECK (promo_cents>=0 AND promo_cents<=amount_cents),
  currency text NOT NULL DEFAULT 'BRL' CHECK(currency='BRL'),
  interval_months int NOT NULL DEFAULT 1 CHECK(interval_months BETWEEN 1 AND 12),
  entitlements text[] NOT NULL DEFAULT '{}',
  version int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sportlife_admin.plans(key,name) VALUES('free','Gratuito'),('premium','Premium');
CREATE TABLE sportlife_admin.grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id),
  entitlement text NOT NULL,
  granted_by uuid NOT NULL REFERENCES sportlife_admin.principals(id),
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at>starts_at)
);
CREATE INDEX admin_grants_user ON sportlife_admin.grants(user_id,expires_at);

CREATE TABLE sportlife.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES sportlife.accounts(id),
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 600),
  status text NOT NULL DEFAULT 'published' CHECK(status IN ('published','hidden','removed')),
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_posts_feed ON sportlife.community_posts(status,created_at DESC,id DESC);
CREATE TABLE sportlife.community_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES sportlife.community_posts(id),
  reporter_id uuid NOT NULL REFERENCES sportlife.accounts(id),
  reason_code text NOT NULL CHECK(reason_code IN ('spam','abuse','other')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE(post_id,reporter_id)
);
CREATE INDEX community_reports_open ON sportlife.community_reports(post_id) WHERE resolved_at IS NULL;

ALTER TABLE sportlife.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sportlife.community_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY posts_feed ON sportlife.community_posts FOR SELECT TO sportlife_data USING (status='published');
CREATE POLICY posts_create ON sportlife.community_posts FOR INSERT TO sportlife_data WITH CHECK (author_id=sportlife.actor() AND status='published');
CREATE POLICY reports_own ON sportlife.community_reports FOR SELECT TO sportlife_data USING (reporter_id=sportlife.actor());
CREATE POLICY reports_create ON sportlife.community_reports FOR INSERT TO sportlife_data WITH CHECK (
  reporter_id=sportlife.actor() AND EXISTS(SELECT 1 FROM sportlife.community_posts p WHERE p.id=post_id AND p.author_id<>reporter_id));
GRANT SELECT(id,author_id,body,status,created_at) ON sportlife.community_posts TO sportlife_data;
GRANT INSERT(author_id,body) ON sportlife.community_posts TO sportlife_data;
GRANT INSERT(post_id,reporter_id,reason_code), SELECT(id,post_id,reporter_id) ON sportlife.community_reports TO sportlife_data;

CREATE POLICY admin_profiles_projection ON sportlife.profiles FOR SELECT TO sportlife_admin_service USING(true);
CREATE POLICY admin_activities_projection ON sportlife.workouts FOR SELECT TO sportlife_admin_service USING(true);
CREATE POLICY admin_posts_projection ON sportlife.community_posts FOR SELECT TO sportlife_admin_service USING(true);
CREATE POLICY admin_posts_moderate ON sportlife.community_posts FOR UPDATE TO sportlife_admin_service USING(true) WITH CHECK(true);
CREATE POLICY admin_reports_projection ON sportlife.community_reports FOR SELECT TO sportlife_admin_service USING(true);
CREATE POLICY admin_reports_resolve ON sportlife.community_reports FOR UPDATE TO sportlife_admin_service USING(true) WITH CHECK(true);
GRANT SELECT(id,email,password_digest,created_at,access_status,suspended_until,admin_version) ON sportlife.accounts TO sportlife_admin_service;
GRANT UPDATE(access_status,suspended_until,admin_version) ON sportlife.accounts TO sportlife_admin_service;
GRANT SELECT(user_id,display_name) ON sportlife.profiles TO sportlife_admin_service;
GRANT SELECT(id,user_id,sport,started_at,source,quality_status) ON sportlife.workouts TO sportlife_admin_service;
GRANT SELECT(user_id),DELETE ON sportlife.sessions TO sportlife_admin_service;
GRANT SELECT(id,author_id,body,status,version,created_at),UPDATE(status,version) ON sportlife.community_posts TO sportlife_admin_service;
GRANT SELECT(id,post_id,reason_code,created_at,resolved_at),UPDATE(resolved_at) ON sportlife.community_reports TO sportlife_admin_service;
GRANT SELECT,INSERT,UPDATE,DELETE ON sportlife_admin.principals,sportlife_admin.challenges,sportlife_admin.sessions,sportlife_admin.refresh_tokens TO sportlife_admin_service;
GRANT SELECT,INSERT,UPDATE ON sportlife_admin.flags,sportlife_admin.settings,sportlife_admin.plans TO sportlife_admin_service;
GRANT SELECT,INSERT ON sportlife_admin.audit,sportlife_admin.grants,sportlife_admin.idempotency TO sportlife_admin_service;
COMMIT;
