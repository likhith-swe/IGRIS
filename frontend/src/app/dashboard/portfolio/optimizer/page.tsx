"use client";

import { useMemo, useState } from "react";
import { HeatGrid, StackBar } from "@/components/charts";
import { CountUp } from "@/components/motion";
import { Kpi, KpiGrid, PageHead, Panel, Seg, Table } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { OPT_CORR, OPT_MU, OPT_NAMES, OPT_VOL, RF, optimize } from "@/lib/demo";
import { inr, num, pct } from "@/lib/format";

export default function Optimizer() {
  const app = useApp();
  const [model, setModel] = useState<"SHARPE" | "MINVAR">("SHARPE");
  const res = useMemo(() => optimize(model), [model]);

  return (
    <>
      <PageHead idx="04 · Observe" title={<>Allocation <em className="text-mute">optimizer</em></>} kicker="Long-only weights with a 45% single-strategy cap, solved over a simulated return and covariance model. Capital is distributed over your current capital base." sim>
        <Seg value={model} onChange={setModel} options={[{ value: "SHARPE", label: "Max Sharpe Ratio" }, { value: "MINVAR", label: "Minimum Variance" }]} />
        <button className="btn" onClick={app.openCapital}>Capital {inr(app.capital)}</button>
      </PageHead>

      <KpiGrid cols={4} className="mb-4">
        <Kpi label="Expected return (ann.)" value={<CountUp value={res.ret} format={(n) => pct(n)} />} />
        <Kpi label="Portfolio volatility" value={<CountUp value={res.vol} format={(n) => pct(n)} />} />
        <Kpi label={`Sharpe (rf ${RF}%)`} value={<CountUp value={res.sharpe} format={(n) => num(n)} />} />
        <Kpi label="Capital base" value={inr(app.capital)} sub="editable from header" />
      </KpiGrid>

      <Panel title="Weight distribution" idx="A" className="mb-4">
        <StackBar items={OPT_NAMES.map((n, i) => ({ label: n, value: res.w[i] * app.capital }))} fmt={(n) => inr(n)} />
      </Panel>

      <Panel title="Strategy weights" idx="B" flush className="mb-4">
        <Table>
          <thead>
            <tr><th>Strategy</th><th className="r">Weight %</th><th className="r">Capital allocated</th><th className="r">Sharpe</th><th className="r">Volatility</th><th className="r">Risk contribution</th></tr>
          </thead>
          <tbody>
            {OPT_NAMES.map((n, i) => (
              <tr key={n}>
                <td className="font-sans text-[13px]">{n}</td>
                <td className="r">
                  <span className="inline-flex items-center gap-3">
                    <span className="relative hidden h-[4px] w-24 bg-ink/10 sm:block"><i className="absolute inset-y-0 left-0 bg-ember transition-[width] duration-700" style={{ width: `${(res.w[i] / 0.45) * 100}%` }} /></span>
                    {pct(res.w[i] * 100, 1)}
                  </span>
                </td>
                <td className="r">{inr(res.w[i] * app.capital)}</td>
                <td className="r">{num((OPT_MU[i] - RF) / OPT_VOL[i])}</td>
                <td className="r">{pct(OPT_VOL[i], 1)}</td>
                <td className="r">{pct(res.rc[i] * 100, 1)}</td>
              </tr>
            ))}
            <tr>
              <td className="lbl text-ink">Portfolio</td>
              <td className="r">100.0%</td>
              <td className="r">{inr(app.capital)}</td>
              <td className="r">{num(res.sharpe)}</td>
              <td className="r">{pct(res.vol, 2)}</td>
              <td className="r">100.0%</td>
            </tr>
          </tbody>
        </Table>
      </Panel>

      <Panel title="Strategy correlation matrix" idx="C">
        <HeatGrid rows={OPT_NAMES} cols={OPT_NAMES.map((n) => n.split(" ").map((w) => w[0]).join(""))} values={OPT_CORR} fmt={(n) => n.toFixed(2)} domain={1} rowW={170} cell={36} mono />
        <p className="mt-3 text-[11px] text-faint">Columns use initials of the row names. Correlations are assumptions in this demo, not estimated from your trades.</p>
      </Panel>
    </>
  );
}
