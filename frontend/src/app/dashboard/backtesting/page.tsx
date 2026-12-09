"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { LineChart } from "@/components/charts";
import { Chip, Field, Kpi, KpiGrid, Notice, PageHead, Panel, Spinner, Table } from "@/components/ui";
import { ApiError, EngineBacktestPayload, api, toBtResult } from "@/lib/api";
import { cx, inr, istDate, num, pct, tone } from "@/lib/format";
import type { BtParams, BtResult } from "@/lib/quant";
import { INSTRUMENTS, TIMEFRAMES } from "@/lib/templates";
import { useStrategies } from "@/lib/use-strategies";

export default function Backtesting() {
  const { all } = useStrategies();
  const [sid, setSid] = useState("tpl-igris-double-candle");
  const [f, setF] = useState({ instrument: "NIFTY", timeframe: "5m", start: "2025-01-01", end: "2025-06-30", capital: "1000000", slippage: "0.5", brokerage: "20", lots: "1", seed: "" });
  const [res, setRes] = useState<BtResult | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState(25);
  const strat = all.find((s) => s.id === sid) ?? all[0];
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  function pick(id: string) {
    setSid(id);
    const s = all.find((x) => x.id === id);
    if (s) setF((p) => ({ ...p, instrument: s.instrument, timeframe: s.timeframe }));
  }

  async function run(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrs({});
    setMsg(null);
    const localErrs: Record<string, string> = {};
    if (!f.start) localErrs.start = "Required";
    if (!f.end) localErrs.end = "Required";
    if (f.start && f.end && f.end < f.start) localErrs.end = "End date must be on or after start date.";
    if (!(Number(f.capital) >= 1000)) localErrs.capital = "Capital must be at least ₹1,000.";
    if (Object.keys(localErrs).length) {
      setErrs(localErrs);
      setBusy(false);
      return;
    }

    const btParams: BtParams = {
      kind: strat?.category ?? "MOMENTUM",
      options: strat?.category === "OPTIONS",
      direction: strat?.direction ?? "BOTH",
      target: strat?.targetPts ?? 40,
      stop: strat?.stopLossPts ?? 20,
      instrument: f.instrument,
      timeframe: f.timeframe,
      start: f.start,
      end: f.end,
      capital: Number(f.capital),
      slippage: Number(f.slippage),
      brokerage: Number(f.brokerage),
      lots: Number(f.lots),
      seed: f.seed === "" ? undefined : Number(f.seed),
    };

    try {
      const payload = await api<EngineBacktestPayload>("/engine/backtest", {
        body: {
          strategy_name: strat?.name ?? "IGRIS",
          params: {
            target: btParams.target,
            stop_loss: btParams.stop,
            position_size: btParams.lots,
            direction: btParams.direction,
          },
          start_date: btParams.start,
          end_date: btParams.end,
          initial_capital: btParams.capital,
          slippage: btParams.slippage,
          brokerage: btParams.brokerage,
          symbol: btParams.instrument,
          timeframe: btParams.timeframe,
          seed: btParams.seed,
        },
      });
      setRes(toBtResult(payload, btParams));
      setRows(25);
    } catch (x) {
      const a = x as ApiError;
      setErrs(a.fields ?? {});
      setMsg(a.message);
    } finally {
      setBusy(false);
    }
  }

  const m = res?.metrics;
  return (
    <>
      <PageHead idx="07 · Research" title={<>Historical <em className="text-mute">backtest</em></>} kicker="Deterministic runs on seeded geometric-Brownian-motion candles. Same seed, same result — every time. Synthetic data has no real market edge.">
        <Link href="/dashboard/backtesting/validation" className="btn">Validation lab →</Link>
      </PageHead>

      <form onSubmit={run} noValidate className="mb-4">
        <Panel title="Run configuration" idx="A" bodyClass="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Strategy" className="lg:col-span-2">
            <select className="inp" value={sid} onChange={(e) => pick(e.target.value)}>
              {all.filter((s) => !s.href).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Instrument"><select className="inp" value={f.instrument} onChange={set("instrument")}>{INSTRUMENTS.map((o) => <option key={o}>{o}</option>)}</select></Field>
          <Field label="Timeframe"><select className="inp" value={f.timeframe} onChange={set("timeframe")}>{TIMEFRAMES.map((o) => <option key={o}>{o}</option>)}</select></Field>
          <Field label="Start date" error={errs.start}><input className="inp" type="date" value={f.start} onChange={set("start")} /></Field>
          <Field label="End date" error={errs.end}><input className="inp" type="date" value={f.end} onChange={set("end")} /></Field>
          <Field label="Initial capital (₹)" error={errs.capital}><input className="inp" type="number" min={10000} value={f.capital} onChange={set("capital")} /></Field>
          <Field label="Lots"><input className="inp" type="number" min={1} value={f.lots} onChange={set("lots")} /></Field>
          <Field label="Slippage (pts / side)"><input className="inp" type="number" step="any" min={0} value={f.slippage} onChange={set("slippage")} /></Field>
          <Field label="Brokerage (₹ / order)"><input className="inp" type="number" step="any" min={0} value={f.brokerage} onChange={set("brokerage")} /></Field>
          <Field label="Seed (optional)"><input className="inp" type="number" value={f.seed} onChange={set("seed")} placeholder="auto" /></Field>
          <div className="flex items-end justify-end lg:col-span-1">
            <button className="btn btn-solid w-full !py-3" disabled={busy}>{busy ? "Running…" : "Run backtest →"}</button>
          </div>
        </Panel>
      </form>
      {msg && <div className="mb-4"><Notice tone="loss">{msg}</Notice></div>}
      {busy && <div className="mb-4"><Spinner label="Generating candles and running engine" /></div>}

      {res && m && (
        <>
          <div data-r className="mb-3 flex flex-wrap items-center gap-3">
            <Chip tone="ember">SEED {res.seed}</Chip>
            <Chip tone="warn">data_source: {res.data_source}</Chip>
            <Chip>{res.bars.toLocaleString("en-IN")} bars</Chip>
            <Chip>{m.trades} trades</Chip>
          </div>
          {res.note && <div className="mb-3"><Notice tone="warn">{res.note}</Notice></div>}
          <KpiGrid cols={4} className="mb-4">
            <Kpi big label="Net profit" value={inr(m.netProfit, { sign: true })} tone={tone(m.netProfit)} />
            <Kpi label="Win rate" value={pct(m.winRate, 1)} sub={`${m.wins}W · ${m.losses}L`} />
            <Kpi label="Max drawdown" value={pct(m.maxDrawdownPct)} sub={inr(m.maxDrawdownAbs)} tone="text-loss" />
            <Kpi label="Profit factor" value={num(m.profitFactor)} />
            <Kpi label="Sharpe" value={num(m.sharpe)} />
            <Kpi label="Sortino" value={num(m.sortino)} />
            <Kpi label="Calmar" value={num(m.calmar)} />
            <Kpi label="Expectancy" value={inr(m.expectancy, { sign: true })} tone={tone(m.expectancy)} sub="per trade" />
          </KpiGrid>
          <Panel title="Equity curve" idx="B" className="mb-4">
            <LineChart height={280} baseline={res.params.capital} series={[{ name: "Equity", data: res.equity.map((e) => e.v), fill: true, color: "var(--ember)" }]} xLabels={res.equity.map((e) => istDate(e.t))} yFmt={(n) => `${(n / 1e5).toFixed(2)}L`} />
          </Panel>
          <Panel title="Trades ledger" idx="C" flush right={<span className="num text-[11px] text-mute">showing {Math.min(rows, res.trades.length)} of {res.trades.length}</span>}>
            <Table>
              <thead><tr><th>#</th><th>Entry</th><th>Exit</th><th>Side</th><th>Contract</th><th className="r">Entry px</th><th className="r">Exit px</th><th className="r">Qty</th><th className="r">Pts</th><th>Reason</th><th className="r">PnL</th></tr></thead>
              <tbody>
                {res.trades.slice(0, rows).map((t) => (
                  <tr key={t.id}>
                    <td className="text-faint">{t.id}</td>
                    <td className="text-mute">{new Date(t.entryT + 5.5 * 3600e3).toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="text-mute">{new Date(t.exitT + 5.5 * 3600e3).toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className={t.side === "LONG" ? "text-gain" : "text-loss"}>{t.side}</td>
                    <td>{t.contract}</td>
                    <td className="r">{num(t.entry)}</td><td className="r">{num(t.exit)}</td><td className="r">{t.qty}</td>
                    <td className={cx("r", tone(t.pts))}>{num(t.pts)}</td>
                    <td className="text-mute">{t.reason}</td>
                    <td className={cx("r", tone(t.pnl))}>{inr(t.pnl, { sign: true, d: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {rows < res.trades.length && <div className="border-t border-line p-3 text-center"><button className="btn btn-sm" onClick={() => setRows((r) => r + 50)}>Show 50 more</button></div>}
          </Panel>
        </>
      )}
    </>
  );
}
