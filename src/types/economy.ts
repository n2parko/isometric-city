// Global Economy Types for Multiplayer Trading System

// ============================================================================
// GOODS & RESOURCES
// ============================================================================

/**
 * All tradeable goods in the economy
 * Organized by production tier:
 * - Raw: Extracted/harvested from primary industry
 * - Processed: Manufactured from raw materials
 * - Consumer: Final goods for population consumption
 */
export type GoodType =
  // Raw Materials (from farms, mines, oil wells)
  | 'food'           // From farms (factory_small that render as farms)
  | 'coal'           // From industrial zones (power generation)
  | 'iron'           // From industrial zones (manufacturing input)
  | 'timber'         // From industrial zones (construction)
  | 'oil'            // From industrial zones (fuel, plastics)
  // Processed Goods (from factories)
  | 'steel'          // Iron + Coal -> Steel (construction, manufacturing)
  | 'fuel'           // Oil -> Fuel (transportation, power)
  | 'electronics'    // Manufactured high-tech goods
  | 'manufactured'   // General manufactured products
  | 'construction'   // Building materials (timber + steel)
  // Consumer Goods (for population)
  | 'retail'         // Commercial output for population
  | 'services';      // Commercial services (healthcare, entertainment, etc.)

/**
 * Categories for organizing goods in UI
 */
export type GoodCategory = 'raw' | 'processed' | 'consumer';

/**
 * Metadata about each good type
 */
export interface GoodInfo {
  name: string;
  category: GoodCategory;
  icon: string;  // Emoji or icon identifier
  basePrice: number;  // Base market price per unit
  description: string;
  color: string;  // For UI charts/graphs
}

/**
 * Complete goods registry with metadata
 */
export const GOODS_INFO: Record<GoodType, GoodInfo> = {
  // Raw Materials
  food: {
    name: 'Food',
    category: 'raw',
    icon: '🌾',
    basePrice: 10,
    description: 'Agricultural products from farms',
    color: '#22c55e',
  },
  coal: {
    name: 'Coal',
    category: 'raw',
    icon: '石',
    basePrice: 15,
    description: 'Fuel for power plants and steel production',
    color: '#374151',
  },
  iron: {
    name: 'Iron Ore',
    category: 'raw',
    icon: '鉄',
    basePrice: 20,
    description: 'Raw material for steel manufacturing',
    color: '#b45309',
  },
  timber: {
    name: 'Timber',
    category: 'raw',
    icon: '🪵',
    basePrice: 12,
    description: 'Wood for construction and manufacturing',
    color: '#854d0e',
  },
  oil: {
    name: 'Crude Oil',
    category: 'raw',
    icon: '🛢️',
    basePrice: 25,
    description: 'Petroleum for fuel and plastics',
    color: '#1f2937',
  },
  // Processed Goods
  steel: {
    name: 'Steel',
    category: 'processed',
    icon: '🔩',
    basePrice: 45,
    description: 'Processed metal for construction and manufacturing',
    color: '#6b7280',
  },
  fuel: {
    name: 'Fuel',
    category: 'processed',
    icon: '⛽',
    basePrice: 40,
    description: 'Refined petroleum for vehicles and power',
    color: '#f59e0b',
  },
  electronics: {
    name: 'Electronics',
    category: 'processed',
    icon: '💻',
    basePrice: 80,
    description: 'High-tech components and devices',
    color: '#3b82f6',
  },
  manufactured: {
    name: 'Manufactured Goods',
    category: 'processed',
    icon: '📦',
    basePrice: 50,
    description: 'General factory output',
    color: '#8b5cf6',
  },
  construction: {
    name: 'Construction Materials',
    category: 'processed',
    icon: '🧱',
    basePrice: 35,
    description: 'Building materials for development',
    color: '#dc2626',
  },
  // Consumer Goods
  retail: {
    name: 'Retail Goods',
    category: 'consumer',
    icon: '🛒',
    basePrice: 30,
    description: 'Products sold in commercial zones',
    color: '#ec4899',
  },
  services: {
    name: 'Services',
    category: 'consumer',
    icon: '🏢',
    basePrice: 25,
    description: 'Commercial and professional services',
    color: '#14b8a6',
  },
};

/**
 * All good types as array for iteration
 */
export const ALL_GOODS: GoodType[] = [
  'food', 'coal', 'iron', 'timber', 'oil',
  'steel', 'fuel', 'electronics', 'manufactured', 'construction',
  'retail', 'services',
];

/**
 * Goods by category for UI organization
 */
export const GOODS_BY_CATEGORY: Record<GoodCategory, GoodType[]> = {
  raw: ['food', 'coal', 'iron', 'timber', 'oil'],
  processed: ['steel', 'fuel', 'electronics', 'manufactured', 'construction'],
  consumer: ['retail', 'services'],
};

