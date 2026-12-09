import { gauss, mulberry32 } from "./rng";

export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };

export const LOT: Record<string, number> = {
  NIFTY: 65,
  BANKNIFTY: 30,
  SENSEX: 20,
  FINNIFTY: 60,
  MIDCAP: 120,
  STOCKS: 1,
};
export const SPOT0: Record<string, number> = {
  NIFTY: 24350,
  BANKNIFTY: 52400,
  SENSEX: 80100,
  FINNIFTY: 23400,
  MIDCAP: 12500,
  STOCKS: 2500,
};
export const TF_MIN: Record<string, number> = {
  "1m": 1,
  "3m": 3,
  "5m": 5,
  "15m": 15,
  "30m": 30,
  "1h": 60,
  "1d": 375,
};
const IST = 5.5 * 3600e3;
const DAY = 86400e3;
const r2 = (n: number) => Math.round(n * 100) / 100;

/* ───────── Synthetic GBM candles (seeded, deterministic) ───────── */
export function genCandles(o: {
  seed: number;
  n: number;
  s0: number;
  tf: number;
  start: string;
  vol?: number;
  drift?: number;
}): Candle[] {
  const rng = mulberry32(o.seed);
  const perDay = Math.max(1, Math.floor(375 / o.tf));
  const step = Math.min(o.tf, 375);
  const dtY = step / (252 * 375);
  const vol = o.vol ?? 0.16;
  const mu = o.drift ?? 0.1;
  const sd = vol * Math.sqrt(dtY);
  let day = new Date(`${o.start}T00:00:00Z`).getTime();
  if (Number.isNaN(day)) day = Date.UTC(2025, 0, 1);
  const wk = (d: number) => {
    let x = d;
    while ([0, 6].includes(new Date(x).getUTCDay())) x += DAY;
    return x;
  };
  day = wk(day);
  const out: Candle[] = [];
  let px = o.s0;
  let slot = 0;
  for (let i = 0; i < o.n; i++) {
    const t = day + 3.75 * 3600e3 + slot * step * 60e3;
    const z = gauss(rng);
    const cl = px * Math.exp((mu - 0.5 * vol * vol) * dtY + sd * z);
    const w = sd * px * 0.55;
    const h = Math.max(px, cl) + Math.abs(gauss(rng)) * w;
    const l = Math.min(px, cl) - Math.abs(gauss(rng)) * w;
    const v = Math.round(1e5 * (0.6 + rng() * 0.8) * (1 + Math.abs(z) * 0.4));
    out.push({ t, o: r2(px), h: r2(h), l: r2(l), c: r2(cl), v });
    px = cl;
    if (++slot >= perDay) {
      slot = 0;
      day = wk(day + DAY);
    }
  }
  return out;
}

/* ───────── Black-Scholes ───────── */
function erf(x: number) {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-a * a);
  return s * y;
}
const N = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

export type BS = { price: number; delta: number; gamma: number; theta: number; vega: number };
/** sigma and r as decimals, T in years. theta per calendar day, vega per 1 vol-point. */
export function blackScholes(S: number, K: number, T: number, r: number, sigma: number, type: "CE" | "PE"): BS {
  const call = type === "CE";
  if (T <= 0 || sigma <= 0) {
    const iv = call ? Math.max(S - K, 0) : Math.max(K - S, 0);
    return { price: iv, delta: call ? (S > K ? 1 : 0) : S < K ? -1 : 0, gamma: 0, theta: 0, vega: 0 };
  }
  const sq = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sq);
  const d2 = d1 - sigma * sq;
  const disc = Math.exp(-r * T);
  const price = call ? S * N(d1) - K * disc * N(d2) : K * disc * N(-d2) - S * N(-d1);
  const delta = call ? N(d1) : N(d1) - 1;
  const gamma = phi(d1) / (S * sigma * sq);
  const vega = (S * phi(d1) * sq) / 100;
  const base = -(S * phi(d1) * sigma) / (2 * sq);
  const theta = (call ? base - r * K * disc * N(d2) : base + r * K * disc * N(-d2)) / 365;
  return { price, delta, gamma, theta, vega };
}

/* ───────── Signals ───────── */
const ema = (a: number[], p: number) => {
  const k = 2 / (p + 1);
  const o: number[] = [];
  a.forEach((x, i) => o.push(i === 0 ? x : x * k + o[i - 1] * (1 - k)));
  return o;
};
const dayKey = (t: number) => Math.floor((t + IST) / DAY);

