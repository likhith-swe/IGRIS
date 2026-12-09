export type StrategyDef = {
  id: string;
  name: string;
  description: string;
  category: "MOMENTUM" | "MEAN_REVERSION" | "VWAP" | "ORB" | "OPTIONS" | "CUSTOM";
  instrument: string;
  timeframe: string;
  direction: "BOTH" | "LONG" | "SHORT";
  targetPts: number;
  stopLossPts: number;
  status: string;
  entryLogic?: string;
  exitLogic?: string;
  builtin?: boolean;
  href?: string;
};

export const CATEGORIES = ["MOMENTUM", "MEAN_REVERSION", "VWAP", "ORB", "OPTIONS", "CUSTOM"] as const;
export const INSTRUMENTS = ["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY", "MIDCAP", "STOCKS"] as const;
export const TIMEFRAMES = ["1m", "3m", "5m", "15m", "30m", "1h", "1d"] as const;
export const DIRECTIONS = ["BOTH", "LONG", "SHORT"] as const;

export const TEMPLATES: StrategyDef[] = [
  {
    id: "tpl-igris-double-candle",
    name: "IGRIS Double-Candle",
    description: "Two same-colour signal candles; fade the second with a stop-entry at the first candle's extreme.",
    category: "OPTIONS",
    instrument: "NIFTY",
    timeframe: "5m",
    direction: "BOTH",
    targetPts: 30,
    stopLossPts: 15,
    status: "TEMPLATE",
    entryLogic: "C1 and C2 same colour. Bearish double-green: buy PE when price trades below C1 low. Bullish double-red: buy CE when price trades above C1 high.",
    exitLogic: "Target or stop in premium points; flat by 15:15 IST.",
    builtin: true,
  },
  {
    id: "tpl-momentum-catcher",
    name: "Momentum Catcher",
    description: "EMA 9/21 crossover with volatility filter on index futures.",
    category: "MOMENTUM",
    instrument: "NIFTY",
    timeframe: "15m",
    direction: "BOTH",
    targetPts: 60,
    stopLossPts: 30,
    status: "TEMPLATE",
    entryLogic: "EMA(9) crosses EMA(21) with ATR(14) above its 20-bar mean.",
    exitLogic: "Opposite cross, target, or stop.",
    builtin: true,
  },
  {
    id: "tpl-vwap-reversion",
    name: "VWAP Reversion",
    description: "Fade stretched closes back to session VWAP.",
    category: "VWAP",
    instrument: "BANKNIFTY",
    timeframe: "5m",
    direction: "BOTH",
    targetPts: 80,
    stopLossPts: 45,
    status: "TEMPLATE",
    entryLogic: "Close deviates > 1.5σ from session VWAP.",
    exitLogic: "Touch of VWAP or stop.",
    builtin: true,
  },
  {
    id: "tpl-orb-15",
    name: "Opening Range Breakout 15",
    description: "First 15-minute range break, one trade per side per day.",
    category: "ORB",
    instrument: "NIFTY",
    timeframe: "5m",
    direction: "BOTH",
    targetPts: 55,
    stopLossPts: 28,
    status: "TEMPLATE",
    entryLogic: "Break of 09:15–09:30 high/low.",
    exitLogic: "Range-width target, opposite extreme stop.",
    builtin: true,
  },
  {
    id: "tpl-banknifty-momentum",
    name: "BankNifty Momentum",
    description: "Trend continuation on BANKNIFTY with trailing exits.",
    category: "MOMENTUM",
    instrument: "BANKNIFTY",
    timeframe: "15m",
    direction: "LONG",
    targetPts: 140,
    stopLossPts: 70,
    status: "TEMPLATE",
    builtin: true,
  },
  {
    id: "tpl-mean-reversion-z",
    name: "Z-Score Mean Reversion",
    description: "Bollinger-style z-score fade on SENSEX, 20-bar lookback.",
    category: "MEAN_REVERSION",
    instrument: "SENSEX",
    timeframe: "15m",
    direction: "BOTH",
    targetPts: 120,
    stopLossPts: 80,
    status: "TEMPLATE",
    builtin: true,
  },
  {
    id: "tpl-midcap-directional",
    name: "Midcap Directional",
    description: "Daily-bar directional swing on the MIDCAP index.",
    category: "MOMENTUM",
    instrument: "MIDCAP",
    timeframe: "1d",
    direction: "LONG",
    targetPts: 220,
    stopLossPts: 110,
    status: "TEMPLATE",
    builtin: true,
  },
  {
    id: "tpl-nifty-scalper",
    name: "Nifty High-Frequency Scalper",
    description: "Naked or delta-hedged scalping console with margin / SPAN comparison.",
    category: "OPTIONS",
    instrument: "NIFTY",
    timeframe: "1m",
    direction: "BOTH",
    targetPts: 8,
    stopLossPts: 5,
    status: "SIMULATED",
    builtin: true,
    href: "/dashboard/strategies/nifty-scalper",
  },
  {
    id: "tpl-nifty-martingale",
    name: "Nifty Martingale AI (25 Indicators)",
    description: "×2 lot-progression executor gated by a 25-indicator consensus engine.",
    category: "CUSTOM",
    instrument: "NIFTY",
    timeframe: "5m",
    direction: "BOTH",
    targetPts: 20,
    stopLossPts: 20,
    status: "SIMULATED",
    builtin: true,
    href: "/dashboard/strategies/nifty-martingale",
  },
  {
    id: "tpl-quantman-nifty-momentum",
    name: "Nifty Momentum Strategy",
    description: "Scraped Quantman #1260 (Run 12037013). Momentum-driven NIFTY 5m Call buyer (30 live scraped trades).",
    category: "MOMENTUM",
    instrument: "NIFTY",
    timeframe: "5m",
    direction: "LONG",
    targetPts: 45,
    stopLossPts: 30,
    status: "TEMPLATE",
    entryLogic: "MOMENTUM_SURGE & ACTIVE_SESSION(09:20-14:15) -> BUY_CE",
    exitLogic: "TRAILING_SL 15 | TIME_1525",
    builtin: true,
  },
  {
    id: "tpl-quantman-trend-buying",
    name: "Trend Buying (Chanakyastra)",
    description: "Scraped Quantman #1202 (Run 11937851). Multi-trend premium strike selector (74 live scraped trades).",
    category: "OPTIONS",
    instrument: "NIFTY",
    timeframe: "15m",
    direction: "BOTH",
    targetPts: 65,
    stopLossPts: 45,
    status: "TEMPLATE",
    entryLogic: "MULTI_TREND_UP & PREMIUM_MATCH -> BUY_CE | MULTI_TREND_DOWN -> BUY_PE",
    exitLogic: "TRAILING_SL 20 | FIXED_DAY_SL | TIME_1525",
    builtin: true,
  },
];

export const findTemplate = (id: string) => TEMPLATES.find((t) => t.id === id);
