BEGIN;
ALTER TABLE sportlife.profiles
  ADD COLUMN weight_kg double precision CHECK (weight_kg BETWEEN 20 AND 350);
COMMIT;