export function buildSignals(kind: string, c: Candle[], tf: number): Int8Array {
  const n = c.length;
  const sig = new Int8Array(n);
  const cl = c.map((x) => x.c);
  if (kind === "MEAN_REVERSION") {
    for (let i = 21; i < n; i++) {
      const z = (i0: number) => {
        let m = 0;
        for (let k = i0 - 20; k < i0; k++) m += cl[k];
        m /= 20;
        let v = 0;
        for (let k = i0 - 20; k < i0; k++) v += (cl[k] - m) ** 2;
        const s = Math.sqrt(v / 20) || 1;
        return (cl[i0] - m) / s;
      };
      const z1 = z(i);
      const z0 = z(i - 1);
      if (z1 < -2 && z0 >= -2) sig[i] = 1;
      else if (z1 > 2 && z0 <= 2) sig[i] = -1;
    }
  } else if (kind === "VWAP") {
    let pv = 0;
    let vv = 0;
    let key = -1;
    const dev: number[] = [];
    const daily = tf >= 375;
    for (let i = 0; i < n; i++) {
      const k = daily ? Math.floor(i / 20) : dayKey(c[i].t);
      if (k !== key) {
        key = k;
        pv = 0;
        vv = 0;
      }
      const tp = (c[i].h + c[i].l + c[i].c) / 3;
      pv += tp * c[i].v;
      vv += c[i].v;
      dev.push(c[i].c - pv / vv);
      if (i > 30) {
        const w = dev.slice(-30);
        const sd = Math.sqrt(w.reduce((s, x) => s + x * x, 0) / 30) || 1;
        const z = dev[i] / sd;
        const zp = dev[i - 1] / sd;
        if (z < -1.5 && zp >= -1.5) sig[i] = 1;
        else if (z > 1.5 && zp <= 1.5) sig[i] = -1;
      }
    }
  } else if (kind === "ORB") {
    const ob = Math.max(1, Math.round(15 / Math.min(tf, 15)));
    if (tf >= 375) {
      for (let i = 6; i < n; i++) {
        const hi = Math.max(...c.slice(i - 5, i).map((x) => x.h));
        const lo = Math.min(...c.slice(i - 5, i).map((x) => x.l));
        if (cl[i] > hi) sig[i] = 1;
        else if (cl[i] < lo) sig[i] = -1;
      }
    } else {
      let key = -1;
      let idx = 0;
      let hi = 0;
      let lo = 0;
      let doneL = false;
      let doneS = false;
      for (let i = 0; i < n; i++) {
        const k = dayKey(c[i].t);
        if (k !== key) {
          key = k;
          idx = 0;
          hi = -Infinity;
          lo = Infinity;
          doneL = false;
          doneS = false;
        }
        if (idx < ob) {
          hi = Math.max(hi, c[i].h);
          lo = Math.min(lo, c[i].l);
        } else {
          if (!doneL && cl[i] > hi) {
            sig[i] = 1;
            doneL = true;
          } else if (!doneS && cl[i] < lo) {
            sig[i] = -1;
            doneS = true;
          }
        }
        idx++;
      }
    }
  } else if (kind === "OPTIONS") {
    for (let i = 1; i < n - 8; i++) {
      const a = c[i - 1];
      const b = c[i];
      const g1 = a.c > a.o;
      const g2 = b.c > b.o;
      if (g1 && g2) {
        for (let j = i + 1; j <= i + 6; j++)
          if (c[j].l < a.l) {
            if (sig[j] === 0) sig[j] = -1;
            break;
          }
      } else if (!g1 && !g2) {
        for (let j = i + 1; j <= i + 6; j++)
          if (c[j].h > a.h) {
            if (sig[j] === 0) sig[j] = 1;
            break;
          }
      }
    }
  } else {
    const e9 = ema(cl, 9);
    const e21 = ema(cl, kind === "CUSTOM" ? 34 : 21);
    for (let i = 22; i < n; i++) {
      if (e9[i] > e21[i] && e9[i - 1] <= e21[i - 1]) sig[i] = 1;
      else if (e9[i] < e21[i] && e9[i - 1] >= e21[i - 1]) sig[i] = -1;
    }
  }
  return sig;
}

