// IsoCity Global Economy Server
// WebSocket server for real-time multiplayer trading

import { WebSocketServer, WebSocket } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import {
  initializeDatabase,
  closeDatabase,
  getPlayer,
  createPlayer,
  updatePlayerLastSeen,
  getCity,
  createCity,
  updateCity,
  createOrder,
  getPendingOrders,
  updateOrderStatus,
  recordTrade,
  getRecentTrades,
  getActiveCityCount,
  DbTradeOrder,
} from './db/database.js';
import {
  calculateMarketPrices,
  getCurrentPrices,
  addCitySupplyDemand,
  resetCitySupplyDemand,
  recordHourlySnapshot,
  executeMarketTrade,
  MarketPriceData,
} from './priceEngine.js';
import { ALL_GOODS } from './db/schema.js';

// Message types
interface BaseMessage {
  type: string;
  timestamp: number;
}

interface ConnectMessage extends BaseMessage {
  type: 'connect';
  payload: {
    playerId: string;
    playerName: string;
    cityId: string;
    cityName: string;
    population: number;
    stockpile: Record<string, number>;
    production: Record<string, number>;
    consumption: Record<string, number>;
  };
}

interface CityUpdateMessage extends BaseMessage {
  type: 'city_update';
  payload: {
    cityId: string;
    stockpile: Record<string, number>;
    production: Record<string, number>;
    consumption: Record<string, number>;
    tradeSettings: Record<string, unknown>;
  };
}

interface PlaceOrderMessage extends BaseMessage {
  type: 'place_order';
  payload: {
    good: string;
    orderType: 'buy' | 'sell';
    quantity: number;
    pricePerUnit: number;
    limitPrice?: number;
  };
}

interface CancelOrderMessage extends BaseMessage {
  type: 'cancel_order';
  payload: {
    orderId: string;
  };
}

type ClientMessage = ConnectMessage | CityUpdateMessage | PlaceOrderMessage | CancelOrderMessage;

interface ServerMessage {
  type: string;
  timestamp: number;
  payload: unknown;
}

// Connected client tracking
interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  playerName: string;
  cityId: string;
  cityName: string;
  production: Record<string, number>;
  consumption: Record<string, number>;
  lastUpdate: number;
}

const clients: Map<string, ConnectedClient> = new Map();

// Server configuration
const PORT = parseInt(process.env.PORT || '8080', 10);
const PRICE_UPDATE_INTERVAL = 10000; // 10 seconds
const PRICE_BROADCAST_INTERVAL = 5000; // 5 seconds
const HOURLY_SNAPSHOT_INTERVAL = 3600000; // 1 hour
const ORDER_MATCH_INTERVAL = 2000; // 2 seconds

// Initialize database
console.log('Initializing database...');
initializeDatabase();

// Create WebSocket server
const wss = new WebSocketServer({ port: PORT });
console.log(`Economy server running on port ${PORT}`);

