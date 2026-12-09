import { BROKERS, Broker } from "./demo";
import { mulberry32 } from "./rng";

/* Deterministic SIMULATED fact table: 537 trades, Jan 2 → Dec 7 2026.
   104 of them belong to the two Quantman strategies. */
export const BASE = 1_000_000;
export const TODAY = "2026-12-07";
export const QM = ["Nifty Momentum Strategy", "Trend Buying (Chanakyastra)"];
export const STRATS: { name: string; n: number; p: number; win: number; loss: number; inst: string[]; qm?: boolean }[] = [
  { name: "IGRIS Double-Candle", n: 48, p: 0.58, win: 2300, loss: 1500, inst: ["NIFTY"] },
  { name: "Momentum Catcher", n: 46, p: 0.51, win: 3100, loss: 2400, inst: ["NIFTY", "BANKNIFTY"] },
  { name: "VWAP Reversion", n: 44, p: 0.56, win: 1900, loss: 1600, inst: ["BANKNIFTY", "NIFTY"] },
  { name: "Opening Range Breakout 15", n: 43, p: 0.44, win: 3300, loss: 1700, inst: ["NIFTY", "SENSEX"] },
  { name: "BankNifty Momentum", n: 42, p: 0.53, win: 4200, loss: 2900, inst: ["BANKNIFTY"] },
  { name: "Z-Score Mean Reversion", n: 43, p: 0.6, win: 1800, loss: 1900, inst: ["SENSEX", "NIFTY"] },
  { name: "Midcap Directional", n: 41, p: 0.47, win: 4600, loss: 2800, inst: ["MIDCAP"] },
  { name: "Nifty Straddle Seller", n: 42, p: 0.64, win: 1700, loss: 3300, inst: ["NIFTY"] },
  { name: "Nifty Scalper", n: 42, p: 0.55, win: 900, loss: 800, inst: ["NIFTY"] },
  { name: "Martingale AI", n: 42, p: 0.58, win: 1300, loss: 1900, inst: ["NIFTY"] },
  { name: QM[0], n: 52, p: 0.57, win: 2700, loss: 1800, inst: ["NIFTY"], qm: true },
  { name: QM[1], n: 52, p: 0.54, win: 3400, loss: 2500, inst: ["NIFTY", "BANKNIFTY"], qm: true },
];
export const EMOTIONS = ["DISCIPLINED", "PATIENT", "CONFIDENT", "FEAR", "GREED"];
export const REGIMES = ["TRENDING", "RANGE", "VOLATILE", "EXPIRY"];
export const INSTRUMENTS = ["NIFTY", "BANKNIFTY", "SENSEX", "MIDCAP"];
export const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export type PBTrade = {
  id: number;
  date: string;
  dow: number; // 0 = Mon … 4 = Fri
  hour: number;
  strategy: string;
  instrument: string;
  broker: Broker;
  regime: string;
  emotion: string;
  exitReason: string;
  expiryDay: boolean;
  source: "IGRIS" | "QUANTMAN";
  quarter: string;
  month: number;
  pnl: number;
  cost: number;
  qty: number;
};