// ============================================================================
// PRODUCTION & CONSUMPTION
// ============================================================================

/**
 * Production/consumption recipe for a building
 * Negative values = consumption, Positive = production
 */
export interface ProductionRecipe {
  // Inputs (consumed per tick) - expressed as positive numbers
  consumes?: Partial<Record<GoodType, number>>;
  // Outputs (produced per tick) - expressed as positive numbers
  produces?: Partial<Record<GoodType, number>>;
  // Production requires these utilities
  requiresPower?: boolean;
  requiresWater?: boolean;
  // Minimum building level to produce (default 1)
  minLevel?: number;
  // Production scales with building level
  scalesWithLevel?: boolean;
}

// ============================================================================
// CITY ECONOMY STATE
// ============================================================================

/**
 * Stockpile of goods in the city warehouse
 */
export type CityStockpile = Record<GoodType, number>;

/**
 * Production/consumption rates per tick
 */
export type ProductionRates = Record<GoodType, number>;

/**
 * Trade mode for a specific good
 */
export type TradeMode =
  | 'disabled'    // Don't trade this good
  | 'auto'        // Sell surplus at market price
  | 'fixed'       // Only sell at fixed price or higher
  | 'minimum';    // Sell at market but never below minimum

/**
 * Trade settings for a specific good
 */
export interface GoodTradeSettings {
  mode: TradeMode;
  // For 'fixed' mode: only sell at exactly this price
  fixedPrice?: number;
  // For 'minimum' mode: never sell below this price
  minSellPrice?: number;
  // Never buy above this price
  maxBuyPrice?: number;
  // Keep this amount in reserve (don't export)
  reserveAmount: number;
  // Maximum to export per tick
  maxExportPerTick: number;
  // Maximum to import per tick
  maxImportPerTick: number;
  // Auto-buy when stockpile falls below this
  autoBuyThreshold: number;
}

/**
 * Default trade settings for a new good
 */
export function createDefaultTradeSettings(): GoodTradeSettings {
  return {
    mode: 'auto',
    reserveAmount: 0,
    maxExportPerTick: 100,
    maxImportPerTick: 100,
    autoBuyThreshold: 0,
  };
}

/**
 * Complete trade settings for all goods
 */
export type AllTradeSettings = Record<GoodType, GoodTradeSettings>;

/**
 * Create default trade settings for all goods
 */
export function createDefaultAllTradeSettings(): AllTradeSettings {
  const settings: Partial<AllTradeSettings> = {};
  for (const good of ALL_GOODS) {
    settings[good] = createDefaultTradeSettings();
  }
  return settings as AllTradeSettings;
}

/**
 * Create empty stockpile (all zeros)
 */
export function createEmptyStockpile(): CityStockpile {
  const stockpile: Partial<CityStockpile> = {};
  for (const good of ALL_GOODS) {
    stockpile[good] = 0;
  }
  return stockpile as CityStockpile;
}

/**
 * Create empty production rates (all zeros)
 */
export function createEmptyProductionRates(): ProductionRates {
  const rates: Partial<ProductionRates> = {};
  for (const good of ALL_GOODS) {
    rates[good] = 0;
  }
  return rates as ProductionRates;
}

// ============================================================================
// GLOBAL MARKET
// ============================================================================

/**
 * Current market price info for a good
 */
export interface MarketPrice {
  current: number;          // Current price per unit
  previous: number;         // Price last tick (for trend)
  high24h: number;          // Highest price in last 24 game-hours
  low24h: number;           // Lowest price in last 24 game-hours
  volume24h: number;        // Trade volume in last 24 game-hours
  trend: 'rising' | 'falling' | 'stable';
  // Supply/demand pressure (-1 to 1, negative = oversupply)
  pressure: number;
}

/**
 * Global market state for all goods
 */
export type GlobalMarketPrices = Record<GoodType, MarketPrice>;

/**
 * Create initial market prices from base prices
 */
export function createInitialMarketPrices(): GlobalMarketPrices {
  const prices: Partial<GlobalMarketPrices> = {};
  for (const good of ALL_GOODS) {
    const basePrice = GOODS_INFO[good].basePrice;
    prices[good] = {
      current: basePrice,
      previous: basePrice,
      high24h: basePrice,
      low24h: basePrice,
      volume24h: 0,
      trend: 'stable',
      pressure: 0,
    };
  }
  return prices as GlobalMarketPrices;
}

// ============================================================================
// TRADE TRANSACTIONS
// ============================================================================

/**
 * A trade order (buy or sell)
 */
export interface TradeOrder {
  id: string;
  cityId: string;
  playerId: string;
  playerName: string;
  cityName: string;
  good: GoodType;
  type: 'buy' | 'sell';
  quantity: number;
  pricePerUnit: number;
  // Minimum acceptable price (for sells) or maximum (for buys)
  limitPrice?: number;
  createdAt: number;
  expiresAt?: number;
  status: 'pending' | 'partial' | 'filled' | 'cancelled' | 'expired';
  filledQuantity: number;
}