/* ───────── Backtest engine ───────── */
export type BtParams = {
  kind: string;
  instrument: string;
  timeframe: string;
  start: string;
  end: string;
  capital: number;
  lots: number;
  target: number;
  stop: number;
  slippage: number;
  brokerage: number;
  direction?: string;
  seed?: number;
  iv?: number;
  options?: boolean;
  maxHold?: number;
  maxPerDay?: number;
};
export type Trade = {
  id: number;
  entryT: number;
  exitT: number;
  side: "LONG" | "SHORT";
  contract: string;
  entry: number;
  exit: number;
  qty: number;
  pts: number;
  pnl: number;
  cost: number;
  reason: "TARGET" | "STOP" | "TIME";
};
export type Metrics = {
  netProfit: number;
  winRate: number;
  maxDrawdownPct: number;
  maxDrawdownAbs: number;
  profitFactor: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  expectancy: number;
  avgRR: number;
  trades: number;
  wins: number;
  losses: number;
  grossProfit: number;
  grossLoss: number;
};
export type BtResult = {
  seed: number;
  data_source: "SYNTHETIC_GBM";
  bars: number;
  params: BtParams;
  metrics: Metrics;
  equity: { t: number; v: number }[];
  trades: Trade[];
  logs: { t: number; msg: string }[];
  note?: string;
};

