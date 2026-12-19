CREATE TABLE IF NOT EXISTS admin_activity (
 id INTEGER PRIMARY KEY,
 actor_id INTEGER NOT NULL REFERENCES profiles(id),
 action TEXT NOT NULL CHECK(action IN ('merchant','rider','shop','verify','flag','resolve')),
 target_id INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS admin_activity_target ON admin_activity(target_id,action,id);
CREATE TABLE IF NOT EXISTS support_flags (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id),
 actor_id INTEGER NOT NULL REFERENCES profiles(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
