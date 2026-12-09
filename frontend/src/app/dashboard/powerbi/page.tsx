"use client";

import { useMemo, useState } from "react";
import { HBars, HeatGrid, LineChart, VBars } from "@/components/charts";
import { Chip, Kpi, KpiGrid, Notice, PageHead, Panel, Table, Toggle } from "@/components/ui";
import { MONTHS } from "@/lib/demo";
import { compactInr, cx, inr, num, pct, tone } from "@/lib/format";
import { fanPaths } from "@/lib/quant";
import { BASE, BROKERS, DOW, EMOTIONS, Filters, INSTRUMENTS, NO_FILTER, PBTrade, QM, REGIMES, STRATS, TODAY, applyFilters, buildTrades, summarize, sumBy } from "@/lib/powerbi";

const PAGES = ["Executive Quant Overview", "Strategy & Alpha Attribution", "Risk, Drawdown & Monte Carlo", "Execution & Trade Journal"];
const WINDOWS: { v: Filters["win"]; label: string }[] = [
  { v: "FULL", label: "Full 2026 History (537)" },
  { v: "TODAY", label: `From Today >= ${TODAY}` },
  { v: "QM", label: "Quantman Live Only (104)" },
];
const DAX: Record<string, string> = {
  "Current Equity": "Current Equity =\n    [Opening Equity] + [Total Net PnL]",
  "Total Net PnL": "Total Net PnL =\n    SUM ( Fact_Trades[NetPnL] )",
  "Win Rate %": "Win Rate % =\n    DIVIDE (\n        CALCULATE ( COUNTROWS ( Fact_Trades ), Fact_Trades[NetPnL] > 0 ),\n        COUNTROWS ( Fact_Trades )\n    )",
  "Profit Factor": "Profit Factor =\n    DIVIDE (\n        CALCULATE ( SUM ( Fact_Trades[NetPnL] ), Fact_Trades[NetPnL] > 0 ),\n        ABS ( CALCULATE ( SUM ( Fact_Trades[NetPnL] ), Fact_Trades[NetPnL] < 0 ) )\n    )",
  "Sharpe Ratio (Ann.)": "Sharpe Ratio (Ann.) =\n    VAR Daily =\n        ADDCOLUMNS ( VALUES ( Dim_Date[Date] ), \"@r\", [Total Net PnL] / [Opening Equity] )\n    RETURN\n        DIVIDE ( AVERAGEX ( Daily, [@r] ), STDEVX.P ( Daily, [@r] ) ) * SQRT ( 252 )",
  "Max Drawdown %": "Max Drawdown % =\n    MINX (\n        VALUES ( Dim_Date[Date] ),\n        DIVIDE ( [Running Equity] - [Peak Equity], [Peak Equity] )\n    )",
  "Net PnL by Strategy": "Net PnL by Strategy =\n    CALCULATE ( [Total Net PnL], ALLEXCEPT ( Dim_Strategy, Dim_Strategy[Strategy] ) )",
  "Cost Drag": "Cost Drag =\n    SUM ( Fact_Trades[Cost] )\n\nCost Drag % =\n    DIVIDE ( [Cost Drag], [Total Net PnL] + [Cost Drag] )",
  "Behavioral Alpha": "Behavioral Alpha =\n    AVERAGEX ( VALUES ( Fact_Trades[Emotion] ), [Total Net PnL] / COUNTROWS ( Fact_Trades ) )",
  "Monte Carlo P50": "MC P50 =\n    CALCULATE ( MEDIAN ( Fact_MonteCarlo[Equity] ), Fact_MonteCarlo[Day] = 30 )",
};
const KW = /\b(VAR|RETURN|SUM|DIVIDE|CALCULATE|COUNTROWS|ABS|MINX|AVERAGEX|STDEVX\.P|SQRT|ADDCOLUMNS|VALUES|ALLEXCEPT|MEDIAN|AVERAGE)\b/g;

function Dax({ text }: { text: string }) {
  return (
    <code className="num whitespace-pre text-[12px] leading-5">
      {text.split(KW).map((p, i) => (i % 2 ? <span key={i} className="text-ember">{p}</span> : <span key={i}>{p}</span>))}
    </code>
  );
}

const short = (n: number) => (Math.abs(n) >= 1e5 ? `${(n / 1e5).toFixed(1)}L` : Math.abs(n) >= 1e3 ? `${(n / 1e3).toFixed(0)}k` : String(Math.round(n)));

