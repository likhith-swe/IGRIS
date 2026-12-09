"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Field, Notice, PageHead, Panel } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { CATEGORIES, DIRECTIONS, INSTRUMENTS, TIMEFRAMES } from "@/lib/templates";

const init = {
  name: "", description: "", category: "MOMENTUM", instrument: "NIFTY", timeframe: "5m", direction: "BOTH",
  entryLogic: "", exitLogic: "", targetPts: "40", stopLossPts: "20", trailingStopPts: "0", riskPct: "1",
  positionSize: "1", tradingWindow: "09:15-15:15", maxTradesPerDay: "3", notes: "",
};

export default function Builder() {
  const router = useRouter();
  const [f, setF] = useState(init);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof init) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const inv = (k: string) => !!errs[k];

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrs({});
    setMsg(null);
    const localErrs: Record<string, string> = {};
    if (f.name.trim().length < 3) localErrs.name = "Name needs at least 3 characters.";
    if (!(Number(f.targetPts) > 0)) localErrs.targetPts = "Target must be positive.";
    if (!(Number(f.stopLossPts) > 0)) localErrs.stopLossPts = "Stop loss must be positive.";
    if (!/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(f.tradingWindow.trim())) localErrs.tradingWindow = "Use HH:MM-HH:MM.";
    if (Object.keys(localErrs).length) {
      setErrs(localErrs);
      setMsg("Please fix the highlighted fields.");
      setBusy(false);
      return;
    }
    try {
      const r = await api<{ id?: string; strategy?: { id: string | number } }>("/api/strategies", {
        body: {
          name: f.name.trim(),
          description: f.description,
          category: f.category,
          instrument: f.instrument,
          timeframe: f.timeframe,
          direction: f.direction,
          entryLogic: f.entryLogic,
          exitLogic: f.exitLogic,
          target: Number(f.targetPts),
          stopLoss: Number(f.stopLossPts),
          trailingStop: Number(f.trailingStopPts) || null,
          riskPercent: Number(f.riskPct) || 1,
          positionSize: Number(f.positionSize) || 1,
          tradingWindow: f.tradingWindow.trim(),
          maxTradesPerDay: Number(f.maxTradesPerDay) || 3,
          notes: f.notes,
        },
      });
      const createdId = r.strategy?.id ?? r.id;
      router.push(`/dashboard/strategies/${createdId}`);
    } catch (x) {
      const a = x as ApiError;
      setErrs(a.fields ?? {});
      setMsg(a.message);
      setBusy(false);
    }
  }

  const sel = (k: keyof typeof init, opts: readonly string[]) => (
    <select className="inp" value={f[k]} onChange={set(k)}>{opts.map((o) => <option key={o}>{o}</option>)}</select>
  );
  const numIn = (k: keyof typeof init, step = "any") => <input className="inp" type="number" step={step} min={0} value={f[k]} onChange={set(k)} aria-invalid={inv(k)} />;

  return (
    <>
      <PageHead idx="06 · Research" title={<>Strategy <em className="text-mute">builder</em></>} kicker="Define the rules once. The workspace will replay candles, backtest on synthetic data and price options for it.">
        <Link href="/dashboard/strategies" className="btn">← Directory</Link>
      </PageHead>
      <form onSubmit={submit} noValidate className="grid gap-4 lg:grid-cols-3">
        <Panel title="Identity" idx="A" className="lg:col-span-2" bodyClass="grid gap-6 sm:grid-cols-2">
          <Field label="Name" error={errs.name} className="sm:col-span-2">
            <input className="inp !text-[16px]" value={f.name} onChange={set("name")} placeholder="e.g. Nifty 5m Double-Candle" aria-invalid={inv("name")} />
          </Field>
          <Field label="Description" className="sm:col-span-2"><textarea className="inp" rows={2} value={f.description} onChange={set("description")} /></Field>
          <Field label="Category" error={errs.category}>{sel("category", CATEGORIES)}</Field>
          <Field label="Instrument" error={errs.instrument}>{sel("instrument", INSTRUMENTS)}</Field>
          <Field label="Timeframe" error={errs.timeframe}>{sel("timeframe", TIMEFRAMES)}</Field>
          <Field label="Direction" error={errs.direction}>{sel("direction", DIRECTIONS)}</Field>
          <Field label="Entry logic" className="sm:col-span-2"><textarea className="inp" rows={3} value={f.entryLogic} onChange={set("entryLogic")} placeholder="When does the strategy enter?" /></Field>
          <Field label="Exit logic" className="sm:col-span-2"><textarea className="inp" rows={3} value={f.exitLogic} onChange={set("exitLogic")} placeholder="Targets, stops, time exits…" /></Field>
        </Panel>

        <Panel title="Risk & execution" idx="B" bodyClass="grid grid-cols-2 gap-6">
          <Field label="Target pts" error={errs.targetPts}>{numIn("targetPts")}</Field>
          <Field label="Stop loss pts" error={errs.stopLossPts}>{numIn("stopLossPts")}</Field>
          <Field label="Trailing stop pts">{numIn("trailingStopPts")}</Field>
          <Field label="Risk %">{numIn("riskPct")}</Field>
          <Field label="Position size (lots)">{numIn("positionSize", "1")}</Field>
          <Field label="Max trades / day">{numIn("maxTradesPerDay", "1")}</Field>
          <Field label="Trading window (IST)" error={errs.tradingWindow} className="col-span-2">
            <input className="inp" value={f.tradingWindow} onChange={set("tradingWindow")} placeholder="09:15-15:15" aria-invalid={inv("tradingWindow")} />
          </Field>
          <Field label="Notes" className="col-span-2"><textarea className="inp" rows={3} value={f.notes} onChange={set("notes")} /></Field>
        </Panel>

        <div className="flex flex-wrap items-center justify-between gap-4 lg:col-span-3">
          {msg ? <Notice tone="loss">{msg}</Notice> : <span className="text-[12px] text-mute">Saved as DRAFT. Nothing is routed to a broker.</span>}
          <button className="btn btn-solid !px-8 !py-3.5" disabled={busy}>{busy ? "Creating…" : "Create strategy →"}</button>
        </div>
      </form>
    </>
  );
}
