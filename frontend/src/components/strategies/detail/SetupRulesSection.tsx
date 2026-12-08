'use client';

import React from 'react';
import { Sliders } from 'lucide-react';

export function SetupRulesSection() {
  return (
    <div className="space-y-4">
      <h2 className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest flex items-center gap-2">
        <Sliders className="w-4 h-4 text-[#7c3aed]" /> IGRIS Algorithmic Setup Rules
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900/5 border border-slate-200 border-l-4 border-l-red-500 rounded-2xl p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/10 text-red-600">BEARISH PUT SETUP</span>
          </div>
          <div className="font-bold text-sm text-[#1a1a2e]">Double Green Candle Trigger</div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700">GREEN C1 (30m)</span>
            <span>+</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700">GREEN C2 (30m)</span>
          </div>
          <p className="text-[11px] text-[#64748b]">
            Stores the <strong className="text-red-600">LOW of Candle-1</strong>. If spot revisits this level later:
          </p>
          <div className="font-mono text-[10px] bg-slate-900 text-slate-300 rounded-lg p-2.5 leading-relaxed">
            <span className="text-amber-400 font-bold">ENTRY:</span> Buy ATM Put (PE)
            <br />
            <span className="text-amber-400 font-bold">LEVEL:</span> Spot ≤ C1_Low | 10:15–14:45
          </div>
        </div>

        <div className="bg-slate-900/5 border border-slate-200 border-l-4 border-l-emerald-500 rounded-2xl p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600">BULLISH CALL SETUP</span>
          </div>
          <div className="font-bold text-sm text-[#1a1a2e]">Double Red Candle Trigger</div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold">
            <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-700">RED C1 (30m)</span>
            <span>+</span>
            <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-700">RED C2 (30m)</span>
          </div>
          <p className="text-[11px] text-[#64748b]">
            Stores the <strong className="text-emerald-600">HIGH of Candle-1</strong>. If spot revisits this level later:
          </p>
          <div className="font-mono text-[10px] bg-slate-900 text-slate-300 rounded-lg p-2.5 leading-relaxed">
            <span className="text-amber-400 font-bold">ENTRY:</span> Buy ATM Call (CE)
            <br />
            <span className="text-amber-400 font-bold">LEVEL:</span> Spot ≥ C1_High | 10:15–14:45
          </div>
        </div>

        <div className="bg-slate-900/5 border border-slate-200 border-l-4 border-l-slate-400 rounded-2xl p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-500/15 text-slate-600">NO-TRADE CONDITIONS</span>
          </div>
          <div className="font-bold text-sm text-[#1a1a2e]">Color Divergence Rules</div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700">GREEN C1</span>
            <span>+</span>
            <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-700">RED C2</span>
          </div>
          <p className="text-[11px] text-[#64748b]">Divergent candle colors or Dojis invalidate the day setup:</p>
          <div className="font-mono text-[10px] bg-slate-900 text-slate-300 rounded-lg p-2.5 leading-relaxed">
            <span className="text-amber-400 font-bold">ACTION:</span> Cancel session scan
            <br />
            <span className="text-amber-400 font-bold">POSITIONS:</span> Stay flat
          </div>
        </div>
      </div>
    </div>
  );
}
