"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/markdown";
import { Chip, Notice, PageHead, Panel, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { cx } from "@/lib/format";

type Msg = { role: "user" | "assistant"; text: string };
const QUICK = [
  ["VWAP strategy code", "Write a VWAP reversion strategy in the Python DSL"],
  ["Market regime status", "What is the current market regime?"],
  ["Kelly Criterion sizing", "Kelly Criterion sizing for a 55% win rate and 1.5 RR"],
] as const;

export default function Copilot() {
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: "assistant", text: "I'm the **IGRIS quant copilot**, a rule-based assistant with no live data.\n\nPick a template below or ask for **VWAP strategy code**, the **market regime**, or **Kelly sizing**." },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setMsgs((m) => [...m, { role: "user", text: t }]);
    setInput("");
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ response?: string; reply?: string }>("/engine/ai/copilot", { body: { query: t } });
      setMsgs((m) => [...m, { role: "assistant", text: r.response ?? r.reply ?? "No response." }]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead idx="17 · Workspace" title={<>Quant <em className="text-mute">copilot</em></>} kicker="Strategy scaffolding, regime reads and position sizing. Replies come from the engine's rule-based copilot endpoint." >
        <Chip tone="warn">RULE-BASED · NO LIVE DATA</Chip>
      </PageHead>

      <div className="mb-4 flex flex-wrap gap-2" data-r>
        {QUICK.map(([label, q]) => (
          <button key={label} className="btn" disabled={busy} onClick={() => send(q)}>{label}</button>
        ))}
      </div>

      <Panel title="Thread" idx="A" flush>
        <div className="max-h-[56vh] min-h-[320px] space-y-6 overflow-y-auto p-5">
          {msgs.map((m, i) => (
            <div key={i} className={cx("flex gap-4", m.role === "user" && "flex-row-reverse")}>
              <span className={cx("lbl mt-1 w-12 shrink-0", m.role === "user" ? "text-right" : "text-ember")}>{m.role === "user" ? "You" : "Igris"}</span>
              <div className={cx("min-w-0 max-w-[820px]", m.role === "user" && "border border-line2 bg-raise px-4 py-2.5")}>
                {m.role === "user" ? <p className="text-[13.5px]">{m.text}</p> : <Markdown text={m.text} />}
              </div>
            </div>
          ))}
          {busy && <div className="pl-16"><Spinner label="Thinking" /></div>}
          <div ref={end} />
        </div>
        {err && <div className="border-t border-line p-4"><Notice tone="loss">{err}</Notice></div>}
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); send(input); }} className="flex items-center gap-4 border-t border-line p-4">
          <input className="inp flex-1 !text-[14px]" placeholder="Ask for strategy code, regime status or sizing…" value={input} onChange={(e) => setInput(e.target.value)} />
          <button className="btn btn-solid" disabled={busy || !input.trim()}>Send →</button>
        </form>
      </Panel>
    </>
  );
}
