'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useGame } from '@/context/GameContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import {
  GoodType,
  ALL_GOODS,
  GOODS_INFO,
  GOODS_BY_CATEGORY,
  GoodCategory,
  TradeMode,
} from '@/types/economy';
import { getEconomySummary } from '@/lib/economySimulation';

// Price trend indicator
function TrendIndicator({ trend }: { trend: 'rising' | 'falling' | 'stable' }) {
  if (trend === 'rising') {
    return <span className="text-green-400 text-xs ml-1">+</span>;
  } else if (trend === 'falling') {
    return <span className="text-red-400 text-xs ml-1">-</span>;
  }
  return <span className="text-gray-400 text-xs ml-1">=</span>;
}

// Single resource row
function ResourceRow({
  good,
  stockpile,
  production,
  consumption,
  price,
  trend,
}: {
  good: GoodType;
  stockpile: number;
  production: number;
  consumption: number;
  price: number;
  trend: 'rising' | 'falling' | 'stable';
}) {
  const info = GOODS_INFO[good];
  const net = production - consumption;

  return (
    <div className="flex items-center justify-between py-1.5 border-b border-border/50 last:border-0">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="text-base">{info.icon}</span>
        <span className="text-xs text-muted-foreground truncate">{info.name}</span>
      </div>
      <div className="flex items-center gap-3 text-xs font-mono">
        <div className="w-16 text-right" title="Stockpile">
          <span className="text-foreground">{stockpile.toFixed(0)}</span>
        </div>
        <div className="w-14 text-right" title="Net flow">
          <span className={net >= 0 ? 'text-green-400' : 'text-red-400'}>
            {net >= 0 ? '+' : ''}{net.toFixed(1)}
          </span>
        </div>
        <div className="w-12 text-right" title="Price">
          <span style={{ color: info.color }}>${price.toFixed(0)}</span>
          <TrendIndicator trend={trend} />
        </div>
      </div>
    </div>
  );
}

// Category section
function CategorySection({
  category,
  economy,
}: {
  category: GoodCategory;
  economy: NonNullable<typeof import('@/types/game').GameState.prototype.economy>;
}) {
  const goods = GOODS_BY_CATEGORY[category];
  const categoryName = category === 'raw' ? 'Raw Materials' :
    category === 'processed' ? 'Processed Goods' : 'Consumer Goods';

  return (
    <div className="mb-4">
      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
        {categoryName}
      </h4>
      <Card className="p-2">
        {goods.map(good => (
          <ResourceRow
            key={good}
            good={good}
            stockpile={economy.stockpile[good]}
            production={economy.production[good]}
            consumption={economy.consumption[good]}
            price={economy.localMarketPrices[good].current}
            trend={economy.localMarketPrices[good].trend}
          />
        ))}
      </Card>
    </div>
  );
}

// Trade settings for a single good
function TradeSettingsRow({
  good,
  settings,
  price,
  onUpdate,
}: {
  good: GoodType;
  settings: { mode: TradeMode; reserveAmount: number; maxExportPerTick: number };
  price: number;
  onUpdate: (good: GoodType, updates: Partial<typeof settings>) => void;
}) {
  const info = GOODS_INFO[good];

  return (
    <div className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
      <div className="flex items-center gap-2 min-w-0 w-24">
        <span className="text-base">{info.icon}</span>
        <span className="text-xs text-muted-foreground truncate">{info.name}</span>
      </div>
      <div className="flex items-center gap-2">
        <select
          value={settings.mode}
          onChange={(e) => onUpdate(good, { mode: e.target.value as TradeMode })}
          className="text-xs bg-background border rounded px-1.5 py-1"
        >
          <option value="auto">Auto</option>
          <option value="fixed">Fixed</option>
          <option value="minimum">Min Price</option>
          <option value="disabled">Disabled</option>
        </select>
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">Reserve:</span>
          <input
            type="number"
            value={settings.reserveAmount}
            onChange={(e) => onUpdate(good, { reserveAmount: Math.max(0, parseInt(e.target.value) || 0) })}
            className="w-14 text-xs bg-background border rounded px-1.5 py-1 text-right"
          />
        </div>
      </div>
    </div>
  );
}

