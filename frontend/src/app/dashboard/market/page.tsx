"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Chip, Kpi, KpiGrid, PageHead, Panel, Seg } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { cx, num, pct, tone } from "@/lib/format";
import { blackScholes } from "@/lib/quant";

const Scene = dynamic(() => import("@/components/scene"), { ssr: false });
type Idx = "NIFTY 50" | "BANKNIFTY" | "SENSEX";
const STEP: Record<Idx, number> = { "NIFTY 50": 50, BANKNIFTY: 100, SENSEX: 100 };

function nextThursday() {
  const d = new Date();
  d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7 || 7));
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Market() {
  const app = useApp();
  const [idx, setIdx] = useState<Idx>("NIFTY 50");
  const [tick, setTick] = useState(0);
  const expiry = useMemo(() => nextThursday(), []);
  useEffect(() => { const id = setInterval(() => setTick((t) => t + 1), 2000); return () => clearInterval(id); }, []);
  const t = app.ticks[idx];
  const spot = t.px;
  const step = STEP[idx];
  const atm = Math.round(spot / step) * step;

  const rows = useMemo(() => {
    const out = [];
    for (let k = -10; k <= 10; k++) {
      const K = atm + k * step;
      const d = Math.abs(k);
      const ivC = 0.132 + 0.0035 * d ** 1.25 - (k > 0 ? 0.0005 * k : 0);
      const ivP = 0.134 + 0.0042 * d ** 1.25 + (k < 0 ? 0.0006 * d : 0);
      const T = 4 / 365;
      const c = blackScholes(spot, K, T, 0.065, ivC, "CE");
      const p = blackScholes(spot, K, T, 0.065, ivP, "PE");
      const j = 1 + Math.sin(tick * 1.3 + k) * 0.004;
      const bell = Math.exp(-((k / 5.5) ** 2));
      const oiC = Math.round((1.9e6 * bell * (k >= 0 ? 1.45 : 0.7) * (1 + 0.3 * Math.sin(k * 1.7))) / 65) * 65;
      const oiP = Math.round((1.9e6 * bell * (k <= 0 ? 1.45 : 0.7) * (1 + 0.3 * Math.cos(k * 1.5))) / 65) * 65;
      out.push({ K, k, c: { ...c, price: c.price * j, iv: ivC * 100, oi: oiC, vol: Math.round(oiC * (0.22 + 0.1 * Math.abs(Math.sin(k + tick * 0.2)))) }, p: { ...p, price: p.price * j, iv: ivP * 100, oi: oiP, vol: Math.round(oiP * (0.2 + 0.1 * Math.abs(Math.cos(k + tick * 0.2)))) } });
    }
    return out;
  }, [spot, atm, step, tick]);

  const callOI = rows.reduce((s, r) => s + r.c.oi, 0);
  const putOI = rows.reduce((s, r) => s + r.p.oi, 0);
  const maxOI = Math.max(...rows.flatMap((r) => [r.c.oi, r.p.oi]));
  const chg = spot - t.open;
  const adv = 31 + Math.round(Math.sin(tick / 3) * 2);

  return (
    <>
      <PageHead idx="11 · Simulate" title={<>Options chain <em className="text-mute">& breadth</em></>} kicker="A Black-Scholes generated chain around the simulated spot with a modelled IV smile. Open interest and volume are synthetic shapes, not exchange data." sim>
        <Seg value={idx} onChange={setIdx} options={(["NIFTY 50", "BANKNIFTY", "SENSEX"] as Idx[]).map((v) => ({ value: v, label: v }))} />
      </PageHead>

      <KpiGrid cols={4} className="mb-4">
        <Kpi big label={`${idx} spot`} value={num(spot)} sub={<span className={tone(chg)}>{chg >= 0 ? "+" : ""}{num(chg)} · {pct((chg / t.open) * 100, 2, true)}</span>} />
        <Kpi label="PCR (OI)" value={num(putOI / callOI)} sub={putOI / callOI > 1 ? "put-heavy" : "call-heavy"} />
        <Kpi label="Expiry" value={<span className="text-[17px]">{expiry || "—"}</span>} sub="DEMO weekly · 4 DTE" />
        <Kpi label="ATM strike" value={atm.toLocaleString("en-IN")} sub={`step ${step}`} />
      </KpiGrid>

      <Panel title="Option chain" idx="A" flush className="mb-4" right={<Chip tone="warn">SIMULATED DEMO</Chip>}>
        <div className="overflow-x-auto">
          <table className="tbl min-w-[980px]">
            <thead>
              <tr>
                <th colSpan={5} className="c !text-gain">Calls</th><th className="c">&nbsp;</th><th colSpan={5} className="c !text-loss">Puts</th>
              </tr>
              <tr>
                <th className="r">OI</th><th className="r">Vol</th><th className="r">IV</th><th className="r">LTP</th><th className="r">Δ</th>
                <th className="c !text-ink">Strike</th>
                <th className="r">Δ</th><th className="r">LTP</th><th className="r">IV</th><th className="r">Vol</th><th className="r">OI</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.K} className={cx(r.k === 0 && "bg-ember/10")}>
                  <td className="r relative"><i className="absolute inset-y-1 right-0 bg-gain/15" style={{ width: `${(r.c.oi / maxOI) * 100}%` }} /><span className="relative">{r.c.oi.toLocaleString("en-IN")}</span></td>
                  <td className="r text-mute">{r.c.vol.toLocaleString("en-IN")}</td>
                  <td className="r text-mute">{num(r.c.iv, 1)}</td>
                  <td className={cx("r", r.k < 0 && "text-ink")}>{num(r.c.price)}</td>
                  <td className="r text-mute">{num(r.c.delta, 2)}</td>
                  <td className={cx("c", r.k === 0 ? "text-ember" : "text-ink")}>{r.K.toLocaleString("en-IN")}</td>
                  <td className="r text-mute">{num(r.p.delta, 2)}</td>
                  <td className={cx("r", r.k > 0 && "text-ink")}>{num(r.p.price)}</td>
                  <td className="r text-mute">{num(r.p.iv, 1)}</td>
                  <td className="r text-mute">{r.p.vol.toLocaleString("en-IN")}</td>
                  <td className="r relative"><i className="absolute inset-y-1 left-0 bg-loss/15" style={{ width: `${(r.p.oi / maxOI) * 100}%` }} /><span className="relative">{r.p.oi.toLocaleString("en-IN")}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Implied volatility surface" idx="B" flush right={<Chip tone="warn">MODELLED</Chip>}>
          <div className="relative h-[340px]">
            <Scene variant="surface" className="absolute inset-0" />
            <div className="lbl pointer-events-none absolute bottom-3 left-4 text-faint">Strike → · Expiry ↑ · Height = IV</div>
          </div>
        </Panel>
        <Panel title="Breadth scanner" idx="C">
          <div className="mb-4 flex items-baseline justify-between"><span className="lbl">NIFTY 50 constituents</span><span className="num text-[12px]"><span className="text-gain">{adv}▲</span> <span className="text-loss">{48 - adv}▼</span> <span className="text-faint">2■</span></span></div>
          <div className="flex h-[10px] gap-px"><i className="block bg-gain transition-[flex-grow] duration-700" style={{ flexGrow: adv }} /><i className="block bg-loss transition-[flex-grow] duration-700" style={{ flexGrow: 48 - adv }} /><i className="block bg-faint" style={{ flexGrow: 2 }} /></div>
          <ul className="mt-6 space-y-3 text-[12px]">
            {[["Above 20-DMA", 34], ["Above 50-DMA", 29], ["Above 200-DMA", 41], ["52-wk highs", 6], ["52-wk lows", 1]].map(([k, v]) => (
              <li key={k as string}>
                <div className="mb-1 flex justify-between"><span className="text-mute">{k}</span><span className="num">{v} / 50</span></div>
                <div className="h-[3px] bg-ink/10"><div className="h-full bg-ember" style={{ width: `${((v as number) / 50) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
