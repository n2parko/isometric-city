// Building Production and Consumption Data
// Defines what each building type produces and consumes per tick

import { BuildingType } from '@/types/game';
import { ProductionRecipe, GoodType } from '@/types/economy';

/**
 * Production recipes for all building types
 *
 * Design Philosophy:
 * - Raw materials come from industrial (farms, mines)
 * - Processed goods come from larger factories
 * - Commercial zones convert manufactured goods to retail
 * - Population consumes food, retail, and services
 * - Buildings consume utilities and produce pollution
 *
 * Production values are per tick when building is operational.
 * Buildings must have power and water (unless exempt) to produce.
 * Production scales with building level.
 */
export const BUILDING_PRODUCTION: Partial<Record<BuildingType, ProductionRecipe>> = {
  // ============================================================================
  // RESIDENTIAL BUILDINGS
  // Consume: food, retail, services
  // Produce: labor (handled separately via population)
  // ============================================================================

  house_small: {
    consumes: {
      food: 0.5,
      retail: 0.2,
    },
    requiresPower: false, // Starter building
    requiresWater: false,
    scalesWithLevel: true,
  },

  house_medium: {
    consumes: {
      food: 1.2,
      retail: 0.5,
      services: 0.2,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  mansion: {
    consumes: {
      food: 1.5,
      retail: 1.0,
      services: 0.8,
      electronics: 0.2,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  apartment_low: {
    consumes: {
      food: 8,
      retail: 4,
      services: 2,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  apartment_high: {
    consumes: {
      food: 18,
      retail: 10,
      services: 6,
      electronics: 1,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  // ============================================================================
  // COMMERCIAL BUILDINGS
  // Consume: manufactured goods, electronics
  // Produce: retail, services
  // ============================================================================

  shop_small: {
    consumes: {
      manufactured: 0.5,
    },
    produces: {
      retail: 1,
      services: 0.3,
    },
    requiresPower: false, // Starter building
    requiresWater: false,
    scalesWithLevel: true,
  },

  shop_medium: {
    consumes: {
      manufactured: 1.5,
      electronics: 0.2,
    },
    produces: {
      retail: 3,
      services: 1,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  office_low: {
    consumes: {
      electronics: 0.5,
      fuel: 0.2,
    },
    produces: {
      services: 5,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  office_high: {
    consumes: {
      electronics: 1.5,
      fuel: 0.5,
    },
    produces: {
      services: 12,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  mall: {
    consumes: {
      manufactured: 5,
      electronics: 2,
      fuel: 1,
    },
    produces: {
      retail: 15,
      services: 8,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  // ============================================================================
  // INDUSTRIAL BUILDINGS
  // Small factories: produce raw materials
  // Medium/Large factories: process raw materials into goods
  // ============================================================================

  // factory_small can be a farm (~50% of the time) or small factory
  // We'll handle the farm variant specially in the simulation
  factory_small: {
    // Base production for small factory variant
    // Farm variant produces food instead (handled in simulation)
    consumes: {},
    produces: {
      // Small factories extract raw materials
      coal: 0.8,
      iron: 0.6,
      timber: 0.5,
    },
    requiresPower: false, // Starter building
    requiresWater: false,
    scalesWithLevel: true,
  },

  factory_medium: {
    consumes: {
      iron: 2,
      coal: 1.5,
      timber: 1,
    },
    produces: {
      steel: 2,
      manufactured: 3,
      construction: 1.5,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  factory_large: {
    consumes: {
      iron: 4,
      coal: 3,
      oil: 2,
      steel: 1,
    },
    produces: {
      electronics: 3,
      manufactured: 6,
      construction: 3,
      fuel: 2,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: true,
  },

  warehouse: {
    // Warehouses don't produce, they just store
    // But they help with logistics (trade efficiency bonus)
    consumes: {},
    produces: {},
    requiresPower: true,
    requiresWater: false,
    scalesWithLevel: false,
  },

  // ============================================================================
  // UTILITY BUILDINGS
  // Power plants consume fuel, water towers provide water
  // ============================================================================

  power_plant: {
    consumes: {
      coal: 3,
      oil: 1,
    },
    produces: {
      // Power isn't a tradeable good - handled separately
    },
    requiresPower: false, // Provides power
    requiresWater: true,
    scalesWithLevel: false,
  },

  water_tower: {
    consumes: {},
    produces: {},
    requiresPower: true,
    requiresWater: false, // Provides water
    scalesWithLevel: false,
  },

  // ============================================================================
  // SERVICE BUILDINGS
  // Consume goods to provide services
  // ============================================================================

  police_station: {
    consumes: {
      fuel: 0.3,
    },
    produces: {},
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  fire_station: {
    consumes: {
      fuel: 0.4,
    },
    produces: {},
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  hospital: {
    consumes: {
      electronics: 0.5,
      services: 0.3,
    },
    produces: {},
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  school: {
    consumes: {
      services: 0.2,
    },
    produces: {},
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  university: {
    consumes: {
      electronics: 0.8,
      services: 0.5,
    },
    produces: {},
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  // ============================================================================
  // SPECIAL BUILDINGS
  // Unique production/consumption patterns
  // ============================================================================

  airport: {
    consumes: {
      fuel: 5,
      services: 2,
    },
    produces: {
      // Airports provide trade bonuses (handled separately)
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  space_program: {
    consumes: {
      electronics: 3,
      steel: 2,
      fuel: 4,
    },
    produces: {
      // Tech research bonuses (handled separately)
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  stadium: {
    consumes: {
      food: 2,
      services: 1,
    },
    produces: {
      // Entertainment/happiness bonuses
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  museum: {
    consumes: {
      services: 0.5,
    },
    produces: {},
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  amusement_park: {
    consumes: {
      fuel: 1.5,
      food: 1,
      services: 0.5,
    },
    produces: {},
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  city_hall: {
    consumes: {
      services: 0.5,
    },
    produces: {},
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  // ============================================================================
  // MARINA / PORTS
  // Important for trade - increase trade capacity
  // ============================================================================

  marina_docks_small: {
    consumes: {
      fuel: 0.5,
    },
    produces: {},
    requiresPower: true,
    requiresWater: false,
    scalesWithLevel: false,
  },

  pier_large: {
    consumes: {
      fuel: 0.3,
    },
    produces: {},
    requiresPower: true,
    requiresWater: false,
    scalesWithLevel: false,
  },

  // ============================================================================
  // AGRICULTURAL / FARMING BUILDINGS
  // These produce food
  // ============================================================================

  greenhouse_garden: {
    consumes: {},
    produces: {
      food: 2,
    },
    requiresPower: true,
    requiresWater: true,
    scalesWithLevel: false,
  },

  animal_pens_farm: {
    consumes: {
      food: 0.5, // Feed for animals
    },
    produces: {
      food: 1.5, // Net food production
    },
    requiresPower: false,
    requiresWater: true,
    scalesWithLevel: false,
  },

  community_garden: {
    consumes: {},
    produces: {
      food: 0.5,
    },
    requiresPower: false,
    requiresWater: true,
    scalesWithLevel: false,
  },
};

/**
 * Special production for farm variant of factory_small
 * Used when the building renders as a farm based on position
 */
export const FARM_PRODUCTION: ProductionRecipe = {
  consumes: {},
  produces: {
    food: 3,
    timber: 0.3, // Small amount of timber from orchards
  },
  requiresPower: false,
  requiresWater: false, // Farms work without municipal water
  scalesWithLevel: true,
};

/**
 * Get production recipe for a building
 * Handles special cases like farm variants
 */
export function getBuildingProduction(
  buildingType: BuildingType,
  x: number,
  y: number
): ProductionRecipe | null {
  // Check if this is a farm variant of factory_small
  if (buildingType === 'factory_small') {
    // Same deterministic logic as rendering to check if it's a farm
    const seed = (x * 31 + y * 17) % 100;
    if (seed < 50) {
      // It's a farm
      return FARM_PRODUCTION;
    }
  }

  return BUILDING_PRODUCTION[buildingType] || null;
}

/**
 * Trade capacity bonus from buildings
 * Airports, marinas, and rail stations increase trade efficiency
 */
export const TRADE_CAPACITY_BONUS: Partial<Record<BuildingType, number>> = {
  airport: 50,           // Major trade hub
  marina_docks_small: 20,
  pier_large: 15,
  rail_station: 10,
  warehouse: 25,         // Storage increases capacity
};

/**
 * Calculate total trade capacity bonus for a city
 */
export function calculateTradeCapacity(buildings: Map<BuildingType, number>): number {
  let bonus = 100; // Base capacity

  for (const [buildingType, count] of buildings) {
    const capacityBonus = TRADE_CAPACITY_BONUS[buildingType];
    if (capacityBonus) {
      bonus += capacityBonus * count;
    }
  }

  return bonus;
}

/**
 * Population consumption rates per capita
 * Applied based on city population
 */
export const PER_CAPITA_CONSUMPTION: Partial<Record<GoodType, number>> = {
  food: 0.1,      // Each person needs 0.1 food per tick
  retail: 0.05,   // Shopping/consumer goods
  services: 0.02, // Healthcare, entertainment, etc.
};

/**
 * Calculate population-based consumption
 */
export function calculatePopulationConsumption(population: number): Partial<Record<GoodType, number>> {
  const consumption: Partial<Record<GoodType, number>> = {};

  for (const [good, rate] of Object.entries(PER_CAPITA_CONSUMPTION)) {
    consumption[good as GoodType] = population * rate;
  }

  return consumption;
}

/**
 * Level multiplier for production
 * Higher level buildings are more efficient
 */
export function getLevelMultiplier(level: number): number {
  // Level 1 = 1.0x, Level 2 = 1.2x, Level 3 = 1.4x, Level 4 = 1.6x, Level 5 = 1.8x
  return 1 + (level - 1) * 0.2;
}
