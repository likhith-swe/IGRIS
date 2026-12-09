"use client";

import { useMemo } from "react";
import { HeatGrid, LineChart } from "@/components/charts";
import { Kpi, KpiGrid, PageHead, Panel, Table } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { MONTHS, monthlyMatrix } from "@/lib/demo";
import { cx, inr, num, pct, tone } from "@/lib/format";
import { fanPaths } from "@/lib/quant";
import { gauss, mulberry32 } from "@/lib/rng";

const DOW = [
  ["Monday", 58, 61.2, 1840], ["Tuesday", 61, 63.9, 2410], ["Wednesday", 55, 57.4, 960], ["Thursday", 64, 52.8, -1320], ["Friday", 52, 59.6, 1580],
] as const;

export default function Analytics() {
  const app = useApp();
  const demo = app.demo;
  const c = app.capital;
  const sharpe = useMemo(() => {
    const r = mulberry32(31);
    const out: number[] = [];
    let v = 1.4;
    for (let i = 0; i < 180; i++) {
      v = Math.min(2.6, Math.max(0.2, v + gauss(r) * 0.06));
      out.push(v);
    }
    return out;
  }, []);
  const mat = useMemo(() => monthlyMatrix([2024, 2025, 2026], 5, 1.7, 3.1, { year: 2026, month: 5 }), []);
  const ytd = mat.map((r) => r.reduce<number>((s, v) => s + (v ?? 0), 0));
  const fan = useMemo(() => fanPaths(30, 0.0009, 0.0062, 3000, 9, c), [c]);
  const days = [5, 10, 15, 20, 25, 30];

  return (
    <>
      <PageHead idx="09 · Research" title={<>Portfolio <em className="text-mute">analytics</em></>} kicker="Edge quality, forward risk and calendar behaviour of the simulated book." sim={demo}>
        <button className="btn" onClick={() => app.setMode(demo ? "FRESH0" : "DEMO")}>{demo ? "Switch to Fresh 0" : "Load simulated demo"}</button>
      </PageHead>

      {!demo ? (
        <Panel title="Fresh 0 baseline" idx="—"><p className="text-[13px] text-mute">There is no trade history yet, so no analytics can be computed. Load the simulated demo to explore this screen.</p></Panel>
      ) : (
        <>
          <KpiGrid cols={4} className="mb-4">
            <Kpi big label="Expectancy ratio" value="0.38 R" sub="avg PnL per unit risk" />
            <Kpi big label="Monte Carlo risk" value={pct(14.2, 1)} sub="P95 max drawdown, 3,000 paths" tone="text-warn" />
            <Kpi big label="Walk-forward score" value="74 / 100" sub="OOS efficiency, 5 folds" />
            <Kpi big label="Rolling 30D Sharpe" value={num(sharpe[sharpe.length - 1])} sub="trailing 30 sessions" />
          </KpiGrid>

          <Panel title="Rolling 30-day Sharpe" idx="A" className="mb-4">
            <LineChart height={220} series={[{ name: "Sharpe", data: sharpe, color: "var(--ember)", fill: true }]} xLabels={sharpe.map((_, i) => `D-${179 - i}`)} yFmt={(n) => n.toFixed(1)} baseline={1} />
          </Panel>

          <Panel title="Monthly return heatmap · %" idx="B" className="mb-4">
            <HeatGrid rows={["2024", "2025", "2026"]} cols={[...MONTHS, "YTD"]} values={mat.map((r, i) => [...r, ytd[i]])} fmt={(v) => v.toFixed(1)} rowW={56} cell={42} hotCol="YTD" />
          </Panel>

          <div className="grid gap-4 xl:grid-cols-2">
            <Panel title="Day-of-week performance" idx="C" flush>
              <Table>
                <thead><tr><th>Day</th><th className="r">Trades</th><th className="r">Win rate</th><th className="r">Net PnL</th></tr></thead>
                <tbody>
                  {DOW.map(([d, n, w, p]) => (
                    <tr key={d} className={cx(d === "Thursday" && "bg-ember/10")}>
                      <td>{d}{d === "Thursday" && <span className="lbl ml-3 text-ember">expiry</span>}</td><td className="r">{n}</td><td className="r">{pct(w, 1)}</td><td className={cx("r", tone(p))}>{inr(p, { sign: true })}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Panel>
            <Panel title="30-day Monte Carlo percentiles" idx="D" flush>
              <Table>
                <thead><tr><th>Day</th><th className="r">P10</th><th className="r">P50</th><th className="r">P90</th></tr></thead>
                <tbody>
                  {days.map((d) => (
                    <tr key={d}><td>Day {d}</td><td className="r text-loss">{inr(fan[d].p10)}</td><td className="r">{inr(fan[d].p50)}</td><td className="r text-gain">{inr(fan[d].p90)}</td></tr>
                  ))}
                </tbody>
              </Table>
              <div className="border-t border-line p-4">
                <LineChart height={170} series={[{ name: "P50", data: fan.map((f) => f.p50), color: "var(--ember)" }]} band={{ lo: fan.map((f) => f.p10), hi: fan.map((f) => f.p90) }} baseline={c} xLabels={fan.map((_, i) => `D${i}`)} yFmt={(n) => `${(n / 1e5).toFixed(1)}L`} />
              </div>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
