CREATE TABLE IF NOT EXISTS goals (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  category        TEXT NOT NULL CHECK (category IN ('Push', 'Pull', 'Legs')),
  muscle_group    TEXT NOT NULL,
  is_bodyweight   BOOLEAN NOT NULL DEFAULT FALSE,
  baseline_weight NUMERIC(7, 2) NOT NULL,
  baseline_reps   INTEGER NOT NULL,
  current_weight  NUMERIC(7, 2) NOT NULL,
  current_reps    INTEGER NOT NULL,
  target_weight   NUMERIC(7, 2) NOT NULL,
  target_reps     INTEGER NOT NULL,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS goal_history (
  id         BIGSERIAL PRIMARY KEY,
  goal_id    TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL DEFAULT 0,
  date_label TEXT NOT NULL,
  weight     NUMERIC(7, 2) NOT NULL,
  reps       INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_goal_history_goal
  ON goal_history (goal_id, position);

CREATE TABLE IF NOT EXISTS calorie_plans (
  id                  TEXT PRIMARY KEY,
  start_date          DATE NOT NULL,
  end_date            DATE NOT NULL,
  daily_calorie_goal  INTEGER NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS calorie_days (
  plan_id     TEXT NOT NULL REFERENCES calorie_plans(id) ON DELETE CASCADE,
  day_date    DATE NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('hit', 'missed')),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, day_date)
);
