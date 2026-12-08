'use client';

import React, { useState, useRef } from 'react';
import { Activity, Download } from 'lucide-react';
import { bsPrice, roundStrike, type SimTrade, type SimMetrics, type SimLogEntry } from './blackScholes';

interface BacktestSimLabProps {
  simSymbol: string;
  setSimSymbol: (val: string) => void;
  simTgt: number;
  setSimTgt: (val: number) => void;
  simSl: number;
  setSimSl: (val: number) => void;
  simCap: number;
  setSimCap: (val: number) => void;
  simLots: number;
  setSimLots: (val: number) => void;
}

export function BacktestSimLab({
  simSymbol,
  setSimSymbol,
  simTgt,
  setSimTgt,
  simSl,
  setSimSl,
  simCap,
  setSimCap,
  simLots,
  setSimLots,
}: BacktestSimLabProps) {
  const [simIv, setSimIv] = useState(14);
  const [simDte, setSimDte] = useState(5);
  const [simSlip, setSimSlip] = useState(0.5);
  const [simBrok, setSimBrok] = useState(20);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationRan, setSimulationRan] = useState(false);
  const [simTrades, setSimTrades] = useState<SimTrade[]>([]);
  const [simMetrics, setSimMetrics] = useState<SimMetrics>({
    trades: 0,
    winRate: '0%',
    netProfit: 0,
    avgPnL: 0,
    best: 0,
    worst: 0,
  });
  const [simLogs, setSimLogs] = useState<SimLogEntry[]>([]);
  const equityCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const drawEquityCurve = (curve: number[], initialCap: number) => {
    const canvas = equityCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.parentElement?.clientWidth || 900;
    const H = 180;
    canvas.width = W;
    canvas.height = H;
    ctx.clearRect(0, 0, W, H);

    const PAD_L = 50;
    const PAD_R = 15;
    const PAD_T = 15;
    const PAD_B = 25;
    const cW = W - PAD_L - PAD_R;
    const cH = H - PAD_T - PAD_B;
    const vMin = Math.min(...curve) - 500;
    const vMax = Math.max(...curve) + 500;
    const vR = Math.max(1, vMax - vMin);

    const xOf = (i: number) => PAD_L + (i / Math.max(1, curve.length - 1)) * cW;
    const yOf = (v: number) => PAD_T + cH * (1 - (v - vMin) / vR);

    ctx.strokeStyle = 'rgba(100,116,139,0.25)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(PAD_L, yOf(initialCap));
    ctx.lineTo(W - PAD_R, yOf(initialCap));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(curve[0]));
    for (let i = 1; i < curve.length; i++) {
      ctx.lineTo(xOf(i), yOf(curve[i]));
    }
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    for (let i = 0; i <= 3; i++) {
      const v = vMin + (vR * i) / 3;
      ctx.fillText('₹' + Math.round(v).toLocaleString(), 2, yOf(v) + 3);
    }
  };

  const runSimulation = () => {
    setIsSimulating(true);
    setSimulationRan(false);

    const log: SimLogEntry[] = [];
    const pushLog = (ts: string, type: SimLogEntry['type'], msg: string) => {
      log.push({ ts, type, msg });
    };

    const lotSize = simLots * 75;
    const rate = 0.06;
    const step = simSymbol === 'BANKNIFTY' ? 100 : 50;

    pushLog('--:--:--', 'SYS', `Starting seeded 10-day synthetic backtest on ${simSymbol}...`);

    const seededRng = (s: number) => {
      let mask = s;
      return () => {
        mask = (mask * 9301 + 49297) % 233280;
        return mask / 233280;
      };
    };

    interface BarData { t: string; o: number; h: number; l: number; c: number; }
    const simulatedDays: Array<{ date: string; bars: BarData[] }> = [];
    const times = ['09:15', '09:45', '10:15', '10:45', '11:15', '11:45', '12:15', '12:45', '13:15', '13:45', '14:15', '14:45', '15:15'];
    for (let d = 0; d < 10; d++) {
      const rng = seededRng(42 + d * 17);
      let price = 24100 + rng() * 200 - 100;
      const dayBars: BarData[] = times.map((t) => {
        const vol = 40 + rng() * 30;
        const o = price;
        const c = o + (rng() - 0.48) * vol;
        const h = Math.max(o, c) + Math.abs(rng() * vol * 0.4);
        const l = Math.min(o, c) - Math.abs(rng() * vol * 0.4);
        price = c;
        return { t, o, h, l, c };
      });
      simulatedDays.push({ date: `2026-07-${(6 + d).toString().padStart(2, '0')}`, bars: dayBars });
    }

    const trades: SimTrade[] = [];
    let currentEquity = simCap;
    const equityCurve: number[] = [simCap];

    simulatedDays.forEach((day) => {
      const [c1, c2] = day.bars;
      const c1Green = c1.c > c1.o;
      const c2Green = c2.c > c2.o;
      const c1Red = c1.c < c1.o;
      const c2Red = c2.c < c2.o;

      let setup = 'INVALID';
      let level = 0;
      let optType: 'CE' | 'PE' = 'CE';

      if (c1Green && c2Green) {
        setup = 'BEARISH_PUT';
        level = c1.l;
        optType = 'PE';
        pushLog(c2.t, 'SETUP', `${day.date} -> BEARISH_PUT | Level C1 Low: ${level.toFixed(1)}`);
      } else if (c1Red && c2Red) {
        setup = 'BULLISH_CALL';
        level = c1.h;
        optType = 'CE';
        pushLog(c2.t, 'SETUP', `${day.date} -> BULLISH_CALL | Level C1 High: ${level.toFixed(1)}`);
      } else {
        pushLog(c2.t, 'SETUP', `${day.date} -> INVALID | Color divergence`);
        equityCurve.push(currentEquity);
        return;
      }

      let position: { entryTime: string; entryPrem: number } | null = null;
      let tradesToday = 0;

      for (let i = 2; i < day.bars.length; i++) {
        const bar = day.bars[i];
        const tNow = Math.max((simDte - i * (0.5 / 6.5)) / 365, 1e-6);

        if (position !== null) {
          const strike = roundStrike(level, step);
          const premHigh = optType === 'CE' ? bsPrice(bar.h, strike, tNow, simIv / 100, rate, 'CE') : bsPrice(bar.l, strike, tNow, simIv / 100, rate, 'PE');
          const premLow = optType === 'CE' ? bsPrice(bar.l, strike, tNow, simIv / 100, rate, 'CE') : bsPrice(bar.h, strike, tNow, simIv / 100, rate, 'PE');

          let exitPrem: number | null = null;
          let exitReason = '';
          if (bar.t >= '15:15') {
            exitPrem = bsPrice(bar.c, strike, tNow, simIv / 100, rate, optType);
            exitReason = 'EOD_SQUAREOFF';
          } else if (simSl > 0 && premLow <= position.entryPrem - simSl) {
            exitPrem = position.entryPrem - simSl;
            exitReason = 'STOP_LOSS';
          } else if (simTgt > 0 && premHigh >= position.entryPrem + simTgt) {
            exitPrem = position.entryPrem + simTgt;
            exitReason = 'TARGET_REACHED';
          }

          if (exitPrem !== null) {
            const exitNet = exitPrem - simSlip;
            const pnl = Math.round((exitNet - position.entryPrem) * lotSize - 2 * simBrok);
            currentEquity += pnl;
            equityCurve.push(currentEquity);
            trades.push({
              date: day.date,
              setup,
              option_type: optType,
              strike,
              qty: lotSize,
              entry_time: position.entryTime,
              entry_spot: level.toFixed(0),
              entry_premium: position.entryPrem.toFixed(2),
              exit_time: bar.t,
              exit_premium: exitNet.toFixed(2),
              exit_reason: exitReason,
              pnl,
            });
            pushLog(bar.t, 'EXIT', `${optType} ${strike} -> ${exitReason} | PnL: ₹${pnl.toLocaleString()}`);
            position = null;
          }
          continue;
        }

        if (tradesToday === 0 && bar.t >= '10:15' && bar.t <= '14:45') {
          const triggered = (setup === 'BEARISH_PUT' && bar.l <= level) || (setup === 'BULLISH_CALL' && bar.h >= level);
          if (triggered) {
            const strike = roundStrike(level, step);
            const prem = bsPrice(level, strike, tNow, simIv / 100, rate, optType) + simSlip;
            position = { entryTime: bar.t, entryPrem: prem };
            tradesToday++;
            pushLog(bar.t, 'ENTRY', `BUY ${simSymbol} ${strike} ${optType} @ ₹${prem.toFixed(2)}`);
          }
        }
      }

      if (position === null) equityCurve.push(currentEquity);
    });

    const pnls = trades.map((t) => t.pnl);
    const winTrades = pnls.filter((p) => p > 0);
    const netProfit = pnls.reduce((a, b) => a + b, 0);

    setSimTrades(trades);
    setSimMetrics({
      trades: pnls.length,
      winRate: pnls.length ? `${((100 * winTrades.length) / pnls.length).toFixed(1)}%` : '0%',
      netProfit,
      avgPnL: pnls.length ? Math.round(netProfit / pnls.length) : 0,
      best: pnls.length ? Math.max(...pnls) : 0,
      worst: pnls.length ? Math.min(...pnls) : 0,
    });
    setSimLogs(log);
    setIsSimulating(false);
    setSimulationRan(true);
    setTimeout(() => drawEquityCurve(equityCurve, simCap), 0);
  };

  return (
    <div className="space-y-6">
      <div className="card p-6 rounded-lg space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-[#64748b] uppercase tracking-widest">Backtest Simulation Lab</h3>
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 font-mono text-[9px] font-bold">
                SEEDED SYNTHETIC DEMO
              </span>
            </div>
            <p className="text-[11px] text-[#64748b] mt-0.5">
              Deterministic 10-day index replay using Black-Scholes option premium estimation.
            </p>
          </div>

          <button
            onClick={runSimulation}
            disabled={isSimulating}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#7c3aed] text-white font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50"
          >
            <Activity className="w-4 h-4" />
            {isSimulating ? 'SIMULATING...' : 'RUN BACKTEST'}
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-semibold">
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase mb-1">Index</label>
            <select className="w-full input-field p-2.5 rounded-xl text-xs" value={simSymbol} onChange={(e) => setSimSymbol(e.target.value)}>
              <option value="NIFTY">NIFTY 50 (Step 50)</option>
              <option value="BANKNIFTY">BANKNIFTY (Step 100)</option>
            </select>
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase mb-1">Capital (₹)</label>
            <input type="number" className="w-full input-field p-2.5 rounded-xl text-xs font-mono" value={simCap} onChange={(e) => setSimCap(Number(e.target.value))} />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase mb-1">Lots</label>
            <input type="number" className="w-full input-field p-2.5 rounded-xl text-xs font-mono" value={simLots} onChange={(e) => setSimLots(Number(e.target.value))} />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase mb-1">IV %</label>
            <input type="number" className="w-full input-field p-2.5 rounded-xl text-xs font-mono" value={simIv} onChange={(e) => setSimIv(Number(e.target.value))} />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase mb-1">Target Pts</label>
            <input type="number" className="w-full input-field p-2.5 rounded-xl text-xs font-mono text-[#10b981]" value={simTgt} onChange={(e) => setSimTgt(Number(e.target.value))} />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase mb-1">Stop Loss Pts</label>
            <input type="number" className="w-full input-field p-2.5 rounded-xl text-xs font-mono text-[#ef4444]" value={simSl} onChange={(e) => setSimSl(Number(e.target.value))} />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase mb-1">Slippage Pts</label>
            <input type="number" step="0.1" className="w-full input-field p-2.5 rounded-xl text-xs font-mono" value={simSlip} onChange={(e) => setSimSlip(Number(e.target.value))} />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase mb-1">Brokerage (₹)</label>
            <input type="number" className="w-full input-field p-2.5 rounded-xl text-xs font-mono" value={simBrok} onChange={(e) => setSimBrok(Number(e.target.value))} />
          </div>
        </div>

        {simulationRan && (
          <div className="space-y-6 pt-4 border-t border-slate-200">
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
              {[
                { label: 'Total Trades', val: simMetrics.trades, color: 'text-[#1a1a2e]' },
                { label: 'Win Rate %', val: simMetrics.winRate, color: 'text-[#10b981]' },
                { label: 'Net Profit (₹)', val: `₹${simMetrics.netProfit.toLocaleString()}`, color: simMetrics.netProfit >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]' },
                { label: 'Avg Trade PnL', val: `₹${simMetrics.avgPnL.toLocaleString()}`, color: simMetrics.avgPnL >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]' },
                { label: 'Best PnL', val: `+₹${simMetrics.best.toLocaleString()}`, color: 'text-[#10b981]' },
                { label: 'Worst PnL', val: `₹${simMetrics.worst.toLocaleString()}`, color: 'text-[#ef4444]' },
              ].map((stat) => (
                <div key={stat.label} className="border border-slate-200 p-3 rounded-xl">
                  <span className="text-[9px] text-[#64748b] font-bold uppercase block mb-1">{stat.label}</span>
                  <span className={`text-xs font-bold font-mono ${stat.color}`}>{stat.val}</span>
                </div>
              ))}
            </div>

            <div className="border border-slate-200 rounded-xl p-3">
              <canvas ref={equityCanvasRef} className="w-full h-[180px]" />
            </div>

            <div className="bg-slate-900 text-slate-300 rounded-xl p-3 font-mono text-[10px] h-40 overflow-y-auto space-y-1">
              {simLogs.map((item, idx) => (
                <div key={idx} className="flex gap-2">
                  <span className="text-slate-500">{item.ts}</span>
                  <span className="text-amber-400 font-bold">[{item.type}]</span>
                  <span>{item.msg}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {simulationRan && simTrades.length > 0 && (
        <div className="card p-6 rounded-lg space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#64748b] uppercase tracking-widest">Simulation Transaction Ledger</h3>
            <span className="text-[10px] text-[#64748b] flex items-center gap-1"><Download className="w-3.5 h-3.5" /> {simTrades.length} rows</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-bold text-[#64748b] uppercase">
                  <th className="p-2">#</th><th className="p-2">Date</th><th className="p-2">Symbol</th>
                  <th className="p-2 text-right">Entry</th><th className="p-2 text-right">Exit</th>
                  <th className="p-2 text-right">Reason</th><th className="p-2 text-right">Net PnL</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {simTrades.map((t, idx) => (
                  <tr key={idx} className="border-b border-slate-100">
                    <td className="p-2 text-[#64748b]">{idx + 1}</td>
                    <td className="p-2">{t.date}</td>
                    <td className="p-2 font-bold">{simSymbol}{t.strike}{t.option_type}</td>
                    <td className="p-2 text-right">₹{t.entry_premium}</td>
                    <td className="p-2 text-right">₹{t.exit_premium}</td>
                    <td className="p-2 text-right font-sans">{t.exit_reason}</td>
                    <td className={`p-2 text-right font-bold ${t.pnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                      {t.pnl >= 0 ? '+' : ''}₹{t.pnl.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
