/* Client API layer.
   The access token lives ONLY in this module's memory (never localStorage / sessionStorage).
   The refresh token is an httpOnly cookie, sent with `credentials: "include"`. */

import type { BtParams, BtResult, Trade } from "./quant";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");
export const ENGINE_BASE_URL = (process.env.NEXT_PUBLIC_ENGINE_URL || "http://localhost:8000").replace(/\/+$/, "");

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/engine") || path.startsWith("/broker")) {
    return `${ENGINE_BASE_URL}${path}`;
  }
  return `${API_BASE_URL}${path}`;
}

export type SessionUser = { id: string | number; name: string | null; email: string };
type SessionRes = { user: SessionUser; accessToken: string; expiresIn?: number };

let accessToken: string | null = null;
let refreshing: Promise<SessionRes | null> | null = null;

export const getToken = () => accessToken;
export const setToken = (t: string | null) => {
  accessToken = t;
};

export class ApiError extends Error {
  status: number;
  fields?: Record<string, string>;
  constructor(msg: string, status: number, fields?: Record<string, string>) {
    super(msg);
    this.status = status;
    this.fields = fields;
  }
}

export function refreshSession(): Promise<SessionRes | null> {
  if (!refreshing) {
    refreshing = fetch(resolveApiUrl("/api/auth/refresh"), {
      method: "POST",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) {
          accessToken = null;
          return null;
        }
        const j = (await r.json()) as SessionRes;
        accessToken = j.accessToken;
        return j;
      })
      .catch(() => null)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

export async function authCall(path: string, body: unknown): Promise<SessionRes> {
  const r = await fetch(resolveApiUrl(path), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => null)) as (SessionRes & { error?: string; fields?: Record<string, string> }) | null;
  if (!r.ok || !j) throw new ApiError(j?.error ?? "Request failed", r.status, j?.fields);
  accessToken = j.accessToken;
  return j;
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const url = resolveApiUrl(path);
  const go = () =>
    fetch(url, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  let r = await go();
  if (r.status === 401 || (r.status === 403 && url.startsWith(API_BASE_URL) && !path.includes("/auth/"))) {
    const s = await refreshSession();
    if (s) r = await go();
  }
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (!r.ok) {
    const msg =
      (typeof j?.error === "string" && j.error) ||
      (typeof j?.detail === "string" && j.detail) ||
      r.statusText ||
      "Request failed";
    const fields = j?.fields && typeof j.fields === "object" ? (j.fields as Record<string, string>) : undefined;
    throw new ApiError(msg, r.status, fields);
  }
  return j as T;
}

export interface EngineBacktestPayload {
  strategy: string;
  data_source: "SYNTHETIC_GBM";
  seed: number;
  bars?: number;
  metrics: {
    net_profit: number;
    win_rate: number;
    drawdown: number;
    profit_factor: number;
    sharpe: number;
    sortino: number;
    calmar: number;
    expectancy: number;
    trade_count: number;
    avg_win?: number;
    avg_loss?: number;
  };
  trades: Array<{
    id: string | number;
    symbol: string;
    direction: string;
    qty: number;
    entry_time: string;
    exit_time: string;
    entry_price: number;
    exit_price: number;
    pnl: number;
    exit_reason: string;
  }>;
  equity_curve: Array<{ time: string; equity: number }>;
}

export function toBtResult(res: EngineBacktestPayload, params: BtParams): BtResult {
  const trades: Trade[] = res.trades.map((t, i) => {
    const side: "LONG" | "SHORT" = t.direction === "SELL" || t.direction === "SHORT" ? "SHORT" : "LONG";
    const mult = side === "LONG" ? 1 : -1;
    const pts = Math.round((t.exit_price - t.entry_price) * mult * 100) / 100;
    const reasonNorm: "TARGET" | "STOP" | "TIME" =
      t.exit_reason.includes("STOP") ? "STOP" : t.exit_reason.includes("TARGET") ? "TARGET" : "TIME";
    return {
      id: i + 1,
      entryT: new Date(t.entry_time).getTime(),
      exitT: new Date(t.exit_time).getTime(),
      side,
      contract: t.symbol,
      entry: t.entry_price,
      exit: t.exit_price,
      qty: t.qty,
      pts,
      pnl: t.pnl,
      cost: params.brokerage,
      reason: reasonNorm,
    };
  });

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const grossProfit = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const avgWinPts = wins.length ? wins.reduce((s, t) => s + t.pts, 0) / wins.length : 0;
  const avgLossPts = losses.length ? Math.abs(losses.reduce((s, t) => s + t.pts, 0) / losses.length) : 0;

  return {
    seed: res.seed,
    data_source: res.data_source,
    bars: res.bars ?? res.equity_curve.length * 10,
    params,
    metrics: {
      netProfit: res.metrics.net_profit,
      winRate: res.metrics.win_rate,
      maxDrawdownPct: res.metrics.drawdown,
      maxDrawdownAbs: Math.round((params.capital * res.metrics.drawdown) / 100),
      profitFactor: res.metrics.profit_factor,
      sharpe: res.metrics.sharpe,
      sortino: res.metrics.sortino,
      calmar: res.metrics.calmar,
      expectancy: res.metrics.expectancy,
      avgRR: avgLossPts > 0 ? Math.round((avgWinPts / avgLossPts) * 100) / 100 : 1.0,
      trades: res.metrics.trade_count,
      wins: wins.length,
      losses: losses.length,
      grossProfit,
      grossLoss,
    },
    equity: res.equity_curve.map((e) => ({ t: new Date(e.time).getTime(), v: e.equity })),
    trades,
    logs: trades.slice(0, 80).map((t) => ({
      t: t.entryT,
      msg: `${t.side} ${t.contract} @ ${t.entry.toFixed(1)} -> ${t.exit.toFixed(1)} (${t.reason}, ₹${t.pnl.toFixed(0)})`,
    })),
  };
}
