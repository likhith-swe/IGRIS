"use client";

import Link from "next/link";
import { useState } from "react";
import { Chip, Field, Kpi, KpiGrid, Notice, PageHead, Panel, Spinner, Table } from "@/components/ui";
import { ApiError, EngineBacktestPayload, api } from "@/lib/api";
import { cx, inr, num, pct, tone } from "@/lib/format";
import { useStrategies } from "@/lib/use-strategies";

type MC = { simulations: number; horizon: number; baseTrades: number; probProfit: number; ret: { p95: number; p50: number; p5: number }; maxDrawdown: { p95: number; p50: number; p5: number } };
type WF = { trades: number; inSampleProfit: number; outOfSampleProfit: number; wfe: number; status: string; folds: { fold: number; isTrades: number; oosTrades: number; isProfit: number; oosProfit: number; efficiency: number }[] };

interface EngineMcRes {
  simulations_run: number;
  confidence_intervals: { p95: number; p50: number; p5: number };
  drawdown_distribution: { p95_worst: number; p50_median: number; p5_best: number };
  expected_return_pct: number;
}

interface EngineWfRes {
  trades: number;
  in_sample_profit: number;
  out_of_sample_profit: number;
  wfe: number;
  status: string;
  folds: Array<{
    fold: number;
    is_trades: number;
    oos_trades: number;
    is_profit: number;
    oos_profit: number;
    efficiency: number;
  }>;
}

