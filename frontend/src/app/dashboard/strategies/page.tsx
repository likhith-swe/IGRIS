"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Chip, Modal, Notice, PageHead, Panel, Spinner, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { cx, inr, num, pct, tone } from "@/lib/format";
import { TEMPLATES } from "@/lib/templates";
import { useStrategies } from "@/lib/use-strategies";

type RawCmp = {
  id: string; name: string; rank: number; score: number; winRate: number; netProfit: number;
  drawdown?: number; maxDrawdown?: number; profitFactor: number; sharpe: number; sortino: number;
  calmar: number; expectancy: number; avgRR: number; tradeCount?: number; trades?: number;
};

type Cmp = {
  id: string; name: string; rank: number; score: number; winRate: number; netProfit: number; maxDrawdown: number;
  profitFactor: number; sharpe: number; sortino: number; calmar: number; expectancy: number; avgRR: number; trades: number;
};

export default function Strategies() {
  const { user, all, loading, reload } = useStrategies();
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Cmp[] | null>(null);

  const rows = useMemo(() => all.filter((s) => (s.name + s.category + s.instrument).toLowerCase().includes(q.toLowerCase())), [all, q]);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 5 ? s : [...s, id]));

  async function compare() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<RawCmp[] | { results: RawCmp[] }>("/api/strategies/compare", { body: { strategyIds: sel } });
      const raw = Array.isArray(r) ? r : r.results;
      setRes(raw.map((x) => ({
        ...x,
        maxDrawdown: x.maxDrawdown ?? x.drawdown ?? 0,
        trades: x.trades ?? x.tradeCount ?? 0,
      })));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Compare failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead idx="05 · Research" title={<>Strategy <em className="text-mute">directory</em></>} kicker={`${user.length} of your strategies and ${TEMPLATES.length} built-in templates. Select up to five to rank them head-to-head on identical synthetic data.`}>
        <Link href="/dashboard/strategies/builder" className="btn btn-solid">New strategy +</Link>
      </PageHead>

      <Panel
        title="Directory"
        idx="A"
        flush
        right={
          <>
            <span className="num text-[11px] text-mute">{sel.length}/5 selected</span>
            <button className="btn btn-sm btn-ember" disabled={sel.length < 2 || busy} onClick={compare}>{busy ? "Comparing…" : "Compare"}</button>
          </>
        }
      >
        <div className="border-b border-line px-4 py-3">
          <input className="inp" placeholder="Filter by name, category or instrument…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {err && <div className="p-4"><Notice tone="loss">{err}</Notice></div>}
        <Table>
          <thead>
            <tr><th /><th>Name</th><th>Source</th><th>Category</th><th>Instrument</th><th>TF</th><th>Direction</th><th className="r">Target pts</th><th className="r">Stop pts</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const on = sel.includes(s.id);
              const isUser = !s.builtin;
              return (
                <tr key={s.id} className={cx(on && "bg-ember/5")}>
                  <td>
                    <input type="checkbox" checked={on} disabled={!on && sel.length >= 5} onChange={() => toggle(s.id)} aria-label={`Select ${s.name}`} />
                  </td>
                  <td className="font-sans text-[13px]">
                    <Link className="hover:text-ember" href={s.href ?? `/dashboard/strategies/${s.id}`}>{s.name}</Link>
                  </td>
                  <td><Chip tone={isUser ? "ember" : undefined}>{isUser ? "YOUR" : "TEMPLATE"}</Chip></td>
                  <td className="text-mute">{s.category}</td>
                  <td>{s.instrument}</td>
                  <td>{s.timeframe}</td>
                  <td className="text-mute">{s.direction}</td>
                  <td className="r">{num(s.targetPts, 0)}</td>
                  <td className="r">{num(s.stopLossPts, 0)}</td>
                  <td><Chip tone={s.status === "SIMULATED" ? "warn" : undefined}>{s.status}</Chip></td>
                  <td className="r">
                    {isUser && (
                      <button className="lbl hover:text-loss" onClick={async () => { await api(`/api/strategies/${s.id}`, { method: "DELETE" }); setSel((x) => x.filter((i) => i !== s.id)); reload(); }}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        {loading && <div className="p-4"><Spinner label="Loading your strategies" /></div>}
        {!loading && user.length === 0 && (
          <p className="border-t border-line p-4 text-[12px] text-mute">You haven&apos;t created a strategy yet. <Link href="/dashboard/strategies/builder" className="text-ink underline decoration-ember underline-offset-4">Open the builder</Link>.</p>
        )}
      </Panel>

      <Modal open={!!res} onClose={() => setRes(null)} title="Ranked comparison · SYNTHETIC_GBM" width={1180}>
        <p className="mb-4 text-[12px] text-mute">Every strategy ran on its own seeded synthetic series (2025, ₹10,00,000 capital, 1 lot). Random-walk data has no true edge — use the ranking to compare behaviour, not to forecast profit.</p>
        <Table>
          <thead>
            <tr><th>Rank</th><th>Strategy</th><th className="r">Score</th><th className="r">Win rate</th><th className="r">Net profit</th><th className="r">Drawdown</th><th className="r">PF</th><th className="r">Sharpe</th><th className="r">Sortino</th><th className="r">Calmar</th><th className="r">Expectancy</th><th className="r">Avg RR</th><th className="r">Trades</th></tr>
          </thead>
          <tbody>
            {res?.map((r) => (
              <tr key={r.id}>
                <td className={cx("num", r.rank === 1 && "text-ember")}>#{r.rank}</td>
                <td className="font-sans text-[13px]">{r.name}</td>
                <td className="r">{num(r.score, 1)}</td>
                <td className="r">{pct(r.winRate, 1)}</td>
                <td className={cx("r", tone(r.netProfit))}>{inr(r.netProfit, { sign: true })}</td>
                <td className="r">{pct(r.maxDrawdown)}</td>
                <td className="r">{num(r.profitFactor)}</td>
                <td className="r">{num(r.sharpe)}</td>
                <td className="r">{num(r.sortino)}</td>
                <td className="r">{num(r.calmar)}</td>
                <td className={cx("r", tone(r.expectancy))}>{inr(r.expectancy, { sign: true })}</td>
                <td className="r">{num(r.avgRR)}</td>
                <td className="r">{r.trades}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Modal>
    </>
  );
}
