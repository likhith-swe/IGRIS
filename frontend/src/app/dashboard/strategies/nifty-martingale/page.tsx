"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HBars, HeatGrid, LineChart } from "@/components/charts";
import { Chip, Kpi, KpiGrid, Notice, PageHead, Panel, Seg, Table, Toggle } from "@/components/ui";
import { MONTHS } from "@/lib/demo";
import { cx, inr, num, pct, tone } from "@/lib/format";
import { mulberry32 } from "@/lib/rng";

const QTY = 65;
const PTS = 20;
type TRow = { n: number; step: number; lots: number; res: "WIN" | "LOSS" | "STOP-OUT"; pnl: number };
type View = "live" | "backtest" | "grid" | "matrix" | "dd" | "heat";

/* ───────── 25 indicators ───────── */
type Sig = "BUY" | "SELL" | "NEUTRAL";
const GROUPS: { name: string; items: [string, number][] }[] = [
  { name: "Trend", items: [["EMA 9/21 cross", 6], ["EMA 50/200", 5], ["Supertrend", 6], ["ADX / DMI", 5], ["Ichimoku cloud", 6]] },
  { name: "Momentum", items: [["RSI 14", 5], ["MACD", 5], ["Stochastic", 5], ["CCI", 4], ["ROC", 5]] },
  { name: "Volatility", items: [["Bollinger %B", 4], ["ATR regime", 4], ["Keltner", 3], ["India VIX trend", 4], ["Donchian", 3]] },
  { name: "Volume", items: [["VWAP position", 4], ["OBV", 3], ["MFI", 3], ["Chaikin MF", 2], ["Volume osc.", 3]] },
  { name: "Pattern", items: [["Engulfing", 3], ["Pin bar", 3], ["Inside bar", 3], ["Double-candle", 3], ["Opening range", 3]] },
];
const SEED_SIG: Sig[] = ["BUY", "BUY", "NEUTRAL", "BUY", "SELL", "BUY", "NEUTRAL", "SELL", "BUY", "BUY", "NEUTRAL", "BUY", "SELL", "NEUTRAL", "BUY", "BUY", "BUY", "NEUTRAL", "SELL", "BUY", "NEUTRAL", "BUY", "NEUTRAL", "BUY", "NEUTRAL"];

/* ───────── 2.5-year simulation ───────── */
function simulate(p: number, seed: number) {
  const r = mulberry32(seed);
  const days = 630;
  let step = 1;
  let eq = 0;
  let peak = 0;
  let dd = 0;
  let streak = 0;
  let worst = 0;
  let wins = 0;
  let losses = 0;
  let exhaust = 0;
  let gp = 0;
  let gl = 0;
  const curve: number[] = [0];
  for (let d = 0; d < days; d++) {
    for (let k = 0; k < 3; k++) {
      const lots = 2 ** (step - 1);
      if (r() < p) {
        const v = lots * QTY * PTS;
        eq += v; gp += v; wins++; streak = 0; step = 1;
      } else {
        const v = lots * QTY * PTS;
        eq -= v; gl += v; losses++; streak++; worst = Math.max(worst, streak);
        step++;
        if (step > 4) { step = 1; exhaust++; }
      }
      peak = Math.max(peak, eq);
      dd = Math.max(dd, peak - eq);
    }
    curve.push(eq);
  }
  return { curve, eq, dd, worst, wins, losses, exhaust, pf: gl ? gp / gl : 0, days };
}

