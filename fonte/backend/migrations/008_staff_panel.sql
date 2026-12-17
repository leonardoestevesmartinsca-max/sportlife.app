BEGIN;

CREATE TABLE sportlife_admin.panel_access (
  athlete_id uuid PRIMARY KEY REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  principal_id uuid NOT NULL UNIQUE REFERENCES sportlife_admin.principals(id) ON DELETE CASCADE
);
ALTER TABLE sportlife_admin.panel_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_panel_access ON sportlife_admin.panel_access FOR SELECT TO sportlife_data
  USING (athlete_id = sportlife.actor());
CREATE POLICY manage_panel_access ON sportlife_admin.panel_access TO sportlife_admin_service
  USING (true) WITH CHECK (true);
GRANT SELECT(athlete_id) ON sportlife_admin.panel_access TO sportlife_data;
GRANT SELECT, INSERT, DELETE ON sportlife_admin.panel_access TO sportlife_admin_service;

CREATE FUNCTION sportlife_admin.revoke_panel_access() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  DELETE FROM sportlife_admin.panel_access WHERE principal_id=NEW.id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION sportlife_admin.revoke_panel_access() FROM PUBLIC;
CREATE TRIGGER staff_deactivated AFTER UPDATE OF active ON sportlife_admin.principals
  FOR EACH ROW WHEN (OLD.active AND NOT NEW.active)
  EXECUTE FUNCTION sportlife_admin.revoke_panel_access();

COMMIT;
