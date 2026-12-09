"use client";

import { useMemo } from "react";
import { LineChart, StackBar } from "@/components/charts";
import { CountUp } from "@/components/motion";
import { Kpi, KpiGrid, Notice, PageHead, Panel, Seg, SimBadge } from "@/components/ui";
import { TICK_KEYS, useApp } from "@/lib/app-state";
import { ALLOC, GAINERS, LOSERS, SECTORS, demoEquity, kpis } from "@/lib/demo";
import { cx, inr, istTime, num, pct, tone } from "@/lib/format";

export default function Overview() {
  const app = useApp();
  const demo = app.demo;
  const k = useMemo(() => kpis(app.capital), [app.capital]);
  const eq = useMemo(() => (demo ? demoEquity(app.capital, 30) : Array(30).fill(app.capital)), [demo, app.capital]);
  const today = demo ? k.todayPnl : 0;
  const week = demo ? k.weeklyPnl : 0;
  const labels = eq.map((_, i) => `D-${29 - i}`);

  return (
    <>
      <PageHead
        idx="01 · Observe"
        title={
          <>
            Overview <em className="text-mute">terminal</em>
          </>
        }
        kicker="Capital, performance and exposure at a glance. Switch between a clean Fresh 0 baseline and a populated simulated demo book."
        sim={demo}
      >
        <Seg
          value={app.mode}
          onChange={app.setMode}
          options={[
            { value: "FRESH0", label: "Fresh 0 Mode" },
            { value: "DEMO", label: "Simulated Demo" },
          ]}
        />
        <div className="text-right">
          <div className="lbl">Last sync</div>
          <div className="num text-[12px]">{app.lastSync ? istTime(app.lastSync) : "--:--:--"} IST</div>
        </div>
      </PageHead>

      {/* live-ticking demo market strip */}
      <div data-r className="mb-4 flex items-center justify-between">
        <span className="lbl">Market strip</span>
        <SimBadge label="SIMULATED DEMO TICKS" />
      </div>
      <div data-r className="mb-8 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
        {TICK_KEYS.map((key) => {
          const t = app.ticks[key];
          const chg = t.px - t.open;
          return (
            <div key={key} className="bg-panel p-4">
              <div className="flex items-center justify-between">
                <span className="lbl">{key}</span>
                <span className={cx("text-[9px]", t.dir > 0 ? "text-gain" : t.dir < 0 ? "text-loss" : "text-faint")}>{t.dir > 0 ? "▲" : t.dir < 0 ? "▼" : "■"}</span>
              </div>
              <div className="num mt-3 text-[24px] leading-none">{num(t.px)}</div>
              <div className={cx("num mt-2 text-[11px]", tone(chg))}>
                {chg >= 0 ? "+" : ""}
                {num(chg)} · {pct((chg / t.open) * 100, 2, true)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Current capital" idx="A" right={<button className="btn btn-sm" onClick={app.openCapital}>Edit capital</button>}>
          <div className="disp text-[64px] leading-none md:text-[104px]">
            <CountUp value={app.capital} format={(n) => inr(n)} />
          </div>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-mute">
            <span>
              Today <span className={cx("num", tone(today))}>{inr(today, { sign: true })}</span>
            </span>
            <span>
              Week <span className={cx("num", tone(week))}>{inr(week, { sign: true })}</span>
            </span>
            <span>{demo ? "Equity — last 30 sessions (simulated)" : "Fresh 0 baseline — no activity yet"}</span>
          </div>
          <LineChart className="mt-6" height={190} series={[{ name: "Equity", data: eq, fill: true, color: "var(--ember)" }]} xLabels={labels} yFmt={(n) => `${(n / 1e5).toFixed(1)}L`} />
        </Panel>
        <div className="grid gap-4">
          <Panel title="Today's PnL" idx="B">
            <div className={cx("disp text-[48px] leading-none", tone(today))}>
              <CountUp value={today} format={(n) => inr(n, { sign: true })} />
            </div>
            <div className="num mt-2 text-[12px] text-mute">{pct((today / app.capital) * 100 || 0, 2, true)} of capital</div>
          </Panel>
          <Panel title="Weekly PnL" idx="C">
            <div className={cx("disp text-[48px] leading-none", tone(week))}>
              <CountUp value={week} format={(n) => inr(n, { sign: true })} />
            </div>
            <div className="num mt-2 text-[12px] text-mute">{pct((week / app.capital) * 100 || 0, 2, true)} of capital</div>
          </Panel>
        </div>
      </div>

      <KpiGrid cols={6} className="mb-4">
        <Kpi label="Max drawdown" value={demo ? pct(k.maxDd) : "0.00%"} tone={demo ? "text-loss" : undefined} sub="peak-to-trough" />
        <Kpi label="Win rate" value={demo ? pct(k.winRate, 1) : "0.0%"} sub="closed trades" />
        <Kpi label="Profit factor" value={demo ? num(k.profitFactor) : "0.00"} sub="gross win / loss" />
        <Kpi label="Sharpe ratio" value={demo ? num(k.sharpe) : "0.00"} sub="annualised" />
        <Kpi label="Open trades" value={demo ? k.open : 0} sub="paper positions" />
        <Kpi label="Closed trades" value={demo ? k.closed : 0} sub="since inception" />
      </KpiGrid>

      {!demo && (
        <div data-r className="mb-4">
          <Notice tone="warn">Fresh 0 Mode — every PnL, ratio and position starts at zero. Switch to Simulated Demo to populate the book with generated figures.</Notice>
        </div>
      )}

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Capital allocation" idx="D" right={demo ? <SimBadge /> : undefined}>
          {demo ? (
            <StackBar items={ALLOC.map((a) => ({ label: a.label, value: (app.capital * a.pct) / 100 }))} fmt={(n) => inr(n)} />
          ) : (
            <StackBar items={[{ label: "Unallocated cash", value: app.capital, color: "var(--line2)" }]} fmt={(n) => inr(n)} />
          )}
        </Panel>
        <Panel title="Top gainers / losers" idx="E" right={demo ? <SimBadge /> : undefined} flush>
          {demo ? (
            <div className="grid grid-cols-2 divide-x divide-line">
              {[GAINERS, LOSERS].map((list, c) => (
                <ul key={c} className="p-4">
                  <li className="lbl mb-3">{c === 0 ? "Gainers" : "Losers"}</li>
                  {list.map((s) => (
                    <li key={s.sym} className="flex items-baseline justify-between py-1.5 text-[12px]">
                      <span>{s.sym}</span>
                      <span className={cx("num", tone(s.chg))}>{pct(s.chg, 2, true)}</span>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          ) : (
            <p className="p-4 text-[12px] text-mute">No positions yet.</p>
          )}
        </Panel>
      </div>

      <Panel title="Sector heatmap" idx="F" right={demo ? <SimBadge /> : undefined}>
        {demo ? (
          <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3 lg:grid-cols-6">
            {SECTORS.map((s) => (
              <div
                key={s.name}
                className="group flex h-[88px] flex-col justify-between p-3 transition-transform hover:scale-[1.03]"
                style={{ background: `color-mix(in srgb, var(--${s.chg >= 0 ? "gain" : "loss"}) ${Math.round(Math.min(1, Math.abs(s.chg) / 1.8) * 60)}%, var(--panel))` }}
              >
                <span className="lbl text-ink">{s.name}</span>
                <span className="num text-[18px]">{pct(s.chg, 2, true)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-mute">Heatmap populates in Simulated Demo mode.</p>
        )}
      </Panel>
    </>
  );
}
