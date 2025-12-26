// Global Market Price Engine
// Calculates market prices based on global supply and demand

import {
  getMarketPrices,
  updateMarketPrice,
  recordPriceHistory,
  getPendingOrders,
  getActiveCityCount,
} from './db/database.js';
import { INITIAL_PRICES, ALL_GOODS } from './db/schema.js';

export interface MarketPriceData {
  good: string;
  current: number;
  previous: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  trend: 'rising' | 'falling' | 'stable';
  pressure: number;
}

// Track global supply and demand pressure
interface GlobalSupplyDemand {
  supply: number; // Total goods being sold
  demand: number; // Total goods being bought
}

const supplyDemand: Map<string, GlobalSupplyDemand> = new Map();

// Initialize supply/demand tracking
for (const good of ALL_GOODS) {
  supplyDemand.set(good, { supply: 0, demand: 0 });
}

/**
 * Update supply/demand data for a good
 */
export function updateSupplyDemand(good: string, supplyDelta: number, demandDelta: number): void {
  const current = supplyDemand.get(good) || { supply: 0, demand: 0 };
  supplyDemand.set(good, {
    supply: Math.max(0, current.supply + supplyDelta),
    demand: Math.max(0, current.demand + demandDelta),
  });
}

/**
 * Reset supply/demand for a city when it disconnects
 */
export function resetCitySupplyDemand(cityProduction: Record<string, number>, cityConsumption: Record<string, number>): void {
  for (const good of ALL_GOODS) {
    const production = cityProduction[good] || 0;
    const consumption = cityConsumption[good] || 0;
    updateSupplyDemand(good, -production, -consumption);
  }
}

/**
 * Add city's contribution to global supply/demand
 */
export function addCitySupplyDemand(cityProduction: Record<string, number>, cityConsumption: Record<string, number>): void {
  for (const good of ALL_GOODS) {
    const production = cityProduction[good] || 0;
    const consumption = cityConsumption[good] || 0;
    updateSupplyDemand(good, production, consumption);
  }
}

/**
 * Calculate market pressure for a good
 * Returns a value from -1 (oversupply) to +1 (shortage)
 */
function calculatePressure(good: string): number {
  const sd = supplyDemand.get(good) || { supply: 0, demand: 0 };
  const { supply, demand } = sd;

  if (supply === 0 && demand === 0) return 0;

  // Calculate pressure based on supply/demand ratio
  const total = supply + demand;
  if (total === 0) return 0;

  // Positive when demand > supply (prices rise)
  // Negative when supply > demand (prices fall)
  const ratio = (demand - supply) / total;

  return Math.max(-1, Math.min(1, ratio));
}

/**
 * Calculate new market prices based on global supply/demand
 * Call this periodically (e.g., every 10 seconds)
 */
export function calculateMarketPrices(): MarketPriceData[] {
  const prices: MarketPriceData[] = [];
  const dbPrices = getMarketPrices();
  const activeCities = getActiveCityCount();

  for (const dbPrice of dbPrices) {
    const basePrice = INITIAL_PRICES[dbPrice.good] || 50;
    const pressure = calculatePressure(dbPrice.good);

    // Get pending orders to factor in order book depth
    const orders = getPendingOrders(dbPrice.good);
    const buyOrders = orders.filter(o => o.order_type === 'buy');
    const sellOrders = orders.filter(o => o.order_type === 'sell');

    // Order book pressure: more buy orders than sell = price rises
    const orderBookPressure = orders.length > 0
      ? (buyOrders.length - sellOrders.length) / orders.length * 0.5
      : 0;

    // Combined pressure
    const combinedPressure = pressure * 0.7 + orderBookPressure * 0.3;

    // Price multiplier based on pressure
    // -1 pressure = 0.5x price, 0 = 1x, +1 = 2x
    const priceMultiplier = 1 + combinedPressure;
    const targetPrice = basePrice * priceMultiplier;

    // Smooth price movement (5% toward target per tick)
    // Faster movement when there are more active cities
    const smoothingFactor = Math.min(0.2, 0.05 + activeCities * 0.01);
    let newPrice = dbPrice.current_price + (targetPrice - dbPrice.current_price) * smoothingFactor;

    // Clamp to reasonable bounds (25% to 400% of base price)
    newPrice = Math.max(basePrice * 0.25, Math.min(basePrice * 4, newPrice));

    // Round to 2 decimal places
    newPrice = Math.round(newPrice * 100) / 100;

    // Determine trend
    const priceDiff = newPrice - dbPrice.current_price;
    const threshold = basePrice * 0.01; // 1% of base price
    const trend: 'rising' | 'falling' | 'stable' =
      priceDiff > threshold ? 'rising' :
      priceDiff < -threshold ? 'falling' :
      'stable';

    // Update database
    updateMarketPrice(dbPrice.good, newPrice, 0);

    prices.push({
      good: dbPrice.good,
      current: newPrice,
      previous: dbPrice.current_price,
      high24h: Math.max(dbPrice.high_24h, newPrice),
      low24h: Math.min(dbPrice.low_24h, newPrice),
      volume24h: dbPrice.volume_24h,
      trend,
      pressure: combinedPressure,
    });
  }

  return prices;
}

/**
 * Record hourly price snapshots for historical charts
 * Call this every hour
 */
export function recordHourlySnapshot(): void {
  const prices = getMarketPrices();
  for (const price of prices) {
    recordPriceHistory(price.good, price.current_price, price.volume_24h);
  }
}

/**
 * Get current market prices in a format suitable for clients
 */
export function getCurrentPrices(): MarketPriceData[] {
  const dbPrices = getMarketPrices();

  return dbPrices.map(dbPrice => {
    const pressure = calculatePressure(dbPrice.good);
    const priceDiff = dbPrice.current_price - dbPrice.previous_price;
    const basePrice = INITIAL_PRICES[dbPrice.good] || 50;
    const threshold = basePrice * 0.01;

    const trend: 'rising' | 'falling' | 'stable' =
      priceDiff > threshold ? 'rising' :
      priceDiff < -threshold ? 'falling' :
      'stable';

    return {
      good: dbPrice.good,
      current: dbPrice.current_price,
      previous: dbPrice.previous_price,
      high24h: dbPrice.high_24h,
      low24h: dbPrice.low_24h,
      volume24h: dbPrice.volume_24h,
      trend,
      pressure,
    };
  });
}

/**
 * Execute market trade and update prices accordingly
 */
export function executeMarketTrade(good: string, quantity: number, pricePerUnit: number): void {
  const totalValue = quantity * pricePerUnit;

  // Update volume
  updateMarketPrice(good, pricePerUnit, totalValue);

  // Small price impact from trade
  // Larger trades move the price more
  const impactFactor = Math.min(0.05, quantity / 1000);
  const currentPrices = getMarketPrices();
  const currentPrice = currentPrices.find(p => p.good === good);

  if (currentPrice) {
    // Move price toward trade price
    const newPrice = currentPrice.current_price + (pricePerUnit - currentPrice.current_price) * impactFactor;
    updateMarketPrice(good, newPrice, 0);
  }
}
