-- PostgreSQL 16+; the relational data model keeps user sessions and public studies distinct.
CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY,
  username VARCHAR(24) NOT NULL,
  salt CHAR(32) NOT NULL,
  digest CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS accounts_username_ci ON accounts(lower(username));
CREATE TABLE IF NOT EXISTS account_tokens (
  digest CHAR(64) PRIMARY KEY,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS account_tokens_expiry_idx ON account_tokens(expires_at);

CREATE TABLE IF NOT EXISTS experiment_sessions (
  id UUID PRIMARY KEY,
  owner TEXT NOT NULL CHECK (owner LIKE 'guest:%' OR owner LIKE 'account:%'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  experiment VARCHAR(16) NOT NULL CHECK (experiment IN ('stroop','nback','switch','reaction','typing','search')),
  participant_id VARCHAR(10) CHECK (participant_id IS NULL OR participant_id ~ '^P-[A-F0-9]{8}$'),
  effort NUMERIC NOT NULL CHECK (effort BETWEEN 0 AND 10),
  ratings_confirmed BOOLEAN,
  ratings JSONB,
  behavior JSONB NOT NULL,
  pointer_heatmaps JSONB
);
CREATE INDEX IF NOT EXISTS sessions_owner_created_idx ON experiment_sessions(owner,created_at DESC);
CREATE INDEX IF NOT EXISTS sessions_experiment_idx ON experiment_sessions(owner,experiment);
CREATE TABLE IF NOT EXISTS experiment_trials (
  session_id UUID NOT NULL REFERENCES experiment_sessions(id) ON DELETE CASCADE,
  trial_index SMALLINT NOT NULL CHECK (trial_index BETWEEN 1 AND 100),
  condition_name VARCHAR(8) NOT NULL CHECK (condition_name IN ('lower','higher')),
  correct BOOLEAN NOT NULL,
  rt_ms DOUBLE PRECISION NOT NULL CHECK (rt_ms BETWEEN 0 AND 120000),
  omitted BOOLEAN NOT NULL,
  PRIMARY KEY (session_id,trial_index)
);

CREATE TABLE IF NOT EXISTS research_studies (
  id TEXT PRIMARY KEY,
  metadata JSONB NOT NULL,
  source_sha256 CHAR(64) NOT NULL
);
CREATE TABLE IF NOT EXISTS research_observations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  study_id TEXT NOT NULL REFERENCES research_studies(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL,
  measure TEXT NOT NULL,
  condition_name TEXT NOT NULL,
  study_day SMALLINT CHECK (study_day IS NULL OR study_day BETWEEN 0 AND 9),
  collection_year SMALLINT,
  measurement_value DOUBLE PRECISION NOT NULL CHECK (measurement_value > 0 AND measurement_value <= 120000),
  unit TEXT NOT NULL CHECK (unit IN ('s','ms')),
  CONSTRAINT study_observation_unique UNIQUE NULLS NOT DISTINCT (study_id,subject_id,measure,condition_name,study_day,collection_year),
  CONSTRAINT study_protocol CHECK (
    (study_id='lakens-stroop' AND measure='block_completion' AND unit='s' AND condition_name IN ('congruent','incongruent') AND study_day IS NULL AND collection_year IS NOT NULL AND collection_year IN (2013,2014))
    OR
    (study_id='belenky-sleepstudy' AND measure='daily_mean_reaction_time' AND unit='ms' AND condition_name='single_study_group' AND study_day IS NOT NULL AND collection_year IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS research_study_day_idx ON research_observations(study_id,study_day,subject_id);
