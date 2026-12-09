"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Chip, Field, Kpi, KpiGrid, Notice, PageHead, Panel, Seg, Spinner } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { cx, inr, num, pct, tone } from "@/lib/format";
import { useStrategies } from "@/lib/use-strategies";

type Entry = { id: string | number; strategy: string; side: "BUY" | "SELL"; entryPrice: number; exitPrice: number; pnl: number; delta: number; theta: number; gamma: number; emotion: string; confidence: string; reason: string; notes: string; tags: string[]; createdAt: string };
const EMOTIONS = ["DISCIPLINED", "PATIENT", "CONFIDENT", "FEAR", "GREED"] as const;
const CONF = ["HIGH", "MEDIUM", "LOW"] as const;
const emoTone = (e: string) => (e === "FEAR" || e === "GREED" ? "loss" : "gain");
const blank = { strategy: "", side: "BUY" as "BUY" | "SELL", entryPrice: "", exitPrice: "", pnl: "", delta: "", theta: "", gamma: "", emotion: "DISCIPLINED", confidence: "MEDIUM", reason: "", notes: "", tags: "" };

export default function Journal() {
  const { all } = useStrategies();
  const [list, setList] = useState<Entry[] | null>(null);
  const [f, setF] = useState(blank);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<string>("ALL");

  const load = useCallback(() => { api<{ entries: Entry[] }>("/api/journal").then((r) => setList(r.entries)).catch((e) => setMsg(e.message)); }, []);
  useEffect(load, [load]);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErrs({}); setMsg(null);
    try {
      await api("/api/journal", { body: { ...f, entryPrice: Number(f.entryPrice) || 0, exitPrice: Number(f.exitPrice) || 0, pnl: Number(f.pnl) || 0, delta: Number(f.delta) || 0, theta: Number(f.theta) || 0, gamma: Number(f.gamma) || 0 } });
      setF(blank);
      load();
    } catch (x) { const a = x as ApiError; setErrs(a.fields ?? {}); setMsg(a.message); }
    finally { setBusy(false); }
  }

  const shown = useMemo(() => (list ?? []).filter((x) => filter === "ALL" || x.emotion === filter), [list, filter]);
  const net = (list ?? []).reduce((s, x) => s + x.pnl, 0);
  const wins = (list ?? []).filter((x) => x.pnl > 0).length;

  return (
    <>
      <PageHead idx="16 · Workspace" title={<>Trade <em className="text-mute">journal</em></>} kicker="Log the trade and the mind behind it. Patterns in emotion and confidence usually explain more PnL than indicators do." />
      <KpiGrid cols={4} className="mb-6">
        <Kpi label="Entries" value={list?.length ?? "—"} />
        <Kpi label="Net PnL" value={inr(net, { sign: true })} tone={tone(net)} />
        <Kpi label="Win rate" value={list?.length ? pct((wins / list.length) * 100, 1) : "—"} />
        <Kpi label="Fear / greed trades" value={(list ?? []).filter((x) => x.emotion === "FEAR" || x.emotion === "GREED").length} sub="emotional entries" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-[400px_1fr]">
        <form onSubmit={submit} noValidate className="lg:sticky lg:top-20 lg:self-start">
          <Panel title="Add entry" idx="A" bodyClass="grid grid-cols-2 gap-x-5 gap-y-5">
            <Field label="Strategy" error={errs.strategy} className="col-span-2">
              <input className="inp" list="strat-list" value={f.strategy} onChange={set("strategy")} placeholder="Pick or type a strategy" aria-invalid={!!errs.strategy} />
              <datalist id="strat-list">{all.map((s) => <option key={s.id} value={s.name} />)}</datalist>
            </Field>
            <Field label="Side" className="col-span-2"><Seg value={f.side} onChange={(v) => setF({ ...f, side: v })} options={[{ value: "BUY", label: "Buy" }, { value: "SELL", label: "Sell" }]} /></Field>
            <Field label="Entry price"><input className="inp" type="number" step="any" value={f.entryPrice} onChange={set("entryPrice")} /></Field>
            <Field label="Exit price"><input className="inp" type="number" step="any" value={f.exitPrice} onChange={set("exitPrice")} /></Field>
            <Field label="PnL (₹)" className="col-span-2"><input className="inp" type="number" step="any" value={f.pnl} onChange={set("pnl")} /></Field>
            <Field label="Δ Delta"><input className="inp" type="number" step="any" value={f.delta} onChange={set("delta")} /></Field>
            <Field label="Θ Theta"><input className="inp" type="number" step="any" value={f.theta} onChange={set("theta")} /></Field>
            <Field label="Γ Gamma" className="col-span-2"><input className="inp" type="number" step="any" value={f.gamma} onChange={set("gamma")} /></Field>
            <Field label="Emotion" error={errs.emotion}><select className="inp" value={f.emotion} onChange={set("emotion")}>{EMOTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
            <Field label="Confidence" error={errs.confidence}><select className="inp" value={f.confidence} onChange={set("confidence")}>{CONF.map((o) => <option key={o}>{o}</option>)}</select></Field>
            <Field label="Reason for trade" className="col-span-2"><input className="inp" value={f.reason} onChange={set("reason")} /></Field>
            <Field label="Notes" className="col-span-2"><textarea className="inp" rows={3} value={f.notes} onChange={set("notes")} /></Field>
            <Field label="Tags" hint="Comma-separated" className="col-span-2"><input className="inp" value={f.tags} onChange={set("tags")} placeholder="expiry, gap-up, revenge" /></Field>
            {msg && <div className="col-span-2"><Notice tone="loss">{msg}</Notice></div>}
            <button className="btn btn-solid col-span-2 !py-3" disabled={busy}>{busy ? "Saving…" : "Save entry →"}</button>
          </Panel>
        </form>

        <div>
          <div data-r className="mb-4 flex flex-wrap items-center gap-3">
            <span className="lbl">Filter</span>
            <Seg size="sm" value={filter} onChange={setFilter} options={[{ value: "ALL", label: "All" }, ...EMOTIONS.map((e) => ({ value: e as string, label: e }))]} />
          </div>
          {list === null && <Spinner label="Loading journal" />}
          <ol className="relative space-y-4 border-l border-line2 pl-6">
            {shown.map((x) => (
              <li key={x.id} className="relative">
                <i className={cx("absolute -left-[29px] top-5 block h-[7px] w-[7px]", x.pnl >= 0 ? "bg-gain" : "bg-loss")} />
                <article className="panel p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="num text-[11px] text-mute">{new Date(x.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
                      <h3 className="mt-1 text-[16px]">{x.strategy}</h3>
                    </div>
                    <div className={cx("disp text-[30px] leading-none", tone(x.pnl))}>{inr(x.pnl, { sign: true })}</div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Chip tone={x.side === "BUY" ? "gain" : "loss"}>{x.side}</Chip>
                    <Chip tone={emoTone(x.emotion)}>{x.emotion}</Chip>
                    <Chip tone={x.confidence === "HIGH" ? "gain" : x.confidence === "LOW" ? "warn" : undefined}>{x.confidence} CONF</Chip>
                    <Chip>{num(x.entryPrice)} → {num(x.exitPrice)}</Chip>
                  </div>
                  <div className="num mt-3 flex gap-5 text-[11px] text-mute"><span>Δ {num(x.delta, 3)}</span><span>Θ {num(x.theta, 2)}</span><span>Γ {num(x.gamma, 4)}</span></div>
                  {x.reason && <p className="mt-3 text-[13px]"><span className="lbl mr-2">Why</span>{x.reason}</p>}
                  {x.notes && <p className="mt-2 text-[12.5px] leading-relaxed text-mute">{x.notes}</p>}
                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex flex-wrap gap-1.5">{x.tags.map((t) => <span key={t} className="lbl text-ember">#{t}</span>)}</div>
                    <button className="lbl hover:text-loss" onClick={async () => { await api(`/api/journal/${x.id}`, { method: "DELETE" }); load(); }}>Delete</button>
                  </div>
                </article>
              </li>
            ))}
          </ol>
          {list && !shown.length && <Panel title="Nothing here yet" idx="·"><p className="text-[13px] text-mute">{list.length ? "No entries match this emotion filter." : "Your journal is empty. Log your first trade on the left."}</p></Panel>}
        </div>
      </div>
    </>
  );
}
