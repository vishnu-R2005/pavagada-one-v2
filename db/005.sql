CREATE TABLE IF NOT EXISTS notices (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 recipient INTEGER NOT NULL REFERENCES profiles(id),
 event TEXT NOT NULL, subject INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, read_at TEXT
);
-- next
CREATE INDEX IF NOT EXISTS notice_feed ON notices(recipient,id DESC);
-- next
CREATE INDEX IF NOT EXISTS order_history ON order_events(order_id,id);
-- next
CREATE INDEX IF NOT EXISTS assigned_deliveries ON deliveries(rider_id,order_id);
-- next
CREATE TABLE IF NOT EXISTS area_log (
 id INTEGER PRIMARY KEY, actor INTEGER NOT NULL REFERENCES profiles(id),
 shop INTEGER NOT NULL REFERENCES shops(id), area TEXT NOT NULL, km TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- next
CREATE TRIGGER IF NOT EXISTS order_notice AFTER INSERT ON order_events
BEGIN
 INSERT INTO notices(recipient,event,subject)
 SELECT p.id,NEW.event,NEW.order_id FROM profiles p
 JOIN orders o ON o.id=NEW.order_id JOIN shops s ON s.id=o.shop_id
 LEFT JOIN deliveries d ON d.order_id=o.id
 WHERE p.id<>NEW.actor_id AND (
 (p.id=o.customer_id AND NEW.event IN ('accepted','ready','rider_assigned','picked_up','delivered','merchant_rejected'))
 OR p.id=s.owner_id OR p.id=d.rider_id
 OR (p.role='rider' AND NEW.event='ready' AND EXISTS(SELECT 1 FROM settings WHERE key='rider-online:'||p.id AND value='1'))
 OR (p.role='admin' AND NEW.event IN ('cash_received','delivered')));
END;
-- next
CREATE TRIGGER IF NOT EXISTS payment_notice AFTER INSERT ON payment_events
BEGIN
 INSERT INTO notices(recipient,event,subject)
 SELECT p.id,NEW.kind,NEW.order_id FROM profiles p JOIN deliveries d ON d.order_id=NEW.order_id
 WHERE p.id<>NEW.actor_id AND (p.id=d.rider_id OR p.role='admin');
END;
-- next
CREATE TRIGGER IF NOT EXISTS approval_notice AFTER INSERT ON admin_activity
WHEN NEW.action IN ('shop','rider','merchant')
BEGIN
 INSERT INTO notices(recipient,event,subject)
 VALUES(CASE WHEN NEW.action='shop' THEN (SELECT owner_id FROM shops WHERE id=NEW.target_id) ELSE NEW.target_id END,
 NEW.action||'_approved',NEW.target_id);
END;
-- next
CREATE TRIGGER IF NOT EXISTS shop_notice AFTER INSERT ON shops
BEGIN
 INSERT INTO notices(recipient,event,subject) SELECT id,'shop_requested',NEW.id FROM profiles WHERE role='admin';
END;
