'use client';

import React, { useState } from 'react';
import { BarChart3, Layers, ShieldAlert, BookOpenText, Filter, RefreshCw, Database, Code2 } from 'lucide-react';

const PAGES = [
  { id: 'exec', label: '1. Executive Quant Overview', icon: BarChart3 },
  { id: 'strategy', label: '2. Strategy & Alpha Attribution', icon: Layers },
  { id: 'risk', label: '3. Risk, Drawdown & Monte Carlo', icon: ShieldAlert },
  { id: 'journal', label: '4. Execution & Trade Journal', icon: BookOpenText },
] as const;

const DAX_SNIPPETS: Record<string, string> = {
  'Total Net PnL': 'Total Net PnL = SUM(Fact_Trades[NetPnL])',
  'Profit Factor': 'Profit Factor = DIVIDE([Gross Profit], [Gross Loss], 0)',
  'Max Drawdown %': 'Max Drawdown % = MINX(ALLSELECTED(Dim_Date[Date]), [Drawdown %])',
  'Sharpe Ratio (Ann.)': 'Sharpe Ratio (Ann.) = DIVIDE(AVERAGEX(DailyReturns, [@DailyRet]) * SQRT(252), STDEVX.P(DailyReturns, [@DailyRet]), 0)',
  'Disciplined Alpha %': 'Disciplined Alpha % = DIVIDE(CALCULATE([Total Net PnL], Fact_Trades[Emotion] IN {"DISCIPLINED", "PATIENT"}), [Total Net PnL], 0)',
};

export default function PowerBIStudioPage() {
  const [activePage, setActivePage] = useState<string>('exec');
  const [selectedStrategy, setSelectedStrategy] = useState<string>('ALL');
  const [selectedInstrument, setSelectedInstrument] = useState<string>('ALL');
  const [showDax, setShowDax] = useState<boolean>(true);
  const [activeMeasure, setActiveMeasure] = useState<string>('Total Net PnL');

  return (
    <div className="space-y-4">
      {/* Power BI Workspace Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#F2C811] flex items-center justify-center text-slate-950 font-black text-xs">
            PBI
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900">IGRIS_Quant_Analytics.pbip</h1>
            <p className="text-[11px] text-slate-500">Star-Schema Semantic Model · 5 Tables · 20+ DAX Measures</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowDax(!showDax)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-[#118DFF]" />
            {showDax ? 'Hide DAX Bar' : 'Show DAX Bar'}
          </button>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200 flex items-center gap-1">
            <Database className="w-3 h-3" /> Import Mode (CSV / PostgreSQL)
          </span>
        </div>
      </div>

      {/* DAX Formula Bar */}
      {showDax && (
        <div className="bg-slate-900 text-slate-100 rounded-xl px-4 py-2.5 font-mono text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="text-[#F2C811] font-bold shrink-0">fx</span>
            <span className="text-sky-300">{DAX_SNIPPETS[activeMeasure]}</span>
          </div>
          <select
            value={activeMeasure}
            onChange={(e) => setActiveMeasure(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200"
          >
            {Object.keys(DAX_SNIPPETS).map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      )}

      {/* Slicer Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
          <Filter className="w-3.5 h-3.5 text-[#118DFF]" /> Slicers:
        </div>
        <select
          value={selectedStrategy}
          onChange={(e) => setSelectedStrategy(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-800"
        >
          <option value="ALL">Strategy: All (10)</option>
          <option value="IGRIS">IGRIS</option>
          <option value="Momentum Catcher">Momentum Catcher</option>
          <option value="Opening Range Breakout">Opening Range Breakout</option>
          <option value="Expiry 0DTE">Expiry 0DTE</option>
          <option value="Theta Decay STBT">Theta Decay STBT</option>
        </select>
        <select
          value={selectedInstrument}
          onChange={(e) => setSelectedInstrument(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-800"
        >
          <option value="ALL">Instrument: All</option>
          <option value="NIFTY">NIFTY</option>
          <option value="BANKNIFTY">BANKNIFTY</option>
          <option value="STOCKS">STOCKS</option>
        </select>
        <button
          onClick={() => { setSelectedStrategy('ALL'); setSelectedInstrument('ALL'); }}
          className="ml-auto text-xs text-[#118DFF] font-semibold flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" /> Reset Slicers
        </button>
      </div>

      {/* Report Canvas Placeholder pointing to PBIP */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2">
        <p className="text-sm font-bold text-slate-900">
          Active Report Page: {PAGES.find((p) => p.id === activePage)?.label}
        </p>
        <p className="text-xs text-slate-500">
          Powered by <code className="bg-slate-100 px-1.5 py-0.5 rounded">powerbi/IGRIS_Quant_Analytics.pbip</code> · Filter: {selectedStrategy} / {selectedInstrument}
        </p>
      </div>

      {/* Bottom Power BI Page Tabs */}
      <div className="flex flex-wrap gap-1.5 border-t border-slate-200 pt-3">
        {PAGES.map((p) => {
          const Icon = p.icon;
          const active = activePage === p.id;
          return (
            <button
              key={p.id}
              onClick={() => setActivePage(p.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? 'bg-[#118DFF] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
