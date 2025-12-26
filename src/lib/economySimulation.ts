// Economy Simulation Engine
// Handles production, consumption, stockpiles, and local market pricing

import { GameState, Tile, BuildingType } from '@/types/game';
import {
  LocalEconomyState,
  CityStockpile,
  ProductionRates,
  GoodType,
  ALL_GOODS,
  GOODS_INFO,
  createEmptyStockpile,
  createEmptyProductionRates,
  createInitialEconomyState,
  createInitialMarketPrices,
  GlobalMarketPrices,
  EconomyNotification,
} from '@/types/economy';
import {
  getBuildingProduction,
  getLevelMultiplier,
  PER_CAPITA_CONSUMPTION,
} from '@/data/buildingProduction';

// ============================================================================
// PRODUCTION CALCULATION
// ============================================================================

/**
 * Calculate total production and consumption for the city
 */
export function calculateCityProduction(
  grid: Tile[][],
  gridSize: number,
  population: number
): { production: ProductionRates; consumption: ProductionRates } {
  const production = createEmptyProductionRates();
  const consumption = createEmptyProductionRates();

  // Iterate through all buildings
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const tile = grid[y][x];
      const building = tile.building;

      // Skip non-operational buildings
      if (
        building.type === 'empty' ||
        building.type === 'grass' ||
        building.type === 'water' ||
        building.type === 'road' ||
        building.type === 'rail' ||
        building.type === 'tree'
      ) {
        continue;
      }

      // Skip buildings under construction
      if (building.constructionProgress < 100) {
        continue;
      }

      // Skip abandoned buildings
      if (building.abandoned) {
        continue;
      }

      // Get production recipe for this building
      const recipe = getBuildingProduction(building.type, x, y);
      if (!recipe) continue;

      // Check utility requirements
      if (recipe.requiresPower && !building.powered) continue;
      if (recipe.requiresWater && !building.watered) continue;

      // Calculate level multiplier
      const levelMultiplier = recipe.scalesWithLevel
        ? getLevelMultiplier(building.level)
        : 1;

      // Add production
      if (recipe.produces) {
        for (const [good, amount] of Object.entries(recipe.produces)) {
          production[good as GoodType] += amount * levelMultiplier;
        }
      }

      // Add consumption
      if (recipe.consumes) {
        for (const [good, amount] of Object.entries(recipe.consumes)) {
          consumption[good as GoodType] += amount * levelMultiplier;
        }
      }
    }
  }

  // Add population-based consumption
  for (const [good, rate] of Object.entries(PER_CAPITA_CONSUMPTION)) {
    if (rate) {
      consumption[good as GoodType] += population * rate;
    }
  }

  return { production, consumption };
}

/**
 * Calculate net production rates (production - consumption)
 */
export function calculateNetRates(
  production: ProductionRates,
  consumption: ProductionRates
): ProductionRates {
  const net = createEmptyProductionRates();

  for (const good of ALL_GOODS) {
    net[good] = production[good] - consumption[good];
  }

  return net;
}

// ============================================================================
// STOCKPILE MANAGEMENT
// ============================================================================

/**
 * Update stockpile based on production and consumption
 * Returns updated stockpile and any shortage notifications
 */
export function updateStockpile(
  stockpile: CityStockpile,
  production: ProductionRates,
  consumption: ProductionRates
): { stockpile: CityStockpile; shortages: GoodType[] } {
  const newStockpile = { ...stockpile };
  const shortages: GoodType[] = [];

  for (const good of ALL_GOODS) {
    const net = production[good] - consumption[good];
    const newAmount = newStockpile[good] + net;

    if (newAmount < 0) {
      // Shortage - can't consume what we don't have
      shortages.push(good);
      newStockpile[good] = 0;
    } else {
      newStockpile[good] = newAmount;
    }
  }

  return { stockpile: newStockpile, shortages };
}

/**
 * Maximum stockpile capacity per good
 * Based on warehouses and other storage buildings
 */
