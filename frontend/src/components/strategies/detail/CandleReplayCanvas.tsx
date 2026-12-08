'use client';

import React, { useState, useEffect, useRef } from 'react';
import { SCENARIOS } from './blackScholes';

export function CandleReplayCanvas() {
  const [currentScenario, setCurrentScenario] = useState('bearish');
  const candleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const drawCandles = (scenarioKey: string) => {
      const canvas = candleCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sc = SCENARIOS[scenarioKey];
      const W = canvas.parentElement?.clientWidth || 900;
      const H = 300;
      canvas.width = W;
      canvas.height = H;
      ctx.clearRect(0, 0, W, H);

      const candles = sc.candles;
      const PAD_L = 48;
      const PAD_R = 20;
      const PAD_T = 25;
      const PAD_B = 40;
      const cw = (W - PAD_L - PAD_R) / candles.length;
      const vMax = Math.max(...candles.map((c) => c.h)) + 20;
      const vMin = Math.min(...candles.map((c) => c.l)) - 20;
      const vRange = vMax - vMin;
      const chartH = H - PAD_T - PAD_B;
      const yOf = (v: number) => PAD_T + chartH * (1 - (v - vMin) / vRange);

      ctx.strokeStyle = 'rgba(30,58,95,0.25)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = PAD_T + (chartH * i) / 4;
        ctx.beginPath();
        ctx.moveTo(PAD_L, y);
        ctx.lineTo(W - PAD_R, y);
        ctx.stroke();

        const v = vMax - (vRange * i) / 4;
        ctx.fillStyle = '#64748b';
        ctx.font = '10px monospace';
        ctx.fillText(Math.round(v).toString(), 2, y + 4);
      }

      if (sc.level) {
        const ly = yOf(sc.level);
        ctx.save();
        ctx.strokeStyle = sc.levelColor;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(PAD_L, ly);
        ctx.lineTo(W - PAD_R, ly);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = sc.levelColor;
        ctx.font = 'bold 10px monospace';
        ctx.fillText(sc.levelLabel, PAD_L + 4, ly - 5);
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(14,165,233,0.06)';
      ctx.fillRect(PAD_L, PAD_T, cw * 2, chartH);
      ctx.fillStyle = '#0284c7';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('SETUP WINDOW (C1 & C2)', PAD_L + 6, PAD_T + 14);

      candles.forEach((c, i) => {
        const cx = PAD_L + i * cw + cw * 0.5;
        const bw = Math.max(cw * 0.45, 6);
        const isGreen = c.c >= c.o;
        const col = isGreen ? '#10b981' : '#ef4444';
        const openY = yOf(c.o);
        const closeY = yOf(c.c);
        const highY = yOf(c.h);
        const lowY = yOf(c.l);

        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, highY);
        ctx.lineTo(cx, lowY);
        ctx.stroke();

        ctx.fillStyle = col;
        const bodyTop = Math.min(openY, closeY);
        const bodyH = Math.max(Math.abs(closeY - openY), 2);
        ctx.fillRect(cx - bw / 2, bodyTop, bw, bodyH);

        ctx.fillStyle = '#64748b';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(c.label || c.t, cx, H - PAD_B + 16);
        ctx.textAlign = 'left';

        if (c.entry && sc.entryType) {
          const ey = isGreen ? lowY : highY;
          ctx.fillStyle = sc.entryType === 'PE' ? '#ef4444' : '#10b981';
          ctx.beginPath();
          ctx.moveTo(cx - 8, ey + (sc.entryType === 'PE' ? 12 : -12));
          ctx.lineTo(cx + 8, ey + (sc.entryType === 'PE' ? 12 : -12));
          ctx.lineTo(cx, ey + (sc.entryType === 'PE' ? 2 : -2));
          ctx.closePath();
          ctx.fill();
        }
      });

      if (scenarioKey === 'invalid') {
        ctx.save();
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(PAD_L, PAD_T, W - PAD_L - PAD_R, chartH);
        ctx.restore();
        ctx.fillStyle = 'rgba(239,68,68,0.85)';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('INVALID CANDLE COLORS — NO TRADE ALLOWED', W / 2, H / 2);
        ctx.textAlign = 'left';
      }
    };

    drawCandles(currentScenario);
    const onResize = () => drawCandles(currentScenario);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [currentScenario]);

  return (
    <div className="card p-6 rounded-lg space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest block">
            Candle Replay Visualiser (Demo Scenarios)
          </h3>
          <p className="text-[11px] text-[#64748b] mt-0.5">
            Select candle colors to preview level lines, revisit triggers, and entry directions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: 'bearish', label: 'Bearish PUT' },
            { key: 'bullish', label: 'Bullish CALL' },
            { key: 'invalid', label: 'Invalid Setup' },
            { key: 'norv', label: 'No Revisit' },
          ].map((sc) => (
            <button
              key={sc.key}
              onClick={() => setCurrentScenario(sc.key)}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                currentScenario === sc.key
                  ? 'bg-[#7c3aed] text-white'
                  : 'text-[#64748b] hover:text-[#1a1a2e] border border-slate-200'
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-slate-200 rounded-xl overflow-hidden p-4 bg-white/50">
        <div className="text-[10px] font-mono text-[#64748b] mb-2">{SCENARIOS[currentScenario].label}</div>
        <div className="relative w-full h-[300px]">
          <canvas ref={candleCanvasRef} className="absolute inset-0 w-full h-full" />
        </div>
      </div>
    </div>
  );
}
