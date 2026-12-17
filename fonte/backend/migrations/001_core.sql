BEGIN;
CREATE SCHEMA IF NOT EXISTS sportlife;
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sportlife_data') THEN
    CREATE ROLE sportlife_data NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  EXECUTE format('GRANT sportlife_data TO %I', current_user);
END
$roles$;
REVOKE ALL ON SCHEMA sportlife FROM PUBLIC;
GRANT USAGE ON SCHEMA sportlife TO sportlife_data;

CREATE TABLE sportlife.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_digest text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sportlife.sessions (
  hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sportlife.sessions (expires_at);
CREATE INDEX sessions_user ON sportlife.sessions (user_id);

CREATE TABLE sportlife.profiles (
  user_id uuid PRIMARY KEY REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60),
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  private boolean NOT NULL DEFAULT true,
  onboarded boolean NOT NULL DEFAULT false
);
CREATE TABLE sportlife.profile_birth_dates (
  user_id uuid PRIMARY KEY REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  birth_date date NOT NULL
);
CREATE TABLE sportlife.consent_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('health_terms', 'health_processing')),
  version text NOT NULL,
  action text NOT NULL CHECK (action IN ('accepted','revoked')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consent_latest ON sportlife.consent_events (user_id, purpose, id DESC);

CREATE TABLE sportlife.workouts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  sport text NOT NULL CHECK (sport IN ('Corrida','Caminhada','Ciclismo','Natação')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  started_at timestamptz NOT NULL,
  active_s integer NOT NULL CHECK (active_s BETWEEN 0 AND 86400),
  distance_m integer NOT NULL CHECK (distance_m BETWEEN 0 AND 1000000),
  ascent_m integer CHECK (ascent_m >= 0),
  source text NOT NULL CHECK (source IN ('gps','manual')),
  quality_status text NOT NULL CHECK (quality_status IN ('verified','review','manual')),
  calc_version text NOT NULL,
  payload_hash text NOT NULL,
  splits jsonb NOT NULL DEFAULT '[]',
  UNIQUE (id,user_id)
);
CREATE INDEX workouts_history ON sportlife.workouts (user_id, started_at DESC, id DESC);
CREATE TABLE sportlife.workout_points (
  workout_id uuid NOT NULL,
  user_id uuid NOT NULL,
  seq integer NOT NULL CHECK (seq >= 0),
  ts timestamptz NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_m double precision NOT NULL CHECK (accuracy_m >= 0),
  altitude_m double precision,
  active_s double precision NOT NULL CHECK (active_s >= 0),
  segment integer NOT NULL CHECK (segment >= 0),
  PRIMARY KEY (workout_id,seq),
  FOREIGN KEY (workout_id,user_id) REFERENCES sportlife.workouts(id,user_id) ON DELETE CASCADE
);
CREATE TABLE sportlife.water_logs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  amount_ml integer NOT NULL CHECK (amount_ml BETWEEN 1 AND 100000),
  local_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reversed_at timestamptz
);
CREATE INDEX water_day ON sportlife.water_logs (user_id,local_date,created_at DESC);
CREATE TABLE sportlife.checkins (
  user_id uuid NOT NULL REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  local_date date NOT NULL,
  sleep_start timestamptz NOT NULL,
  sleep_end timestamptz NOT NULL CHECK (sleep_end > sleep_start AND sleep_end <= sleep_start + interval '1 day'),
  mood smallint NOT NULL CHECK (mood BETWEEN 1 AND 5),
  region text,
  side text,
  pain smallint NOT NULL CHECK (pain BETWEEN 0 AND 10),
  persistent boolean NOT NULL DEFAULT false,
  CHECK ((pain = 0 AND region IS NULL AND side IS NULL AND NOT persistent) OR (pain > 0 AND region IS NOT NULL AND side IS NOT NULL)),
  PRIMARY KEY (user_id,local_date)
);

CREATE FUNCTION sportlife.actor() RETURNS uuid
LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT NULLIF(current_setting('sportlife.user_id', true), '')::uuid
$$;
REVOKE ALL ON FUNCTION sportlife.actor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sportlife.actor() TO sportlife_data;

DO $policies$
DECLARE relation text;
BEGIN
  FOREACH relation IN ARRAY ARRAY['profiles','profile_birth_dates','workouts','workout_points','water_logs','checkins','consent_events'] LOOP
    EXECUTE format('ALTER TABLE sportlife.%I ENABLE ROW LEVEL SECURITY', relation);
    EXECUTE format('CREATE POLICY owner_read ON sportlife.%I FOR SELECT TO sportlife_data USING (user_id = sportlife.actor())', relation);
    EXECUTE format('CREATE POLICY owner_insert ON sportlife.%I FOR INSERT TO sportlife_data WITH CHECK (user_id = sportlife.actor())', relation);
    EXECUTE format('GRANT SELECT, INSERT ON sportlife.%I TO sportlife_data', relation);
    IF relation <> 'consent_events' THEN
      EXECUTE format('CREATE POLICY owner_update ON sportlife.%I FOR UPDATE TO sportlife_data USING (user_id = sportlife.actor()) WITH CHECK (user_id = sportlife.actor())', relation);
      EXECUTE format('CREATE POLICY owner_delete ON sportlife.%I FOR DELETE TO sportlife_data USING (user_id = sportlife.actor())', relation);
      EXECUTE format('GRANT UPDATE, DELETE ON sportlife.%I TO sportlife_data', relation);
    END IF;
  END LOOP;
END
$policies$;
GRANT USAGE, SELECT ON SEQUENCE sportlife.consent_events_id_seq TO sportlife_data;
COMMIT;
