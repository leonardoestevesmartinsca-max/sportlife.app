BEGIN;

CREATE ROLE sportlife_auth_service NOLOGIN;
CREATE ROLE sportlife_athlete_runtime LOGIN NOINHERIT;
CREATE ROLE sportlife_admin_runtime LOGIN NOINHERIT;
GRANT sportlife_auth_service, sportlife_data TO sportlife_athlete_runtime;
GRANT sportlife_admin_service TO sportlife_admin_runtime;
DO $migration$
BEGIN
  EXECUTE format('GRANT sportlife_auth_service TO %I', current_user);
END
$migration$;

GRANT USAGE ON SCHEMA sportlife TO sportlife_auth_service;
GRANT SELECT(id,email,password_digest,access_status,suspended_until), INSERT(email,password_digest),
  UPDATE(password_digest) ON sportlife.accounts TO sportlife_auth_service;
GRANT SELECT(user_id,onboarded), INSERT(user_id,display_name) ON sportlife.profiles TO sportlife_auth_service;
CREATE POLICY auth_profile_read ON sportlife.profiles FOR SELECT TO sportlife_auth_service USING (true);
CREATE POLICY auth_profile_register ON sportlife.profiles FOR INSERT TO sportlife_auth_service WITH CHECK (true);

ALTER TABLE sportlife.sessions ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;
ALTER TABLE sportlife.sessions ADD COLUMN created_at timestamptz;
ALTER TABLE sportlife.sessions ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE sportlife.sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY auth_sessions ON sportlife.sessions TO sportlife_auth_service USING (true) WITH CHECK (true);
CREATE POLICY own_sessions ON sportlife.sessions TO sportlife_data USING (user_id = sportlife.actor());
CREATE POLICY admin_sessions_read ON sportlife.sessions FOR SELECT TO sportlife_admin_service USING (true);
CREATE POLICY admin_sessions_revoke ON sportlife.sessions FOR DELETE TO sportlife_admin_service USING (true);
GRANT SELECT(hash,user_id,expires_at), INSERT(hash,user_id,expires_at), DELETE ON sportlife.sessions TO sportlife_auth_service;
GRANT SELECT(id,created_at,expires_at,hash,user_id), DELETE ON sportlife.sessions TO sportlife_data;

GRANT USAGE ON SCHEMA sportlife_admin TO sportlife_data;
GRANT SELECT(key,enabled,rollout) ON sportlife_admin.flags TO sportlife_data;
GRANT SELECT(key,value) ON sportlife_admin.settings TO sportlife_data;
GRANT SELECT(user_id,entitlement,starts_at,expires_at) ON sportlife_admin.grants TO sportlife_data;
ALTER TABLE sportlife_admin.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE sportlife_admin.grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY maintenance_message_read ON sportlife_admin.settings FOR SELECT TO sportlife_data USING (key='maintenance_message');
CREATE POLICY grants_owner_read ON sportlife_admin.grants FOR SELECT TO sportlife_data USING (user_id=sportlife.actor());
CREATE POLICY settings_admin ON sportlife_admin.settings TO sportlife_admin_service USING (true) WITH CHECK (true);
CREATE POLICY grants_admin ON sportlife_admin.grants TO sportlife_admin_service USING (true) WITH CHECK (true);

COMMIT;
