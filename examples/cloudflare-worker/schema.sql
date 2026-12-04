CREATE TABLE IF NOT EXISTS rubixo_fsm (
  key TEXT PRIMARY KEY,
  state TEXT,
  data TEXT NOT NULL DEFAULT '{}',
  expires_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_rubixo_fsm_expires
  ON rubixo_fsm (expires_at);
