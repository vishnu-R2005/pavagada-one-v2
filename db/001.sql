CREATE TABLE IF NOT EXISTS profiles (
 id INTEGER PRIMARY KEY, phone TEXT NOT NULL UNIQUE,
 role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','merchant','rider','admin'))
);
CREATE TABLE IF NOT EXISTS shops (
 id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES profiles, name TEXT NOT NULL,
 approved INTEGER NOT NULL DEFAULT 0 CHECK(approved IN (0,1))
);
CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY, shop_id INTEGER NOT NULL REFERENCES shops,
 category_id INTEGER REFERENCES categories, name TEXT NOT NULL,
 price_paise INTEGER NOT NULL CHECK(price_paise>=0),stock INTEGER NOT NULL CHECK(stock>=0),
 UNIQUE(id,shop_id)
);
CREATE TABLE IF NOT EXISTS addresses (
 id INTEGER PRIMARY KEY,customer_id INTEGER NOT NULL REFERENCES profiles,address TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS carts (
 id INTEGER PRIMARY KEY,customer_id INTEGER NOT NULL UNIQUE REFERENCES profiles,
 shop_id INTEGER NOT NULL REFERENCES shops, UNIQUE(id,shop_id)
);
CREATE TABLE IF NOT EXISTS cart_items (
 cart_id INTEGER NOT NULL,product_id INTEGER NOT NULL,shop_id INTEGER NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity>0), PRIMARY KEY(cart_id,product_id),
 FOREIGN KEY(cart_id,shop_id) REFERENCES carts(id,shop_id) ON DELETE CASCADE,
 FOREIGN KEY(product_id,shop_id) REFERENCES products(id,shop_id)
);
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY,customer_id INTEGER NOT NULL REFERENCES profiles,
 shop_id INTEGER NOT NULL REFERENCES shops, address_snapshot TEXT NOT NULL,
 fee_paise INTEGER NOT NULL CHECK(fee_paise>=0),
 status TEXT NOT NULL DEFAULT 'placed' CHECK(status IN ('placed','accepted','ready','picked_up','delivered','cancelled')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(id,shop_id)
);
CREATE TABLE IF NOT EXISTS order_items (
 order_id INTEGER NOT NULL, product_id INTEGER NOT NULL, shop_id INTEGER NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity>0), unit_paise INTEGER NOT NULL CHECK(unit_paise>=0),
 PRIMARY KEY(order_id,product_id), FOREIGN KEY(order_id,shop_id) REFERENCES orders(id,shop_id),
 FOREIGN KEY(product_id,shop_id) REFERENCES products(id,shop_id)
);
CREATE TABLE IF NOT EXISTS deliveries (
 order_id INTEGER PRIMARY KEY REFERENCES orders,rider_id INTEGER NOT NULL REFERENCES profiles,
 picked_up_at TEXT,delivered_at TEXT
);
CREATE TABLE IF NOT EXISTS order_events (
 id INTEGER PRIMARY KEY,order_id INTEGER NOT NULL REFERENCES orders,
 actor_id INTEGER NOT NULL REFERENCES profiles,event TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS cash_settlements (
 order_id INTEGER PRIMARY KEY REFERENCES deliveries(order_id),
 collected_paise INTEGER NOT NULL CHECK(collected_paise>=0),
 shop_paise INTEGER NOT NULL CHECK(shop_paise BETWEEN 0 AND collected_paise),
 handed_over_at TEXT, merchant_confirmed_at TEXT,verified_at TEXT,
 CHECK(merchant_confirmed_at IS NULL OR handed_over_at IS NOT NULL),
 CHECK(verified_at IS NULL OR merchant_confirmed_at IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL,value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS shop_orders ON orders(shop_id,status);
CREATE INDEX IF NOT EXISTS customer_orders ON orders(customer_id,created_at);