export function calculateStorageCapacity(
  grid: Tile[][],
  gridSize: number
): number {
  let capacity = 1000; // Base capacity

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const building = grid[y][x].building;
      if (building.type === 'warehouse' && building.constructionProgress >= 100) {
        capacity += 500 * building.level;
      }
    }
  }

  return capacity;
}

/**
 * Clamp stockpile to storage capacity
 */
export function clampStockpile(
  stockpile: CityStockpile,
  capacity: number
): CityStockpile {
  const clamped = { ...stockpile };

  for (const good of ALL_GOODS) {
    clamped[good] = Math.min(clamped[good], capacity);
  }

  return clamped;
}

// ============================================================================
// LOCAL MARKET PRICE SIMULATION
// ============================================================================

/**
 * Simulate local market prices based on supply and demand
 * Used for single-player mode before connecting to global market
 */
export function simulateLocalMarketPrices(
  currentPrices: GlobalMarketPrices,
  stockpile: CityStockpile,
  netRates: ProductionRates,
  storageCapacity: number
): GlobalMarketPrices {
  const newPrices: GlobalMarketPrices = {} as GlobalMarketPrices;

  for (const good of ALL_GOODS) {
    const basePrice = GOODS_INFO[good].basePrice;
    const currentPrice = currentPrices[good];
    const stock = stockpile[good];
    const netRate = netRates[good];

    // Calculate supply pressure (-1 to 1)
    // Positive = oversupply (prices fall), Negative = shortage (prices rise)
    const stockRatio = stock / Math.max(storageCapacity * 0.5, 1); // 0 to 2+
    const flowPressure = netRate / Math.max(Math.abs(netRate) + 10, 10); // -1 to 1

    // Combined pressure
    const supplyPressure = (stockRatio - 1) * 0.3 + flowPressure * 0.7;
    const clampedPressure = Math.max(-1, Math.min(1, supplyPressure));

    // Price adjustment
    // Shortage drives prices up to 2x base, surplus drives down to 0.5x base
    const priceMultiplier = 1 - clampedPressure * 0.5;
    const targetPrice = basePrice * priceMultiplier;

    // Smooth price changes (10% per tick toward target)
    const smoothingFactor = 0.1;
    const newPrice = currentPrice.current + (targetPrice - currentPrice.current) * smoothingFactor;
    const clampedPrice = Math.max(basePrice * 0.25, Math.min(basePrice * 3, newPrice));

    // Determine trend
    const priceDiff = clampedPrice - currentPrice.current;
    const trend: 'rising' | 'falling' | 'stable' =
      priceDiff > 0.5 ? 'rising' :
      priceDiff < -0.5 ? 'falling' :
      'stable';

    // Update 24h high/low (decay toward current)
    const decayFactor = 0.99;
    const newHigh = Math.max(clampedPrice, currentPrice.high24h * decayFactor);
    const newLow = Math.min(clampedPrice, currentPrice.low24h / decayFactor);

    newPrices[good] = {
      current: clampedPrice,
      previous: currentPrice.current,
      high24h: newHigh,
      low24h: Math.max(basePrice * 0.25, newLow),
      volume24h: currentPrice.volume24h * 0.95, // Decay volume
      trend,
      pressure: clampedPressure,
    };
  }

  return newPrices;
}

// ============================================================================
// AUTO-TRADING (Local Simulation)
// ============================================================================

/**
 * Execute auto-trades based on trade settings
 * Simulates selling surplus to "market" and buying shortages
 * Returns money earned/spent and updated stockpile
 */