/**
 * A completed trade transaction
 */
export interface TradeTransaction {
  id: string;
  seller: {
    cityId: string;
    playerId: string;
    playerName: string;
    cityName: string;
  };
  buyer: {
    cityId: string;
    playerId: string;
    playerName: string;
    cityName: string;
  };
  good: GoodType;
  quantity: number;
  pricePerUnit: number;
  totalValue: number;
  timestamp: number;
}

// ============================================================================
// MULTIPLAYER TYPES
// ============================================================================

/**
 * Info about a connected player's city (received from server)
 */
export interface ConnectedCity {
  id: string;
  playerId: string;
  playerName: string;
  cityName: string;
  population: number;
  // What they're selling
  exports: Partial<Record<GoodType, { quantity: number; price: number }>>;
  // What they want to buy
  imports: Partial<Record<GoodType, { quantity: number; maxPrice: number }>>;
  // Last update timestamp
  lastUpdate: number;
  // Is this player currently online?
  online: boolean;
}

/**
 * Message types for WebSocket communication
 */
export type EconomyMessageType =
  | 'connect'           // Initial connection with city data
  | 'disconnect'        // Player disconnecting
  | 'city_update'       // Update city production/stockpile data
  | 'market_prices'     // Server broadcasts current market prices
  | 'place_order'       // Player places a trade order
  | 'cancel_order'      // Player cancels an order
  | 'order_filled'      // Server notifies order was filled
  | 'trade_executed'    // Server notifies trade completed
  | 'cities_list'       // Server sends list of connected cities
  | 'error';            // Error message

/**
 * Base message structure
 */
export interface EconomyMessage {
  type: EconomyMessageType;
  timestamp: number;
  payload: unknown;
}

/**
 * Connection message payload
 */
export interface ConnectPayload {
  playerId: string;
  playerName: string;
  cityId: string;
  cityName: string;
  population: number;
  stockpile: CityStockpile;
  production: ProductionRates;
  consumption: ProductionRates;
}

/**
 * City update payload (sent periodically)
 */
export interface CityUpdatePayload {
  cityId: string;
  stockpile: CityStockpile;
  production: ProductionRates;
  consumption: ProductionRates;
  tradeSettings: AllTradeSettings;
}

/**
 * Market prices broadcast payload
 */
export interface MarketPricesPayload {
  prices: GlobalMarketPrices;
  timestamp: number;
}

// ============================================================================
// LOCAL ECONOMY STATE (extends GameState)
// ============================================================================

/**
 * Local economy state stored in GameState
 */
export interface LocalEconomyState {
  // Current stockpile of goods
  stockpile: CityStockpile;
  // Production rates (calculated from buildings)
  production: ProductionRates;
  // Consumption rates (calculated from buildings + population)
  consumption: ProductionRates;
  // Net rates (production - consumption)
  netRates: ProductionRates;
  // Trade settings for each good
  tradeSettings: AllTradeSettings;
  // Local simulated market prices (for single player)
  localMarketPrices: GlobalMarketPrices;
  // Pending trade orders
  pendingOrders: TradeOrder[];
  // Recent trade history
  tradeHistory: TradeTransaction[];
  // Total trade value (lifetime)
  totalTradeValue: number;
  // Is connected to global economy?
  isConnected: boolean;
  // Player identity for multiplayer
  playerId?: string;
  playerName?: string;
}

/**
 * Create initial local economy state
 */
export function createInitialEconomyState(): LocalEconomyState {
  return {
    stockpile: createEmptyStockpile(),
    production: createEmptyProductionRates(),
    consumption: createEmptyProductionRates(),
    netRates: createEmptyProductionRates(),
    tradeSettings: createDefaultAllTradeSettings(),
    localMarketPrices: createInitialMarketPrices(),
    pendingOrders: [],
    tradeHistory: [],
    totalTradeValue: 0,
    isConnected: false,
  };
}

// ============================================================================
// ECONOMY EVENTS & NOTIFICATIONS
// ============================================================================

/**
 * Economy-related notification types
 */
export type EconomyNotificationType =
  | 'shortage'          // Running out of a good
  | 'surplus'           // Excess production
  | 'trade_completed'   // Trade was executed
  | 'price_spike'       // Significant price increase
  | 'price_crash'       // Significant price decrease
  | 'new_trader'        // New city connected to market
  | 'order_filled'      // Your order was filled
  | 'order_expired';    // Your order expired unfilled

export interface EconomyNotification {
  id: string;
  type: EconomyNotificationType;
  title: string;
  description: string;
  good?: GoodType;
  value?: number;
  timestamp: number;
  read: boolean;
}
