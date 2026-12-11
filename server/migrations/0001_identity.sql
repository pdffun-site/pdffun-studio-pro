CREATE TABLE users (
  subject TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1))
);

CREATE TABLE login_requests (
  id TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL REFERENCES users(subject),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_subject_idx ON sessions(subject);

CREATE TABLE admin_events (
  id INTEGER PRIMARY KEY,
  actor TEXT NOT NULL,
  target TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
