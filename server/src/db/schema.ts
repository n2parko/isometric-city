// Database Schema for Global Economy Server
// Using SQLite for simplicity and portability

export const SCHEMA = `
-- Players table
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
  last_seen INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Cities table (one per player typically, but could have multiple)
CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  name TEXT NOT NULL,
  population INTEGER NOT NULL DEFAULT 0,
  -- Stockpile stored as JSON
  stockpile TEXT NOT NULL DEFAULT '{}',
  -- Production rates stored as JSON
  production TEXT NOT NULL DEFAULT '{}',
  -- Consumption rates stored as JSON
  consumption TEXT NOT NULL DEFAULT '{}',
  -- Trade settings stored as JSON
  trade_settings TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Market prices table (current prices for each good)
CREATE TABLE IF NOT EXISTS market_prices (
  good TEXT PRIMARY KEY,
  current_price REAL NOT NULL,
  previous_price REAL NOT NULL,
  high_24h REAL NOT NULL,
  low_24h REAL NOT NULL,
  volume_24h REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Price history for charts (sampled every hour)
CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  good TEXT NOT NULL,
  price REAL NOT NULL,
  volume REAL NOT NULL DEFAULT 0,
  timestamp INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Active trade orders (open orders in the market)
CREATE TABLE IF NOT EXISTS trade_orders (
  id TEXT PRIMARY KEY,
  city_id TEXT NOT NULL REFERENCES cities(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  good TEXT NOT NULL,
  order_type TEXT NOT NULL CHECK(order_type IN ('buy', 'sell')),
  quantity REAL NOT NULL,
  price_per_unit REAL NOT NULL,
  limit_price REAL,
  filled_quantity REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'partial', 'filled', 'cancelled', 'expired')),
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
  expires_at INTEGER,
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Completed trades (transaction log)
CREATE TABLE IF NOT EXISTS trades (
  id TEXT PRIMARY KEY,
  seller_city_id TEXT NOT NULL,
  seller_player_id TEXT NOT NULL,
  buyer_city_id TEXT NOT NULL,
  buyer_player_id TEXT NOT NULL,
  good TEXT NOT NULL,
  quantity REAL NOT NULL,
  price_per_unit REAL NOT NULL,
  total_value REAL NOT NULL,
  timestamp INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Global market stats (aggregated data)
CREATE TABLE IF NOT EXISTS market_stats (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  total_trade_volume REAL NOT NULL DEFAULT 0,
  total_trades INTEGER NOT NULL DEFAULT 0,
  active_cities INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_cities_player ON cities(player_id);
CREATE INDEX IF NOT EXISTS idx_price_history_good_time ON price_history(good, timestamp);
CREATE INDEX IF NOT EXISTS idx_trade_orders_city ON trade_orders(city_id);
CREATE INDEX IF NOT EXISTS idx_trade_orders_status ON trade_orders(status);
CREATE INDEX IF NOT EXISTS idx_trades_timestamp ON trades(timestamp);
CREATE INDEX IF NOT EXISTS idx_trades_seller ON trades(seller_city_id);
CREATE INDEX IF NOT EXISTS idx_trades_buyer ON trades(buyer_city_id);

-- Initial market stats row
INSERT OR IGNORE INTO market_stats (id, total_trade_volume, total_trades, active_cities, updated_at)
VALUES (1, 0, 0, 0, strftime('%s', 'now'));
`;

// Initial prices for all goods (matching GOODS_INFO base prices)
export const INITIAL_PRICES: Record<string, number> = {
  food: 10,
  coal: 15,
  iron: 20,
  timber: 12,
  oil: 25,
  steel: 45,
  fuel: 40,
  electronics: 80,
  manufactured: 50,
  construction: 35,
  retail: 30,
  services: 25,
};

export const ALL_GOODS = Object.keys(INITIAL_PRICES);