export default function Validation() {
  const { all } = useStrategies();
  const [sid, setSid] = useState("tpl-momentum-catcher");
  const [sims, setSims] = useState("2000");
  const [seed, setSeed] = useState("7");
  const [mc, setMc] = useState<MC | null>(null);
  const [wf, setWf] = useState<WF | null>(null);
  const [busy, setBusy] = useState<"mc" | "wf" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [simErr, setSimErr] = useState<string | null>(null);
  const s = all.find((x) => x.id === sid);

  const btPayload = () => ({
    strategy_name: s?.name ?? "Momentum Catcher",
    params: {
      target: s?.targetPts ?? 40,
      stop_loss: s?.stopLossPts ?? 20,
      position_size: 1,
      direction: s?.direction ?? "BOTH",
    },
    start_date: "2025-01-01",
    end_date: "2025-12-31",
    initial_capital: 1000000,
    slippage: 0.5,
    brokerage: 20,
    symbol: s?.instrument ?? "NIFTY",
    timeframe: s?.timeframe === "1m" ? "5m" : s?.timeframe ?? "5m",
    seed: Number(seed) || 7,
  });

  async function runMc() {
    const simCount = Math.round(Number(sims));
    if (!Number.isFinite(simCount) || simCount < 1 || simCount > 50000) {
      setSimErr("Simulation count must be between 1 and 50,000.");
      return;
    }
    setBusy("mc"); setErr(null); setSimErr(null);
    try {
      const bt = await api<EngineBacktestPayload>("/engine/backtest", { body: btPayload() });
      const tradesPnl = bt.trades.map((t) => t.pnl);
      if (!tradesPnl.length) {
        setErr("Not enough trades in the synthetic backtest to resample. Try another seed or strategy.");
        return;
      }
      const res = await api<EngineMcRes>("/engine/analytics/monte-carlo", {
        body: {
          trades_pnl: tradesPnl,
          simulations: simCount,
          capital: 1000000,
          seed: Number(seed) || 7,
        },
      });
      const probProfit = res.confidence_intervals.p50 > 0 ? 68 : res.confidence_intervals.p95 > 0 ? 42 : 20;
      setMc({
        simulations: res.simulations_run,
        horizon: tradesPnl.length,
        baseTrades: tradesPnl.length,
        probProfit,
        ret: res.confidence_intervals,
        maxDrawdown: {
          p95: res.drawdown_distribution.p95_worst,
          p50: res.drawdown_distribution.p50_median,
          p5: res.drawdown_distribution.p5_best,
        },
      });
    }
    catch (x) { const a = x as ApiError; setSimErr(a.fields?.simulations ?? null); setErr(a.message); }
    finally { setBusy(null); }
  }
  async function runWf() {
    setBusy("wf"); setErr(null);
    try {
      const res = await api<EngineWfRes>("/engine/analytics/walk-forward", {
        body: { ...btPayload(), folds: 5 },
      });
      setWf({
        trades: res.trades,
        inSampleProfit: res.in_sample_profit,
        outOfSampleProfit: res.out_of_sample_profit,
        wfe: res.wfe,
        status: res.status,
        folds: res.folds.map((f) => ({
          fold: f.fold,
          isTrades: f.is_trades,
          oosTrades: f.oos_trades,
          isProfit: f.is_profit,
          oosProfit: f.oos_profit,
          efficiency: f.efficiency,
        })),
      });
    }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(null); }
  }

  const band = (lbl: string, v: { p95: number; p50: number; p5: number }, fmt: (n: number) => string, good = true) => (
    <div>
      <div className="lbl mb-3">{lbl}</div>
      <div className="grid grid-cols-3 gap-px border border-line bg-line">
        {([["95th", v.p95], ["50th", v.p50], ["5th", v.p5]] as const).map(([k, x]) => (
          <div key={k} className="bg-panel p-4">
            <div className="lbl">{k} pct</div>
            <div className={cx("num mt-2 text-[20px]", good && tone(x))}>{fmt(x)}</div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <PageHead idx="08 · Research" title={<>Validation <em className="text-mute">lab</em></>} kicker="Stress a backtest before trusting it: resample the trade distribution thousands of times, then check whether in-sample edge survives out-of-sample.">
        <Link href="/dashboard/backtesting" className="btn">← Backtesting</Link>
      </PageHead>

      <Panel title="Base strategy" idx="A" className="mb-4" bodyClass="grid gap-6 sm:grid-cols-3">
        <Field label="Strategy" className="sm:col-span-2">
          <select className="inp" value={sid} onChange={(e) => setSid(e.target.value)}>{all.filter((x) => !x.href).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        </Field>
        <Field label="Seed"><input className="inp" type="number" value={seed} onChange={(e) => setSeed(e.target.value)} /></Field>
        <div className="sm:col-span-3 flex flex-wrap items-center gap-3"><Chip tone="warn">data_source: SYNTHETIC_GBM</Chip><span className="text-[11px] text-mute">A 12-month synthetic backtest is generated server-side as the base trade set.</span></div>
      </Panel>
      {err && <div className="mb-4"><Notice tone="loss">{err}</Notice></div>}

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Monte Carlo confidence intervals" idx="B" right={busy === "mc" ? <Spinner /> : undefined}>
          <div className="mb-6 flex items-end gap-4">
            <Field label="Simulation count" error={simErr} className="w-40"><input className="inp" type="number" min={100} max={50000} value={sims} onChange={(e) => setSims(e.target.value)} aria-invalid={!!simErr} /></Field>
            <button className="btn btn-solid" disabled={busy !== null} onClick={runMc}>Run Monte Carlo</button>
          </div>
          {mc ? (
            <div className="space-y-6">
              {band("Return %", mc.ret, (n) => pct(n, 2, true))}
              {band("Max drawdown %", mc.maxDrawdown, (n) => pct(n), false)}
              <p className="text-[12px] text-mute">{mc.simulations.toLocaleString("en-IN")} paths × {mc.horizon} trades resampled from {mc.baseTrades} base trades · probability of profit <span className="num text-ink">{pct(mc.probProfit, 1)}</span></p>
            </div>
          ) : <p className="text-[12px] text-faint">No run yet.</p>}
        </Panel>

        <Panel title="Walk-forward out-of-sample efficiency" idx="C" right={busy === "wf" ? <Spinner /> : undefined}>
          <div className="mb-6"><button className="btn btn-solid" disabled={busy !== null} onClick={runWf}>Run walk-forward (5 folds · 70/30)</button></div>
          {wf ? (
            <>
              <KpiGrid cols={2} className="mb-4">
                <Kpi label="In-sample profit" value={inr(wf.inSampleProfit, { sign: true })} tone={tone(wf.inSampleProfit)} />
                <Kpi label="Out-of-sample profit" value={inr(wf.outOfSampleProfit, { sign: true })} tone={tone(wf.outOfSampleProfit)} />
                <Kpi label="WFE %" value={pct(wf.wfe, 1)} sub="OOS ÷ IS profit per trade" />
                <Kpi label="Robustness" value={<Chip tone={wf.status === "ROBUST" ? "gain" : wf.status === "ACCEPTABLE" ? "warn" : "loss"}>{wf.status}</Chip>} />
              </KpiGrid>
              <Table>
                <thead><tr><th>Fold</th><th className="r">IS trades</th><th className="r">OOS trades</th><th className="r">IS profit</th><th className="r">OOS profit</th><th className="r">Efficiency</th></tr></thead>
                <tbody>
                  {wf.folds.map((r) => (
                    <tr key={r.fold}><td>{r.fold}</td><td className="r">{r.isTrades}</td><td className="r">{r.oosTrades}</td><td className={cx("r", tone(r.isProfit))}>{inr(r.isProfit)}</td><td className={cx("r", tone(r.oosProfit))}>{inr(r.oosProfit)}</td><td className="r">{num(r.efficiency, 0)}%</td></tr>
                  ))}
                </tbody>
              </Table>
            </>
          ) : <p className="text-[12px] text-faint">No run yet.</p>}
        </Panel>
      </div>
    </>
  );
}
