BEGIN;
ALTER TABLE sportlife.checkins
  ALTER COLUMN sleep_start DROP NOT NULL,
  ALTER COLUMN sleep_end DROP NOT NULL,
  ALTER COLUMN mood DROP NOT NULL,
  ALTER COLUMN pain DROP NOT NULL,
  ADD COLUMN health_details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(health_details)='object');

CREATE TABLE sportlife.health_preferences (
  user_id uuid PRIMARY KEY REFERENCES sportlife.accounts(id) ON DELETE CASCADE,
  sleep_goal integer NOT NULL DEFAULT 480 CHECK(sleep_goal BETWEEN 60 AND 960),
  water_goal integer NOT NULL DEFAULT 2500 CHECK(water_goal BETWEEN 1 AND 100000),
  body_model text NOT NULL DEFAULT 'neutro' CHECK(body_model IN ('neutro','masculino','feminino'))
);
ALTER TABLE sportlife.health_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY health_settings_owner ON sportlife.health_preferences TO sportlife_data
  USING (user_id=sportlife.actor()) WITH CHECK (user_id=sportlife.actor());
GRANT SELECT, INSERT, UPDATE, DELETE ON sportlife.health_preferences TO sportlife_data;
COMMIT;