// Price chart component
function PriceChart({
  prices,
  selectedGood,
}: {
  prices: Record<GoodType, { current: number; high24h: number; low24h: number }>;
  selectedGood: GoodType | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const padding = 30;

    // Clear
    ctx.fillStyle = '#1a1f2e';
    ctx.fillRect(0, 0, width, height);

    // Draw bars for each good
    const goods = selectedGood ? [selectedGood] : ALL_GOODS;
    const barWidth = (width - padding * 2) / goods.length;

    // Find max price for scale
    const maxPrice = Math.max(...goods.map(g => prices[g].high24h)) * 1.1;

    goods.forEach((good, i) => {
      const info = GOODS_INFO[good];
      const price = prices[good];
      const x = padding + i * barWidth + barWidth * 0.2;
      const w = barWidth * 0.6;

      // Draw low-high range
      const lowY = height - padding - (price.low24h / maxPrice) * (height - padding * 2);
      const highY = height - padding - (price.high24h / maxPrice) * (height - padding * 2);
      ctx.strokeStyle = info.color + '60';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, lowY);
      ctx.lineTo(x + w / 2, highY);
      ctx.stroke();

      // Draw current price bar
      const currentY = height - padding - (price.current / maxPrice) * (height - padding * 2);
      const barHeight = height - padding - currentY;
      ctx.fillStyle = info.color;
      ctx.fillRect(x, currentY, w, barHeight);

      // Draw good icon/label
      ctx.fillStyle = '#888';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(info.icon, x + w / 2, height - 10);
    });

    // Draw y-axis labels
    ctx.fillStyle = '#666';
    ctx.font = '9px monospace';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const val = (maxPrice * i / 4).toFixed(0);
      const y = height - padding - (i / 4) * (height - padding * 2);
      ctx.fillText('$' + val, padding - 5, y + 3);
    }
  }, [prices, selectedGood]);

  return <canvas ref={canvasRef} width={500} height={180} className="w-full rounded-md" />;
}

