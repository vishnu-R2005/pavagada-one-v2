CREATE TABLE IF NOT EXISTS payment_events (
 order_id INTEGER NOT NULL REFERENCES cash_settlements(order_id),
 kind TEXT NOT NULL CHECK(kind IN ('fee_sent','fee_received','earnings','paid','acknowledged')),
 actor_id INTEGER NOT NULL REFERENCES profiles(id),
 amount_paise INTEGER NOT NULL CHECK(typeof(amount_paise)='integer' AND amount_paise>=0),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(order_id,kind)
);
CREATE INDEX IF NOT EXISTS payments_by_actor ON payment_events(actor_id,created_at);
CREATE VIEW IF NOT EXISTS rider_accounts AS
 SELECT order_id,
 MAX(CASE WHEN kind='fee_sent' THEN created_at END) fee_sent,
 MAX(CASE WHEN kind='fee_received' THEN created_at END) fee_received,
 MAX(CASE WHEN kind='earnings' THEN amount_paise END) earnings,
 MAX(CASE WHEN kind='paid' THEN created_at END) paid,
 MAX(CASE WHEN kind='acknowledged' THEN created_at END) acknowledged
 FROM payment_events GROUP BY order_id;
