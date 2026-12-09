"use client";

import { useEffect, useRef, useState } from "react";
import { Spark } from "@/components/charts";
import { Chip, Kpi, KpiGrid, PageHead, Panel, Toggle } from "@/components/ui";
import { cx, istTime } from "@/lib/format";

const NODES = ["ws-gw-1", "ws-gw-2", "ws-gw-3", "ws-feed-1", "ws-feed-2"];
const MSGS: [string, string][] = [
  ["INFO", "bar closed NIFTY 5m · published to stream:bars"],
  ["INFO", "risk gate approved order #{n} (margin headroom 61%)"],
  ["INFO", "consensus engine tick · 25/25 indicators"],
  ["WARN", "redis consumer lag 140 msgs on stream:orders"],
  ["INFO", "broker adapter ZERODHA ack SIMULATED"],
  ["INFO", "db pool checkout 3.1 ms"],
  ["WARN", "ws-feed-2 latency spike 96 ms"],
  ["INFO", "kill-switch heartbeat ok"],
  ["ERROR", "ANGELONE live route not implemented (501) — paper fill used"],
  ["INFO", "snapshot persisted · 18 rows"],
];
const walk = (v: number, s: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v + (Math.random() - 0.5) * s));

export default function Observability() {
  const [cpu, setCpu] = useState<number[]>(Array(30).fill(34));
  const [mem, setMem] = useState<number[]>(Array(30).fill(58));
  const [q, setQ] = useState<number[]>(Array(30).fill(40));
  const [pool, setPool] = useState(11);
  const [ws, setWs] = useState<number[]>([18, 22, 31, 14, 47]);
  const [logs, setLogs] = useState<{ t: number; lv: string; m: string }[]>([]);
  const [live, setLive] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const n = useRef(1);

  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => {
      setCpu((a) => [...a.slice(1), walk(a[a.length - 1], 12, 8, 92)]);
      setMem((a) => [...a.slice(1), walk(a[a.length - 1], 3, 40, 88)]);
      setQ((a) => [...a.slice(1), Math.max(0, walk(a[a.length - 1], 90, 0, 600))]);
      setPool((p) => Math.round(walk(p, 3, 4, 20)));
      setWs((w) => w.map((x) => Math.round(walk(x, 12, 6, 120))));
      const [lv, m] = MSGS[Math.floor(Math.random() * MSGS.length)];
      setLogs((l) => [...l, { t: Date.now(), lv, m: m.replace("{n}", String(n.current++ + 4100)) }].slice(-80));
    }, 1100);
    return () => clearInterval(id);
  }, [live]);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [logs]);

  const last = (a: number[]) => a[a.length - 1];
  return (
    <>
      <PageHead idx="15 · Control" title={<>System <em className="text-mute">telemetry</em></>} kicker="Resource and latency telemetry for the gateway, quant engine and queues. Values are a simulated stream for the UI — not read from a host." sim>
        <Toggle on={live} onChange={setLive} label={live ? "Streaming" : "Paused"} />
      </PageHead>

      <KpiGrid cols={4} className="mb-4">
        <Kpi label="CPU" value={`${last(cpu).toFixed(1)}%`} sub={<Spark data={cpu} color="var(--ember)" w={110} />} tone={last(cpu) > 75 ? "text-loss" : undefined} />
        <Kpi label="Memory" value={`${last(mem).toFixed(1)}%`} sub={<Spark data={mem} w={110} />} tone={last(mem) > 80 ? "text-warn" : undefined} />
        <Kpi label="Redis queue backlog" value={Math.round(last(q)).toLocaleString("en-IN")} sub={<Spark data={q} color="var(--warn)" w={110} />} />
        <Kpi label="DB pool" value={`${pool} / 20`} sub="active connections" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel title="Node WebSocket latency" idx="A">
          <div className="space-y-5">
            {NODES.map((nd, i) => (
              <div key={nd}>
                <div className="mb-1.5 flex justify-between text-[12px]"><span className="num text-mute">{nd}</span><span className={cx("num", ws[i] > 80 ? "text-loss" : ws[i] > 50 ? "text-warn" : "")}>{ws[i]} ms</span></div>
                <div className="h-[6px] bg-ink/10"><div className="h-full transition-[width] duration-700" style={{ width: `${Math.min(100, (ws[i] / 120) * 100)}%`, background: ws[i] > 80 ? "var(--loss)" : ws[i] > 50 ? "var(--warn)" : "var(--gain)" }} /></div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="System log" idx="B" flush right={<Chip tone="warn">SIMULATED</Chip>}>
          <div ref={box} className="num h-[340px] overflow-y-auto bg-bg p-4 text-[11.5px] leading-6">
            {logs.map((l, i) => (
              <div key={i} className="flex gap-3">
                <span className="text-faint">{istTime(l.t)}</span>
                <span className={cx("w-11", l.lv === "ERROR" ? "text-loss" : l.lv === "WARN" ? "text-warn" : "text-gain")}>{l.lv}</span>
                <span className="text-mute">{l.m}</span>
              </div>
            ))}
            {!logs.length && <span className="text-faint">Waiting for first event…</span>}
            <span className="blink text-ember">▌</span>
          </div>
        </Panel>
      </div>
    </>
  );
}
