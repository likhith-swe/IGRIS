import { gauss, mulberry32 } from "./rng";

/* All numbers here are SIMULATED DEMO data. They scale off the user's capital base. */

export const ALLOC = [
  { label: "Nifty Straddles", pct: 38 },
  { label: "BankNifty Momentum", pct: 27 },
  { label: "Liquid Collateral", pct: 20 },
  { label: "Midcap Directional", pct: 15 },
];

export const GAINERS = [
  { sym: "HDFCBANK", px: 1684.2, chg: 2.41 },
  { sym: "TATAMOTORS", px: 982.55, chg: 2.12 },
  { sym: "ICICIBANK", px: 1312.9, chg: 1.76 },
  { sym: "LT", px: 3641.15, chg: 1.52 },
  { sym: "BAJFINANCE", px: 7120.4, chg: 1.31 },
];
export const LOSERS = [
  { sym: "INFY", px: 1788.3, chg: -1.94 },
  { sym: "HINDUNILVR", px: 2402.6, chg: -1.38 },
  { sym: "TCS", px: 4120.75, chg: -1.21 },
  { sym: "NESTLEIND", px: 2284.1, chg: -0.97 },
  { sym: "ITC", px: 468.35, chg: -0.62 },
];
export const SECTORS = [
  { name: "Bank", chg: 1.12 },
  { name: "Fin Services", chg: 0.94 },
  { name: "Auto", chg: 1.38 },
  { name: "Realty", chg: 0.41 },
  { name: "Metal", chg: 0.77 },
  { name: "Energy", chg: 0.18 },
  { name: "Pharma", chg: -0.22 },
  { name: "FMCG", chg: -0.86 },
  { name: "IT", chg: -1.47 },
  { name: "Media", chg: -0.63 },
  { name: "PSU Bank", chg: 1.62 },
  { name: "Infra", chg: 0.55 },
];

export function kpis(capital: number) {
  return {
    todayPnl: capital * 0.00842,
    weeklyPnl: capital * 0.0236,
    maxDd: 6.84,
    winRate: 61.8,
    profitFactor: 1.74,
    sharpe: 1.62,
    open: 4,
    closed: 312,
  };
}

export function demoEquity(capital: number, days = 30, seed = 7): number[] {
  const r = mulberry32(seed);
  const raw = [1];
  for (let i = 1; i < days; i++) raw.push(raw[i - 1] * (1 + 0.0011 + 0.0042 * gauss(r)));
  const k = capital / raw[raw.length - 1];
  return raw.map((v) => v * k);
}

export type Broker = "ZERODHA" | "DHAN" | "OPENALGO" | "ANGELONE" | "ALICEBLUE";
export const BROKERS: Broker[] = ["ZERODHA", "DHAN", "OPENALGO", "ANGELONE", "ALICEBLUE"];

export type FleetRow = {
  id: string;
  name: string;
  status: "RUNNING" | "PAUSED" | "SUSPENDED";
  position: string;
  alloc: number;
  today: number;
  overall: number;
  dd: number;
  exposure: number;
  latency: number;
  broker: Broker;
  health: number;
  ai: number;
};
export const FLEET: FleetRow[] = [
  { id: "f1", name: "Nifty Short Straddle 09:20", status: "RUNNING", position: "SHORT 24350 CE+PE ×2", alloc: 22, today: 0.62, overall: 18.4, dd: 3.1, exposure: 18.2, latency: 38, broker: "ZERODHA", health: 94, ai: 88 },
  { id: "f2", name: "BankNifty Momentum", status: "RUNNING", position: "LONG 52400 CE ×1", alloc: 18.5, today: 0.41, overall: 24.9, dd: 7.8, exposure: 14.6, latency: 44, broker: "DHAN", health: 86, ai: 81 },
  { id: "f3", name: "IGRIS Double-Candle", status: "RUNNING", position: "LONG 24400 CE ×3", alloc: 14, today: -0.18, overall: 16.2, dd: 4.9, exposure: 9.4, latency: 41, broker: "OPENALGO", health: 91, ai: 84 },
  { id: "f4", name: "Nifty Martingale AI", status: "PAUSED", position: "FLAT", alloc: 10, today: 0, overall: 9.6, dd: 11.2, exposure: 0, latency: 52, broker: "ZERODHA", health: 72, ai: 69 },
  { id: "f5", name: "VWAP Reversion", status: "RUNNING", position: "SHORT 52500 PE ×1", alloc: 12, today: 0.27, overall: 12.1, dd: 3.6, exposure: 7.8, latency: 47, broker: "ANGELONE", health: 89, ai: 77 },
  { id: "f6", name: "Opening Range Breakout 15", status: "SUSPENDED", position: "FLAT", alloc: 8, today: 0, overall: -2.8, dd: 13.9, exposure: 0, latency: 63, broker: "ALICEBLUE", health: 41, ai: 38 },
  { id: "f7", name: "Midcap Directional", status: "PAUSED", position: "FLAT", alloc: 9, today: 0, overall: 21.3, dd: 9.4, exposure: 0, latency: 58, broker: "DHAN", health: 78, ai: 74 },
  { id: "f8", name: "Z-Score Mean Reversion", status: "RUNNING", position: "LONG SENSEX 80100 CE ×1", alloc: 6.5, today: 0.09, overall: 7.4, dd: 2.8, exposure: 5.1, latency: 49, broker: "ZERODHA", health: 83, ai: 72 },
];

