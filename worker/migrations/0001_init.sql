CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  login TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  doc_path TEXT NOT NULL,
  anchor_type TEXT NOT NULL CHECK(anchor_type IN ('document','section','selection')),
  anchor_text TEXT NOT NULL DEFAULT '',
  heading TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  author_name TEXT NOT NULL,
  parent_id TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(parent_id) REFERENCES comments(id)
);

CREATE INDEX IF NOT EXISTS idx_comments_doc_created ON comments(doc_path, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_ip_created ON comments(ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id);

CREATE TABLE IF NOT EXISTS oauth_codes (
  code TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY(session_id) REFERENCES sessions(session_id)
);
CREATE INDEX IF NOT EXISTS idx_oauth_codes_expires ON oauth_codes(expires_at);