export default function Martingale() {
  const [view, setView] = useState<View>("live");
  const [ai, setAi] = useState(true);

  /* live session */
  const [step, setStep] = useState(1);
  const [pnl, setPnl] = useState(0);
  const [trades, setTrades] = useState<TRow[]>([]);
  const n = useRef(1);
  const trade = (win: boolean) => {
    const lots = 2 ** (step - 1);
    const v = lots * QTY * PTS;
    const exhausted = !win && step >= 4;
    setPnl((x) => x + (win ? v : -v));
    const row: TRow = { n: n.current++, step, lots, res: win ? "WIN" : exhausted ? "STOP-OUT" : "LOSS", pnl: win ? v : -v };
    setTrades((t) => [row, ...t].slice(0, 40));
    setStep(win || exhausted ? 1 : step + 1);
  };
  const auto = () => {
    let s = step;
    let acc = 0;
    const out: TRow[] = [];
    for (let i = 0; i < 10; i++) {
      const lots = 2 ** (s - 1);
      const v = lots * QTY * PTS;
      const win = Math.random() < 0.58;
      const ex = !win && s >= 4;
      acc += win ? v : -v;
      out.unshift({ n: n.current++, step: s, lots, res: win ? "WIN" : ex ? "STOP-OUT" : "LOSS", pnl: win ? v : -v });
      s = win || ex ? 1 : s + 1;
    }
    setStep(s);
    setPnl((x) => x + acc);
    setTrades((t) => [...out, ...t].slice(0, 40));
  };

  /* consensus grid */
  const [sigs, setSigs] = useState<Sig[]>(SEED_SIG);
  useEffect(() => {
    const id = setInterval(() => setSigs((s) => { const c = [...s]; const i = Math.floor(Math.random() * 25); c[i] = (["BUY", "SELL", "NEUTRAL"] as Sig[])[Math.floor(Math.random() * 3)]; return c; }), 2200);
    return () => clearInterval(id);
  }, []);
  const flat = GROUPS.flatMap((g) => g.items.map(([name, w]) => ({ g: g.name, name, w })));
  const score = flat.reduce((s, it, i) => s + it.w * (sigs[i] === "BUY" ? 1 : sigs[i] === "SELL" ? -1 : 0), 0);
  const verdict = score >= 25 ? "BUY CONSENSUS" : score <= -25 ? "SELL CONSENSUS" : "NO CONSENSUS · STAND ASIDE";

  const sim = useMemo(() => simulate(0.56, 2024), []);
  const monthly = useMemo(() => {
    const rows: (number | null)[][] = [];
    for (let y = 0; y < 3; y++) {
      const row: (number | null)[] = [];
      for (let m = 0; m < 12; m++) {
        const idx = y * 12 + m;
        if (idx >= 30) { row.push(null); continue; }
        const a = Math.floor((idx * sim.days) / 30);
        const b = Math.floor(((idx + 1) * sim.days) / 30);
        row.push(((sim.curve[b] - sim.curve[a]) / 1_000_000) * 100);
      }
      rows.push(row);
    }
    return rows;
  }, [sim]);
  const ytd = monthly.map((r) => r.reduce<number>((s, v) => s + (v ?? 0), 0));
  const matrix = [1, 2, 3, 4].map((s) => {
    const lots = 2 ** (s - 1);
    const q = lots * QTY;
    const cum = [...Array(s)].reduce((a, _, i) => a + 2 ** i * QTY * PTS, 0);
    return { s, lots, q, prem: q * 120, risk: q * PTS, cum, win: q * PTS, net: q * PTS - (cum - q * PTS) };
  });

  return (
    <>
      <PageHead idx="13 · Simulate" title={<>Martingale <em className="text-mute">AI</em></>} kicker="A ×2 lot ladder (1 → 2 → 4 → 8) gated by a 25-indicator consensus. A ladder only works until it runs out of rungs — the matrices below show exactly where." sim>
        <Toggle on={ai} onChange={setAi} label={ai ? "AI executor on" : "AI executor off"} />
      </PageHead>

      <div data-r className="mb-6 overflow-x-auto">
        <Seg value={view} onChange={setView} options={[
          { value: "live", label: "Fresh live session" }, { value: "backtest", label: "2.5-yr backtest" }, { value: "grid", label: "Consensus grid" },
          { value: "matrix", label: "×2 recovery matrix" }, { value: "dd", label: "Drawdown recovery" }, { value: "heat", label: "Monthly heatmap" },
        ]} />
      </div>
      {!ai && <div className="mb-4"><Notice tone="warn">AI executor is off. The consensus gate is bypassed and the session simulator is locked.</Notice></div>}

      {view === "live" && (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <Panel title="Lot ladder" idx="A" right={<Chip tone="ember">FRESH 0 · ₹0 START</Chip>}>
            <div className="grid grid-cols-4 gap-px border border-line bg-line">
              {[1, 2, 3, 4].map((s) => (
                <div key={s} className={cx("p-4 transition-colors", s === step ? "bg-ember text-on-ember" : "bg-panel")}>
                  <div className="lbl !text-inherit opacity-70">Step {s}</div>
                  <div className="disp mt-3 text-[56px] leading-none">{2 ** (s - 1)}</div>
                  <div className="num mt-2 text-[11px] opacity-70">{2 ** (s - 1) * QTY} qty</div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button className="btn btn-sm" disabled={!ai} onClick={() => trade(true)}>Simulate win (+{PTS} pts)</button>
              <button className="btn btn-sm btn-danger" disabled={!ai} onClick={() => trade(false)}>Simulate loss (−{PTS} pts)</button>
              <button className="btn btn-sm" disabled={!ai} onClick={auto}>Auto ×10 @ 58%</button>
              <button className="btn btn-sm" onClick={() => { setStep(1); setPnl(0); setTrades([]); }}>Reset</button>
            </div>
            <KpiGrid cols={3} className="mt-5">
              <Kpi label="Session PnL" value={inr(pnl, { sign: true })} tone={tone(pnl)} />
              <Kpi label="Next lots" value={`${2 ** (step - 1)} lots`} sub={`${2 ** (step - 1) * QTY} qty · risk ${inr(2 ** (step - 1) * QTY * PTS)}`} />
              <Kpi label="Trades" value={trades.length} />
            </KpiGrid>
            {step === 4 && <div className="mt-4"><Notice tone="loss">Final rung. A loss now ends the ladder with a stop-out of {inr(8 * QTY * PTS)} and resets to step 1.</Notice></div>}
          </Panel>
          <Panel title="Session trades" idx="B" flush>
            <div className="max-h-[420px] overflow-y-auto">
              <Table>
                <thead><tr><th>#</th><th>Step</th><th>Lots</th><th>Result</th><th className="r">PnL</th></tr></thead>
                <tbody>
                  {trades.map((t) => <tr key={t.n}><td className="text-faint">{t.n}</td><td>{t.step}</td><td>{t.lots}</td><td className={t.res === "WIN" ? "text-gain" : "text-loss"}>{t.res}</td><td className={cx("r", tone(t.pnl))}>{inr(t.pnl, { sign: true })}</td></tr>)}
                  {!trades.length && <tr><td colSpan={5} className="text-faint">No trades — a fresh session starts at ₹0.</td></tr>}
                </tbody>
              </Table>
            </div>
          </Panel>
        </div>
      )}

      {view === "backtest" && (
        <>
          <div className="mb-3"><Chip tone="warn">SIMULATED DEMO · seeded synthetic outcomes · p(win)=56% · 3 trades/day · 630 sessions</Chip></div>
          <KpiGrid cols={4} className="mb-4">
            <Kpi big label="Total PnL" value={inr(sim.eq, { sign: true })} tone={tone(sim.eq)} sub={`1 base lot × ${QTY} qty`} />
            <Kpi label="Win rate" value={pct((sim.wins / (sim.wins + sim.losses)) * 100, 1)} sub={`${sim.wins}W · ${sim.losses}L`} />
            <Kpi label="Max drawdown" value={inr(sim.dd)} tone="text-loss" sub="peak-to-trough, ₹" />
            <Kpi label="Profit factor" value={num(sim.pf)} />
            <Kpi label="Longest loss streak" value={sim.worst} sub="consecutive trades" />
            <Kpi label="Ladder exhaustions" value={sim.exhaust} sub="4 straight losses" tone="text-warn" />
            <Kpi label="Trades" value={(sim.wins + sim.losses).toLocaleString("en-IN")} />
            <Kpi label="Window" value="2.5 years" sub="630 sessions" />
          </KpiGrid>
          <Panel title="Cumulative PnL" idx="A">
            <LineChart height={280} series={[{ name: "PnL", data: sim.curve, fill: true, color: "var(--ember)" }]} xLabels={sim.curve.map((_, i) => `Day ${i}`)} yFmt={(v) => `${(v / 1e5).toFixed(1)}L`} baseline={0} />
          </Panel>
        </>
      )}

      {view === "grid" && (
        <>
          <KpiGrid cols={3} className="mb-4">
            <Kpi big label="Consensus score" value={`${score > 0 ? "+" : ""}${score}`} tone={tone(score)} sub="range −100 … +100" />
            <Kpi label="Verdict" value={<span className={cx("text-[16px]", score >= 25 ? "text-gain" : score <= -25 ? "text-loss" : "text-warn")}>{verdict}</span>} sub="live-ticking demo signals" />
            <Kpi label="Gate" value={ai ? (Math.abs(score) >= 25 ? "OPEN" : "CLOSED") : "BYPASSED"} sub="needs |score| ≥ 25" />
          </KpiGrid>
          <div className="grid gap-4 lg:grid-cols-5">
            {GROUPS.map((g, gi) => {
              const base = GROUPS.slice(0, gi).reduce((s, x) => s + x.items.length, 0);
              const sub = g.items.reduce((s, [, w], i) => s + w * (sigs[base + i] === "BUY" ? 1 : sigs[base + i] === "SELL" ? -1 : 0), 0);
              const tw = g.items.reduce((s, [, w]) => s + w, 0);
              return (
                <Panel key={g.name} title={g.name} idx={`${tw}%`} right={<span className={cx("num text-[11px]", tone(sub))}>{sub > 0 ? "+" : ""}{sub}</span>} flush>
                  <ul>
                    {g.items.map(([name, w], i) => {
                      const sg = sigs[base + i];
                      return (
                        <li key={name} className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5 text-[12px] last:border-b-0">
                          <span className="min-w-0 truncate">{name} <span className="num text-faint">{w}</span></span>
                          <Chip tone={sg === "BUY" ? "gain" : sg === "SELL" ? "loss" : undefined}>{sg}</Chip>
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              );
            })}
          </div>
        </>
      )}

      {view === "matrix" && (
        <Panel title="×2 martingale recovery matrix" idx="A" flush>
          <Table>
            <thead><tr><th>Step</th><th className="r">Lots</th><th className="r">Qty</th><th className="r">Premium outlay @ ₹120</th><th className="r">Stop-loss risk</th><th className="r">Cumulative loss if stopped</th><th className="r">Profit if win</th><th className="r">Net after recovery</th></tr></thead>
            <tbody>
              {matrix.map((m) => (
                <tr key={m.s}><td>{m.s}</td><td className="r">{m.lots}</td><td className="r">{m.q}</td><td className="r">{inr(m.prem)}</td><td className="r text-loss">{inr(m.risk)}</td><td className="r text-loss">{inr(m.cum)}</td><td className="r text-gain">{inr(m.win)}</td><td className="r">{inr(m.net, { sign: true })}</td></tr>
              ))}
            </tbody>
          </Table>
          <div className="space-y-3 border-t border-line p-4 text-[12.5px] leading-relaxed text-mute">
            <p>Whatever rung wins, the net is always one base win ({inr(QTY * PTS)}) — the ladder trades small, frequent gains for rare, large losses.</p>
            <p>At a 58% win rate, four consecutive losses occur with probability (0.42)⁴ = <span className="num text-ink">3.11%</span> per cycle, a {inr(matrix[3].cum)} hit that wipes roughly {Math.round(matrix[3].cum / (QTY * PTS))} base wins.</p>
          </div>
        </Panel>
      )}

      {view === "dd" && (
        <Panel title="Drawdown recovery" idx="A" flush>
          <Table>
            <thead><tr><th className="r">Drawdown</th><th className="r">Capital left (of ₹10,00,000)</th><th className="r">Loss</th><th className="r">Gain needed to recover</th><th className="r">Months @ 2.1%/mo</th></tr></thead>
            <tbody>
              {[5, 10, 15, 20, 25, 30, 40, 50].map((d) => {
                const f = d / 100;
                return (
                  <tr key={d}><td className="r text-loss">−{d}%</td><td className="r">{inr(1_000_000 * (1 - f))}</td><td className="r">{inr(1_000_000 * f)}</td><td className="r">{pct((f / (1 - f)) * 100, 1)}</td><td className="r">{num(Math.log(1 / (1 - f)) / Math.log(1.021), 1)}</td></tr>
                );
              })}
            </tbody>
          </Table>
          <p className="border-t border-line p-4 text-[12px] text-mute">Recovery is asymmetric: a 50% drawdown needs a 100% gain. Sizing up after losses compounds this asymmetry.</p>
        </Panel>
      )}

      {view === "heat" && (
        <Panel title="Monthly return heatmap · % of ₹10,00,000" idx="A" right={<Chip tone="warn">SIMULATED DEMO</Chip>}>
          <HeatGrid rows={["2024", "2025", "2026"]} cols={[...MONTHS, "YTD"]} values={monthly.map((r, i) => [...r, ytd[i]])} fmt={(v) => v.toFixed(1)} rowW={56} cell={44} hotCol="YTD" />
          <div className="mt-6"><HBars data={ytd.map((v, i) => ({ label: ["2024", "2025", "2026 (H1)"][i], value: v }))} fmt={(v) => pct(v, 1, true)} labelW={90} /></div>
        </Panel>
      )}
    </>
  );
}
