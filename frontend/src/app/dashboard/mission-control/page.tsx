"use client";

import { animate, stagger } from "animejs";
import { useEffect, useMemo, useRef, useState } from "react";
import { Spark } from "@/components/charts";
import { Chip, Kpi, KpiGrid, Notice, PageHead, Panel, Seg, Table, Toggle } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { cx, num, pct, tone } from "@/lib/format";
import { FLEET } from "@/lib/demo";

const STAGES = [
  {
    n: "01",
    name: "Market Tick Feed",
    desc: "Ingests the simulated tick stream, normalises symbols and publishes bars to Redis streams. In PAPER mode ticks are generated, never sourced from an exchange.",
    metrics: [["Ticks / sec", "1,284"], ["Feed lag", "12 ms"], ["Source", "SIMULATED"]],
    events: ["bar NIFTY 5m closed 24,351.20", "tick burst 412/s BANKNIFTY", "stream lag 9 ms", "symbol map refreshed"],
  },
  {
    n: "02",
    name: "25-Indicator AI Engine",
    desc: "Computes trend, momentum, volatility, volume and pattern indicators, then reduces them to a weighted consensus score between −100 and +100.",
    metrics: [["Indicators", "25 / 25"], ["Consensus", "+34.6"], ["Compute", "6.2 ms"]],
    events: ["consensus +31.8 → BUY bias", "RSI(14) 58.4 neutral-bull", "ATR(14) 41.2 pts", "supertrend flipped long"],
  },
  {
    n: "03",
    name: "Martingale Lot Scaler",
    desc: "Maps the loss streak to a ×2 lot ladder (1 → 2 → 4 → 8) and caps the step so exposure can never exceed the configured ceiling.",
    metrics: [["Current step", "1 / 4"], ["Lots", "1"], ["Ceiling", "8 lots"]],
    events: ["win → reset to step 1", "ladder cap enforced at step 4", "lot size 1 × 65 qty", "recovery target ₹ 1,300"],
  },
  {
    n: "04",
    name: "Risk Oversight Gate",
    desc: "Final veto before any order leaves the engine: intraday loss limit, exposure caps, margin headroom and the master kill switch are all evaluated here.",
    metrics: [["Rules armed", "9 / 9"], ["Rejects today", "2"], ["Kill switch", "ARMED"]],
    events: ["order approved · margin headroom 61%", "reject: exposure cap BANKNIFTY", "daily loss 22% of limit", "kill switch heartbeat ok"],
    locked: true,
  },
  {
    n: "05",
    name: "Broker Routing",
    desc: "Routes approved orders to a broker adapter. Adapters validate credentials and return SIMULATED paper fills; live routing is disabled while EXECUTION_MODE=PAPER.",
    metrics: [["Adapters", "5"], ["Mode", "PAPER"], ["Avg ack", "41 ms"]],
    events: ["ZERODHA ack SIMULATED fill", "DHAN adapter healthy", "OPENALGO credential check ok", "ANGELONE live route not implemented (501)"],
  },
];