export function executeAutoTrades(
  economy: LocalEconomyState,
  storageCapacity: number
): { stockpile: CityStockpile; moneyChange: number; trades: string[] } {
  const newStockpile = { ...economy.stockpile };
  let moneyChange = 0;
  const trades: string[] = [];

  for (const good of ALL_GOODS) {
    const settings = economy.tradeSettings[good];
    const price = economy.localMarketPrices[good];
    const stock = newStockpile[good];
    const netRate = economy.netRates[good];

    if (settings.mode === 'disabled') continue;

    // Selling surplus
    if (netRate > 0 && stock > settings.reserveAmount) {
      const availableToSell = Math.min(
        stock - settings.reserveAmount,
        settings.maxExportPerTick
      );

      if (availableToSell > 0) {
        let sellPrice = price.current;

        // Check price restrictions
        if (settings.mode === 'fixed' && settings.fixedPrice) {
          if (price.current < settings.fixedPrice) continue;
          sellPrice = settings.fixedPrice;
        } else if (settings.mode === 'minimum' && settings.minSellPrice) {
          if (price.current < settings.minSellPrice) continue;
        }

        // Execute sale
        const revenue = availableToSell * sellPrice;
        newStockpile[good] -= availableToSell;
        moneyChange += revenue;
        trades.push(`Sold ${availableToSell.toFixed(1)} ${GOODS_INFO[good].name} for $${revenue.toFixed(0)}`);
      }
    }

    // Buying to cover shortages
    if (
      settings.autoBuyThreshold > 0 &&
      stock < settings.autoBuyThreshold &&
      netRate < 0
    ) {
      const wantToBuy = Math.min(
        settings.autoBuyThreshold - stock,
        settings.maxImportPerTick
      );

      if (wantToBuy > 0) {
        let buyPrice = price.current;

        // Check max buy price
        if (settings.maxBuyPrice && price.current > settings.maxBuyPrice) {
          continue;
        }

        // Execute purchase
        const cost = wantToBuy * buyPrice;
        newStockpile[good] += wantToBuy;
        moneyChange -= cost;
        trades.push(`Bought ${wantToBuy.toFixed(1)} ${GOODS_INFO[good].name} for $${cost.toFixed(0)}`);
      }
    }
  }

  return { stockpile: newStockpile, moneyChange, trades };
}

// ============================================================================
// ECONOMY NOTIFICATIONS
// ============================================================================

let notificationIdCounter = 0;

/**
 * Generate economy notifications for shortages, surpluses, price changes
 */
export function generateEconomyNotifications(
  oldEconomy: LocalEconomyState,
  newEconomy: LocalEconomyState,
  shortages: GoodType[]
): EconomyNotification[] {
  const notifications: EconomyNotification[] = [];
  const now = Date.now();

  // Shortage notifications
  for (const good of shortages) {
    notifications.push({
      id: `econ-${++notificationIdCounter}`,
      type: 'shortage',
      title: `${GOODS_INFO[good].name} Shortage!`,
      description: `Your city is running low on ${GOODS_INFO[good].name.toLowerCase()}. Production may be affected.`,
      good,
      timestamp: now,
      read: false,
    });
  }

  // Price spike/crash notifications (>20% change)
  for (const good of ALL_GOODS) {
    const oldPrice = oldEconomy.localMarketPrices[good].current;
    const newPrice = newEconomy.localMarketPrices[good].current;
    const changePercent = ((newPrice - oldPrice) / oldPrice) * 100;

    if (changePercent > 20) {
      notifications.push({
        id: `econ-${++notificationIdCounter}`,
        type: 'price_spike',
        title: `${GOODS_INFO[good].name} Price Spike!`,
        description: `${GOODS_INFO[good].name} prices have risen ${changePercent.toFixed(0)}% to $${newPrice.toFixed(0)}/unit.`,
        good,
        value: newPrice,
        timestamp: now,
        read: false,
      });
    } else if (changePercent < -20) {
      notifications.push({
        id: `econ-${++notificationIdCounter}`,
        type: 'price_crash',
        title: `${GOODS_INFO[good].name} Price Drop!`,
        description: `${GOODS_INFO[good].name} prices have fallen ${Math.abs(changePercent).toFixed(0)}% to $${newPrice.toFixed(0)}/unit.`,
        good,
        value: newPrice,
        timestamp: now,
        read: false,
      });
    }
  }

  // Surplus notifications (storage > 80% for any good)
  for (const good of ALL_GOODS) {
    const stock = newEconomy.stockpile[good];
    // Assume 1000 base capacity per good for this check
    if (stock > 800 && oldEconomy.stockpile[good] <= 800) {
      notifications.push({
        id: `econ-${++notificationIdCounter}`,
        type: 'surplus',
        title: `${GOODS_INFO[good].name} Surplus`,
        description: `You have a large surplus of ${GOODS_INFO[good].name.toLowerCase()}. Consider exporting to the market.`,
        good,
        value: stock,
        timestamp: now,
        read: false,
      });
    }
  }

  return notifications;
}

