CREATE TABLE IF NOT EXISTS guest_tool_usage (
  day TEXT NOT NULL,
  tool TEXT NOT NULL,
  runs INTEGER NOT NULL CHECK (runs > 0),
  PRIMARY KEY (day, tool)
);

CREATE TABLE IF NOT EXISTS member_tool_usage (
  subject TEXT NOT NULL REFERENCES users(subject) ON DELETE CASCADE,
  day TEXT NOT NULL,
  tool TEXT NOT NULL,
  runs INTEGER NOT NULL CHECK (runs > 0),
  PRIMARY KEY (subject, day, tool)
);
CREATE INDEX IF NOT EXISTS member_tool_usage_day_idx ON member_tool_usage(day);
