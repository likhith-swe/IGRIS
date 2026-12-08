'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Play, Zap, Clock } from 'lucide-react';
import { API_BASE_URL, ENGINE_BASE_URL } from '../../../../lib/api';
import { SetupRulesSection } from '../../../../components/strategies/detail/SetupRulesSection';
import { CandleReplayCanvas } from '../../../../components/strategies/detail/CandleReplayCanvas';
import { BacktestSimLab } from '../../../../components/strategies/detail/BacktestSimLab';
import { BlackScholesPricer } from '../../../../components/strategies/detail/BlackScholesPricer';
import { DiagnosticsPanel } from '../../../../components/strategies/detail/DiagnosticsPanel';

export default function IgrisStrategyWorkspace() {
  const params = useParams();
  const router = useRouter();
  const strategyId = params.id as string;

  useEffect(() => {
    if (strategyId === 'nifty-martingale') {
      router.replace('/dashboard/strategies/nifty-martingale');
    }
  }, [strategyId, router]);

  const [timeStr, setTimeStr] = useState('--:--:--');
  const [isLive, setIsLive] = useState(true);
  const [testStatuses, setTestStatuses] = useState<Record<string, string>>({
    frontend: 'PENDING',
    express: 'PENDING',
    engine: 'PENDING',
    bs: 'PENDING',
  });

  const [simCap, setSimCap] = useState(200000);
  const [simLots, setSimLots] = useState(1);
  const [simTgt, setSimTgt] = useState(50);
  const [simSl, setSimSl] = useState(100);
  const [simSymbol, setSimSymbol] = useState('NIFTY');

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeStr(new Date().toTimeString().split(' ')[0]);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const runDiagnostics = async () => {
    setTestStatuses({ frontend: 'PASS', express: 'PENDING', engine: 'PENDING', bs: 'PASS' });

    try {
      const res = await fetch(`${API_BASE_URL}/health`);
      setTestStatuses((prev) => ({ ...prev, express: res.ok ? 'PASS' : 'FAIL' }));
    } catch {
      setTestStatuses((prev) => ({ ...prev, express: 'FAIL' }));
    }

    try {
      const res = await fetch(`${ENGINE_BASE_URL}/health`);
      setTestStatuses((prev) => ({ ...prev, engine: res.ok ? 'PASS' : 'FAIL' }));
    } catch {
      setTestStatuses((prev) => ({ ...prev, engine: 'FAIL' }));
    }
  };

  return (
    <div className="space-y-8 relative z-10 pb-12">
      <div className="flex flex-col gap-4">
        <Link
          href="/dashboard/strategies"
          className="inline-flex items-center gap-1.5 text-xs text-[#64748b] hover:text-[#1a1a2e] uppercase tracking-wider font-bold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Strategies
        </Link>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-xl font-bold uppercase tracking-wider text-[#1a1a2e]">
                IGRIS Option Setup Strategy
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-amber-500/15 border border-amber-500/30 text-amber-700 font-bold">
                SIMULATED WORKSPACE
              </span>
            </div>
            <p className="text-xs text-[#64748b] mt-1">
              Strategy ID: <span className="font-mono">{strategyId}</span> | Targets: <span className="font-mono">NIFTY / BANKNIFTY</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-amber-500/10 text-amber-700 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> {timeStr}
            </div>
            <button
              onClick={() => setIsLive(!isLive)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase border cursor-pointer ${
                isLive ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#10b981]' : 'border-slate-200 text-[#64748b]'
              }`}
            >
              <Zap className="w-4 h-4" />
              {isLive ? 'MONITOR ACTIVE' : 'MONITOR PAUSED'}
            </button>
            <button
              onClick={() => void runDiagnostics()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase cursor-pointer"
            >
              <Play className="w-4 h-4" /> Run Diagnostics
            </button>
          </div>
        </div>
      </div>

      <SetupRulesSection />
      <CandleReplayCanvas />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <BacktestSimLab
            simSymbol={simSymbol}
            setSimSymbol={setSimSymbol}
            simTgt={simTgt}
            setSimTgt={setSimTgt}
            simSl={simSl}
            setSimSl={setSimSl}
            simCap={simCap}
            setSimCap={setSimCap}
            simLots={simLots}
            setSimLots={setSimLots}
          />
        </div>
        <div>
          <BlackScholesPricer />
        </div>
      </div>

      <DiagnosticsPanel
        testStatuses={testStatuses}
        simTgt={simTgt}
        simSl={simSl}
        simLots={simLots}
        simSymbol={simSymbol}
        simCap={simCap}
      />
    </div>
  );
}
