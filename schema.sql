PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT, sku TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL, category TEXT NOT NULL, description TEXT DEFAULT '',
 price_idr INTEGER NOT NULL CHECK(price_idr >= 0), active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, customer_name TEXT NOT NULL, customer_contact TEXT NOT NULL,
 game_user_id TEXT NOT NULL, game_zone_id TEXT DEFAULT '', product_sku TEXT NOT NULL,
 product_name TEXT NOT NULL, amount_idr INTEGER NOT NULL CHECK(amount_idr >= 0),
 status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT', supplier_reference TEXT DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(active, category);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