export default function MissionControl() {
  const app = useApp();
  const demo = app.demo;
  const [sel, setSel] = useState(0);
  const [held, setHeld] = useState<Record<number, boolean>>({});
  const [status, setStatus] = useState<Record<string, "RUNNING" | "PAUSED" | "SUSPENDED">>(() => Object.fromEntries(FLEET.map((f) => [f.id, f.status])));
  const [log, setLog] = useState<string[]>([]);
  const [rate, setRate] = useState<number[]>(() => Array.from({ length: 24 }, (_, i) => 40 + Math.sin(i / 3) * 10 + (i % 5) * 2));
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const els = track.current?.querySelectorAll<HTMLElement>("[data-packet]");
    if (!els?.length) return;
    const a = animate(els, { left: ["0%", "100%"], opacity: [0, 1, 1, 0], duration: 3600, ease: "linear", loop: true, delay: stagger(900) });
    return () => {
      a.cancel();
    };
  }, []);

  useEffect(() => {
    const ev = STAGES[sel].events;
    let i = 0;
    const id = setInterval(() => {
      const t = new Date().toLocaleTimeString("en-IN", { hour12: false, timeZone: "Asia/Kolkata" });
      setLog((l) => [`${t}  ${ev[i++ % ev.length]}`, ...(i === 1 ? [] : l)].slice(0, 7));
      setRate((r) => [...r.slice(1), 38 + Math.random() * 24]);
    }, 1300);
    return () => clearInterval(id);
  }, [sel]);

  const rows = FLEET.map((f) => ({ ...f, status: status[f.id] }));
  const counts = useMemo(() => ({ run: rows.filter((r) => r.status === "RUNNING").length, pause: rows.filter((r) => r.status === "PAUSED").length, susp: rows.filter((r) => r.status === "SUSPENDED").length }), [rows]);
  const st = STAGES[sel];
  const z = (v: number) => (demo ? v : 0);

  return (
    <>
      <PageHead idx="02 · Observe" title={<>Mission <em className="text-mute">control</em></>} kicker="Inspect the five-stage execution pipeline and govern the strategy fleet. All routing is paper — fills are simulated." sim={demo}>
        <Seg value={app.mode} onChange={app.setMode} options={[{ value: "FRESH0", label: "Fresh 0 Mode" }, { value: "DEMO", label: "Simulated Demo" }]} />
      </PageHead>

      <Panel title="Execution pipeline" idx="A" className="mb-4" right={<Chip tone="warn">PAPER</Chip>}>
        <div ref={track} className="relative">
          <div className="absolute left-0 right-0 top-[19px] h-px bg-line2" />
          <div className="pointer-events-none absolute left-0 right-0 top-[15px] h-[9px]">
            {[0, 1, 2].map((i) => (
              <i key={i} data-packet className="absolute top-0 block h-[9px] w-[9px] bg-ember" style={{ opacity: 0 }} />
            ))}
          </div>
          <div className="relative grid grid-cols-5 gap-2">
            {STAGES.map((s, i) => (
              <button key={s.n} onClick={() => { setSel(i); setLog([]); }} className="group text-left">
                <span className={cx("mx-auto mb-3 flex h-10 w-10 items-center justify-center border bg-panel num text-[12px] transition-colors md:mx-0", sel === i ? "border-ember bg-ember text-on-ember" : "border-line2 group-hover:border-ink", held[i] && "border-warn")}>
                  {s.n}
                </span>
                <span className={cx("block text-center text-[11px] leading-tight transition-colors md:text-left md:text-[12px]", sel === i ? "text-ink" : "text-mute")}>{s.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-6 border-t border-line pt-6 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <span className="num text-[11px] text-ember">{st.n}</span>
              <h3 className="disp text-[30px] leading-none">{st.name}</h3>
            </div>
            <p className="max-w-xl text-[13px] leading-relaxed text-mute">{st.desc}</p>
            <div className="mt-5 grid grid-cols-3 gap-px border border-line bg-line">
              {st.metrics.map(([k, v]) => (
                <div key={k} className="bg-panel p-3">
                  <div className="lbl">{k}</div>
                  <div className="num mt-2 text-[15px]">{v}</div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-4">
              <Toggle
                on={st.locked ? true : !held[sel]}
                disabled={!!st.locked}
                onChange={(v) => setHeld((h) => ({ ...h, [sel]: !v }))}
                label={st.locked ? "Always on" : held[sel] ? "Held" : "Active"}
              />
              {st.locked && <span className="text-[11px] text-faint">The risk gate cannot be bypassed.</span>}
            </div>
            {held[sel] && <div className="mt-4"><Notice tone="warn">Stage {st.n} is held — downstream stages receive no new signals until it is released.</Notice></div>}
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="lbl">Stage throughput</span>
              <Spark data={rate} color="var(--ember)" w={120} />
            </div>
            <ul className="num min-h-[168px] space-y-1.5 border border-line bg-bg p-3 text-[11px] text-mute">
              {log.map((l, i) => (
                <li key={l + i} className={i === 0 ? "text-ink" : ""}>{l}</li>
              ))}
            </ul>
          </div>
        </div>
      </Panel>

      <KpiGrid className="mb-4" cols={4}>
        <Kpi label="Running" value={counts.run} sub="strategies" tone="text-gain" />
        <Kpi label="Paused" value={counts.pause} sub="by operator" tone="text-warn" />
        <Kpi label="Suspended" value={counts.susp} sub="by risk gate" tone="text-loss" />
        <Kpi label="Avg latency" value={`${Math.round(FLEET.reduce((s, f) => s + f.latency, 0) / FLEET.length)} ms`} sub="simulated ack" />
      </KpiGrid>

      <Panel title="Active strategies monitor" idx="B" flush right={<Seg size="sm" value={demo ? "d" : "f"} onChange={(v) => app.setMode(v === "d" ? "DEMO" : "FRESH0")} options={[{ value: "f", label: "Fresh 0" }, { value: "d", label: "Demo" }]} />}>
        <Table>
          <thead>
            <tr>
              <th>Strategy</th><th>Status</th><th>Position</th><th className="r">Alloc %</th><th className="r">Today</th><th className="r">Overall</th><th className="r">DD</th><th className="r">Exposure</th><th className="r">Latency</th><th>Broker</th><th className="r">Health</th><th className="r">AI</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-sans text-[13px]">{r.name}</td>
                <td><Chip tone={r.status === "RUNNING" ? "gain" : r.status === "PAUSED" ? "warn" : "loss"}>{demo ? r.status : r.status === "SUSPENDED" ? "SUSPENDED" : "PAUSED"}</Chip></td>
                <td className="text-mute">{demo ? r.position : "FLAT"}</td>
                <td className="r">{num(r.alloc, 1)}</td>
                <td className={cx("r", tone(z(r.today)))}>{pct(z(r.today), 2, true)}</td>
                <td className={cx("r", tone(z(r.overall)))}>{pct(z(r.overall), 1, true)}</td>
                <td className="r">{pct(z(r.dd), 1)}</td>
                <td className="r">{pct(z(r.exposure), 1)}</td>
                <td className="r">{z(r.latency)} ms</td>
                <td className="text-mute">{r.broker}</td>
                <td className="r">{z(r.health)}</td>
                <td className="r">{z(r.ai)}</td>
                <td className="r">
                  <button
                    className="btn btn-sm"
                    disabled={r.status === "SUSPENDED" || !demo}
                    onClick={() => setStatus((s) => ({ ...s, [r.id]: s[r.id] === "RUNNING" ? "PAUSED" : "RUNNING" }))}
                  >
                    {r.status === "RUNNING" ? "Pause" : "Resume"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
    </>
  );
}
