// Economy WebSocket Client
// Connects the game to the global economy server

import {
  GoodType,
  GlobalMarketPrices,
  CityStockpile,
  ProductionRates,
  AllTradeSettings,
  TradeTransaction,
  ConnectedCity,
  createInitialMarketPrices,
} from '@/types/economy';

// Message types (matching server)
interface BaseMessage {
  type: string;
  timestamp: number;
  payload: unknown;
}

interface MarketPricesMessage extends BaseMessage {
  type: 'market_prices';
  payload: {
    prices: Array<{
      good: string;
      current: number;
      previous: number;
      high24h: number;
      low24h: number;
      volume24h: number;
      trend: 'rising' | 'falling' | 'stable';
      pressure: number;
    }>;
  };
}

interface WelcomeMessage extends BaseMessage {
  type: 'welcome';
  payload: {
    prices: Array<{
      good: string;
      current: number;
      previous: number;
      high24h: number;
      low24h: number;
      volume24h: number;
      trend: 'rising' | 'falling' | 'stable';
      pressure: number;
    }>;
    cities: Array<{
      id: string;
      playerName: string;
      cityName: string;
      population: number;
    }>;
    recentTrades: TradeTransaction[];
  };
}

interface TradeExecutedMessage extends BaseMessage {
  type: 'trade_executed';
  payload: {
    tradeId: string;
    good: string;
    quantity: number;
    pricePerUnit: number;
    totalValue: number;
    role: 'buyer' | 'seller';
  };
}

interface CityJoinedMessage extends BaseMessage {
  type: 'city_joined';
  payload: {
    cityId: string;
    cityName: string;
    playerName: string;
  };
}

interface CityLeftMessage extends BaseMessage {
  type: 'city_left';
  payload: {
    cityId: string;
    cityName: string;
  };
}

type ServerMessage = MarketPricesMessage | WelcomeMessage | TradeExecutedMessage | CityJoinedMessage | CityLeftMessage | BaseMessage;

// Event handlers
export interface EconomyClientEvents {
  onConnect?: () => void;
  onDisconnect?: () => void;
  onMarketPricesUpdate?: (prices: GlobalMarketPrices) => void;
  onCitiesUpdate?: (cities: ConnectedCity[]) => void;
  onTradeExecuted?: (trade: { good: GoodType; quantity: number; pricePerUnit: number; totalValue: number; role: 'buyer' | 'seller' }) => void;
  onError?: (error: string) => void;
}

// Client state
let ws: WebSocket | null = null;
let isConnected = false;
let reconnectTimeout: NodeJS.Timeout | null = null;
let eventHandlers: EconomyClientEvents = {};

// Player/city info (set on connect)
let playerId: string = '';
let playerName: string = '';
let cityId: string = '';
let cityName: string = '';

// Server URL (can be overridden)
let serverUrl = process.env.NEXT_PUBLIC_ECONOMY_SERVER_URL || 'ws://localhost:8080';

/**
 * Set the economy server URL
 */
export function setServerUrl(url: string): void {
  serverUrl = url;
}

/**
 * Set event handlers
 */
export function setEventHandlers(handlers: EconomyClientEvents): void {
  eventHandlers = { ...eventHandlers, ...handlers };
}

/**
 * Connect to the economy server
 */
