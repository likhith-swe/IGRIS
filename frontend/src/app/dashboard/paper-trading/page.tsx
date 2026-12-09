"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CandleChart } from "@/components/charts";
import { Chip, Field, Kpi, KpiGrid, Notice, PageHead, Panel, Seg, Table } from "@/components/ui";
import { cx, inr, istTime, num, tone } from "@/lib/format";
import { blackScholes, genCandles } from "@/lib/quant";

type Side = "BUY" | "SELL";
type Pos = { qty: number; avg: number };
type Ord = { id: number; t: number; sym: string; side: Side; type: "MARKET" | "LIMIT"; qty: number; limit?: number; fill?: number; status: "FILLED" | "PENDING" | "CANCELLED"; tag?: string };
type Book = { pos: Record<string, Pos>; orders: Ord[]; realized: number };

const N = 420;
const START = 40;
const CANDLES = genCandles({ seed: 99, n: N, s0: 24350, tf: 1, start: "2025-06-09", vol: 0.14, drift: 0 });
const ATM = Math.round(CANDLES[START].c / 50) * 50;
const SYMS = ["NIFTY", `NIFTY ${ATM} CE`, `NIFTY ${ATM} PE`, `NIFTY ${ATM + 100} CE`, `NIFTY ${ATM - 100} PE`];

const priceOf = (sym: string, spot: number, idx: number) => {
  if (sym === "NIFTY") return spot;
  const [, k, t] = sym.split(" ");
  const T = Math.max(2 - idx / 375, 0.3) / 365;
  return blackScholes(spot, Number(k), T, 0.065, 0.14, t as "CE" | "PE").price;
};
const r05 = (n: number) => Math.round(n * 20) / 20;

function applyFill(b: Book, side: Side, sym: string, qty: number, px: number) {
  const p = b.pos[sym] ?? { qty: 0, avg: 0 };
  const sgn = side === "BUY" ? 1 : -1;
  let { qty: q, avg } = p;
  let realized = b.realized;
  if (q === 0 || Math.sign(q) === sgn) {
    avg = (avg * Math.abs(q) + px * qty) / (Math.abs(q) + qty);
    q += sgn * qty;
  } else {
    const close = Math.min(Math.abs(q), qty);
    realized += (px - avg) * close * Math.sign(q);
    const nq = q + sgn * qty;
    if (nq === 0) avg = 0;
    else if (Math.sign(nq) !== Math.sign(q)) avg = px;
    q = nq;
  }
  const pos = { ...b.pos, [sym]: { qty: q, avg } };
  if (q === 0) delete pos[sym];
  return { pos, realized };
}

