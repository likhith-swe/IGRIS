"use client";

import { useMemo, useState } from "react";
import { Chip, Notice, PageHead, Seg } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { cx } from "@/lib/format";

type Cat = "STRATEGY" | "INDICATOR" | "RISK" | "BROKER";
type Mod = { id: string; name: string; cat: Cat; version: string; author: string; desc: string; params: string[] };
const MODS: Mod[] = [
  { id: "igris-double-candle", name: "Double-Candle Fade", cat: "STRATEGY", version: "1.4.0", author: "igris-core", desc: "Two same-colour signal candles, stop-entry at the first candle's extreme.", params: ["tf=5m", "target=30", "stop=15"] },
  { id: "momentum-catcher", name: "Momentum Catcher", cat: "STRATEGY", version: "2.1.2", author: "igris-core", desc: "EMA 9/21 crossover gated by an ATR volatility filter.", params: ["fast=9", "slow=21", "atr=14"] },
  { id: "orb-15", name: "Opening Range Breakout", cat: "STRATEGY", version: "1.1.0", author: "igris-core", desc: "First 15-minute range break, one trade per side per day.", params: ["range=15m", "rr=2.0"] },
  { id: "vwap-reversion", name: "VWAP Reversion", cat: "STRATEGY", version: "0.9.3", author: "community", desc: "Fades closes stretched more than 1.5σ from session VWAP.", params: ["sigma=1.5", "lookback=30"] },
  { id: "supertrend", name: "Supertrend", cat: "INDICATOR", version: "3.0.1", author: "igris-core", desc: "ATR-band trend follower with flip signals.", params: ["period=10", "mult=3"] },
  { id: "ichimoku", name: "Ichimoku Cloud", cat: "INDICATOR", version: "1.2.0", author: "community", desc: "Tenkan / Kijun / Senkou spans with cloud-thickness filter.", params: ["9", "26", "52"] },
  { id: "volume-profile", name: "Session Volume Profile", cat: "INDICATOR", version: "0.6.0", author: "community", desc: "POC, value-area high and low from session volume.", params: ["bins=48", "va=70%"] },
  { id: "atr-bands", name: "ATR Bands", cat: "INDICATOR", version: "1.0.4", author: "igris-core", desc: "Volatility envelopes for dynamic stops and targets.", params: ["period=14", "mult=1.5"] },
  { id: "kelly-sizer", name: "Kelly Sizer", cat: "RISK", version: "1.3.0", author: "igris-core", desc: "Fractional Kelly position sizing from rolling win rate and payoff.", params: ["fraction=0.5", "cap=2%"] },
  { id: "atr-sizer", name: "ATR Position Sizer", cat: "RISK", version: "1.0.0", author: "igris-core", desc: "Lots from rupee risk divided by ATR-based stop distance.", params: ["risk=1%", "atr=14"] },
  { id: "loss-governor", name: "Daily Loss Governor", cat: "RISK", version: "2.0.0", author: "igris-core", desc: "Halts new entries when intraday loss crosses a threshold.", params: ["limit=2%"] },
  { id: "zerodha", name: "Zerodha Kite adapter", cat: "BROKER", version: "4.2.0", author: "igris-core", desc: "PAPER fills by default; live HTTP routing only when EXECUTION_MODE=LIVE.", params: ["api_key", "access_token"] },
  { id: "dhan", name: "Dhan HQ adapter", cat: "BROKER", version: "2.5.1", author: "igris-core", desc: "Credential validation and simulated paper acknowledgements.", params: ["client_id", "token"] },
  { id: "openalgo", name: "OpenAlgo adapter", cat: "BROKER", version: "1.8.0", author: "community", desc: "Self-hosted gateway bridge with unified order schema.", params: ["host", "api_key"] },
  { id: "angelone", name: "AngelOne SmartAPI adapter", cat: "BROKER", version: "1.1.0", author: "community", desc: "Paper mode only — live SmartAPI routing is not implemented (HTTP 501).", params: ["client_code", "totp"] },
  { id: "aliceblue", name: "AliceBlue adapter", cat: "BROKER", version: "0.7.0", author: "community", desc: "Session-token adapter for paper simulation.", params: ["user_id", "api_secret"] },
];
const FILTERS = ["ALL", "STRATEGY", "INDICATOR", "RISK", "BROKER"] as const;

export default function Marketplace() {
  const app = useApp();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<(typeof FILTERS)[number]>("ALL");
  const mods = app.modules;
  const state = (id: string) => (mods.includes(id) ? "ENABLED" : mods.includes(`x:${id}`) ? "DISABLED" : "AVAILABLE");
  const set = (id: string, s: "ENABLED" | "DISABLED" | "AVAILABLE") =>
    app.setModules([...mods.filter((m) => m !== id && m !== `x:${id}`), ...(s === "ENABLED" ? [id] : s === "DISABLED" ? [`x:${id}`] : [])]);
  const list = useMemo(() => MODS.filter((m) => (cat === "ALL" || m.cat === cat) && (m.name + m.desc + m.author).toLowerCase().includes(q.toLowerCase())), [q, cat]);
  const installed = MODS.filter((m) => state(m.id) !== "AVAILABLE").length;

  return (
    <>
      <PageHead idx="18 · Workspace" title={<>Module <em className="text-mute">registry</em></>} kicker={`${MODS.length} validated modules and broker adapters. ${installed} installed. Installing records the module in your workspace registry; broker adapters stay in PAPER mode.`} />
      <div data-r className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <input className="inp max-w-md !text-[15px]" placeholder="Search modules, authors, descriptions…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Seg value={cat} onChange={setCat} options={FILTERS.map((f) => ({ value: f, label: f }))} />
      </div>
      <div className="grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-3">
        {list.map((m) => {
          const s = state(m.id);
          return (
            <article key={m.id} data-r className={cx("flex flex-col bg-panel p-5 transition-colors hover:bg-raise", s === "ENABLED" && "shadow-[inset_2px_0_0_var(--ember)]")}>
              <div className="flex items-center justify-between"><span className="lbl text-ember">{m.cat}</span><span className="num text-[11px] text-mute">v{m.version}</span></div>
              <h3 className="disp mt-4 text-[28px] leading-none">{m.name}</h3>
              <div className="mt-1 text-[11px] text-faint">by {m.author}</div>
              <p className="mt-4 flex-1 text-[12.5px] leading-relaxed text-mute">{m.desc}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">{m.params.map((p) => <span key={p} className="num border border-line px-1.5 py-0.5 text-[10px] text-mute">{p}</span>)}</div>
              <div className="mt-5 flex items-center gap-2">
                {s === "AVAILABLE" ? (
                  <button className="btn btn-solid btn-sm" onClick={() => set(m.id, "ENABLED")}>Install</button>
                ) : (
                  <>
                    <Chip tone={s === "ENABLED" ? "gain" : "warn"}>{s}</Chip>
                    <button className="btn btn-sm" onClick={() => set(m.id, s === "ENABLED" ? "DISABLED" : "ENABLED")}>{s === "ENABLED" ? "Disable" : "Enable"}</button>
                    <button className="lbl ml-auto hover:text-loss" onClick={() => set(m.id, "AVAILABLE")}>Remove</button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!list.length && <div className="mt-4"><Notice tone="warn">No modules match that search.</Notice></div>}
    </>
  );
}