export function bizDays(start: string, end: string): number {
  const a = new Date(`${start}T00:00:00Z`).getTime();
  const b = new Date(`${end}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0;
  let n = 0;
  for (let t = a; t <= b; t += DAY) {
    const d = new Date(t).getUTCDay();
    if (d !== 0 && d !== 6) n++;
  }
  return n;
}

export function computeMetrics(trades: Trade[], capital: number, years: number): Metrics {
  const n = trades.length;
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const gp = wins.reduce((s, t) => s + t.pnl, 0);
  const gl = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const net = gp - gl;
  let eq = capital;
  let peak = capital;
  let dd = 0;
  let ddAbs = 0;
  for (const t of trades) {
    eq += t.pnl;
    peak = Math.max(peak, eq);
    dd = Math.max(dd, (peak - eq) / peak);
    ddAbs = Math.max(ddAbs, peak - eq);
  }
  const byDay = new Map<number, number>();
  trades.forEach((t) => byDay.set(dayKey(t.exitT), (byDay.get(dayKey(t.exitT)) ?? 0) + t.pnl));
  const rets = [...byDay.values()].map((x) => x / capital);
  const m = rets.reduce((s, x) => s + x, 0) / (rets.length || 1);
  const sd = Math.sqrt(rets.reduce((s, x) => s + (x - m) ** 2, 0) / (rets.length || 1));
  const dsd = Math.sqrt(rets.reduce((s, x) => s + Math.min(x, 0) ** 2, 0) / (rets.length || 1));
  const annRet = (net / capital / Math.max(years, 1 / 12)) * 100;
  const avgW = wins.length ? gp / wins.length : 0;
  const avgL = losses.length ? gl / losses.length : 0;
  return {
    netProfit: net,
    winRate: n ? (wins.length / n) * 100 : 0,
    maxDrawdownPct: dd * 100,
    maxDrawdownAbs: ddAbs,
    profitFactor: gl > 0 ? Math.min(gp / gl, 99) : gp > 0 ? 99 : 0,
    sharpe: sd > 0 ? (m / sd) * Math.sqrt(252) : 0,
    sortino: dsd > 0 ? (m / dsd) * Math.sqrt(252) : 0,
    calmar: dd > 0 ? annRet / (dd * 100) : 0,
    expectancy: n ? net / n : 0,
    avgRR: avgL > 0 ? avgW / avgL : 0,
    trades: n,
    wins: wins.length,
    losses: losses.length,
    grossProfit: gp,
    grossLoss: gl,
  };
}

export const BT_BAR_CAP = 30000;

export function runBacktest(p: BtParams): BtResult {
  const tf = TF_MIN[p.timeframe] ?? 5;
  const seed = p.seed ?? 42;
  const perDay = Math.max(1, Math.floor(375 / tf));
  const days = Math.max(bizDays(p.start, p.end), 1);
  let n = days * perDay;
  let note: string | undefined;
  if (n > BT_BAR_CAP) {
    n = BT_BAR_CAP;
    note = `Window trimmed to ${BT_BAR_CAP.toLocaleString("en-IN")} bars (${Math.round(BT_BAR_CAP / perDay)} sessions) for the ${p.timeframe} timeframe.`;
  }
  if (n < 40) n = 40;
  const s0 = SPOT0[p.instrument] ?? 24350;
  const c = genCandles({ seed, n, s0, tf, start: p.start, drift: 0.12 });
  const sig = buildSignals(p.kind, c, tf);
  const qtyPer = LOT[p.instrument] ?? 1;
  const qty = Math.max(1, p.lots) * qtyPer;
  const strikeStep = p.instrument === "BANKNIFTY" || p.instrument === "SENSEX" ? 100 : 50;
  const iv = (p.iv ?? 14) / 100;
  const maxHold = p.maxHold ?? Math.max(6, Math.min(perDay - 1, 40));
  const trades: Trade[] = [];
  const logs: { t: number; msg: string }[] = [];
  let next = 0;
  const perDayCount = new Map<number, number>();
  const dayCap = p.maxPerDay ?? 4;
  const T0 = 7 / 365;
  const prem = (S: number, K: number, bars: number, ty: "CE" | "PE") =>
    blackScholes(S, K, Math.max(T0 - (bars * Math.min(tf, 375)) / 375 / 365, 0.4 / 365), 0.065, iv, ty).price;

  for (let i = 22; i < n - 2; i++) {
    if (i < next || sig[i] === 0) continue;
    const side = sig[i];
    if ((p.direction === "LONG" && side < 0) || (p.direction === "SHORT" && side > 0)) continue;
    const dk = dayKey(c[i].t);
    if ((perDayCount.get(dk) ?? 0) >= dayCap && tf < 375) continue;
    perDayCount.set(dk, (perDayCount.get(dk) ?? 0) + 1);
    const ei = i + 1;
    const K = Math.round(c[ei].o / strikeStep) * strikeStep;
    const ty: "CE" | "PE" = side > 0 ? "CE" : "PE";
    const entry = p.options ? prem(c[ei].o, K, 0, ty) : c[ei].o;
    let exit = entry;
    let reason: Trade["reason"] = "TIME";
    let j = ei;
    let pts = 0;
    const last = Math.min(n - 1, ei + maxHold);
    for (j = ei + 1; j <= last; j++) {
      if (p.options) {
        const v = prem(c[j].c, K, j - ei, ty);
        pts = v - entry;
        exit = v;
        if (pts >= p.target) {
          reason = "TARGET";
          break;
        }
        if (pts <= -p.stop) {
          reason = "STOP";
          break;
        }
      } else {
        const up = (side > 0 ? c[j].h - entry : entry - c[j].l);
        const dn = (side > 0 ? entry - c[j].l : c[j].h - entry);
        if (dn >= p.stop) {
          pts = -p.stop;
          exit = entry + side * pts;
          reason = "STOP";
          break;
        }
        if (up >= p.target) {
          pts = p.target;
          exit = entry + side * pts;
          reason = "TARGET";
          break;
        }
        pts = side * (c[j].c - entry);
        exit = c[j].c;
      }
    }
    if (j > last) j = last;
    const net = pts - 2 * p.slippage;
    const cost = 2 * p.brokerage + 2 * p.slippage * qty;
    const pnl = pts * qty - cost;
    void net;
    const label = p.options ? `${p.instrument} ${K} ${ty}` : `${p.instrument} FUT`;
    trades.push({
      id: trades.length + 1,
      entryT: c[ei].t,
      exitT: c[j].t,
      side: side > 0 ? "LONG" : "SHORT",
      contract: label,
      entry: r2(entry),
      exit: r2(exit),
      qty,
      pts: r2(pts),
      pnl: r2(pnl),
      cost: r2(cost),
      reason,
    });
    next = j + 1;
  }

  const equity: { t: number; v: number }[] = [{ t: c[0].t, v: p.capital }];
  let eq = p.capital;
  for (const t of trades) {
    eq += t.pnl;
    equity.push({ t: t.exitT, v: r2(eq) });
  }
  trades.slice(0, 120).forEach((t) => {
    logs.push({ t: t.entryT, msg: `ENTRY ${t.side} ${t.contract} @ ${t.entry} · qty ${t.qty}` });
    logs.push({ t: t.exitT, msg: `EXIT ${t.reason} @ ${t.exit} · ${t.pts >= 0 ? "+" : ""}${t.pts} pts · ₹${Math.round(t.pnl).toLocaleString("en-IN")}` });
  });
  const years = Math.max(days / 365, 1 / 12);
  return {
    seed,
    data_source: "SYNTHETIC_GBM",
    bars: n,
    params: p,
    metrics: computeMetrics(trades, p.capital, years),
    equity,
    trades,
    logs,
    note,
  };
}

/* ───────── Monte Carlo / Walk-forward ───────── */
const pctl = (s: number[], q: number) => {
  if (!s.length) return 0;
  const i = Math.min(s.length - 1, Math.max(0, Math.round((q / 100) * (s.length - 1))));
  return s[i];
};
export function monteCarlo(pnls: number[], capital: number, sims: number, horizon: number, seed: number) {
  const rng = mulberry32(seed);
  const rets: number[] = [];
  const dds: number[] = [];
  for (let s = 0; s < sims; s++) {
    let eq = capital;
    let peak = capital;
    let dd = 0;
    for (let h = 0; h < horizon; h++) {
      eq += pnls[Math.floor(rng() * pnls.length)];
      peak = Math.max(peak, eq);
      dd = Math.max(dd, (peak - eq) / peak);
    }
    rets.push(((eq - capital) / capital) * 100);
    dds.push(dd * 100);
  }
  rets.sort((a, b) => a - b);
  dds.sort((a, b) => a - b);
  return {
    simulations: sims,
    horizon,
    seed,
    ret: { p95: pctl(rets, 95), p50: pctl(rets, 50), p5: pctl(rets, 5) },
    maxDrawdown: { p95: pctl(dds, 95), p50: pctl(dds, 50), p5: pctl(dds, 5) },
    probProfit: (rets.filter((x) => x > 0).length / sims) * 100,
  };
}

export function walkForward(trades: Trade[], folds = 5, isRatio = 0.7) {
  const size = Math.max(2, Math.floor(trades.length / folds));
  const rows: { fold: number; isTrades: number; oosTrades: number; isProfit: number; oosProfit: number; efficiency: number }[] = [];
  let isP = 0;
  let oosP = 0;
  let isN = 0;
  let oosN = 0;
  for (let k = 0; k < folds; k++) {
    const seg = trades.slice(k * size, (k + 1) * size);
    if (seg.length < 2) continue;
    const cut = Math.max(1, Math.floor(seg.length * isRatio));
    const a = seg.slice(0, cut).reduce((s, t) => s + t.pnl, 0);
    const b = seg.slice(cut).reduce((s, t) => s + t.pnl, 0);
    const an = cut;
    const bn = seg.length - cut;
    isP += a;
    oosP += b;
    isN += an;
    oosN += bn;
    const pa = a / an;
    const pb = bn ? b / bn : 0;
    rows.push({ fold: k + 1, isTrades: an, oosTrades: bn, isProfit: a, oosProfit: b, efficiency: pa > 0 ? (pb / pa) * 100 : 0 });
  }
  const perIs = isN ? isP / isN : 0;
  const perOos = oosN ? oosP / oosN : 0;
  const wfe = perIs > 0 ? (perOos / perIs) * 100 : 0;
  const status = perIs <= 0 ? "NO IN-SAMPLE EDGE" : wfe >= 60 ? "ROBUST" : wfe >= 40 ? "ACCEPTABLE" : "FRAGILE";
  return { folds: rows, inSampleProfit: isP, outOfSampleProfit: oosP, wfe, status };
}

/** Percentile fan of a daily-return random walk (P10/P50/P90 per day). */
export function fanPaths(days: number, mu: number, sd: number, sims: number, seed: number, start = 100) {
  const rng = mulberry32(seed);
  const cols: number[][] = Array.from({ length: days + 1 }, () => []);
  for (let s = 0; s < sims; s++) {
    let v = start;
    cols[0].push(v);
    for (let d = 1; d <= days; d++) {
      v *= 1 + mu + sd * gauss(rng);
      cols[d].push(v);
    }
  }
  return cols.map((c) => {
    c.sort((a, b) => a - b);
    return { p10: pctl(c, 10), p50: pctl(c, 50), p90: pctl(c, 90) };
  });
}

export function strategyScore(m: Metrics): number {
  const dd = Math.min(m.maxDrawdownPct, 30) / 30;
  const s =
    (m.winRate / 100) * 30 +
    (Math.min(m.profitFactor, 3) / 3) * 25 +
    (Math.min(Math.max(m.sharpe, 0), 3) / 3) * 25 +
    (1 - dd) * 20;
  return Math.round(s * 10) / 10;
}
