BEGIN;

CREATE TABLE sportlife.schedule_entries (
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (id ~ '^[A-Za-z0-9_-]{1,96}$'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 70),
  sport text NOT NULL CHECK (sport IN ('Corrida','Caminhada','Ciclismo','Natação')),
  activity_day date NOT NULL CHECK (activity_day BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
  activity_time time(0) NOT NULL CHECK (activity_time < TIME '24:00' AND extract(second FROM activity_time) = 0),
  timezone text NOT NULL,
  starts_at timestamptz NOT NULL,
  timing_changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  minutes integer NOT NULL CHECK (minutes BETWEEN 1 AND 1440),
  done boolean NOT NULL DEFAULT false,
  plan_id text CHECK (plan_id ~ '^[A-Za-z0-9_-]{1,96}$'),
  workout_id uuid,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (workout_id, user_id) REFERENCES sportlife.workouts(id, user_id)
    ON DELETE SET NULL (workout_id)
);
CREATE INDEX schedule_by_day ON sportlife.schedule_entries(user_id, activity_day, activity_time, id);
CREATE INDEX schedule_reminder_times ON sportlife.schedule_entries(starts_at) WHERE NOT done;

CREATE TABLE sportlife.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  session_hash text NOT NULL REFERENCES sportlife.sessions(hash) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (char_length(endpoint) BETWEEN 16 AND 2048),
  public_key text NOT NULL CHECK (public_key ~ '^[A-Za-z0-9_-]{87}$'),
  auth_secret text NOT NULL CHECK (auth_secret ~ '^[A-Za-z0-9_-]{22}$'),
  vapid_public_key text NOT NULL CHECK (vapid_public_key ~ '^[A-Za-z0-9_-]{87}$'),
  registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (user_id, id)
);
CREATE INDEX push_by_account ON sportlife.push_subscriptions(user_id, registered_at);
CREATE INDEX push_by_session ON sportlife.push_subscriptions(session_hash);

-- A delivery is claimed once for each subscription, start time and reminder.
CREATE TABLE sportlife.push_deliveries (
  user_id uuid NOT NULL,
  activity_id text NOT NULL,
  subscription_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  lead_minutes integer NOT NULL CHECK (lead_minutes IN (30, 60)),
  claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  outcome text NOT NULL DEFAULT 'claimed' CHECK (outcome IN ('claimed','sent','failed','skipped')),
  PRIMARY KEY(user_id, activity_id, subscription_id, starts_at, lead_minutes),
  FOREIGN KEY (user_id, activity_id) REFERENCES sportlife.schedule_entries(user_id, id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, subscription_id) REFERENCES sportlife.push_subscriptions(user_id, id) ON DELETE CASCADE
);
CREATE INDEX push_deliveries_subscription ON sportlife.push_deliveries(user_id, subscription_id);
CREATE INDEX push_deliveries_age ON sportlife.push_deliveries(starts_at);

CREATE TABLE sportlife.push_worker_health (
  vapid_public_key text PRIMARY KEY CHECK (vapid_public_key ~ '^[A-Za-z0-9_-]{87}$'),
  seen_at timestamptz NOT NULL
);

CREATE ROLE sportlife_push_service NOLOGIN;
CREATE ROLE sportlife_push_runtime LOGIN NOINHERIT;
GRANT sportlife_push_service TO sportlife_push_runtime;
DO $migration$
BEGIN
  EXECUTE format('GRANT sportlife_push_service TO %I', current_user);
END
$migration$;
GRANT USAGE ON SCHEMA sportlife TO sportlife_push_service;
GRANT SELECT(id, access_status, suspended_until) ON sportlife.accounts TO sportlife_push_service;
GRANT SELECT(hash, user_id, expires_at) ON sportlife.sessions TO sportlife_push_service;
GRANT SELECT ON sportlife.schedule_entries TO sportlife_push_service;
GRANT SELECT, DELETE ON sportlife.push_subscriptions TO sportlife_push_service;
GRANT SELECT, INSERT, DELETE, UPDATE(outcome) ON sportlife.push_deliveries TO sportlife_push_service;
GRANT SELECT, INSERT, UPDATE(seen_at) ON sportlife.push_worker_health TO sportlife_push_service;
GRANT SELECT ON sportlife.push_worker_health TO sportlife_data;
GRANT SELECT, INSERT, UPDATE, DELETE ON sportlife.schedule_entries, sportlife.push_subscriptions TO sportlife_data;

ALTER TABLE sportlife.schedule_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE sportlife.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sportlife.push_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY schedule_owner ON sportlife.schedule_entries TO sportlife_data
  USING (user_id = sportlife.actor()) WITH CHECK (user_id = sportlife.actor());
CREATE POLICY push_owner ON sportlife.push_subscriptions TO sportlife_data
  USING (user_id = sportlife.actor()) WITH CHECK (user_id = sportlife.actor());
CREATE POLICY schedule_dispatch ON sportlife.schedule_entries FOR SELECT TO sportlife_push_service USING (true);
CREATE POLICY push_dispatch_session ON sportlife.sessions FOR SELECT TO sportlife_push_service USING (true);
CREATE POLICY push_dispatch_read ON sportlife.push_subscriptions FOR SELECT TO sportlife_push_service USING (true);
CREATE POLICY push_dispatch_remove ON sportlife.push_subscriptions FOR DELETE TO sportlife_push_service USING (true);
CREATE POLICY push_dispatch_deliveries ON sportlife.push_deliveries TO sportlife_push_service USING (true) WITH CHECK (true);

COMMIT;