export function MarketPanel() {
  const { state, setActivePanel } = useGame();
  const [activeTab, setActiveTab] = useState<'overview' | 'prices' | 'trade'>('overview');
  const [selectedGood, setSelectedGood] = useState<GoodType | null>(null);

  // Get economy or use defaults
  const economy = state.economy;

  if (!economy) {
    return (
      <Dialog open={true} onOpenChange={() => setActivePanel('none')}>
        <DialogContent className="max-w-[650px]">
          <DialogHeader>
            <DialogTitle>Global Market</DialogTitle>
          </DialogHeader>
          <div className="flex items-center justify-center h-40 text-muted-foreground">
            Economy system initializing...
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  const summary = getEconomySummary(economy);

  // Handle trade settings update
  const handleTradeSettingsUpdate = (good: GoodType, updates: Partial<{ mode: TradeMode; reserveAmount: number }>) => {
    // This would update the game state - for now just log
    console.log('Update trade settings:', good, updates);
    // TODO: Add setTradeSettings to GameContext
  };

  return (
    <Dialog open={true} onOpenChange={() => setActivePanel('none')}>
      <DialogContent className="max-w-[650px] max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Global Market
            {!economy.isConnected && (
              <span className="text-xs font-normal text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded">
                Local Mode
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {/* Summary Cards */}
        <div className="grid grid-cols-4 gap-2 mb-4">
          <Card className="p-2">
            <div className="text-muted-foreground text-[10px] mb-0.5">Production</div>
            <div className="font-mono tabular-nums font-semibold text-green-400 text-sm">
              ${summary.totalProduction.toFixed(0)}
            </div>
          </Card>
          <Card className="p-2">
            <div className="text-muted-foreground text-[10px] mb-0.5">Consumption</div>
            <div className="font-mono tabular-nums font-semibold text-red-400 text-sm">
              ${summary.totalConsumption.toFixed(0)}
            </div>
          </Card>
          <Card className="p-2">
            <div className="text-muted-foreground text-[10px] mb-0.5">Net Flow</div>
            <div className={`font-mono tabular-nums font-semibold text-sm ${summary.netFlow >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {summary.netFlow >= 0 ? '+' : ''}${summary.netFlow.toFixed(0)}
            </div>
          </Card>
          <Card className="p-2">
            <div className="text-muted-foreground text-[10px] mb-0.5">Stockpile Value</div>
            <div className="font-mono tabular-nums font-semibold text-amber-400 text-sm">
              ${summary.totalStockpileValue.toFixed(0)}
            </div>
          </Card>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="flex-1 flex flex-col min-h-0">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="overview">Resources</TabsTrigger>
            <TabsTrigger value="prices">Prices</TabsTrigger>
            <TabsTrigger value="trade">Trade</TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto mt-4">
            {activeTab === 'overview' && (
              <div className="pr-2">
                <div className="flex items-center justify-between text-[10px] text-muted-foreground uppercase tracking-wider mb-2 px-1">
                  <span>Resource</span>
                  <div className="flex gap-3 font-mono">
                    <span className="w-16 text-right">Stock</span>
                    <span className="w-14 text-right">Net/Day</span>
                    <span className="w-12 text-right">Price</span>
                  </div>
                </div>
                <CategorySection category="raw" economy={economy} />
                <CategorySection category="processed" economy={economy} />
                <CategorySection category="consumer" economy={economy} />
              </div>
            )}

            {activeTab === 'prices' && (
              <div>
                <Card className="p-3 mb-4">
                  <PriceChart prices={economy.localMarketPrices} selectedGood={selectedGood} />
                </Card>
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="sm"
                    variant={selectedGood === null ? 'default' : 'outline'}
                    onClick={() => setSelectedGood(null)}
                    className="text-xs h-7"
                  >
                    All
                  </Button>
                  {ALL_GOODS.map(good => (
                    <Button
                      key={good}
                      size="sm"
                      variant={selectedGood === good ? 'default' : 'outline'}
                      onClick={() => setSelectedGood(good)}
                      className="text-xs h-7 px-2"
                      style={{ borderColor: selectedGood === good ? GOODS_INFO[good].color : undefined }}
                    >
                      {GOODS_INFO[good].icon}
                    </Button>
                  ))}
                </div>
                {selectedGood && (
                  <Card className="p-3 mt-4">
                    <h4 className="font-semibold text-sm mb-2">{GOODS_INFO[selectedGood].name}</h4>
                    <p className="text-xs text-muted-foreground mb-3">{GOODS_INFO[selectedGood].description}</p>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-muted-foreground">Current:</span>
                        <span className="ml-1 font-mono">${economy.localMarketPrices[selectedGood].current.toFixed(1)}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">24h High:</span>
                        <span className="ml-1 font-mono text-green-400">${economy.localMarketPrices[selectedGood].high24h.toFixed(1)}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">24h Low:</span>
                        <span className="ml-1 font-mono text-red-400">${economy.localMarketPrices[selectedGood].low24h.toFixed(1)}</span>
                      </div>
                    </div>
                  </Card>
                )}
              </div>
            )}

            {activeTab === 'trade' && (
              <div className="pr-2">
                <p className="text-xs text-muted-foreground mb-4">
                  Configure automatic trading for each resource. Surplus goods above your reserve will be sold at market prices.
                </p>
                <Card className="p-2">
                  {ALL_GOODS.map(good => (
                    <TradeSettingsRow
                      key={good}
                      good={good}
                      settings={economy.tradeSettings[good]}
                      price={economy.localMarketPrices[good].current}
                      onUpdate={handleTradeSettingsUpdate}
                    />
                  ))}
                </Card>
                <div className="mt-4 p-3 bg-muted/50 rounded-lg">
                  <h4 className="text-xs font-semibold mb-2">Connect to Global Market</h4>
                  <p className="text-xs text-muted-foreground mb-3">
                    Join the multiplayer economy to trade with other cities worldwide.
                  </p>
                  <Button size="sm" className="w-full" disabled>
                    Coming Soon
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
