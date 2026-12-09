"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CandleChart, LineChart, Level, Marker } from "@/components/charts";
import { Chip, CopyBtn, Field, Kpi, KpiGrid, Notice, PageHead, Panel, Seg, Spinner, Table } from "@/components/ui";
import { ApiError, ENGINE_BASE_URL, EngineBacktestPayload, api, getToken, resolveApiUrl, toBtResult } from "@/lib/api";
import { cx, inr, istDate, num, pct, tone } from "@/lib/format";
import { BtParams, BtResult, Candle, blackScholes } from "@/lib/quant";
import { StrategyDef, findTemplate } from "@/lib/templates";
import { StrategyRow, fromRow } from "@/lib/use-strategies";

/* ───────── scripted candle scenarios ───────── */
type Scn = "BEAR" | "BULL" | "INVALID" | "NOREV";
const PRE = [24338, 24344, 24339, 24341];
const SCRIPT: Record<Scn, { c1: number[]; follow: number[] }> = {
  BEAR: { c1: [24362, 24384], follow: [24392, 24381, 24366, 24352, 24326, 24312, 24298, 24292, 24301] },
  BULL: { c1: [24318, 24296], follow: [24288, 24301, 24319, 24330, 24356, 24371, 24384, 24390, 24383] },
  INVALID: { c1: [24362, 24346], follow: [24352, 24340, 24358, 24347, 24365, 24350, 24344, 24356, 24349] },
  NOREV: { c1: [24362, 24384], follow: [24391, 24399, 24394, 24405, 24398, 24410, 24402, 24413, 24420] },
};
function build(s: Scn) {
  const closes = [...PRE, ...SCRIPT[s].c1, ...SCRIPT[s].follow];
  const t0 = Date.UTC(2025, 5, 9, 3, 45);
  let prev = 24340;
  const candles: Candle[] = closes.map((c, i) => {
    const w = 3 + (i % 3);
    const o = prev;
    prev = c;
    return { t: t0 + i * 300000, o, c, h: Math.max(o, c) + w, l: Math.min(o, c) - w, v: 1e5 };
  });
  const C1 = 4;
  const bear = s === "BEAR" || s === "NOREV";
  const markers: Marker[] = [
    { i: C1, price: candles[C1].h, kind: "signal", side: "down", label: "C1" },
    { i: C1 + 1, price: candles[C1 + 1].h, kind: "signal", side: "down", label: "C2" },
  ];
  const levels: Level[] = [];
  let verdict = "";
  let result: { entryI: number; exitI: number; entry: number; exit: number; reason: string } | null = null;
  if (s === "INVALID") {
    levels.push({ price: candles[C1].h, label: `C1 H ${candles[C1].h}`, color: "var(--mute)" }, { price: candles[C1].l, label: `C1 L ${candles[C1].l}`, color: "var(--mute)" });
    verdict = "NO TRADE — C1 is green and C2 is red. Colour divergence invalidates the setup.";
  } else {
    const trig = bear ? candles[C1].l : candles[C1].h;
    levels.push({ price: trig, label: `${bear ? "C1 LOW" : "C1 HIGH"} ${trig}`, color: "var(--warn)" });
    let ei = -1;
    for (let i = C1 + 2; i < candles.length; i++) if (bear ? candles[i].l < trig : candles[i].h > trig) { ei = i; break; }
    if (ei < 0) verdict = `NO ENTRY — price never revisited C1 ${bear ? "low" : "high"} (${trig}). The trigger expired untouched.`;
    else {
      const target = bear ? trig - 30 : trig + 30;
      const stop = bear ? trig + 15 : trig - 15;
      levels.push({ price: target, label: `TGT ${target}`, color: "var(--gain)" }, { price: stop, label: `SL ${stop}`, color: "var(--loss)" });
      markers.push({ i: ei, price: trig, kind: "entry", side: bear ? "down" : "up", label: `${bear ? "PE" : "CE"} @ ${trig}` });
      let xi = candles.length - 1;
      let reason = "TIME";
      let exit = candles[xi].c;
      for (let i = ei + 1; i < candles.length; i++) {
        if (bear ? candles[i].l <= target : candles[i].h >= target) { xi = i; reason = "TARGET"; exit = target; break; }
        if (bear ? candles[i].h >= stop : candles[i].l <= stop) { xi = i; reason = "STOP"; exit = stop; break; }
      }
      markers.push({ i: xi, price: exit, kind: "exit", label: reason });
      result = { entryI: ei, exitI: xi, entry: trig, exit, reason };
      verdict = `${bear ? "BEARISH PUT" : "BULLISH CALL"} — entry at C1 ${bear ? "low" : "high"} ${trig}, exit ${reason} at ${num(exit, 1)}.`;
    }
  }
  return { candles, markers, levels, verdict, result };
}