export type PortRow = {
  id: string;
  name: string;
  live: boolean;
  lots: number;
  open: number;
  risk: number;
  health: number;
  ai: number;
  notes: string;
  analysis: string;
  weight: number;
  today: number;
};
export const PORTFOLIO: PortRow[] = [
  { id: "p1", name: "Nifty Straddles", live: true, lots: 4, open: 2, risk: 5, health: 92, ai: 86, notes: "Cut size into RBI policy day. Keep the 09:20 entry, skip Wednesdays when VIX < 12.", analysis: "Premium decay is capturing well in range regimes. Tail risk is the gap-open; the hedge wing is performing as designed and drawdown sits inside its 4% budget.", weight: 38, today: 0.0061 },
  { id: "p2", name: "BankNifty Momentum", live: true, lots: 2, open: 1, risk: 7, health: 84, ai: 79, notes: "Trailing stop at 0.8× ATR. Watch Thursday expiry gamma.", analysis: "Edge concentrates in trending sessions; whipsaw cost rises when realised vol compresses. Consider halving lots when ADX < 18.", weight: 27, today: 0.0042 },
  { id: "p3", name: "IGRIS Double-Candle", live: true, lots: 3, open: 1, risk: 4, health: 90, ai: 83, notes: "Only 5m on NIFTY. Skip when C1 range > 40 pts.", analysis: "Win rate stable with tight stops. The No-Revisit scenario is the dominant source of missed trades, not losses — acceptable.", weight: 14, today: -0.0011 },
  { id: "p4", name: "VWAP Reversion", live: false, lots: 1, open: 0, risk: 3, health: 76, ai: 71, notes: "Paused after three consecutive stop-outs.", analysis: "Paused by operator. Mean-reversion legs degrade on strong trend days; re-enable once the regime classifier flips to RANGE.", weight: 6, today: 0 },
  { id: "p5", name: "Midcap Directional", live: true, lots: 2, open: 1, risk: 8, health: 69, ai: 64, notes: "Highest risk score in the book. Review weekly.", analysis: "Return stream is lumpy and correlated with BankNifty at 0.52. Contribution to portfolio variance is above its weight.", weight: 9, today: 0.0017 },
  { id: "p6", name: "Liquid Collateral", live: true, lots: 0, open: 0, risk: 1, health: 99, ai: 92, notes: "Parked in liquid funds as margin collateral.", analysis: "Near-zero volatility, funds margin for the options book. Keeps the SPAN requirement comfortably covered.", weight: 6, today: 0.0002 },
];

export const OPT_NAMES = ["Nifty Straddles", "BankNifty Momentum", "IGRIS Double-Candle", "VWAP Reversion", "Midcap Directional", "Liquid Collateral"];
export const OPT_MU = [21, 29, 24, 17, 26, 6.8];
export const OPT_VOL = [11, 22, 16, 9, 24, 0.8];
export const OPT_CORR = [
  [1.0, 0.34, 0.28, 0.12, 0.22, 0.02],
  [0.34, 1.0, 0.41, 0.18, 0.52, 0.03],
  [0.28, 0.41, 1.0, 0.25, 0.3, 0.01],
  [0.12, 0.18, 0.25, 1.0, 0.1, 0.0],
  [0.22, 0.52, 0.3, 0.1, 1.0, 0.04],
  [0.02, 0.03, 0.01, 0.0, 0.04, 1.0],
];
export const RF = 6.5;

export function optimize(model: "SHARPE" | "MINVAR", cap = 0.45) {
  const n = OPT_MU.length;
  const cov = OPT_CORR.map((row, i) => row.map((c, j) => c * OPT_VOL[i] * OPT_VOL[j]));
  const stat = (w: number[]) => {
    const ret = w.reduce((s, x, i) => s + x * OPT_MU[i], 0);
    let v = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) v += w[i] * w[j] * cov[i][j];
    return { ret, v, sd: Math.sqrt(v), sharpe: (ret - RF) / (Math.sqrt(v) || 1) };
  };
  const obj = (w: number[]) => (model === "SHARPE" ? stat(w).sharpe : -stat(w).v);
  const r = mulberry32(11);
  let w = Array(n).fill(1 / n);
  let best = obj(w);
  for (let it = 0; it < 9000; it++) {
    const step = 0.08 * (1 - it / 9000) + 0.002;
    const i = Math.floor(r() * n);
    const j = Math.floor(r() * n);
    if (i === j) continue;
    const d = Math.min(r() * step, w[j]);
    if (w[i] + d > cap) continue;
    const t = w.slice();
    t[i] += d;
    t[j] -= d;
    const o = obj(t);
    if (o > best) {
      best = o;
      w = t;
    }
  }
  const s = stat(w);
  const marg = cov.map((row) => row.reduce((a, c, j) => a + c * w[j], 0));
  const rc = w.map((x, i) => (x * marg[i]) / (s.v || 1));
  return { w, ret: s.ret, vol: s.sd, sharpe: s.sharpe, rc };
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Seeded monthly return matrix in %. `null` for months not yet elapsed. */
export function monthlyMatrix(years: number[], seed: number, mu = 1.6, sd = 3.2, upto?: { year: number; month: number }): (number | null)[][] {
  const r = mulberry32(seed);
  return years.map((y) =>
    MONTHS.map((_, m) => {
      const v = Math.round((mu + sd * gauss(r)) * 100) / 100;
      if (upto && (y > upto.year || (y === upto.year && m > upto.month))) return null;
      return v;
    }),
  );
}