function businessDays(): string[] {
  const out: string[] = [];
  const end = Date.UTC(2026, 11, 7);
  for (let t = Date.UTC(2026, 0, 2); t <= end; t += 86400e3) {
    const d = new Date(t).getUTCDay();
    if (d !== 0 && d !== 6) out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

export function buildTrades(): PBTrade[] {
  const r = mulberry32(2026);
  const days = businessDays();
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const emoAdj: Record<string, number> = { DISCIPLINED: 0.05, PATIENT: 0.03, CONFIDENT: 0, FEAR: -0.08, GREED: -0.11 };
  const brokerW: Broker[] = ["ZERODHA", "ZERODHA", "ZERODHA", "DHAN", "DHAN", "OPENALGO", "OPENALGO", "ANGELONE", "ALICEBLUE"];
  const costBy: Record<Broker, number> = { ZERODHA: 62, DHAN: 54, OPENALGO: 71, ANGELONE: 88, ALICEBLUE: 79 };
  const hours = [9, 9, 9, 10, 10, 11, 12, 13, 14, 14, 15];
  const rows: PBTrade[] = [];
  for (const s of STRATS) {
    for (let i = 0; i < s.n; i++) {
      const date = days[Math.floor(r() * days.length)];
      const dow = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
      const emotion = r() < 0.12 ? "FEAR" : r() < 0.1 ? "GREED" : pick(["DISCIPLINED", "DISCIPLINED", "PATIENT", "CONFIDENT"]);
      const expiryDay = dow === 3;
      const win = r() < Math.min(0.9, Math.max(0.2, s.p + emoAdj[emotion] + (expiryDay ? -0.03 : 0)));
      const pnl = win ? s.win * (0.55 + r() * 0.95) : -s.loss * (0.55 + r() * 0.85);
      const broker = pick(brokerW);
      const month = Number(date.slice(5, 7));
      rows.push({
        id: 0,
        date,
        dow,
        hour: pick(hours),
        strategy: s.name,
        instrument: pick(s.inst),
        broker,
        regime: expiryDay ? "EXPIRY" : pick(["TRENDING", "TRENDING", "RANGE", "RANGE", "RANGE", "VOLATILE"]),
        emotion,
        exitReason: win ? pick(["TARGET", "TARGET", "TARGET", "TRAIL", "TRAIL", "TIME"]) : pick(["STOP", "STOP", "STOP", "TIME", "EOD"]),
        expiryDay,
        source: s.qm ? "QUANTMAN" : "IGRIS",
        quarter: `Q${Math.ceil(month / 3)}`,
        month,
        pnl: Math.round(pnl),
        cost: Math.round(costBy[broker] * (0.7 + r() * 0.8)),
        qty: 65,
      });
    }
  }
  rows.sort((a, b) => (a.date === b.date ? r() - 0.5 : a.date < b.date ? -1 : 1));
  // the most recent session ("today") carries the latest handful of trades
  for (let i = rows.length - 8; i < rows.length; i++) {
    rows[i].date = TODAY;
    rows[i].dow = 0;
    rows[i].expiryDay = false;
    rows[i].month = 12;
    rows[i].quarter = "Q4";
    if (rows[i].regime === "EXPIRY") rows[i].regime = "TRENDING";
  }
  rows.forEach((t, i) => (t.id = i + 1));
  return rows;
}

export type Filters = {
  win: "FULL" | "TODAY" | "QM";
  strategy: string;
  instrument: string;
  broker: string;
  regime: string;
  quarter: string;
  expiryOnly: boolean;
  emotion: string;
};
export const NO_FILTER: Filters = { win: "FULL", strategy: "ALL", instrument: "ALL", broker: "ALL", regime: "ALL", quarter: "ALL", expiryOnly: false, emotion: "ALL" };

export function applyFilters(ts: PBTrade[], f: Filters): PBTrade[] {
  return ts.filter(
    (t) =>
      (f.win === "FULL" || (f.win === "TODAY" ? t.date >= TODAY : t.source === "QUANTMAN")) &&
      (f.strategy === "ALL" || t.strategy === f.strategy) &&
      (f.instrument === "ALL" || t.instrument === f.instrument) &&
      (f.broker === "ALL" || t.broker === f.broker) &&
      (f.regime === "ALL" || t.regime === f.regime) &&
      (f.quarter === "ALL" || t.quarter === f.quarter) &&
      (!f.expiryOnly || t.expiryDay) &&
      (f.emotion === "ALL" || t.emotion === f.emotion),
  );
}

export function summarize(ts: PBTrade[]) {
  const n = ts.length;
  let net = 0;
  let gp = 0;
  let gl = 0;
  let wins = 0;
  let e = BASE;
  let peak = BASE;
  let maxdd = 0;
  const eq: number[] = [];
  const dd: number[] = [];
  const byDay = new Map<string, number>();
  for (const t of ts) {
    net += t.pnl;
    if (t.pnl > 0) {
      gp += t.pnl;
      wins++;
    } else gl += -t.pnl;
    e += t.pnl;
    peak = Math.max(peak, e);
    const d = ((e - peak) / peak) * 100;
    maxdd = Math.min(maxdd, d);
    eq.push(e);
    dd.push(d);
    byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.pnl);
  }
  const rets = [...byDay.values()].map((v) => v / BASE);
  const mean = rets.reduce((s, x) => s + x, 0) / (rets.length || 1);
  const sd = Math.sqrt(rets.reduce((s, x) => s + (x - mean) ** 2, 0) / (rets.length || 1));
  return {
    n,
    net,
    equity: BASE + net,
    winRate: n ? (wins / n) * 100 : 0,
    pf: gl ? gp / gl : gp > 0 ? 99 : 0,
    sharpe: sd > 0 ? (mean / sd) * Math.sqrt(252) : 0,
    maxdd,
    eq,
    dd,
    mean,
    sd,
    gp,
    gl,
    wins,
  };
}

export const sumBy = <K extends string | number>(ts: PBTrade[], key: (t: PBTrade) => K, val: (t: PBTrade) => number = (t) => t.pnl) => {
  const m = new Map<K, number>();
  ts.forEach((t) => m.set(key(t), (m.get(key(t)) ?? 0) + val(t)));
  return m;
};

export { BROKERS };