const RULES: { key: Scn[]; title: string; body: string }[] = [
  { key: ["BEAR", "NOREV"], title: "Bearish double-green", body: "C1 and C2 both green → buy PE at C1 low once price trades back through it." },
  { key: ["BULL"], title: "Bullish double-red", body: "C1 and C2 both red → buy CE at C1 high once price trades back through it." },
  { key: ["INVALID"], title: "Colour divergence", body: "C1 and C2 differ in colour → no trade. Stand aside." },
];

type Health = { name: string; path: string; ok?: boolean; ms?: number; body?: string };

export default function Workspace() {
  const { id } = useParams<{ id: string }>();
  const tpl = findTemplate(id);
  const [s, setS] = useState<StrategyDef | null>(tpl ?? null);
  const [missing, setMissing] = useState(false);

  /* replay */
  const [scn, setScn] = useState<Scn>("BEAR");
  const sc = useMemo(() => build(scn), [scn]);
  const [step, setStep] = useState(sc.candles.length);
  const [playing, setPlaying] = useState(false);
  const pickScn = (next: Scn) => {
    setScn(next);
    setStep(6);
    setPlaying(true);
  };
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setStep((n) => { if (n >= sc.candles.length) { setPlaying(false); return n; } return n + 1; }), 520);
    return () => clearInterval(t);
  }, [playing, sc]);

  /* backtest lab */
  const [lab, setLab] = useState(() => ({
    symbol: tpl?.instrument ?? "NIFTY",
    capital: "1000000",
    lots: "1",
    iv: "14",
    target: String(tpl?.targetPts ?? 30),
    stop: String(tpl?.stopLossPts ?? 15),
    slippage: "0.5",
    brokerage: "20",
  }));
  const [bt, setBt] = useState<BtResult | null>(null);
  const [btBusy, setBtBusy] = useState(false);
  const [btErr, setBtErr] = useState<string | null>(null);

  useEffect(() => {
    if (tpl) return;
    let alive = true;
    api<StrategyRow | { strategy: StrategyRow }>(`/api/strategies/${id}`)
      .then((r) => {
        if (!alive) return;
        const loaded = fromRow("strategy" in r ? r.strategy : r);
        setS(loaded);
        setLab((l) => ({ ...l, symbol: loaded.instrument, target: String(loaded.targetPts), stop: String(loaded.stopLossPts) }));
      })
      .catch(() => {
        if (alive) setMissing(true);
      });
    return () => {
      alive = false;
    };
  }, [id, tpl]);

  const setL = (k: keyof typeof lab) => (e: { target: { value: string } }) => setLab((l) => ({ ...l, [k]: e.target.value }));
  async function runLab(e: FormEvent) {
    e.preventDefault();
    setBtBusy(true); setBtErr(null);
    const timeframe = s?.timeframe === "1m" || s?.timeframe === "1d" ? "5m" : s?.timeframe ?? "5m";
    const btParams: BtParams = {
      kind: s?.category ?? "OPTIONS",
      options: true,
      instrument: lab.symbol,
      timeframe,
      start: "2025-01-01",
      end: "2025-06-30",
      capital: Number(lab.capital),
      lots: Number(lab.lots),
      iv: Number(lab.iv),
      target: Number(lab.target),
      stop: Number(lab.stop),
      slippage: Number(lab.slippage),
      brokerage: Number(lab.brokerage),
      direction: s?.direction ?? "BOTH",
      seed: 2025,
    };
    try {
      const payload = await api<EngineBacktestPayload>("/engine/backtest", {
        body: {
          strategy_name: s?.name ?? "IGRIS",
          params: {
            target: btParams.target,
            stop_loss: btParams.stop,
            position_size: btParams.lots,
            direction: btParams.direction,
          },
          start_date: btParams.start,
          end_date: btParams.end,
          initial_capital: btParams.capital,
          slippage: btParams.slippage,
          brokerage: btParams.brokerage,
          symbol: btParams.instrument,
          timeframe: btParams.timeframe,
          seed: btParams.seed,
        },
      });
      setBt(toBtResult(payload, btParams));
    } catch (x) { setBtErr((x as ApiError).message); }
    finally { setBtBusy(false); }
  }

  /* BS */
  const [bs, setBs] = useState({ spot: "24350", strike: "24400", type: "CE" as "CE" | "PE", iv: "14", dte: "7", rate: "6.5" });
  const g = useMemo(() => blackScholes(Number(bs.spot), Number(bs.strike), Number(bs.dte) / 365, Number(bs.rate) / 100, Number(bs.iv) / 100, bs.type), [bs]);
  const setB = (k: keyof typeof bs) => (e: { target: { value: string } }) => setBs((b) => ({ ...b, [k]: e.target.value }));

  /* diagnostics */
  const [hl, setHl] = useState<Health[]>([
    { name: "Gateway · Express role", path: "/api/health" },
    { name: "Quant engine · FastAPI role", path: "/engine/health" },
  ]);
  const checking = useRef(false);
  const check = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    const targets: Health[] = [
      { name: "Gateway · Express role", path: "/api/health" },
      { name: "Quant engine · FastAPI role", path: "/engine/health" },
    ];
    setHl(await Promise.all(targets.map(async (h) => {
      const t = performance.now();
      try {
        const r = await fetch(resolveApiUrl(h.path), { cache: "no-store" });
        return { ...h, ok: r.ok, ms: Math.round(performance.now() - t), body: JSON.stringify(await r.json().catch(() => ({}))) };
      } catch { return { ...h, ok: false, ms: Math.round(performance.now() - t) }; }
    })));
    checking.current = false;
  }, []);
  useEffect(() => { void check(); }, [check]);
  const token = getToken() ?? "<ACCESS_TOKEN>";
  const curl = `curl -sS -X POST "${ENGINE_BASE_URL}/engine/backtest" \\\n  -H "Authorization: Bearer ${token}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"strategy_name":"${s?.name ?? "IGRIS"}","params":{"target":${s?.targetPts ?? 50},"stop_loss":${s?.stopLossPts ?? 100},"position_size":1},"symbol":"${s?.instrument ?? "NIFTY"}","timeframe":"5m","start_date":"2025-01-01","end_date":"2025-03-31","initial_capital":1000000,"seed":2025}'`;

  if (missing) return <Notice tone="loss">Strategy not found. <Link href="/dashboard/strategies" className="underline">Back to the directory</Link>.</Notice>;
  if (!s) return <Spinner label="Loading strategy" />;
  const m = bt?.metrics;

  return (
    <>
      <PageHead idx="05 · Strategy workspace" title={s.name} kicker={s.description || "No description."}>
        <Link href="/dashboard/strategies" className="btn">← Directory</Link>
      </PageHead>
      <div data-r className="mb-8 flex flex-wrap gap-2">
        <Chip>{s.category}</Chip><Chip>{s.instrument}</Chip><Chip>{s.timeframe}</Chip><Chip>{s.direction}</Chip><Chip>TGT {s.targetPts} pts</Chip><Chip>SL {s.stopLossPts} pts</Chip>
        <Chip tone={s.status === "TEMPLATE" ? undefined : "ember"}>{s.status}</Chip>
        <Chip tone="warn">SYNTHETIC DATA</Chip>
      </div>

      {(s.entryLogic || s.exitLogic) && (
        <div className="mb-4 grid gap-4 md:grid-cols-2">
          <Panel title="Entry logic" idx="·"><p className="text-[13px] leading-relaxed text-mute">{s.entryLogic || "—"}</p></Panel>
          <Panel title="Exit logic" idx="·"><p className="text-[13px] leading-relaxed text-mute">{s.exitLogic || "—"}</p></Panel>
        </div>
      )}

      <Panel title="Setup rules" idx="A" className="mb-4">
        <div className="grid gap-px border border-line bg-line md:grid-cols-3">
          {RULES.map((r, i) => {
            const on = r.key.includes(scn);
            return (
              <div key={r.title} className={cx("p-5 transition-colors", on ? "bg-raise" : "bg-panel")}>
                <div className="flex items-center justify-between"><span className="num text-[11px] text-ember">R{i + 1}</span>{on && <span className="lbl text-ember">● active</span>}</div>
                <h3 className="disp mt-3 text-[26px] leading-none">{r.title}</h3>
                <p className="mt-3 text-[12.5px] leading-relaxed text-mute">{r.body}</p>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="Candle replay" idx="B" className="mb-4" right={<Chip tone="warn">SCRIPTED SCENARIO</Chip>}>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Seg value={scn} onChange={pickScn} options={[{ value: "BEAR", label: "Bearish PUT" }, { value: "BULL", label: "Bullish CALL" }, { value: "INVALID", label: "Invalid Setup" }, { value: "NOREV", label: "No Revisit" }]} />
          <button className="btn btn-sm" onClick={() => { setStep(6); setPlaying(true); }}>↺ Replay</button>
          <button className="btn btn-sm" onClick={() => setPlaying((p) => !p)} disabled={step >= sc.candles.length}>{playing ? "Pause" : "Play"}</button>
          <span className="num text-[11px] text-mute">candle {Math.min(step, sc.candles.length)} / {sc.candles.length}</span>
        </div>
        <CandleChart candles={sc.candles} visible={step} levels={step >= sc.candles.length ? sc.levels : sc.levels.slice(0, 1)} markers={sc.markers} height={340} />
        <div className="mt-4"><Notice tone={sc.result ? "gain" : "warn"}>{step >= sc.candles.length ? sc.verdict : "Replaying…"}</Notice></div>
      </Panel>

      <Panel title="Backtest simulation lab" idx="C" className="mb-4" right={<Chip tone="warn">SYNTHETIC_GBM · OPTIONS REPRICED WITH BLACK-SCHOLES</Chip>}>
        <form onSubmit={runLab} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Symbol"><select className="inp" value={lab.symbol} onChange={setL("symbol")}>{["NIFTY", "BANKNIFTY", "SENSEX", "FINNIFTY"].map((o) => <option key={o}>{o}</option>)}</select></Field>
          <Field label="Capital (₹)"><input className="inp" type="number" value={lab.capital} onChange={setL("capital")} /></Field>
          <Field label="Lots"><input className="inp" type="number" min={1} value={lab.lots} onChange={setL("lots")} /></Field>
          <Field label="IV %"><input className="inp" type="number" step="any" value={lab.iv} onChange={setL("iv")} /></Field>
          <Field label="Target (premium pts)"><input className="inp" type="number" step="any" value={lab.target} onChange={setL("target")} /></Field>
          <Field label="Stop loss (premium pts)"><input className="inp" type="number" step="any" value={lab.stop} onChange={setL("stop")} /></Field>
          <Field label="Slippage (pts)"><input className="inp" type="number" step="any" value={lab.slippage} onChange={setL("slippage")} /></Field>
          <Field label="Brokerage (₹/order)"><input className="inp" type="number" step="any" value={lab.brokerage} onChange={setL("brokerage")} /></Field>
          <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between gap-4">
            {btErr ? <Notice tone="loss">{btErr}</Notice> : btBusy ? <Spinner /> : <span className="text-[11px] text-mute">Jan–Jun 2025, seed 2025, ATM weekly option bought on each signal.</span>}
            <button className="btn btn-solid" disabled={btBusy}>Run simulation →</button>
          </div>
        </form>
        {bt && m && (
          <div className="mt-8 space-y-4">
            <KpiGrid cols={6}>
              <Kpi label="Net profit" value={inr(m.netProfit, { sign: true })} tone={tone(m.netProfit)} />
              <Kpi label="Win rate" value={pct(m.winRate, 1)} />
              <Kpi label="Max DD" value={pct(m.maxDrawdownPct)} tone="text-loss" />
              <Kpi label="Profit factor" value={num(m.profitFactor)} />
              <Kpi label="Sharpe" value={num(m.sharpe)} />
              <Kpi label="Trades" value={m.trades} />
            </KpiGrid>
            <LineChart height={240} baseline={bt.params.capital} series={[{ name: "Equity", data: bt.equity.map((e) => e.v), fill: true, color: "var(--ember)" }]} xLabels={bt.equity.map((e) => istDate(e.t))} yFmt={(n) => `${(n / 1e5).toFixed(2)}L`} />
            <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
              <div>
                <div className="lbl mb-2">Event log</div>
                <ul className="num h-[260px] space-y-1 overflow-y-auto border border-line bg-bg p-3 text-[11px] text-mute">
                  {bt.logs.slice(0, 80).map((l, i) => <li key={i}><span className="text-faint">{new Date(l.t + 5.5 * 3600e3).toISOString().slice(5, 16).replace("T", " ")}</span> {l.msg}</li>)}
                </ul>
              </div>
              <div>
                <div className="lbl mb-2">Transaction ledger</div>
                <div className="max-h-[260px] overflow-y-auto border border-line">
                  <Table>
                    <thead><tr><th>#</th><th>Contract</th><th>Side</th><th className="r">Entry</th><th className="r">Exit</th><th className="r">Qty</th><th>Why</th><th className="r">PnL</th></tr></thead>
                    <tbody>{bt.trades.slice(0, 40).map((t) => (
                      <tr key={t.id}><td className="text-faint">{t.id}</td><td>{t.contract}</td><td className={t.side === "LONG" ? "text-gain" : "text-loss"}>{t.side}</td><td className="r">{num(t.entry)}</td><td className="r">{num(t.exit)}</td><td className="r">{t.qty}</td><td className="text-mute">{t.reason}</td><td className={cx("r", tone(t.pnl))}>{inr(t.pnl, { sign: true })}</td></tr>
                    ))}</tbody>
                  </Table>
                </div>
              </div>
            </div>
          </div>
        )}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Black-Scholes options pricer" idx="D">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
            <Field label="Spot"><input className="inp" type="number" value={bs.spot} onChange={setB("spot")} /></Field>
            <Field label="Strike"><input className="inp" type="number" value={bs.strike} onChange={setB("strike")} /></Field>
            <Field label="Type"><Seg size="sm" value={bs.type} onChange={(v) => setBs((b) => ({ ...b, type: v }))} options={[{ value: "CE", label: "CE" }, { value: "PE", label: "PE" }]} /></Field>
            <Field label="IV %"><input className="inp" type="number" step="any" value={bs.iv} onChange={setB("iv")} /></Field>
            <Field label="DTE"><input className="inp" type="number" step="any" value={bs.dte} onChange={setB("dte")} /></Field>
            <Field label="Rate %"><input className="inp" type="number" step="any" value={bs.rate} onChange={setB("rate")} /></Field>
          </div>
          <KpiGrid cols={5} className="mt-6">
            <Kpi label="Premium" value={inr(g.price, { d: 2 })} />
            <Kpi label="Delta" value={num(g.delta, 4)} />
            <Kpi label="Gamma" value={num(g.gamma, 5)} />
            <Kpi label="Theta / day" value={num(g.theta, 2)} tone="text-loss" />
            <Kpi label="Vega / 1% IV" value={num(g.vega, 2)} />
          </KpiGrid>
        </Panel>

        <Panel title="Platform diagnostics" idx="E" right={<button className="btn btn-sm" onClick={check}>Re-check</button>}>
          <ul className="mb-5 space-y-2">
            {hl.map((h) => (
              <li key={h.path} className="flex items-center justify-between gap-3 border border-line px-3 py-2.5">
                <div><div className="text-[13px]">{h.name}</div><div className="num text-[11px] text-mute">GET {h.path}</div></div>
                <div className="flex items-center gap-3">{h.ms !== undefined && <span className="num text-[11px] text-mute">{h.ms} ms</span>}<Chip tone={h.ok === undefined ? undefined : h.ok ? "gain" : "loss"}>{h.ok === undefined ? "…" : h.ok ? "OK" : "DOWN"}</Chip></div>
              </li>
            ))}
          </ul>
          <div className="mb-2 flex items-center justify-between"><span className="lbl">Authenticated curl</span><CopyBtn text={curl} label="Copy curl" /></div>
          <pre className="num overflow-x-auto border border-line bg-bg p-3 text-[11px] leading-relaxed text-mute">{curl.replace(token, token.length > 24 ? `${token.slice(0, 20)}…` : token)}</pre>
          <p className="mt-2 text-[11px] text-faint">The access token is short-lived (15 min) and held only in memory. Copying includes the full token.</p>
        </Panel>
      </div>
    </>
  );
}
