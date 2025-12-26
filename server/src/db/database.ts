// Database initialization and connection
import Database from 'better-sqlite3';
import path from 'path';
import { SCHEMA, INITIAL_PRICES, ALL_GOODS } from './schema.js';

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!db) {
    const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), 'economy.db');
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

export function initializeDatabase(): void {
  const database = getDatabase();

  // Run schema
  database.exec(SCHEMA);

  // Initialize market prices if not present
  const stmt = database.prepare(`
    INSERT OR IGNORE INTO market_prices (good, current_price, previous_price, high_24h, low_24h, volume_24h, updated_at)
    VALUES (?, ?, ?, ?, ?, 0, strftime('%s', 'now'))
  `);

  for (const [good, price] of Object.entries(INITIAL_PRICES)) {
    stmt.run(good, price, price, price, price);
  }

  console.log('Database initialized successfully');
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

// Type definitions for database operations
export interface DbPlayer {
  id: string;
  name: string;
  created_at: number;
  last_seen: number;
}

export interface DbCity {
  id: string;
  player_id: string;
  name: string;
  population: number;
  stockpile: string; // JSON
  production: string; // JSON
  consumption: string; // JSON
  trade_settings: string; // JSON
  created_at: number;
  updated_at: number;
}

export interface DbMarketPrice {
  good: string;
  current_price: number;
  previous_price: number;
  high_24h: number;
  low_24h: number;
  volume_24h: number;
  updated_at: number;
}

export interface DbTradeOrder {
  id: string;
  city_id: string;
  player_id: string;
  good: string;
  order_type: 'buy' | 'sell';
  quantity: number;
  price_per_unit: number;
  limit_price: number | null;
  filled_quantity: number;
  status: 'pending' | 'partial' | 'filled' | 'cancelled' | 'expired';
  created_at: number;
  expires_at: number | null;
  updated_at: number;
}

export interface DbTrade {
  id: string;
  seller_city_id: string;
  seller_player_id: string;
  buyer_city_id: string;
  buyer_player_id: string;
  good: string;
  quantity: number;
  price_per_unit: number;
  total_value: number;
  timestamp: number;
}

// Player operations
export function getPlayer(id: string): DbPlayer | undefined {
  return getDatabase().prepare('SELECT * FROM players WHERE id = ?').get(id) as DbPlayer | undefined;
}

export function createPlayer(id: string, name: string): void {
  getDatabase().prepare('INSERT INTO players (id, name) VALUES (?, ?)').run(id, name);
}

export function updatePlayerLastSeen(id: string): void {
  getDatabase().prepare("UPDATE players SET last_seen = strftime('%s', 'now') WHERE id = ?").run(id);
}

// City operations
export function getCity(id: string): DbCity | undefined {
  return getDatabase().prepare('SELECT * FROM cities WHERE id = ?').get(id) as DbCity | undefined;
}

export function getCitiesByPlayer(playerId: string): DbCity[] {
  return getDatabase().prepare('SELECT * FROM cities WHERE player_id = ?').all(playerId) as DbCity[];
}

export function createCity(city: Omit<DbCity, 'created_at' | 'updated_at'>): void {
  getDatabase().prepare(`
    INSERT INTO cities (id, player_id, name, population, stockpile, production, consumption, trade_settings)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    city.id,
    city.player_id,
    city.name,
    city.population,
    city.stockpile,
    city.production,
    city.consumption,
    city.trade_settings
  );
}

export function updateCity(id: string, updates: Partial<Omit<DbCity, 'id' | 'player_id' | 'created_at'>>): void {
  const sets: string[] = [];
  const values: (string | number)[] = [];

  if (updates.name !== undefined) { sets.push('name = ?'); values.push(updates.name); }
  if (updates.population !== undefined) { sets.push('population = ?'); values.push(updates.population); }
  if (updates.stockpile !== undefined) { sets.push('stockpile = ?'); values.push(updates.stockpile); }
  if (updates.production !== undefined) { sets.push('production = ?'); values.push(updates.production); }
  if (updates.consumption !== undefined) { sets.push('consumption = ?'); values.push(updates.consumption); }
  if (updates.trade_settings !== undefined) { sets.push('trade_settings = ?'); values.push(updates.trade_settings); }

  if (sets.length === 0) return;

  sets.push("updated_at = strftime('%s', 'now')");
  values.push(id);

  getDatabase().prepare(`UPDATE cities SET ${sets.join(', ')} WHERE id = ?`).run(...values);
}

// Market price operations
export function getMarketPrices(): DbMarketPrice[] {
  return getDatabase().prepare('SELECT * FROM market_prices').all() as DbMarketPrice[];
}

export function getMarketPrice(good: string): DbMarketPrice | undefined {
  return getDatabase().prepare('SELECT * FROM market_prices WHERE good = ?').get(good) as DbMarketPrice | undefined;
}

export function updateMarketPrice(good: string, newPrice: number, volume: number = 0): void {
  const current = getMarketPrice(good);
  if (!current) return;

  const high24h = Math.max(current.high_24h, newPrice);
  const low24h = Math.min(current.low_24h, newPrice);
  const volume24h = current.volume_24h + volume;

  getDatabase().prepare(`
    UPDATE market_prices
    SET previous_price = current_price,
        current_price = ?,
        high_24h = ?,
        low_24h = ?,
        volume_24h = ?,
        updated_at = strftime('%s', 'now')
    WHERE good = ?
  `).run(newPrice, high24h, low24h, volume24h, good);
}

export function resetDaily24hStats(): void {
  // Reset high/low to current price and volume to 0 (run daily)
  getDatabase().prepare(`
    UPDATE market_prices
    SET high_24h = current_price,
        low_24h = current_price,
        volume_24h = 0,
        updated_at = strftime('%s', 'now')
  `).run();
}

// Price history
export function recordPriceHistory(good: string, price: number, volume: number = 0): void {
  getDatabase().prepare(`
    INSERT INTO price_history (good, price, volume)
    VALUES (?, ?, ?)
  `).run(good, price, volume);
}

export function getPriceHistory(good: string, limit: number = 100): { price: number; volume: number; timestamp: number }[] {
  return getDatabase().prepare(`
    SELECT price, volume, timestamp FROM price_history
    WHERE good = ?
    ORDER BY timestamp DESC
    LIMIT ?
  `).all(good, limit) as { price: number; volume: number; timestamp: number }[];
}

// Trade order operations
export function createOrder(order: Omit<DbTradeOrder, 'filled_quantity' | 'status' | 'created_at' | 'updated_at'>): void {
  getDatabase().prepare(`
    INSERT INTO trade_orders (id, city_id, player_id, good, order_type, quantity, price_per_unit, limit_price, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    order.id,
    order.city_id,
    order.player_id,
    order.good,
    order.order_type,
    order.quantity,
    order.price_per_unit,
    order.limit_price,
    order.expires_at
  );
}

export function getPendingOrders(good?: string): DbTradeOrder[] {
  if (good) {
    return getDatabase().prepare(`
      SELECT * FROM trade_orders
      WHERE status IN ('pending', 'partial') AND good = ?
      ORDER BY created_at ASC
    `).all(good) as DbTradeOrder[];
  }
  return getDatabase().prepare(`
    SELECT * FROM trade_orders
    WHERE status IN ('pending', 'partial')
    ORDER BY created_at ASC
  `).all() as DbTradeOrder[];
}

export function updateOrderStatus(id: string, status: DbTradeOrder['status'], filledQuantity?: number): void {
  if (filledQuantity !== undefined) {
    getDatabase().prepare(`
      UPDATE trade_orders
      SET status = ?, filled_quantity = ?, updated_at = strftime('%s', 'now')
      WHERE id = ?
    `).run(status, filledQuantity, id);
  } else {
    getDatabase().prepare(`
      UPDATE trade_orders
      SET status = ?, updated_at = strftime('%s', 'now')
      WHERE id = ?
    `).run(status, id);
  }
}

// Trade execution
export function recordTrade(trade: Omit<DbTrade, 'timestamp'>): void {
  getDatabase().prepare(`
    INSERT INTO trades (id, seller_city_id, seller_player_id, buyer_city_id, buyer_player_id, good, quantity, price_per_unit, total_value)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    trade.id,
    trade.seller_city_id,
    trade.seller_player_id,
    trade.buyer_city_id,
    trade.buyer_player_id,
    trade.good,
    trade.quantity,
    trade.price_per_unit,
    trade.total_value
  );

  // Update market stats
  getDatabase().prepare(`
    UPDATE market_stats
    SET total_trade_volume = total_trade_volume + ?,
        total_trades = total_trades + 1,
        updated_at = strftime('%s', 'now')
    WHERE id = 1
  `).run(trade.total_value);
}

export function getRecentTrades(limit: number = 50): DbTrade[] {
  return getDatabase().prepare(`
    SELECT * FROM trades ORDER BY timestamp DESC LIMIT ?
  `).all(limit) as DbTrade[];
}

export function getTradesByCity(cityId: string, limit: number = 50): DbTrade[] {
  return getDatabase().prepare(`
    SELECT * FROM trades
    WHERE seller_city_id = ? OR buyer_city_id = ?
    ORDER BY timestamp DESC
    LIMIT ?
  `).all(cityId, cityId, limit) as DbTrade[];
}

// Market stats
export function getActivePlayerCount(): number {
  const fiveMinutesAgo = Math.floor(Date.now() / 1000) - 300;
  const result = getDatabase().prepare(`
    SELECT COUNT(*) as count FROM players WHERE last_seen > ?
  `).get(fiveMinutesAgo) as { count: number };
  return result.count;
}

export function getActiveCityCount(): number {
  const fiveMinutesAgo = Math.floor(Date.now() / 1000) - 300;
  const result = getDatabase().prepare(`
    SELECT COUNT(*) as count FROM cities c
    JOIN players p ON c.player_id = p.id
    WHERE p.last_seen > ?
  `).get(fiveMinutesAgo) as { count: number };
  return result.count;
}
