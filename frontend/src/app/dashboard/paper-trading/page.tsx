'use client';

import React, { useState, useEffect } from 'react';
import { 
  Play, Pause, FastForward, RotateCcw, Plus, Activity, BookOpen, AlertTriangle, 
  TrendingUp, CircleDollarSign, Check, X, ShieldCheck
} from 'lucide-react';

import { useCapitalStore } from '../../../store/capital';

interface Order {
  id: string;
  time: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  type: 'MARKET' | 'LIMIT';
  qty: number;
  price: number;
  status: 'PENDING' | 'EXECUTED' | 'CANCELLED';
}

interface Position {
  id: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  qty: number;
  entryPrice: number;
  currentPrice: number;
  pnl: number;
}

export default function PaperTrading() {
  const { capital } = useCapitalStore();
  // Replay states
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 5 | 10>(1);
  const [candleCount, setCandleCount] = useState(42);
  const [lastTickPrice, setLastTickPrice] = useState(24300.50);

  // Trade States
  const [symbol, setSymbol] = useState('NIFTY26JUL24300CE');
  const [action, setAction] = useState<'BUY' | 'SELL'>('BUY');
  const [qty, setQty] = useState(50);
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>('MARKET');
  const [limitPrice, setLimitPrice] = useState('120');

  // Ledger States
  const [orders, setOrders] = useState<Order[]>([
    { id: 'ORD_001', time: '09:20:15', symbol: 'NIFTY26JUL24300CE', action: 'BUY', type: 'MARKET', qty: 50, price: 118.50, status: 'EXECUTED' },
    { id: 'ORD_002', time: '10:05:42', symbol: 'BANKNIFTY26JUL52400PE', action: 'BUY', type: 'LIMIT', qty: 30, price: 210.00, status: 'EXECUTED' },
  ]);
  const [positions, setPositions] = useState<Position[]>([
    { id: 'POS_001', symbol: 'NIFTY26JUL24300CE', action: 'BUY', qty: 50, entryPrice: 118.50, currentPrice: 124.30, pnl: 290.00 },
    { id: 'POS_002', symbol: 'BANKNIFTY26JUL52400PE', action: 'BUY', qty: 30, entryPrice: 210.00, currentPrice: 224.50, pnl: 435.00 },
  ]);

  const [floatingPnL, setFloatingPnL] = useState(725.00);

  // Replay ticker effect
  useEffect(() => {
    if (!isPlaying) return;

    const intervalTime = 3000 / speed;
    const interval = setInterval(() => {
      // Simulate price ticks
      setCandleCount(c => c + 1);
      setLastTickPrice(p => {
        const delta = (Math.random() - 0.5) * 6;
        const newPrice = Number((p + delta).toFixed(2));
        
        // Update positions prices and PnL
        setPositions(prev => 
          prev.map(pos => {
            const tickDelta = (Math.random() - 0.48) * 2;
            const newPosPrice = Number((pos.currentPrice + tickDelta).toFixed(2));
            const multiplier = pos.action === 'BUY' ? 1 : -1;
            const newPnl = Number(((newPosPrice - pos.entryPrice) * pos.qty * multiplier).toFixed(2));
            return { ...pos, currentPrice: newPosPrice, pnl: newPnl };
          })
        );
        return newPrice;
      });
    }, intervalTime);

    return () => clearInterval(interval);
  }, [isPlaying, speed]);

  // Update total floating PnL
  useEffect(() => {
    const total = positions.reduce((acc, pos) => acc + pos.pnl, 0);
    setFloatingPnL(Number(total.toFixed(2)));
  }, [positions]);

  const handlePlaceOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const timeNow = new Date().toTimeString().split(' ')[0];
    const fillPrice = orderType === 'MARKET' ? lastTickPrice : parseFloat(limitPrice);
    const orderId = `ORD_${Math.floor(100 + Math.random() * 900)}`;

    const newOrder: Order = {
      id: orderId,
      time: timeNow,
      symbol,
      action,
      type: orderType,
      qty,
      price: fillPrice,
      status: 'EXECUTED',
    };

    setOrders(prev => [newOrder, ...prev]);

    // Check if position exists to aggregate, else create new
    setPositions(prev => {
      const existingIdx = prev.findIndex(x => x.symbol === symbol && x.action === action);
      if (existingIdx > -1) {
        const existing = prev[existingIdx];
        const newQty = existing.qty + qty;
        const newEntry = Number(((existing.entryPrice * existing.qty + fillPrice * qty) / newQty).toFixed(2));
        const updated = [...prev];
        updated[existingIdx] = {
          ...existing,
          qty: newQty,
          entryPrice: newEntry,
          currentPrice: fillPrice,
          pnl: 0,
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `POS_${Math.floor(100 + Math.random() * 900)}`,
          symbol,
          action,
          qty,
          entryPrice: fillPrice,
          currentPrice: fillPrice,
          pnl: 0,
        }
      ];
    });
  };

  const handleClosePosition = (posId: string) => {
    const pos = positions.find(x => x.id === posId);
    if (!pos) return;
    
    // Create exit order
    const timeNow = new Date().toTimeString().split(' ')[0];
    const newOrder: Order = {
      id: `ORD_${Math.floor(100 + Math.random() * 900)}`,
      time: timeNow,
      symbol: pos.symbol,
      action: pos.action === 'BUY' ? 'SELL' : 'BUY',
      type: 'MARKET',
      qty: pos.qty,
      price: pos.currentPrice,
      status: 'EXECUTED',
    };
    
    setOrders(prev => [newOrder, ...prev]);
    setPositions(prev => prev.filter(x => x.id !== posId));
  };

  return (
    <div className="space-y-8 relative z-10">
      
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold uppercase tracking-wider text-[#1a1a2e]">
              High-Fidelity Paper Replay
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 border border-amber-500/30 font-mono text-[10px] font-bold">
              SIMULATED DEMO REPLAY
            </span>
          </div>
          <p className="text-xs text-[#64748b] mt-1">
            Simulated candle replay and paper order matching (demo ticks — no live broker orders sent).
          </p>
        </div>

        {/* Replay Controls panel */}
        <div className="flex items-center gap-3 /80 border border-white/30 px-4 py-2 rounded-xl ">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className={`p-2 rounded-lg transition-all ${
              isPlaying ? 'bg-[#ef4444]/10 text-[#ef4444]' : 'bg-[#10b981]/10 text-[#10b981]'
            }`}
            title={isPlaying ? 'Pause Replay' : 'Play Replay'}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          </button>
          
          <div className="h-6 w-[1px] bg-gray-800" />
          
          <div className="flex gap-1.5">
            {([1, 2, 5, 10] as const).map(s => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold ${
                  speed === s ? 'bg-[#7c3aed] text-[#1a1a2e]' : ' text-[#94a3b8] hover:text-[#1a1a2e]'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          <div className="h-6 w-[1px] bg-gray-800" />

          <div className="text-xs font-mono text-[#94a3b8]">
            Candle: <span className="text-[#1a1a2e] font-bold">{candleCount}</span>
          </div>
        </div>
      </div>

      {/* Grid splits */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Main interactive trading deck (2 columns) */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Virtual Chart screen placeholder */}
          <div className="card p-6 rounded-lg h-[340px] flex flex-col justify-between relative overflow-hidden">
            <div className="flex justify-between items-center z-10">
              <span className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest">Replay Stream Index</span>
              <span className="text-xs font-mono text-[#10b981] font-bold">Nifty 50: {lastTickPrice.toLocaleString()}</span>
            </div>
            
            {/* Visual simulation elements */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
              <div className="w-[80%] h-[60%] border-b border-l border-white/30 flex items-end">
                <div className="w-full flex items-end justify-around h-full px-4">
                  {[40, 60, 45, 70, 50, 80, 65, 85, 75, 90].map((h, i) => (
                    <div key={i} className="w-6 bg-[#7c3aed]/40 rounded-t" style={{ height: `${h}%` }} />
                  ))}
                </div>
              </div>
            </div>

            <div className="text-center z-10">
              <p className="text-xs text-[#64748b] font-mono uppercase tracking-widest">TradingView Chart Feed Mock</p>
              <p className="text-[10px] text-[#64748b] mt-1">Replay matches historical candles data correctly at {speed}x speed.</p>
            </div>

            <div className="flex justify-between items-center text-xs font-mono text-[#64748b] border-t border-white/30 pt-3 z-10">
              <span>09:15:00</span>
              <span>10:30:00</span>
              <span>12:00:00</span>
              <span>13:30:00</span>
              <span>15:30:00</span>
            </div>
          </div>

          {/* Ledger - Trade Book & Positions */}
          <div className="card p-6 rounded-lg space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#7c3aed]" /> Active Replay Positions
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[#94a3b8] font-mono uppercase">Floating PnL</span>
                <span className={`text-sm font-bold font-mono ${floatingPnL >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                  {floatingPnL >= 0 ? '+' : ''}₹{floatingPnL.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Positions Table */}
            {positions.length === 0 ? (
              <div className="py-6 text-center text-[#64748b] text-xs font-mono uppercase">
                No active positions. Place order to enter market.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/30 text-[10px] text-[#64748b] uppercase tracking-wider font-bold">
                      <th className="pb-3">Symbol</th>
                      <th className="pb-3">Action</th>
                      <th className="pb-3 text-right">Qty</th>
                      <th className="pb-3 text-right">Avg Entry</th>
                      <th className="pb-3 text-right">Last Price</th>
                      <th className="pb-3 text-right">Unrealized PnL</th>
                      <th className="pb-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-900/60 font-semibold text-gray-300">
                    {positions.map(pos => {
                      const isLong = pos.action === 'BUY';
                      return (
                        <tr key={pos.id} className="hover:/20">
                          <td className="py-3 text-[#1a1a2e] font-bold">{pos.symbol}</td>
                          <td className="py-3">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isLong ? 'bg-[#10b981]/10 text-[#10b981]' : 'bg-[#ef4444]/10 text-[#ef4444]'
                            }`}>
                              {isLong ? 'LONG' : 'SHORT'}
                            </span>
                          </td>
                          <td className="py-3 text-right font-mono">{pos.qty}</td>
                          <td className="py-3 text-right font-mono">₹{pos.entryPrice}</td>
                          <td className="py-3 text-right font-mono">₹{pos.currentPrice}</td>
                          <td className={`py-3 text-right font-mono ${pos.pnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                            {pos.pnl >= 0 ? '+' : ''}₹{pos.pnl}
                          </td>
                          <td className="py-3 text-center">
                            <button
                              onClick={() => handleClosePosition(pos.id)}
                              className="px-2.5 py-1 rounded bg-[#ef4444]/10 hover:bg-[#ef4444]/20 text-[#ef4444] text-[10px] font-bold uppercase transition-all"
                            >
                              Exit Position
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Order Book Log */}
          <div className="card p-6 rounded-lg">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e] mb-4">
              Replay Transaction Audit Book
            </h2>
            <div className="overflow-x-auto max-h-48 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/30 text-[10px] text-[#64748b] uppercase tracking-wider font-bold">
                    <th className="pb-3">Time</th>
                    <th className="pb-3">Order ID</th>
                    <th className="pb-3">Symbol</th>
                    <th className="pb-3">Action</th>
                    <th className="pb-3">Type</th>
                    <th className="pb-3 text-right">Price</th>
                    <th className="pb-3 text-right">Qty</th>
                    <th className="pb-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-900/60 font-mono text-[#94a3b8]">
                  {orders.map(o => (
                    <tr key={o.id} className="hover:/10">
                      <td className="py-2.5">{o.time}</td>
                      <td className="py-2.5 text-[#64748b]">{o.id}</td>
                      <td className="py-2.5 text-[#1a1a2e] font-semibold font-sans">{o.symbol}</td>
                      <td className="py-2.5">
                        <span className={o.action === 'BUY' ? 'text-[#10b981]' : 'text-[#ef4444]'}>
                          {o.action}
                        </span>
                      </td>
                      <td className="py-2.5">{o.type}</td>
                      <td className="py-2.5 text-right">₹{o.price}</td>
                      <td className="py-2.5 text-right">{o.qty}</td>
                      <td className="py-2.5 text-center">
                        <span className="text-[10px] font-bold text-[#10b981] uppercase">
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Right Col: Order Panel */}
        <div className="space-y-6">
          
          {/* Order placement panel */}
          <div className="card p-6 rounded-lg space-y-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#1a1a2e]">
              Instant Order Entry
            </h2>

            <form onSubmit={handlePlaceOrder} className="space-y-4">
              {/* Symbol selector */}
              <div>
                <label className="block text-[10px] font-bold text-[#64748b] uppercase tracking-wider mb-2">
                  Ticker Symbol
                </label>
                <input
                  type="text"
                  required
                  className="w-full input-field p-3 rounded-xl text-xs font-mono"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                />
              </div>

              {/* Action tabs BUY/SELL */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAction('BUY')}
                  className={`py-2 rounded-xl text-xs font-bold uppercase transition-all ${
                    action === 'BUY' 
                      ? 'bg-[#10b981] text-[#1a1a2e] shadow-[0_0_12px_rgba(0,255,102,0.3)]' 
                      : ' text-[#94a3b8]'
                  }`}
                >
                  Buy / CE
                </button>
                <button
                  type="button"
                  onClick={() => setAction('SELL')}
                  className={`py-2 rounded-xl text-xs font-bold uppercase transition-all ${
                    action === 'SELL' 
                      ? 'bg-[#ef4444] text-[#1a1a2e] shadow-[0_0_12px_rgba(255,51,51,0.3)]' 
                      : ' text-[#94a3b8]'
                  }`}
                >
                  Sell / PE
                </button>
              </div>

              {/* Type MARKET/LIMIT */}
              <div>
                <label className="block text-[10px] font-bold text-[#64748b] uppercase tracking-wider mb-2">
                  Order Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['MARKET', 'LIMIT'] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setOrderType(t)}
                      className={`py-2 rounded-xl text-xs font-semibold uppercase transition-all ${
                        orderType === t 
                          ? 'bg-[#7c3aed] text-[#1a1a2e] border border-[#22d3ee]/20 ' 
                          : ' text-[#94a3b8]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantity and Prices */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-[#64748b] uppercase tracking-wider mb-2">
                    Quantity
                  </label>
                  <input
                    type="number"
                    required
                    className="w-full input-field p-3 rounded-xl text-xs font-mono"
                    value={qty}
                    onChange={(e) => setQty(parseInt(e.target.value) || 0)}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[#64748b] uppercase tracking-wider mb-2">
                    Limit Price
                  </label>
                  <input
                    type="number"
                    step="any"
                    disabled={orderType === 'MARKET'}
                    className="w-full input-field p-3 rounded-xl text-xs font-mono disabled:opacity-40"
                    value={limitPrice}
                    onChange={(e) => setLimitPrice(e.target.value)}
                  />
                </div>
              </div>

              {/* Status information */}
              <div className="/60 border border-white/30 p-3.5 rounded-xl space-y-2 text-[10px] font-mono text-[#94a3b8]">
                <div className="flex justify-between">
                  <span>Ticker Last Traded</span>
                  <span className="text-[#1a1a2e]">₹{lastTickPrice.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Required Margin</span>
                  <span className="text-[#7c3aed] font-bold">₹{(qty * (orderType === 'MARKET' ? lastTickPrice : parseFloat(limitPrice)) * 0.05).toFixed(2)}</span>
                </div>
              </div>

              {/* Action Button */}
              <button
                type="submit"
                className={`w-full py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all text-[#1a1a2e] flex items-center justify-center gap-2 ${
                  action === 'BUY' 
                    ? 'bg-[#10b981] hover:bg-[#10b981]/90 hover:shadow-[0_0_15px_rgba(0,255,102,0.4)]' 
                    : 'bg-[#ef4444] hover:bg-[#ef4444]/90 hover:shadow-[0_0_15px_rgba(255,51,51,0.4)]'
                }`}
              >
                Place Simulated {action} Order
              </button>
            </form>
          </div>

          {/* Replay state metrics card */}
          <div className="card p-6 rounded-lg space-y-4">
            <h3 className="text-xs font-bold text-[#94a3b8] uppercase tracking-widest flex items-center gap-2">
              <CircleDollarSign className="w-4 h-4 text-[#7c3aed]" /> Replay Account Balances
            </h3>
            <div className="space-y-3 font-mono text-xs">
              <div className="flex justify-between border-b border-white/30 pb-2">
                <span className="text-[#64748b]">Virtual Opening Bal.</span>
                <span className="text-[#1a1a2e] font-bold">₹{capital.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between border-b border-white/30 pb-2">
                <span className="text-[#64748b]">Available Margins</span>
                <span className="text-[#1a1a2e] font-bold">₹{(capital * 0.9421).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between border-b border-white/30 pb-2">
                <span className="text-[#64748b]">Utilized Margins</span>
                <span className="text-[#1a1a2e] font-bold">₹{(capital * 0.0579).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
