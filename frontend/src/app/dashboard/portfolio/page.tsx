"use client";

import Link from "next/link";
import { useState } from "react";
import { CountUp } from "@/components/motion";
import { Kpi, KpiGrid, PageHead, Panel, Seg } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { PORTFOLIO } from "@/lib/demo";
import { cx, inr, pct, tone } from "@/lib/format";

type Row = (typeof PORTFOLIO)[number];

export default function Portfolio() {
  const app = useApp();
  const demo = app.demo;
  const [rows, setRows] = useState<Row[]>(PORTFOLIO);
  const [open, setOpen] = useState<string | null>("p1");
  const patch = (id: string, p: Partial<Row>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const todayRet = demo ? rows.reduce((s, r) => s + (r.live ? (r.weight / 100) * r.today * 100 : 0), 0) * 1.0 : 0;
  const todayAbs = (app.capital * todayRet) / 100;
  const nav = app.capital + todayAbs;
  const var3 = demo ? app.capital * 0.0187 : 0;

  return (
    <>
      <PageHead idx="03 · Observe" title={<>Active <em className="text-mute">portfolio</em></>} kicker="Net asset value, tail risk and every strategy sleeve in one terminal. Expand a row to tune lots, notes and read the AI analysis." sim={demo}>
        <Seg value={app.mode} onChange={app.setMode} options={[{ value: "FRESH0", label: "Fresh 0 Baseline" }, { value: "DEMO", label: "Demo Mode" }]} />
        <button className="btn" onClick={app.openCapital}>Edit capital</button>
      </PageHead>

      <KpiGrid cols={4} className="mb-6">
        <Kpi big label="Net portfolio value" value={<CountUp value={nav} format={(n) => inr(n)} />} sub={`Capital base ${inr(app.capital)}`} />
        <Kpi big label="Today's return" value={<CountUp value={todayRet} format={(n) => pct(n, 2, true)} />} tone={tone(todayRet)} sub={inr(todayAbs, { sign: true })} />
        <Kpi big label="3% VaR (1-day)" value={<CountUp value={var3} format={(n) => inr(n)} />} sub="97% parametric, simulated" tone={var3 ? "text-warn" : undefined} />
        <Kpi big label="Open positions" value={demo ? rows.reduce((s, r) => s + (r.live ? r.open : 0), 0) : 0} sub={`${rows.filter((r) => r.live).length} sleeves live`} />
      </KpiGrid>

      <Panel title="Strategy sleeves" idx="A" flush right={<Link href="/dashboard/portfolio/optimizer" className="btn btn-sm">Open optimizer →</Link>}>
        <div className="hidden grid-cols-[minmax(0,2fr)_130px_70px_90px_90px_80px_80px_24px] gap-3 border-b border-line2 px-4 py-2.5 lbl md:grid">
          <span>Strategy</span><span>Status</span><span className="text-right">Lots</span><span className="text-right">Open</span><span className="text-right">Risk /10</span><span className="text-right">Health</span><span className="text-right">AI</span><span />
        </div>
        {rows.map((r) => {
          const isOpen = open === r.id;
          const v = (n: number) => (demo ? n : 0);
          return (
            <div key={r.id} className="border-b border-line last:border-b-0">
              <div className={cx("grid grid-cols-2 items-center gap-3 px-4 py-3 transition-colors md:grid-cols-[minmax(0,2fr)_130px_70px_90px_90px_80px_80px_24px]", isOpen && "bg-raise")}>
                <button className="flex items-center gap-3 text-left" onClick={() => setOpen(isOpen ? null : r.id)}>
                  <span className="text-[14px]">{r.name}</span>
                </button>
                <Seg size="sm" value={r.live ? "LIVE" : "PAUSED"} onChange={(x) => patch(r.id, { live: x === "LIVE" })} options={[{ value: "LIVE", label: "LIVE" }, { value: "PAUSED", label: "PAUSED" }]} />
                <span className="num text-right text-[12px]">{v(r.lots)}</span>
                <span className="num text-right text-[12px]">{r.live ? v(r.open) : 0}</span>
                <span className={cx("num text-right text-[12px]", v(r.risk) >= 7 ? "text-loss" : v(r.risk) >= 5 ? "text-warn" : "")}>{v(r.risk)}</span>
                <span className="num text-right text-[12px]">{v(r.health)}</span>
                <span className="num text-right text-[12px]">{v(r.ai)}</span>
                <button onClick={() => setOpen(isOpen ? null : r.id)} className="text-right text-mute" aria-label="Expand">{isOpen ? "–" : "+"}</button>
              </div>
              {isOpen && (
                <div className="grid gap-6 border-t border-line bg-raise px-4 py-5 lg:grid-cols-[220px_1fr_1fr]">
                  <div className="space-y-4">
                    <div>
                      <div className="lbl mb-2">Lots</div>
                      <div className="flex items-center border border-line2">
                        <button className="px-3 py-2 hover:bg-ink hover:text-bg" onClick={() => patch(r.id, { lots: Math.max(0, r.lots - 1) })}>−</button>
                        <span className="num flex-1 text-center text-[14px]">{demo ? r.lots : 0}</span>
                        <button className="px-3 py-2 hover:bg-ink hover:text-bg" onClick={() => patch(r.id, { lots: r.lots + 1 })}>+</button>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-px border border-line bg-line text-center">
                      {[["Risk", v(r.risk)], ["Health", v(r.health)], ["AI", v(r.ai)]].map(([k, x]) => (
                        <div key={k} className="bg-panel p-2"><div className="lbl">{k}</div><div className="num mt-1 text-[16px]">{x}</div></div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="lbl mb-2">Notes</div>
                    <textarea className="inp" rows={4} value={r.notes} onChange={(e) => patch(r.id, { notes: e.target.value })} />
                  </div>
                  <div>
                    <div className="lbl mb-2">AI analysis <span className="text-warn">· simulated</span></div>
                    <p className="text-[12.5px] leading-relaxed text-mute">{demo ? r.analysis : "No analysis yet — the Fresh 0 baseline has no trade history to analyse."}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </Panel>
    </>
  );
}
