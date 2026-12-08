'use client';

import React, { useState } from 'react';
import { Copy } from 'lucide-react';
import { ENGINE_BASE_URL } from '../../../lib/api';

interface DiagnosticsPanelProps {
  testStatuses: Record<string, string>;
  simTgt: number;
  simSl: number;
  simLots: number;
  simSymbol: string;
  simCap: number;
}

export function DiagnosticsPanel({
  testStatuses,
  simTgt,
  simSl,
  simLots,
  simSymbol,
  simCap,
}: DiagnosticsPanelProps) {
  const [copiedCurl, setCopiedCurl] = useState(false);

  const curlSnippet = `curl -X POST ${ENGINE_BASE_URL}/engine/backtest \\
  -H "Authorization: Bearer <YOUR_JWT_TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{"strategy_name":"igris","params":{"target_points":${simTgt},"stoploss_points":${simSl},"lot_size":${simLots * 75}},"start_date":"2026-07-06","end_date":"2026-07-17","symbol":"${simSymbol}","timeframe":"30m","initial_capital":${simCap}}'`;

  const handleCopyCurl = () => {
    navigator.clipboard.writeText(curlSnippet).then(() => {
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 2000);
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 card p-6 rounded-lg space-y-4">
        <div>
          <h3 className="text-xs font-bold text-[#64748b] uppercase tracking-widest">Platform Diagnostics</h3>
          <p className="text-[11px] text-[#64748b] mt-0.5">
            Verifies live connectivity to Express backend and FastAPI quant engine.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px]">
          {[
            { key: 'frontend', name: 'Frontend Routing Integrity' },
            { key: 'express', name: 'Express API /health' },
            { key: 'engine', name: 'FastAPI Engine /health' },
            { key: 'bs', name: 'Black-Scholes Solver' },
          ].map((test) => (
            <div key={test.key} className="flex justify-between items-center p-2.5 border border-slate-200 rounded-lg">
              <span className="text-[#1a1a2e]">{test.name}</span>
              <span
                className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                  testStatuses[test.key] === 'PASS'
                    ? 'bg-[#10b981]/10 text-[#10b981]'
                    : testStatuses[test.key] === 'FAIL'
                    ? 'bg-[#ef4444]/10 text-[#ef4444]'
                    : 'bg-amber-500/10 text-amber-600'
                }`}
              >
                {testStatuses[test.key]}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-6 rounded-lg space-y-4 flex flex-col justify-between">
        <div>
          <h3 className="text-xs font-bold text-[#64748b] uppercase tracking-widest">Strategy API Integration</h3>
          <p className="text-[11px] text-[#64748b] mt-0.5">Authenticated FastAPI backtest request example.</p>
        </div>

        <div className="space-y-3">
          <pre className="border border-slate-200 rounded-xl p-3 font-mono text-[9px] text-indigo-700 bg-slate-50 overflow-x-auto whitespace-pre-wrap">
            {curlSnippet}
          </pre>

          <button
            onClick={handleCopyCurl}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl border border-slate-200 text-[#1a1a2e] font-bold text-xs uppercase cursor-pointer"
          >
            <Copy className="w-4 h-4 text-[#7c3aed]" />
            {copiedCurl ? 'COPIED TO CLIPBOARD' : 'COPY cURL COMMAND'}
          </button>
        </div>
      </div>
    </div>
  );
}
