BEGIN;

CREATE TABLE sportlife.account_deletion_requests (
  user_id uuid PRIMARY KEY REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  session_hash text NOT NULL REFERENCES sportlife.sessions(hash) ON DELETE CASCADE,
  proof_hash text NOT NULL CHECK (proof_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL
);
CREATE INDEX account_deletion_expiry ON sportlife.account_deletion_requests(expires_at);
CREATE INDEX account_deletion_session ON sportlife.account_deletion_requests(session_hash);
REVOKE ALL ON sportlife.account_deletion_requests FROM PUBLIC, sportlife_data, sportlife_admin_service;
GRANT SELECT, INSERT, UPDATE, DELETE ON sportlife.account_deletion_requests TO sportlife_auth_service;

CREATE FUNCTION sportlife.confirm_account_deletion(session_digest text, proof_digest text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  athlete uuid;
  account_email text;
BEGIN
  SELECT a.id, a.email INTO athlete, account_email
  FROM sportlife.accounts a JOIN sportlife.sessions s ON s.user_id=a.id
  WHERE s.hash=session_digest AND s.expires_at>clock_timestamp()
    AND (a.access_status='active' OR (a.access_status='suspended' AND a.suspended_until<=clock_timestamp()))
  FOR UPDATE OF a, s;
  IF NOT FOUND THEN RETURN NULL; END IF;

  DELETE FROM sportlife.account_deletion_requests
  WHERE user_id=athlete AND session_hash=session_digest AND proof_hash=proof_digest
    AND expires_at>clock_timestamp();
  IF NOT FOUND THEN RETURN NULL; END IF;

  DELETE FROM sportlife.community_reports
  WHERE reporter_id=athlete OR post_id IN (SELECT id FROM sportlife.community_posts WHERE author_id=athlete);
  DELETE FROM sportlife.community_posts WHERE author_id=athlete;
  DELETE FROM sportlife_admin.grants WHERE user_id=athlete;
  DELETE FROM sportlife_admin.invites WHERE user_id=athlete;
  DELETE FROM sportlife.pending_registrations WHERE email=account_email;
  DELETE FROM sportlife.google_auth_flows
  WHERE previous_session_hash IN (SELECT hash FROM sportlife.sessions WHERE user_id=athlete);
  DELETE FROM sportlife.accounts WHERE id=athlete;
  RETURN athlete;
END;
$$;
REVOKE ALL ON FUNCTION sportlife.confirm_account_deletion(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sportlife.confirm_account_deletion(text,text) TO sportlife_auth_service;

CREATE INDEX community_posts_author_delete ON sportlife.community_posts(author_id);
CREATE INDEX community_reports_reporter_delete ON sportlife.community_reports(reporter_id);

COMMIT;