export function connect(
  pId: string,
  pName: string,
  cId: string,
  cName: string,
  population: number,
  stockpile: CityStockpile,
  production: ProductionRates,
  consumption: ProductionRates
): void {
  if (ws?.readyState === WebSocket.OPEN) {
    console.log('Already connected to economy server');
    return;
  }

  playerId = pId;
  playerName = pName;
  cityId = cId;
  cityName = cName;

  try {
    ws = new WebSocket(serverUrl);

    ws.onopen = () => {
      isConnected = true;
      console.log('Connected to economy server');

      // Send connect message
      send({
        type: 'connect',
        timestamp: Date.now(),
        payload: {
          playerId,
          playerName,
          cityId,
          cityName,
          population,
          stockpile,
          production,
          consumption,
        },
      });

      eventHandlers.onConnect?.();
    };

    ws.onmessage = (event) => {
      try {
        const message: ServerMessage = JSON.parse(event.data);
        handleMessage(message);
      } catch (error) {
        console.error('Error parsing server message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      eventHandlers.onError?.('Connection error');
    };

    ws.onclose = () => {
      isConnected = false;
      ws = null;
      console.log('Disconnected from economy server');
      eventHandlers.onDisconnect?.();

      // Attempt to reconnect after delay
      scheduleReconnect(population, stockpile, production, consumption);
    };
  } catch (error) {
    console.error('Failed to connect to economy server:', error);
    eventHandlers.onError?.('Failed to connect');
    scheduleReconnect(population, stockpile, production, consumption);
  }
}

/**
 * Disconnect from the economy server
 */
export function disconnect(): void {
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  if (ws) {
    ws.close();
    ws = null;
  }

  isConnected = false;
}

/**
 * Check if connected
 */
export function isConnectedToServer(): boolean {
  return isConnected && ws?.readyState === WebSocket.OPEN;
}

/**
 * Send city update to server
 */
export function sendCityUpdate(
  stockpile: CityStockpile,
  production: ProductionRates,
  consumption: ProductionRates,
  tradeSettings: AllTradeSettings
): void {
  if (!isConnectedToServer()) return;

  send({
    type: 'city_update',
    timestamp: Date.now(),
    payload: {
      cityId,
      stockpile,
      production,
      consumption,
      tradeSettings,
    },
  });
}

/**
 * Place a trade order
 */
export function placeOrder(
  good: GoodType,
  orderType: 'buy' | 'sell',
  quantity: number,
  pricePerUnit: number,
  limitPrice?: number
): void {
  if (!isConnectedToServer()) return;

  send({
    type: 'place_order',
    timestamp: Date.now(),
    payload: {
      good,
      orderType,
      quantity,
      pricePerUnit,
      limitPrice,
    },
  });
}

/**
 * Cancel a trade order
 */
export function cancelOrder(orderId: string): void {
  if (!isConnectedToServer()) return;

  send({
    type: 'cancel_order',
    timestamp: Date.now(),
    payload: { orderId },
  });
}

// Internal helpers

function send(message: object): void {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function handleMessage(message: ServerMessage): void {
  switch (message.type) {
    case 'welcome': {
      const welcome = message as WelcomeMessage;
      const prices = convertPricesToMap(welcome.payload.prices);
      eventHandlers.onMarketPricesUpdate?.(prices);

      const cities = welcome.payload.cities.map(c => ({
        id: c.id,
        playerId: '',
        playerName: c.playerName,
        cityName: c.cityName,
        population: c.population,
        exports: {},
        imports: {},
        lastUpdate: Date.now(),
        online: true,
      }));
      eventHandlers.onCitiesUpdate?.(cities);
      break;
    }

    case 'market_prices': {
      const pricesMsg = message as MarketPricesMessage;
      const prices = convertPricesToMap(pricesMsg.payload.prices);
      eventHandlers.onMarketPricesUpdate?.(prices);
      break;
    }

    case 'trade_executed': {
      const tradeMsg = message as TradeExecutedMessage;
      eventHandlers.onTradeExecuted?.({
        good: tradeMsg.payload.good as GoodType,
        quantity: tradeMsg.payload.quantity,
        pricePerUnit: tradeMsg.payload.pricePerUnit,
        totalValue: tradeMsg.payload.totalValue,
        role: tradeMsg.payload.role,
      });
      break;
    }

    case 'city_joined': {
      console.log(`City joined: ${(message as CityJoinedMessage).payload.cityName}`);
      // Could update cities list here
      break;
    }

    case 'city_left': {
      console.log(`City left: ${(message as CityLeftMessage).payload.cityName}`);
      // Could update cities list here
      break;
    }

    case 'error': {
      const errorPayload = message.payload as { message: string };
      eventHandlers.onError?.(errorPayload.message);
      break;
    }
  }
}

function convertPricesToMap(pricesArray: MarketPricesMessage['payload']['prices']): GlobalMarketPrices {
  const prices = createInitialMarketPrices();

  for (const price of pricesArray) {
    const good = price.good as GoodType;
    prices[good] = {
      current: price.current,
      previous: price.previous,
      high24h: price.high24h,
      low24h: price.low24h,
      volume24h: price.volume24h,
      trend: price.trend,
      pressure: price.pressure,
    };
  }

  return prices;
}

function scheduleReconnect(
  population: number,
  stockpile: CityStockpile,
  production: ProductionRates,
  consumption: ProductionRates
): void {
  // Don't reconnect if we intentionally disconnected
  if (reconnectTimeout) return;

  reconnectTimeout = setTimeout(() => {
    reconnectTimeout = null;
    console.log('Attempting to reconnect to economy server...');
    connect(playerId, playerName, cityId, cityName, population, stockpile, production, consumption);
  }, 5000); // Reconnect after 5 seconds
}
