'use client';

import React, { useState, useEffect } from 'react';
import { bsPrice, bsGreeks } from './blackScholes';

export function BlackScholesPricer() {
  const [bsSpot, setBsSpot] = useState(24300);
  const [bsStrike, setBsStrike] = useState(24300);
  const [bsIv, setBsIv] = useState(14);
  const [bsDte, setBsDte] = useState(5);
  const [bsRate, setBsRate] = useState(6);
  const [bsType, setBsType] = useState<'CE' | 'PE'>('CE');
  const [bsResult, setBsResult] = useState({ price: 0, delta: 0, gamma: 0, theta: 0, vega: 0 });

  useEffect(() => {
    const t = bsDte / 365;
    const ivDec = bsIv / 100;
    const rDec = bsRate / 100;
    const price = bsPrice(bsSpot, bsStrike, t, ivDec, rDec, bsType);
    const g = bsGreeks(bsSpot, bsStrike, t, ivDec, rDec, bsType);
    setBsResult({ price, delta: g.delta, gamma: g.gamma, theta: g.theta, vega: g.vega });
  }, [bsSpot, bsStrike, bsIv, bsDte, bsRate, bsType]);

  return (
    <div className="card p-6 rounded-lg space-y-6 h-full flex flex-col justify-between">
      <div>
        <h3 className="text-xs font-bold text-[#64748b] uppercase tracking-widest block">
          Black-Scholes Options Pricer
        </h3>
        <p className="text-[11px] text-[#64748b] mt-0.5">European option premium and Greeks calculator.</p>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs font-semibold">
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase tracking-wider mb-1">Spot Price</label>
            <input
              type="number"
              className="w-full input-field p-2 rounded-lg font-mono text-[11px]"
              value={bsSpot}
              onChange={(e) => setBsSpot(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase tracking-wider mb-1">Strike Price</label>
            <input
              type="number"
              className="w-full input-field p-2 rounded-lg font-mono text-[11px]"
              value={bsStrike}
              onChange={(e) => setBsStrike(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase tracking-wider mb-1">Option Type</label>
            <select
              className="w-full input-field p-2 rounded-lg text-[11px]"
              value={bsType}
              onChange={(e) => setBsType(e.target.value as 'CE' | 'PE')}
            >
              <option value="CE">Call (CE)</option>
              <option value="PE">Put (PE)</option>
            </select>
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase tracking-wider mb-1">IV %</label>
            <input
              type="number"
              className="w-full input-field p-2 rounded-lg font-mono text-[11px]"
              value={bsIv}
              onChange={(e) => setBsIv(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase tracking-wider mb-1">DTE (Days)</label>
            <input
              type="number"
              className="w-full input-field p-2 rounded-lg font-mono text-[11px]"
              value={bsDte}
              onChange={(e) => setBsDte(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-[9px] text-[#64748b] uppercase tracking-wider mb-1">Rate %</label>
            <input
              type="number"
              className="w-full input-field p-2 rounded-lg font-mono text-[11px]"
              value={bsRate}
              onChange={(e) => setBsRate(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="border border-slate-200 rounded-xl p-4 space-y-4 bg-white/60">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono text-[#64748b] uppercase">Option Premium:</span>
            <span className="text-xl font-bold font-mono text-[#10b981]">
              {bsResult.price ? `₹${bsResult.price.toFixed(2)}` : '—'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-[#64748b]">Delta:</span>
              <span className="text-[#1a1a2e] font-bold">{bsResult.delta.toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748b]">Gamma:</span>
              <span className="text-[#1a1a2e] font-bold">{bsResult.gamma.toFixed(6)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748b]">Theta:</span>
              <span className="text-[#1a1a2e] font-bold">{bsResult.theta.toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748b]">Vega:</span>
              <span className="text-[#1a1a2e] font-bold">{bsResult.vega.toFixed(4)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="text-[9px] text-[#64748b] font-mono leading-relaxed mt-4 border-t border-slate-200 pt-3">
        * European Black-Scholes model.
      </div>
    </div>
  );
}
