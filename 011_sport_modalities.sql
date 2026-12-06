BEGIN;

ALTER TABLE sportlife.workouts
  DROP CONSTRAINT workouts_sport_check,
  ADD CONSTRAINT workouts_sport_check CHECK (sport IN (
    'Corrida','Caminhada','Ciclismo','Natação','Trilha','Musculação',
    'Yoga','Pilates','Futebol','Tênis','Dança','Treino funcional'
  ));

ALTER TABLE IF EXISTS sportlife.schedule_entries
  DROP CONSTRAINT schedule_entries_sport_check,
  ADD CONSTRAINT schedule_entries_sport_check CHECK (sport IN (
    'Corrida','Caminhada','Ciclismo','Natação','Trilha','Musculação',
    'Yoga','Pilates','Futebol','Tênis','Dança','Treino funcional'
  ));

COMMIT;