// ============================================================================
// MAIN ECONOMY TICK
// ============================================================================

/**
 * Run one tick of economy simulation
 * Called from the main game simulation loop
 */
export function simulateEconomyTick(
  state: GameState
): {
  economy: LocalEconomyState;
  moneyChange: number;
  notifications: EconomyNotification[];
} {
  // Initialize economy if not present
  const currentEconomy = state.economy || createInitialEconomyState();

  // Calculate current production/consumption
  const { production, consumption } = calculateCityProduction(
    state.grid,
    state.gridSize,
    state.stats.population
  );

  // Calculate net rates
  const netRates = calculateNetRates(production, consumption);

  // Update stockpile
  const { stockpile: newStockpile, shortages } = updateStockpile(
    currentEconomy.stockpile,
    production,
    consumption
  );

  // Calculate storage capacity
  const storageCapacity = calculateStorageCapacity(state.grid, state.gridSize);

  // Clamp stockpile to capacity
  const clampedStockpile = clampStockpile(newStockpile, storageCapacity);

  // Update economy state before trading
  const preTradeEconomy: LocalEconomyState = {
    ...currentEconomy,
    stockpile: clampedStockpile,
    production,
    consumption,
    netRates,
  };

  // Simulate local market prices
  const newPrices = simulateLocalMarketPrices(
    currentEconomy.localMarketPrices,
    clampedStockpile,
    netRates,
    storageCapacity
  );

  // Execute auto-trades
  const { stockpile: finalStockpile, moneyChange, trades } = executeAutoTrades(
    { ...preTradeEconomy, localMarketPrices: newPrices },
    storageCapacity
  );

  // Build final economy state
  const newEconomy: LocalEconomyState = {
    ...currentEconomy,
    stockpile: finalStockpile,
    production,
    consumption,
    netRates,
    localMarketPrices: newPrices,
  };

  // Generate notifications
  const notifications = generateEconomyNotifications(
    currentEconomy,
    newEconomy,
    shortages
  );

  return {
    economy: newEconomy,
    moneyChange,
    notifications,
  };
}

/**
 * Initialize economy for a new game
 */
export function initializeEconomy(): LocalEconomyState {
  return createInitialEconomyState();
}

/**
 * Get a summary of the economy for display
 */
export function getEconomySummary(economy: LocalEconomyState): {
  totalProduction: number;
  totalConsumption: number;
  netFlow: number;
  totalStockpileValue: number;
  balanceStatus: 'surplus' | 'balanced' | 'deficit';
} {
  let totalProduction = 0;
  let totalConsumption = 0;
  let totalStockpileValue = 0;

  for (const good of ALL_GOODS) {
    const price = economy.localMarketPrices[good].current;
    totalProduction += economy.production[good] * price;
    totalConsumption += economy.consumption[good] * price;
    totalStockpileValue += economy.stockpile[good] * price;
  }

  const netFlow = totalProduction - totalConsumption;
  const balanceStatus: 'surplus' | 'balanced' | 'deficit' =
    netFlow > totalProduction * 0.1 ? 'surplus' :
    netFlow < -totalConsumption * 0.1 ? 'deficit' :
    'balanced';

  return {
    totalProduction,
    totalConsumption,
    netFlow,
    totalStockpileValue,
    balanceStatus,
  };
}