export default function PaperTrading() {
  const [idx, setIdx] = useState(START);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<"1x" | "2x" | "5x" | "10x">("2x");
  const [book, setBook] = useState<Book>({ pos: {}, orders: [], realized: 0 });
  const [seq, setSeq] = useState(1);
  const [t, setT] = useState({ sym: SYMS[1], side: "BUY" as Side, qty: "65", type: "MARKET" as "MARKET" | "LIMIT", limit: "" });
  const [err, setErr] = useState<Record<string, string>>({});

  const spot = CANDLES[idx].c;
  const px = (sym: string) => priceOf(sym, spot, idx);

  useEffect(() => {
    if (!playing) return;
    const ms = 1000 / Number(speed.replace("x", ""));
    const id = setInterval(() => {
      setIdx((prev) => {
        if (prev >= N - 1) {
          setPlaying(false);
          return prev;
        }
        const nextIdx = prev + 1;
        const nextSpot = CANDLES[nextIdx].c;
        setBook((b) => {
          let nb = b;
          let changed = false;
          const orders = b.orders.map((o) => {
            if (o.status !== "PENDING" || o.limit === undefined) return o;
            const p = priceOf(o.sym, nextSpot, nextIdx);
            if (o.side === "BUY" ? p <= o.limit : p >= o.limit) {
              const f = applyFill(nb, o.side, o.sym, o.qty, o.limit);
              nb = { ...nb, pos: f.pos, realized: f.realized };
              changed = true;
              return { ...o, status: "FILLED" as const, fill: o.limit };
            }
            return o;
          });
          return changed ? { ...nb, orders } : b;
        });
        return nextIdx;
      });
    }, ms);
    return () => clearInterval(id);
  }, [playing, speed]);

  const place = (sym: string, side: Side, qty: number, type: "MARKET" | "LIMIT", limit?: number, tag?: string) => {
    const base: Ord = { id: seq, t: CANDLES[idx].t, sym, side, type, qty, limit, status: "PENDING", tag };
    setSeq((s) => s + 1);
    setBook((b) => {
      if (type === "MARKET") {
        const p = r05(priceOf(sym, spot, idx) + (side === "BUY" ? 0.5 : -0.5));
        const f = applyFill(b, side, sym, qty, p);
        return { pos: f.pos, realized: f.realized, orders: [{ ...base, status: "FILLED", fill: p }, ...b.orders] };
      }
      return { ...b, orders: [base, ...b.orders] };
    });
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    const q = Number(t.qty);
    if (!Number.isInteger(q) || q <= 0) er.qty = "Whole units > 0.";
    const l = Number(t.limit);
    if (t.type === "LIMIT" && !(l > 0)) er.limit = "Enter a limit price.";
    setErr(er);
    if (Object.keys(er).length) return;
    place(t.sym, t.side, q, t.type, t.type === "LIMIT" ? l : undefined);
  }

  const rows = Object.entries(book.pos).map(([sym, p]) => ({ sym, ...p, ltp: px(sym), pnl: (px(sym) - p.avg) * p.qty }));
  const floating = rows.reduce((s, r) => s + r.pnl, 0);
  const view = useMemo(() => CANDLES.slice(Math.max(0, idx - 59), idx + 1), [idx]);
  const idxPos = book.pos["NIFTY"];

  return (
    <>
      <PageHead idx="10 · Simulate" title={<>Paper <em className="text-mute">replay</em></>} kicker="Step through a seeded 1-minute NIFTY tape and trade it with paper orders. Fills are simulated against the replayed price plus 0.5 pt slippage." sim simLabel="SIMULATED DEMO · REPLAY">
        <div className="flex items-center gap-3">
          <button className="btn btn-solid" onClick={() => setPlaying((p) => !p)} disabled={idx >= N - 1}>{playing ? "❚❚ Pause" : "▶ Play"}</button>
          <button className="btn" onClick={() => { setPlaying(false); setIdx(START); }}>↺ Restart</button>
          <Seg size="sm" value={speed} onChange={setSpeed} options={(["1x", "2x", "5x", "10x"] as const).map((v) => ({ value: v, label: v }))} />
        </div>
      </PageHead>

      <KpiGrid cols={4} className="mb-4">
        <Kpi label="Candle" value={`${idx + 1} / ${N}`} sub={istTime(CANDLES[idx].t)} />
        <Kpi big label="Spot price" value={num(spot)} sub="NIFTY · synthetic" />
        <Kpi label="Floating PnL" value={inr(floating, { sign: true, d: 2 })} tone={tone(floating)} />
        <Kpi label="Realised PnL" value={inr(book.realized, { sign: true, d: 2 })} tone={tone(book.realized)} />
      </KpiGrid>

      <div className="mb-4 grid gap-4 xl:grid-cols-[1fr_340px]">
        <Panel title="Replay · NIFTY 1m" idx="A" right={<Chip tone="warn">SYNTHETIC TAPE</Chip>}>
          <CandleChart candles={view} height={360} levels={idxPos ? [{ price: idxPos.avg, label: `AVG ${idxPos.avg.toFixed(1)}`, color: "var(--ember)" }] : []} />
        </Panel>

        <Panel title="Order ticket" idx="B">
          <form onSubmit={submit} className="space-y-5">
            <Field label="Symbol"><select className="inp" value={t.sym} onChange={(e) => setT({ ...t, sym: e.target.value })}>{SYMS.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <div className="flex gap-3">
              <Seg value={t.side} onChange={(v) => setT({ ...t, side: v })} options={[{ value: "BUY", label: "Buy" }, { value: "SELL", label: "Sell" }]} />
              <Seg value={t.type} onChange={(v) => setT({ ...t, type: v })} options={[{ value: "MARKET", label: "Market" }, { value: "LIMIT", label: "Limit" }]} />
            </div>
            <div className="grid grid-cols-2 gap-5">
              <Field label="Qty" error={err.qty} hint="1 lot = 65"><input className="inp" type="number" min={1} value={t.qty} onChange={(e) => setT({ ...t, qty: e.target.value })} aria-invalid={!!err.qty} /></Field>
              <Field label="Limit price" error={err.limit} hint={`LTP ${num(px(t.sym))}`}><input className="inp" type="number" step="0.05" disabled={t.type === "MARKET"} value={t.limit} onChange={(e) => setT({ ...t, limit: e.target.value })} aria-invalid={!!err.limit} /></Field>
            </div>
            <button className={cx("btn w-full !py-3.5", t.side === "BUY" ? "btn-solid" : "btn-danger")}>{t.side} {t.sym} →</button>
          </form>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Active positions" idx="C" flush>
          <Table>
            <thead><tr><th>Symbol</th><th className="r">Qty</th><th className="r">Avg</th><th className="r">LTP</th><th className="r">PnL</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.sym}>
                  <td>{r.sym}</td><td className={cx("r", r.qty > 0 ? "text-gain" : "text-loss")}>{r.qty}</td><td className="r">{num(r.avg)}</td><td className="r">{num(r.ltp)}</td>
                  <td className={cx("r", tone(r.pnl))}>{inr(r.pnl, { sign: true, d: 2 })}</td>
                  <td className="r"><button className="btn btn-sm" onClick={() => place(r.sym, r.qty > 0 ? "SELL" : "BUY", Math.abs(r.qty), "MARKET", undefined, "CLOSE")}>Close</button></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="text-faint">No open positions.</td></tr>}
            </tbody>
          </Table>
        </Panel>
        <Panel title="Order history" idx="D" flush>
          <div className="max-h-[300px] overflow-y-auto">
            <Table>
              <thead><tr><th>#</th><th>Time</th><th>Symbol</th><th>Side</th><th>Type</th><th className="r">Qty</th><th className="r">Fill</th><th>Status</th></tr></thead>
              <tbody>
                {book.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="text-faint">{o.id}</td><td className="text-mute">{istTime(o.t)}</td><td>{o.sym}</td><td className={o.side === "BUY" ? "text-gain" : "text-loss"}>{o.side}</td>
                    <td className="text-mute">{o.tag ?? o.type}{o.limit ? ` @ ${o.limit}` : ""}</td><td className="r">{o.qty}</td><td className="r">{o.fill ? num(o.fill) : "—"}</td>
                    <td>
                      {o.status === "PENDING" ? (
                        <span className="flex items-center gap-2"><Chip tone="warn">PENDING</Chip><button className="lbl hover:text-loss" onClick={() => setBook((b) => ({ ...b, orders: b.orders.map((x) => (x.id === o.id ? { ...x, status: "CANCELLED" } : x)) }))}>cancel</button></span>
                      ) : <Chip tone={o.status === "FILLED" ? "gain" : undefined}>{o.status}</Chip>}
                    </td>
                  </tr>
                ))}
                {!book.orders.length && <tr><td colSpan={8} className="text-faint">No orders yet.</td></tr>}
              </tbody>
            </Table>
          </div>
        </Panel>
      </div>
      <div className="mt-4"><Notice tone="warn">Every fill here is a paper simulation against a synthetic replay. Nothing is routed to a broker.</Notice></div>
    </>
  );
}
