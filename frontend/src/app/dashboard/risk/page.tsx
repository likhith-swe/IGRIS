"use client";

import { useEffect, useState } from "react";
import { Gauge, Meter } from "@/components/charts";
import { Field, Kpi, KpiGrid, Modal, Notice, PageHead, Panel } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { ApiError, api } from "@/lib/api";
import { inr, istTime, pct } from "@/lib/format";

type KS = { active: boolean; reason: string | null; at: string | null; execution_mode: string };

export default function Risk() {
  const app = useApp();
  const demo = app.demo;
  const [ks, setKs] = useState<KS | null>(null);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [reason, setReason] = useState("Manual emergency stop");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<KS>("/engine/risk/kill-switch").then((r) => { setKs(r); app.setKillActive(r.active); }).catch((e) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggle(active: boolean) {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<KS>("/engine/risk/kill-switch", { body: { active, reason } });
      setKs(r);
      app.setKillActive(r.active);
      setOpen(false);
      setConfirm("");
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  const c = app.capital;
  const z = (n: number) => (demo ? n : 0);
  const lossUsed = z(c * 0.0074);
  const lossMax = c * 0.02;
  const dd = z(3.2);
  const ddMax = 10;
  const varV = z(c * 0.0142);
  const varMax = c * 0.025;
  const active = ks?.active ?? app.killActive;

  return (
    <>
      <PageHead idx="14 · Control" title={<>Risk <em className="text-mute">control</em></>} kicker="The master kill switch halts all simulated order routing at the risk gate. Limits below scale from your capital base." sim={demo}>
        <Kpi label="Capital base" value={inr(c)} />
      </PageHead>

      <div data-r className={active ? "mb-4 border border-loss bg-loss/10 p-6" : "mb-4 panel p-6"}>
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div>
            <div className="lbl mb-3 flex items-center gap-2"><i className={`block h-2 w-2 ${active ? "bg-loss blink" : "bg-gain"}`} /> Master emergency kill switch</div>
            <h2 className="disp text-[40px] leading-none md:text-[56px]">{active ? <span className="text-loss">Trading halted</span> : "Armed & standing by"}</h2>
            <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-mute">
              {active ? `Active${ks?.at ? ` since ${istTime(new Date(ks.at))} IST` : ""} — reason: ${ks?.reason ?? "manual"}. The risk gate rejects every new order until released.` : "Activating cancels pending paper orders and blocks new ones across every strategy and broker adapter. Execution mode is PAPER."}
            </p>
          </div>
          {active ? (
            <button className="btn !px-8 !py-4" onClick={() => toggle(false)} disabled={busy}>{busy ? "Releasing…" : "Release kill switch"}</button>
          ) : (
            <button className="btn btn-danger !px-8 !py-4" onClick={() => setOpen(true)}>⏻ Activate kill switch</button>
          )}
        </div>
        {err && <div className="mt-4"><Notice tone="loss">{err}</Notice></div>}
      </div>

      <div className="mb-4 grid gap-4 md:grid-cols-3">
        <Panel title="Intraday loss limit" idx="A"><Gauge value={lossUsed} max={lossMax} display={inr(lossUsed)} label={`of ${inr(lossMax)} max`} sub="2% of capital" /></Panel>
        <Panel title="Max drawdown" idx="B"><Gauge value={dd} max={ddMax} display={pct(dd, 1)} label={`of ${pct(ddMax, 0)} limit`} sub="peak-to-trough" /></Panel>
        <Panel title="95% Value at Risk" idx="C"><Gauge value={varV} max={varMax} display={inr(varV)} label={`of ${inr(varMax)} budget`} sub="1-day, parametric" /></Panel>
      </div>

      <Panel title="Margin & exposure limits" idx="D" bodyClass="grid gap-8 md:grid-cols-3">
        <Meter label="Margin utilisation" value={z(c * 0.38)} max={c * 0.7} right={`${inr(z(c * 0.38))} / ${inr(c * 0.7)}`} />
        <Meter label="Gross notional exposure" value={z(c * 2.1)} max={c * 4} right={`${inr(z(c * 2.1))} / ${inr(c * 4)}`} />
        <Meter label="Largest strategy concentration" value={z(38)} max={45} right={`${z(38)}% / 45%`} />
      </Panel>
      <div className="mt-4"><KpiGrid cols={3}><Kpi label="Rules armed" value="9 / 9" sub="loss, drawdown, VaR, margin, exposure…" /><Kpi label="Rejects today" value={demo ? 2 : 0} /><Kpi label="Execution mode" value="PAPER" sub="live routing disabled" /></KpiGrid></div>

      <Modal open={open} onClose={() => setOpen(false)} title="Confirm emergency stop">
        <div className="space-y-5">
          <Notice tone="loss">This halts all simulated order routing immediately. Open paper positions are not closed automatically.</Notice>
          <Field label="Reason"><input className="inp" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <Field label="Type KILL to confirm"><input autoFocus className="inp" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="KILL" /></Field>
          <div className="flex justify-end gap-2">
            <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-danger" disabled={confirm !== "KILL" || busy} onClick={() => toggle(true)}>{busy ? "Activating…" : "Activate"}</button>
          </div>
        </div>
      </Modal>
    </>
  );
}
