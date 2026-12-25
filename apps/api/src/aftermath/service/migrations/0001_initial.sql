-- AFTERMATH service schema.
-- Every table except sessions and schema_migrations has a session_id column, and deleting a session removes
-- its rows from all of them. Dates are UTC days; no time of day, address, name or free text is stored.

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  created_on TEXT NOT NULL,
  last_seen_on TEXT NOT NULL
) STRICT;

CREATE INDEX sessions_last_seen ON sessions (last_seen_on);

-- A row exists only once a person has answered the consent question.
CREATE TABLE consent (
  session_id TEXT PRIMARY KEY REFERENCES sessions (id) ON DELETE CASCADE,
  research INTEGER NOT NULL CHECK (research IN (0, 1)),
  decided_on TEXT NOT NULL
) STRICT;

-- The settings a person chose. NULL means "not chosen"; nothing here describes the person.
CREATE TABLE preferences (
  session_id TEXT PRIMARY KEY REFERENCES sessions (id) ON DELETE CASCADE,
  renderer TEXT CHECK (renderer IN ('3d', 'structured')),
  high_contrast INTEGER CHECK (high_contrast IN (0, 1)),
  reduced_motion INTEGER CHECK (reduced_motion IN (0, 1)),
  enhanced_focus INTEGER CHECK (enhanced_focus IN (0, 1)),
  patient INTEGER CHECK (patient IN (0, 1)),
  text_scale REAL CHECK (text_scale IN (1, 1.25, 1.5, 2)),
  line_spacing TEXT CHECK (line_spacing IN ('normal', 'relaxed', 'loose')),
  font TEXT CHECK (font IN ('default', 'readable', 'mono')),
  captions INTEGER CHECK (captions IN (0, 1)),
  read_aloud INTEGER CHECK (read_aloud IN (0, 1))
) STRICT;

CREATE TABLE attempts (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  scenario_id TEXT NOT NULL,
  n INTEGER NOT NULL CHECK (n >= 1),
  scenario_version INTEGER NOT NULL,
  hinted INTEGER NOT NULL DEFAULT 0 CHECK (hinted IN (0, 1)),
  recorded INTEGER NOT NULL DEFAULT 0 CHECK (recorded IN (0, 1)),
  PRIMARY KEY (session_id, id),
  UNIQUE (session_id, scenario_id, n)
) STRICT;

-- position 0 is the learner's own line. Every other branch is a fork: a what-if that is never evidence.
CREATE TABLE branches (
  session_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  parent_id TEXT,
  fork_index INTEGER NOT NULL DEFAULT 0 CHECK (fork_index >= 0),
  fork_hash TEXT,
  next_seq INTEGER NOT NULL DEFAULT 0 CHECK (next_seq >= 0),
  state_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('planning', 'running', 'complete')),
  tick INTEGER NOT NULL CHECK (tick >= 0),
  PRIMARY KEY (session_id, attempt_id, id),
  UNIQUE (session_id, attempt_id, position),
  CHECK ((position = 0) = (parent_id IS NULL)),
  FOREIGN KEY (session_id, attempt_id) REFERENCES attempts (session_id, id) ON DELETE CASCADE
) STRICT;

-- One accepted action. A fork holds a copy of its parent's actions before the fork point.
CREATE TABLE events (
  session_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  seq INTEGER NOT NULL CHECK (seq >= 0),
  action TEXT NOT NULL,
  state_hash TEXT NOT NULL,
  PRIMARY KEY (session_id, attempt_id, branch_id, seq),
  FOREIGN KEY (session_id, attempt_id, branch_id) REFERENCES branches (session_id, attempt_id, id) ON DELETE CASCADE
) STRICT;

-- The evidence log, derived by the service. mastery, hypotheses and interventions below are recomputed from it.
CREATE TABLE observations (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  seq INTEGER NOT NULL CHECK (seq >= 0),
  source TEXT NOT NULL CHECK (source IN ('assessment', 'prediction', 'gameplay-signal', 'lab', 'self-report')),
  ref_id TEXT NOT NULL,
  scenario_id TEXT,
  concept_ids TEXT NOT NULL,
  correct INTEGER CHECK (correct IN (0, 1)),
  answer TEXT,
  signal_id TEXT,
  outcome TEXT,
  assisted INTEGER NOT NULL CHECK (assisted IN (0, 1)),
  independent INTEGER NOT NULL CHECK (independent IN (0, 1)),
  PRIMARY KEY (session_id, id),
  UNIQUE (session_id, seq)
) STRICT;

-- The first answer to an item is the evidence (in observations). Later tries are only counted.
CREATE TABLE assessments (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  assessment_id TEXT NOT NULL,
  correct INTEGER NOT NULL CHECK (correct IN (0, 1)),
  assisted INTEGER NOT NULL CHECK (assisted IN (0, 1)),
  tries INTEGER NOT NULL CHECK (tries >= 1),
  PRIMARY KEY (session_id, assessment_id)
) STRICT;

CREATE TABLE mastery (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  concept_id TEXT NOT NULL,
  p REAL NOT NULL CHECK (p >= 0 AND p <= 1),
  n INTEGER NOT NULL,
  n_independent INTEGER NOT NULL,
  n_assisted INTEGER NOT NULL,
  n_correct INTEGER NOT NULL,
  PRIMARY KEY (session_id, concept_id)
) STRICT;

CREATE TABLE hypotheses (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  scenario_id TEXT NOT NULL,
  hypothesis_id TEXT NOT NULL,
  p REAL NOT NULL CHECK (p >= 0 AND p <= 1),
  PRIMARY KEY (session_id, scenario_id, hypothesis_id)
) STRICT;

-- Exposure: how many times an intervention was completed.
CREATE TABLE interventions (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  intervention_id TEXT NOT NULL,
  exposures INTEGER NOT NULL CHECK (exposures >= 1),
  PRIMARY KEY (session_id, intervention_id)
) STRICT;

-- The answer already given to a write, so that a repeat gets the same answer. Keys are kept as hashes.
CREATE TABLE idempotency (
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL,
  n INTEGER NOT NULL,
  request_hash TEXT NOT NULL,
  response TEXT NOT NULL,
  PRIMARY KEY (session_id, key_hash)
) STRICT;

CREATE INDEX idempotency_order ON idempotency (session_id, n);
