BEGIN;

ALTER TABLE sportlife_admin.principals
  DROP CONSTRAINT principals_id_fkey,
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ADD COLUMN staff_email text UNIQUE CHECK (staff_email = lower(staff_email)),
  ADD COLUMN display_name text,
  ADD COLUMN password_digest text;

-- Existing IDs remain available to audit events and other historical records.
UPDATE sportlife_admin.principals SET active=false, version=version+1 WHERE active;
ALTER TABLE sportlife_admin.principals
  ADD CONSTRAINT principal_staff_credentials CHECK (
    (staff_email IS NULL AND display_name IS NULL AND password_digest IS NULL AND NOT active)
    OR (staff_email IS NOT NULL AND display_name IS NOT NULL AND password_digest IS NOT NULL)
  );

UPDATE sportlife_admin.sessions SET revoked_at=now() WHERE revoked_at IS NULL;
UPDATE sportlife_admin.challenges SET expires_at=now() WHERE expires_at>now();
UPDATE sportlife_admin.invites SET closed_at=now(),enrollment_seed=NULL,enrollment_hash=NULL
  WHERE closed_at IS NULL;

ALTER TABLE sportlife_admin.invites
  DROP CONSTRAINT invites_role_check,
  ALTER COLUMN user_id DROP NOT NULL,
  ALTER COLUMN author_id DROP NOT NULL,
  ADD COLUMN staff_email text CHECK (staff_email = lower(staff_email)),
  ADD COLUMN display_name text,
  ADD COLUMN enrollment_password_digest text,
  ADD COLUMN migration_principal_id uuid REFERENCES sportlife_admin.principals(id),
  ADD CONSTRAINT invite_staff_role CHECK (
    role IN ('admin','operations','moderator','support','analyst','finance','marketing')
    OR (role='super_admin' AND author_id IS NULL)
  ),
  ADD CONSTRAINT invite_staff_target CHECK (
    (staff_email IS NOT NULL AND display_name IS NOT NULL AND user_id IS NULL)
    OR (staff_email IS NULL AND display_name IS NULL AND closed_at IS NOT NULL)
  );
CREATE UNIQUE INDEX staff_invite_open_email ON sportlife_admin.invites(staff_email)
  WHERE closed_at IS NULL AND staff_email IS NOT NULL;
CREATE UNIQUE INDEX staff_invite_open_migration ON sportlife_admin.invites(migration_principal_id)
  WHERE closed_at IS NULL AND migration_principal_id IS NOT NULL;

REVOKE SELECT(password_digest) ON sportlife.accounts FROM sportlife_admin_service;

INSERT INTO sportlife_admin.audit(action,result,request_id)
  VALUES ('admins.identity.cutover','success','migration-007');

COMMIT;
