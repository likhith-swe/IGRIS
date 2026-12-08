export interface Candle {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  label?: string;
  entry?: boolean;
}

export interface Scenario {
  label: string;
  candles: Candle[];
  level: number | null;
  levelLabel: string;
  levelColor: string;
  entryType: 'CE' | 'PE' | null;
  entryIdx: number;
}

export interface SimTrade {
  date: string;
  setup: string;
  option_type: 'CE' | 'PE';
  strike: number;
  qty: number;
  entry_time: string;
  entry_spot: string;
  entry_premium: string;
  exit_time: string;
  exit_premium: string;
  exit_reason: string;
  pnl: number;
}

export interface SimMetrics {
  trades: number;
  winRate: string;
  netProfit: number;
  avgPnL: number;
  best: number;
  worst: number;
}

export interface SimLogEntry {
  ts: string;
  type: 'SYS' | 'SETUP' | 'ENTRY' | 'EXIT';
  msg: string;
}

function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-x * x);
  return x >= 0 ? y : -y;
}

export function normCDF(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

export function normPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

export function bsPrice(
  spot: number,
  strike: number,
  t: number,
  iv: number,
  rate: number,
  type: 'CE' | 'PE'
): number {
  const safeT = Math.max(t, 1e-8);
  const safeIv = Math.max(iv, 1e-6);
  const d1 = (Math.log(spot / strike) + (rate + 0.5 * safeIv * safeIv) * safeT) / (safeIv * Math.sqrt(safeT));
  const d2 = d1 - safeIv * Math.sqrt(safeT);
  if (type === 'CE') {
    return spot * normCDF(d1) - strike * Math.exp(-rate * safeT) * normCDF(d2);
  }
  return strike * Math.exp(-rate * safeT) * normCDF(-d2) - spot * normCDF(-d1);
}

export function bsGreeks(
  spot: number,
  strike: number,
  t: number,
  iv: number,
  rate: number,
  type: 'CE' | 'PE'
) {
  const safeT = Math.max(t, 1e-8);
  const safeIv = Math.max(iv, 1e-6);
  const d1 = (Math.log(spot / strike) + (rate + 0.5 * safeIv * safeIv) * safeT) / (safeIv * Math.sqrt(safeT));
  const d2 = d1 - safeIv * Math.sqrt(safeT);
  const pdfD1 = normPDF(d1);
  const delta = type === 'CE' ? normCDF(d1) : normCDF(d1) - 1;
  const theta =
    type === 'CE'
      ? (-spot * pdfD1 * safeIv / (2 * Math.sqrt(safeT)) - rate * strike * Math.exp(-rate * safeT) * normCDF(d2)) / 365
      : (-spot * pdfD1 * safeIv / (2 * Math.sqrt(safeT)) + rate * strike * Math.exp(-rate * safeT) * normCDF(-d2)) / 365;
  const gamma = pdfD1 / (spot * safeIv * Math.sqrt(safeT));
  const vega = (spot * pdfD1 * Math.sqrt(safeT)) / 100;
  return { delta, gamma, theta, vega };
}

export function roundStrike(price: number, step: number): number {
  return Math.round(price / step) * step;
}

export const SCENARIOS: Record<string, Scenario> = {
  bearish: {
    label: 'Scenario: BEARISH (G,G) -> PUT entry at C1 low revisit',
    candles: [
      { t: '09:15', o: 24100, h: 24140, l: 24090, c: 24130, label: 'C1' },
      { t: '09:45', o: 24130, h: 24170, l: 24120, c: 24160, label: 'C2' },
      { t: '10:15', o: 24160, h: 24165, l: 24130, c: 24140 },
      { t: '10:45', o: 24140, h: 24145, l: 24085, c: 24100, entry: true },
      { t: '11:15', o: 24100, h: 24105, l: 24040, c: 24055 },
      { t: '11:45', o: 24055, h: 24060, l: 24000, c: 24020 },
      { t: '12:15', o: 24020, h: 24030, l: 23990, c: 24010 },
      { t: '12:45', o: 24010, h: 24015, l: 23985, c: 23995 },
      { t: '13:15', o: 23995, h: 24005, l: 23975, c: 23985 },
      { t: '13:45', o: 23985, h: 23990, l: 23970, c: 23975 },
      { t: '14:15', o: 23975, h: 23980, l: 23960, c: 23965 },
      { t: '14:45', o: 23965, h: 23970, l: 23955, c: 23960 },
    ],
    level: 24090,
    levelLabel: 'C1 Low 24090',
    levelColor: '#ef4444',
    entryType: 'PE',
    entryIdx: 3,
  },
  bullish: {
    label: 'Scenario: BULLISH (R,R) -> CALL entry at C1 high revisit',
    candles: [
      { t: '09:15', o: 24100, h: 24110, l: 24060, c: 24070, label: 'C1' },
      { t: '09:45', o: 24070, h: 24080, l: 24030, c: 24040, label: 'C2' },
      { t: '10:15', o: 24040, h: 24060, l: 24010, c: 24030 },
      { t: '10:45', o: 24030, h: 24090, l: 24025, c: 24080 },
      { t: '11:15', o: 24080, h: 24115, l: 24075, c: 24105, entry: true },
      { t: '11:45', o: 24105, h: 24160, l: 24100, c: 24150 },
      { t: '12:15', o: 24150, h: 24175, l: 24145, c: 24165 },
      { t: '12:45', o: 24165, h: 24180, l: 24155, c: 24170 },
      { t: '13:15', o: 24170, h: 24185, l: 24160, c: 24175 },
      { t: '13:45', o: 24175, h: 24190, l: 24170, c: 24180 },
      { t: '14:15', o: 24180, h: 24195, l: 24175, c: 24185 },
      { t: '14:45', o: 24185, h: 24190, l: 24180, c: 24185 },
    ],
    level: 24110,
    levelLabel: 'C1 High 24110',
    levelColor: '#10b981',
    entryType: 'CE',
    entryIdx: 4,
  },
  invalid: {
    label: 'Scenario: INVALID (G,R) -> No trades taken',
    candles: [
      { t: '09:15', o: 24100, h: 24140, l: 24090, c: 24130, label: 'C1' },
      { t: '09:45', o: 24130, h: 24135, l: 24080, c: 24095, label: 'C2' },
      { t: '10:15', o: 24095, h: 24100, l: 24070, c: 24080 },
      { t: '10:45', o: 24080, h: 24085, l: 24060, c: 24065 },
      { t: '11:15', o: 24065, h: 24070, l: 24050, c: 24055 },
      { t: '11:45', o: 24055, h: 24060, l: 24045, c: 24050 },
      { t: '12:15', o: 24050, h: 24055, l: 24040, c: 24045 },
    ],
    level: null,
    levelLabel: 'INVALID — No level',
    levelColor: '#64748b',
    entryType: null,
    entryIdx: -1,
  },
  norv: {
    label: 'Scenario: BEARISH setup but low never revisited -> No trade',
    candles: [
      { t: '09:15', o: 24100, h: 24140, l: 24090, c: 24130, label: 'C1' },
      { t: '09:45', o: 24130, h: 24170, l: 24120, c: 24160, label: 'C2' },
      { t: '10:15', o: 24160, h: 24180, l: 24140, c: 24175 },
      { t: '10:45', o: 24175, h: 24190, l: 24150, c: 24160 },
      { t: '11:15', o: 24160, h: 24200, l: 24155, c: 24180 },
      { t: '11:45', o: 24180, h: 24210, l: 24170, c: 24200 },
      { t: '12:15', o: 24200, h: 24220, l: 24195, c: 24205 },
    ],
    level: 24090,
    levelLabel: 'C1 Low 24090',
    levelColor: '#ef4444',
    entryType: 'PE',
    entryIdx: -1,
  },
};