// Broadcast to all connected clients
function broadcast(message: ServerMessage, excludeClient?: string): void {
  const data = JSON.stringify(message);
  for (const [cityId, client] of clients) {
    if (excludeClient && cityId === excludeClient) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

// Send message to specific client
function sendTo(cityId: string, message: ServerMessage): void {
  const client = clients.get(cityId);
  if (client && client.ws.readyState === WebSocket.OPEN) {
    client.ws.send(JSON.stringify(message));
  }
}

// Get list of connected cities for broadcast
function getConnectedCitiesList(): { id: string; playerName: string; cityName: string; population: number }[] {
  const list: { id: string; playerName: string; cityName: string; population: number }[] = [];
  for (const [cityId, client] of clients) {
    const city = getCity(cityId);
    list.push({
      id: cityId,
      playerName: client.playerName,
      cityName: client.cityName,
      population: city?.population || 0,
    });
  }
  return list;
}

// Handle client connection
wss.on('connection', (ws: WebSocket) => {
  let clientCityId: string | null = null;

  console.log('New client connected');

  ws.on('message', (data: Buffer) => {
    try {
      const message: ClientMessage = JSON.parse(data.toString());

      switch (message.type) {
        case 'connect':
          handleConnect(ws, message);
          clientCityId = message.payload.cityId;
          break;
        case 'city_update':
          handleCityUpdate(message);
          break;
        case 'place_order':
          if (clientCityId) {
            handlePlaceOrder(clientCityId, message);
          }
          break;
        case 'cancel_order':
          if (clientCityId) {
            handleCancelOrder(clientCityId, message);
          }
          break;
        default:
          console.warn('Unknown message type:', (message as BaseMessage).type);
      }
    } catch (error) {
      console.error('Error processing message:', error);
      ws.send(JSON.stringify({
        type: 'error',
        timestamp: Date.now(),
        payload: { message: 'Invalid message format' },
      }));
    }
  });

  ws.on('close', () => {
    if (clientCityId) {
      handleDisconnect(clientCityId);
    }
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    if (clientCityId) {
      handleDisconnect(clientCityId);
    }
  });
});

// Handle connect message
function handleConnect(ws: WebSocket, message: ConnectMessage): void {
  const { playerId, playerName, cityId, cityName, population, stockpile, production, consumption } = message.payload;

  // Ensure player exists
  if (!getPlayer(playerId)) {
    createPlayer(playerId, playerName);
  } else {
    updatePlayerLastSeen(playerId);
  }

  // Ensure city exists
  if (!getCity(cityId)) {
    createCity({
      id: cityId,
      player_id: playerId,
      name: cityName,
      population,
      stockpile: JSON.stringify(stockpile),
      production: JSON.stringify(production),
      consumption: JSON.stringify(consumption),
      trade_settings: '{}',
    });
  } else {
    updateCity(cityId, {
      name: cityName,
      population,
      stockpile: JSON.stringify(stockpile),
      production: JSON.stringify(production),
      consumption: JSON.stringify(consumption),
    });
  }

  // Track connected client
  clients.set(cityId, {
    ws,
    playerId,
    playerName,
    cityId,
    cityName,
    production,
    consumption,
    lastUpdate: Date.now(),
  });

  // Add to global supply/demand
  addCitySupplyDemand(production, consumption);

  console.log(`City connected: ${cityName} (${cityId})`);

  // Send welcome with current market prices and connected cities
  sendTo(cityId, {
    type: 'welcome',
    timestamp: Date.now(),
    payload: {
      prices: getCurrentPrices(),
      cities: getConnectedCitiesList(),
      recentTrades: getRecentTrades(20),
    },
  });

  // Broadcast new city to others
  broadcast({
    type: 'city_joined',
    timestamp: Date.now(),
    payload: { cityId, cityName, playerName },
  }, cityId);
}

// Handle city update
function handleCityUpdate(message: CityUpdateMessage): void {
  const { cityId, stockpile, production, consumption, tradeSettings } = message.payload;

  const client = clients.get(cityId);
  if (!client) return;

  // Update supply/demand tracking
  resetCitySupplyDemand(client.production, client.consumption);
  addCitySupplyDemand(production, consumption);

  // Update client tracking
  client.production = production;
  client.consumption = consumption;
  client.lastUpdate = Date.now();

  // Update database
  updateCity(cityId, {
    stockpile: JSON.stringify(stockpile),
    production: JSON.stringify(production),
    consumption: JSON.stringify(consumption),
    trade_settings: JSON.stringify(tradeSettings),
  });

  updatePlayerLastSeen(client.playerId);
}

// Handle place order
function handlePlaceOrder(cityId: string, message: PlaceOrderMessage): void {
  const { good, orderType, quantity, pricePerUnit, limitPrice } = message.payload;
  const client = clients.get(cityId);
  if (!client) return;

  // Validate good
  if (!ALL_GOODS.includes(good)) {
    sendTo(cityId, {
      type: 'error',
      timestamp: Date.now(),
      payload: { message: `Unknown good: ${good}` },
    });
    return;
  }

  const orderId = uuidv4();

  createOrder({
    id: orderId,
    city_id: cityId,
    player_id: client.playerId,
    good,
    order_type: orderType,
    quantity,
    price_per_unit: pricePerUnit,
    limit_price: limitPrice || null,
    expires_at: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
  });

  sendTo(cityId, {
    type: 'order_placed',
    timestamp: Date.now(),
    payload: { orderId, good, orderType, quantity, pricePerUnit },
  });

  console.log(`Order placed: ${orderType} ${quantity} ${good} @ $${pricePerUnit} from ${client.cityName}`);
}

// Handle cancel order
function handleCancelOrder(cityId: string, message: CancelOrderMessage): void {
  const { orderId } = message.payload;

  updateOrderStatus(orderId, 'cancelled');

  sendTo(cityId, {
    type: 'order_cancelled',
    timestamp: Date.now(),
    payload: { orderId },
  });
}

// Handle client disconnect
function handleDisconnect(cityId: string): void {
  const client = clients.get(cityId);
  if (!client) return;

  // Remove from supply/demand tracking
  resetCitySupplyDemand(client.production, client.consumption);

  console.log(`City disconnected: ${client.cityName}`);

  clients.delete(cityId);

  // Notify others
  broadcast({
    type: 'city_left',
    timestamp: Date.now(),
    payload: { cityId, cityName: client.cityName },
  });
}

// Match orders (run periodically)
function matchOrders(): void {
  for (const good of ALL_GOODS) {
    const orders = getPendingOrders(good);
    const buyOrders = orders
      .filter(o => o.order_type === 'buy' && o.status !== 'filled')
      .sort((a, b) => b.price_per_unit - a.price_per_unit); // Highest first
    const sellOrders = orders
      .filter(o => o.order_type === 'sell' && o.status !== 'filled')
      .sort((a, b) => a.price_per_unit - b.price_per_unit); // Lowest first

    // Try to match orders
    for (const buyOrder of buyOrders) {
      for (const sellOrder of sellOrders) {
        // Check if prices overlap
        if (buyOrder.price_per_unit >= sellOrder.price_per_unit) {
          // Can match!
          const matchQuantity = Math.min(
            buyOrder.quantity - buyOrder.filled_quantity,
            sellOrder.quantity - sellOrder.filled_quantity
          );

          if (matchQuantity <= 0) continue;

          // Trade at midpoint price
          const tradePrice = (buyOrder.price_per_unit + sellOrder.price_per_unit) / 2;
          const tradeValue = matchQuantity * tradePrice;

          // Record trade
          const tradeId = uuidv4();
          const buyClient = clients.get(buyOrder.city_id);
          const sellClient = clients.get(sellOrder.city_id);

          recordTrade({
            id: tradeId,
            seller_city_id: sellOrder.city_id,
            seller_player_id: sellOrder.player_id,
            buyer_city_id: buyOrder.city_id,
            buyer_player_id: buyOrder.player_id,
            good,
            quantity: matchQuantity,
            price_per_unit: tradePrice,
            total_value: tradeValue,
          });

          // Update market price
          executeMarketTrade(good, matchQuantity, tradePrice);

          // Update order status
          const newBuyFilled = buyOrder.filled_quantity + matchQuantity;
          const newSellFilled = sellOrder.filled_quantity + matchQuantity;

          updateOrderStatus(
            buyOrder.id,
            newBuyFilled >= buyOrder.quantity ? 'filled' : 'partial',
            newBuyFilled
          );
          updateOrderStatus(
            sellOrder.id,
            newSellFilled >= sellOrder.quantity ? 'filled' : 'partial',
            newSellFilled
          );

          // Notify both parties
          const tradeNotification = {
            type: 'trade_executed',
            timestamp: Date.now(),
            payload: {
              tradeId,
              good,
              quantity: matchQuantity,
              pricePerUnit: tradePrice,
              totalValue: tradeValue,
            },
          };

          if (buyClient) {
            sendTo(buyOrder.city_id, {
              ...tradeNotification,
              payload: { ...tradeNotification.payload, role: 'buyer' },
            });
          }
          if (sellClient) {
            sendTo(sellOrder.city_id, {
              ...tradeNotification,
              payload: { ...tradeNotification.payload, role: 'seller' },
            });
          }

          console.log(`Trade executed: ${matchQuantity} ${good} @ $${tradePrice.toFixed(2)}`);

          // Update order objects for next iteration
          buyOrder.filled_quantity = newBuyFilled;
          sellOrder.filled_quantity = newSellFilled;
        }
      }
    }
  }
}

// Broadcast market prices
function broadcastPrices(): void {
  const prices = getCurrentPrices();
  broadcast({
    type: 'market_prices',
    timestamp: Date.now(),
    payload: { prices },
  });
}

// Start periodic tasks
setInterval(calculateMarketPrices, PRICE_UPDATE_INTERVAL);
setInterval(broadcastPrices, PRICE_BROADCAST_INTERVAL);
setInterval(matchOrders, ORDER_MATCH_INTERVAL);
setInterval(recordHourlySnapshot, HOURLY_SNAPSHOT_INTERVAL);

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down...');
  wss.close();
  closeDatabase();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Shutting down...');
  wss.close();
  closeDatabase();
  process.exit(0);
});

console.log('Economy server ready');
console.log(`Price updates: every ${PRICE_UPDATE_INTERVAL / 1000}s`);
console.log(`Order matching: every ${ORDER_MATCH_INTERVAL / 1000}s`);
console.log(`Hourly snapshots: every ${HOURLY_SNAPSHOT_INTERVAL / 1000 / 60} minutes`);