function FxBtn({ m, active, onSelect }: { m: string; active: boolean; onSelect: (m: string) => void }) {
  return <button className={cx("lbl hover:text-ember", active && "text-ember")} onClick={() => onSelect(m)}>fx</button>;
}

export default function PowerBI() {
  const all = useMemo(() => buildTrades(), []);
  const [page, setPage] = useState(0);
  const [f, setF] = useState<Filters>(NO_FILTER);
  const [dax, setDax] = useState(true);
  const [measure, setMeasure] = useState("Total Net PnL");
  const [more, setMore] = useState(30);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((s) => ({ ...s, [k]: v }));

  const ts = useMemo(() => applyFilters(all, f), [all, f]);
  const tsAllStrat = useMemo(() => applyFilters(all, { ...f, strategy: "ALL" }), [all, f]);
  const S = useMemo(() => summarize(ts), [ts]);
  const stratMap = useMemo(() => sumBy(tsAllStrat, (t) => t.strategy), [tsAllStrat]);
  const active = Object.entries(f).filter(([k, v]) => (k === "expiryOnly" ? v === true : k === "win" ? v !== "FULL" : v !== "ALL"));
  const toggleStrat = (name: string) => set("strategy", f.strategy === name ? "ALL" : name);

  const evalMeasure: Record<string, string> = {
    "Current Equity": inr(S.equity), "Total Net PnL": inr(S.net, { sign: true }), "Win Rate %": pct(S.winRate, 2), "Profit Factor": num(S.pf, 3),
    "Sharpe Ratio (Ann.)": num(S.sharpe, 3), "Max Drawdown %": pct(S.maxdd, 2),
  };
  const kpi = (m: string, label: string, value: string, t?: string) => (
    <Kpi label={label} value={value} tone={t} onClick={() => setMeasure(m)} action={<span className={cx("lbl", measure === m && "text-ember")}>fx</span>} />
  );

  const monthly = MONTHS.map((m, i) => ({ label: m, value: ts.filter((t) => t.month === i + 1).reduce((s, t) => s + t.pnl, 0) }));
  const instr = INSTRUMENTS.map((i) => ({ label: i, value: ts.filter((t) => t.instrument === i).reduce((s, t) => s + t.pnl, 0) })).filter((d) => ts.some((t) => t.instrument === d.label));
  const regime = REGIMES.map((r) => ({ label: r, value: ts.filter((t) => t.regime === r).reduce((s, t) => s + t.pnl, 0) }));
  const exits = [...sumBy(ts, (t) => t.exitReason, () => 1)].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const dow = DOW.map((d, i) => ({ label: d, value: ts.filter((t) => t.dow === i).reduce((s, t) => s + t.pnl, 0) }));
  const hours = [9, 10, 11, 12, 13, 14, 15];
  const heat = hours.map((h) => DOW.map((_, d) => { const x = ts.filter((t) => t.hour === h && t.dow === d); return x.length ? x.reduce((s, t) => s + t.pnl, 0) : null; }));
  const fan = useMemo(() => (S.n > 5 ? fanPaths(30, S.mean, S.sd, 1500, 17, S.equity) : null), [S]);
  const labels = ts.map((t) => t.date);

  const strategyRows = STRATS.map((s) => {
    const x = tsAllStrat.filter((t) => t.strategy === s.name);
    const m = summarize(x);
    const aw = x.filter((t) => t.pnl > 0);
    const al = x.filter((t) => t.pnl <= 0);
    return { s, m, avgW: aw.length ? m.gp / aw.length : 0, avgL: al.length ? m.gl / al.length : 0, exp: x.length ? m.net / x.length : 0 };
  });
  const totalNet = strategyRows.reduce((a, r) => a + r.m.net, 0) || 1;

  const brokerRows = BROKERS.map((b) => {
    const x = ts.filter((t) => t.broker === b);
    const net = x.reduce((s, t) => s + t.pnl, 0);
    const cost = x.reduce((s, t) => s + t.cost, 0);
    return { b, n: x.length, net, cost, gross: net + cost };
  });
  const emoRows = EMOTIONS.map((e) => {
    const x = ts.filter((t) => t.emotion === e);
    return { e, n: x.length, avg: x.length ? x.reduce((s, t) => s + t.pnl, 0) / x.length : 0, win: x.length ? (x.filter((t) => t.pnl > 0).length / x.length) * 100 : 0 };
  });

  const sel = (k: keyof Filters, opts: string[]) => (
    <select className="inp" value={f[k] as string} onChange={(e) => set(k, e.target.value as never)}>
      <option value="ALL">All</option>
      {opts.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <>
      <PageHead idx="19 · Workspace" title={<>Power BI <em className="text-mute">studio</em></>} kicker="Browser preview of IGRIS_Quant_Analytics.pbip — a star-schema semantic model (Fact_Trades, Fact_MonteCarlo, Dim_Strategy, Dim_Broker, Dim_Date) with four report pages." sim simLabel="SIMULATED DEMO · 537 TRADES">
        <Chip>IGRIS_Quant_Analytics.pbip</Chip>
        <Toggle on={dax} onChange={setDax} label="DAX formula bar" />
      </PageHead>

      {dax && (
        <div data-r className="mb-4 border border-line2 bg-bg">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2">
            <div className="flex items-center gap-3"><span className="disp text-[20px] italic text-ember">fx</span><span className="lbl text-ink">{measure}</span></div>
            <div className="flex flex-wrap items-center gap-2">
              {evalMeasure[measure] && <span className="num text-[12px]">= {evalMeasure[measure]}</span>}
              <span className="lbl">filter context:</span>
              {active.length ? active.map(([k, v]) => <Chip key={k} tone="ember">{k}={String(v)}</Chip>) : <Chip>none</Chip>}
            </div>
          </div>
          <pre className="overflow-x-auto px-4 py-3"><Dax text={DAX[measure] ?? "-- select a measure"} /></pre>
        </div>
      )}

      <div role="tablist" data-r className="mb-6 flex overflow-x-auto border-b border-line">
        {PAGES.map((p, i) => (
          <button key={p} role="tab" aria-selected={page === i} onClick={() => setPage(i)} className={cx("flex shrink-0 items-baseline gap-2 border-b-2 px-4 py-3 text-[12px] transition-colors", page === i ? "border-ember text-ink" : "border-transparent text-mute hover:text-ink")}>
            <span className="num text-[10px] text-ember">{i + 1}</span>{p}
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[250px_minmax(0,1fr)]">
        {/* slicers */}
        <aside data-r className="panel h-fit space-y-5 p-4 xl:sticky xl:top-20">
          <div className="flex items-center justify-between"><span className="lbl text-ink">Slicers</span><button className="lbl hover:text-ember" onClick={() => setF(NO_FILTER)}>Clear</button></div>
          <div>
            <div className="lbl mb-2">Session window</div>
            <div className="space-y-1.5">
              {WINDOWS.map((w) => (
                <label key={w.v} className={cx("flex cursor-pointer items-center gap-2 text-[12px]", f.win === w.v ? "text-ink" : "text-mute")}>
                  <input type="radio" name="win" checked={f.win === w.v} onChange={() => set("win", w.v)} /> {w.label}
                </label>
              ))}
            </div>
          </div>
          <label className="block"><span className="lbl mb-1 block">Strategy</span>{sel("strategy", STRATS.map((s) => s.name))}</label>
          <label className="block"><span className="lbl mb-1 block">Instrument</span>{sel("instrument", INSTRUMENTS)}</label>
          <label className="block"><span className="lbl mb-1 block">Broker</span>{sel("broker", BROKERS)}</label>
          <label className="block"><span className="lbl mb-1 block">Market regime</span>{sel("regime", REGIMES)}</label>
          <label className="block"><span className="lbl mb-1 block">Quarter</span>{sel("quarter", ["Q1", "Q2", "Q3", "Q4"])}</label>
          <label className="block"><span className="lbl mb-1 block">Emotion</span>{sel("emotion", EMOTIONS)}</label>
          <Toggle on={f.expiryOnly} onChange={(v) => set("expiryOnly", v)} label="Expiry day only" />
          <div className="border-t border-line pt-3 text-[11px] text-mute"><span className="num text-ink">{S.n}</span> of {all.length} trades in context</div>
        </aside>

        <div className="min-w-0 space-y-4">
          {!S.n && <Notice tone="warn">No trades match the current slicers. Clear a filter to see data.</Notice>}

          {page === 0 && (
            <>
              <KpiGrid cols={3}>
                {kpi("Current Equity", "Current equity", compactInr(S.equity))}
                {kpi("Total Net PnL", "Total net PnL", `${S.net >= 0 ? "+" : ""}${compactInr(S.net)}`, tone(S.net))}
                {kpi("Win Rate %", "Win rate %", pct(S.winRate, 1))}
                {kpi("Profit Factor", "Profit factor", num(S.pf))}
                {kpi("Sharpe Ratio (Ann.)", "Sharpe (ann.)", num(S.sharpe))}
                {kpi("Max Drawdown %", "Max drawdown %", pct(S.maxdd, 2), "text-loss")}
              </KpiGrid>
              <Panel title="Running equity curve" idx="A" right={<FxBtn m="Current Equity" active={measure === "Current Equity"} onSelect={setMeasure} />}>
                <LineChart height={240} baseline={BASE} series={[{ name: "Equity", data: S.eq.length ? S.eq : [BASE, BASE], fill: true, color: "var(--ember)" }]} xLabels={labels.length > 1 ? labels : undefined} yFmt={(n) => short(n)} />
              </Panel>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Net PnL by strategy · click to cross-filter" idx="B" right={<FxBtn m="Net PnL by Strategy" active={measure === "Net PnL by Strategy"} onSelect={setMeasure} />}>
                  <HBars labelW={170} data={STRATS.map((s) => ({ label: s.name, value: stratMap.get(s.name) ?? 0 })).sort((a, b) => b.value - a.value)} fmt={(n) => inr(n, { sign: true })} selected={f.strategy === "ALL" ? null : f.strategy} onSelect={toggleStrat} />
                </Panel>
                <div className="grid gap-4">
                  <Panel title="Monthly net PnL" idx="C"><VBars data={monthly} height={190} fmt={short} /></Panel>
                  <Panel title="Net PnL by instrument" idx="D"><HBars labelW={100} data={instr} fmt={(n) => inr(n, { sign: true })} /></Panel>
                </div>
              </div>
            </>
          )}

          {page === 1 && (
            <>
              <Panel title="Strategy & alpha attribution matrix · 12 strategies" idx="A" flush right={<Chip tone="ember">2 scraped from Quantman</Chip>}>
                <Table>
                  <thead><tr><th>Strategy</th><th>Source</th><th className="r">Trades</th><th className="r">Win %</th><th className="r">Net PnL</th><th className="r">PF</th><th className="r">Avg win</th><th className="r">Avg loss</th><th className="r">Expectancy</th><th className="r">Alpha share</th></tr></thead>
                  <tbody>
                    {strategyRows.map(({ s, m, avgW, avgL, exp }) => (
                      <tr key={s.name} onClick={() => toggleStrat(s.name)} className={cx("cursor-pointer", f.strategy === s.name && "bg-ember/10", f.strategy !== "ALL" && f.strategy !== s.name && "opacity-40")}>
                        <td className="font-sans text-[13px]">{s.name}</td>
                        <td>{s.qm ? <Chip tone="ember">QUANTMAN</Chip> : <Chip>IGRIS</Chip>}</td>
                        <td className="r">{m.n}</td><td className="r">{pct(m.winRate, 1)}</td>
                        <td className={cx("r", tone(m.net))}>{inr(m.net, { sign: true })}</td><td className="r">{num(m.pf)}</td>
                        <td className="r">{inr(avgW)}</td><td className="r">{inr(-avgL)}</td><td className={cx("r", tone(exp))}>{inr(exp, { sign: true })}</td>
                        <td className="r">{pct((m.net / totalNet) * 100, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </Panel>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Exit reason distribution" idx="B"><HBars labelW={90} signed={false} data={exits} fmt={(n) => `${n} trades`} /></Panel>
                <Panel title="Net PnL by market regime" idx="C"><VBars data={regime} height={210} fmt={short} highlight="EXPIRY" /></Panel>
              </div>
            </>
          )}

          {page === 2 && (
            <>
              <Panel title="Underwater drawdown %" idx="A" right={<FxBtn m="Max Drawdown %" active={measure === "Max Drawdown %"} onSelect={setMeasure} />}>
                <LineChart height={220} series={[{ name: "Drawdown", data: S.dd.length ? S.dd : [0, 0], fill: true, color: "var(--loss)" }]} xLabels={labels.length > 1 ? labels : undefined} yFmt={(n) => `${n.toFixed(1)}%`} />
              </Panel>
              <Panel title="30-day Monte Carlo fan · P10 / P50 / P90" idx="B" right={<FxBtn m="Monte Carlo P50" active={measure === "Monte Carlo P50"} onSelect={setMeasure} />}>
                {fan ? (
                  <>
                    <LineChart height={240} baseline={S.equity} series={[{ name: "P90", data: fan.map((x) => x.p90), color: "var(--gain)", dashed: true, width: 1 }, { name: "P50", data: fan.map((x) => x.p50), color: "var(--ember)" }, { name: "P10", data: fan.map((x) => x.p10), color: "var(--loss)", dashed: true, width: 1 }]} band={{ lo: fan.map((x) => x.p10), hi: fan.map((x) => x.p90) }} xLabels={fan.map((_, i) => `D${i}`)} yFmt={(n) => short(n)} />
                    <div className="mt-3 grid grid-cols-3 gap-px border border-line bg-line text-center">
                      {[["P10", fan[30].p10, "text-loss"], ["P50", fan[30].p50, ""], ["P90", fan[30].p90, "text-gain"]].map(([k, v, c]) => (
                        <div key={k as string} className="bg-panel p-3"><div className="lbl">Day 30 · {k as string}</div><div className={cx("num mt-1 text-[15px]", c as string)}>{inr(v as number)}</div></div>
                      ))}
                    </div>
                  </>
                ) : <p className="text-[12px] text-mute">Not enough trades in context for a projection.</p>}
              </Panel>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Intraday hourly heatmap · IST · net PnL ₹" idx="C">
                  <HeatGrid rows={hours.map((h) => `${String(h).padStart(2, "0")}:00`)} cols={DOW} values={heat} fmt={short} rowW={58} cell={34} hotCol="Thu" />
                </Panel>
                <Panel title="Day-of-week PnL · Thursday = expiry" idx="D"><VBars data={dow} height={240} fmt={short} highlight="Thu" /></Panel>
              </div>
            </>
          )}

          {page === 3 && (
            <>
              <Panel title="Broker execution & cost drag" idx="A" flush right={<FxBtn m="Cost Drag" active={measure === "Cost Drag"} onSelect={setMeasure} />}>
                <Table>
                  <thead><tr><th>Broker</th><th className="r">Trades</th><th className="r">Gross PnL</th><th className="r">Cost drag</th><th className="r">Drag % of gross</th><th className="r">Avg cost / trade</th><th className="r">Net PnL</th></tr></thead>
                  <tbody>
                    {brokerRows.map((r) => (
                      <tr key={r.b}>
                        <td>{r.b}</td><td className="r">{r.n}</td><td className="r">{inr(r.gross)}</td><td className="r text-loss">{inr(-r.cost)}</td>
                        <td className="r">{r.gross > 0 ? pct((r.cost / r.gross) * 100, 1) : "—"}</td><td className="r">{r.n ? inr(r.cost / r.n) : "—"}</td><td className={cx("r", tone(r.net))}>{inr(r.net, { sign: true })}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </Panel>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Cost drag by broker" idx="B"><HBars labelW={100} signed={false} data={brokerRows.map((r) => ({ label: r.b, value: r.cost }))} fmt={(n) => inr(n)} /></Panel>
                <Panel title="Behavioral alpha · avg PnL per trade by emotion" idx="C" right={<FxBtn m="Behavioral Alpha" active={measure === "Behavioral Alpha"} onSelect={setMeasure} />}>
                  <HBars labelW={110} data={emoRows.map((r) => ({ label: `${r.e}`, value: r.avg }))} fmt={(n) => inr(n, { sign: true })} />
                  <p className="num mt-3 text-[11px] text-mute">{emoRows.map((r) => `${r.e.slice(0, 4)} ${r.win.toFixed(0)}%`).join(" · ")} win rate</p>
                </Panel>
              </div>
              <Panel title="Executed trade ledger" idx="D" flush right={<span className="num text-[11px] text-mute">{Math.min(more, ts.length)} of {ts.length}</span>}>
                <Table>
                  <thead><tr><th>#</th><th>Date</th><th>Strategy</th><th>Instr.</th><th>Broker</th><th>Regime</th><th>Emotion</th><th>Exit</th><th className="r">Cost</th><th className="r">Net PnL</th></tr></thead>
                  <tbody>
                    {ts.slice(-more).reverse().map((t: PBTrade) => (
                      <tr key={t.id}>
                        <td className="text-faint">{t.id}</td><td className="text-mute">{t.date}</td><td className="font-sans text-[12px]">{t.strategy}{QM.includes(t.strategy) && <span className="lbl ml-2 text-ember">QM</span>}</td>
                        <td>{t.instrument}</td><td className="text-mute">{t.broker}</td><td className="text-mute">{t.regime}</td><td className="text-mute">{t.emotion}</td><td className="text-mute">{t.exitReason}</td>
                        <td className="r">{inr(t.cost)}</td><td className={cx("r", tone(t.pnl))}>{inr(t.pnl, { sign: true })}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                {more < ts.length && <div className="border-t border-line p-3 text-center"><button className="btn btn-sm" onClick={() => setMore((m) => m + 50)}>Show 50 more</button></div>}
              </Panel>
            </>
          )}
        </div>
      </div>
    </>
  );
}
