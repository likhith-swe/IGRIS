"use client";

import { Fragment, ReactNode } from "react";
import { CopyBtn } from "@/components/ui";

const KW = /(#.*$)|("[^"]*"|'[^']*')|\b(from|import|class|def|if|elif|else|return|for|in|and|or|not|None|True|False|self)\b|\b(\d+(?:\.\d+)?)\b/g;

function Py({ code }: { code: string }) {
  return (
    <>
      {code.split("\n").map((line, li) => {
        const out: ReactNode[] = [];
        let last = 0;
        line.replace(KW, (m, cm, str, kw, n, off: number) => {
          if (off > last) out.push(line.slice(last, off));
          const cls = cm ? "text-faint" : str ? "text-gain" : kw ? "text-ember" : "text-warn";
          out.push(<span key={off} className={cls}>{m}</span>);
          last = off + m.length;
          return m;
        });
        out.push(line.slice(last));
        return <Fragment key={li}>{out}{"\n"}</Fragment>;
      })}
    </>
  );
}

function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith("**") ? <strong key={i} className="font-medium text-ink">{p.slice(2, -2)}</strong> : p.startsWith("`") ? <code key={i} className="num bg-ink/10 px-1 text-[0.92em]">{p.slice(1, -1)}</code> : <Fragment key={i}>{p}</Fragment>,
  );
}

export function Markdown({ text }: { text: string }) {
  const parts = text.split(/```(\w*)\n([\s\S]*?)```/g);
  const nodes: ReactNode[] = [];
  for (let i = 0; i < parts.length; i += 3) {
    const prose = parts[i];
    const lines = prose.split("\n");
    let j = 0;
    while (j < lines.length) {
      const l = lines[j];
      if (!l.trim()) { j++; continue; }
      if (l.startsWith("|")) {
        const tbl: string[] = [];
        while (j < lines.length && lines[j].startsWith("|")) tbl.push(lines[j++]);
        const cells = (r: string) => r.split("|").slice(1, -1).map((c) => c.trim());
        const head = cells(tbl[0]);
        const body = tbl.slice(2).map(cells);
        nodes.push(
          <table key={`${i}-${j}`} className="tbl my-3 w-auto border border-line">
            <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{body.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci}>{inline(c)}</td>)}</tr>)}</tbody>
          </table>,
        );
      } else if (l.startsWith("- ")) {
        const items: string[] = [];
        while (j < lines.length && lines[j].startsWith("- ")) items.push(lines[j++].slice(2));
        nodes.push(<ul key={`${i}-${j}`} className="my-2 space-y-1.5 pl-4">{items.map((t, k) => <li key={k} className="list-['—_'] pl-1 marker:text-ember">{inline(t)}</li>)}</ul>);
      } else if (l.startsWith(">")) {
        nodes.push(<blockquote key={`${i}-${j}`} className="my-3 border-l-2 border-warn pl-3 text-mute">{inline(l.replace(/^>\s?/, ""))}</blockquote>);
        j++;
      } else {
        nodes.push(<p key={`${i}-${j}`} className="my-2 leading-relaxed">{inline(l)}</p>);
        j++;
      }
    }
    if (i + 2 < parts.length) {
      const lang = parts[i + 1] || "python";
      const code = parts[i + 2].replace(/\n$/, "");
      nodes.push(
        <div key={`c-${i}`} className="my-3 border border-line2 bg-bg">
          <div className="flex items-center justify-between border-b border-line px-3 py-1.5"><span className="lbl">{lang} · IGRIS DSL</span><CopyBtn text={code} /></div>
          <pre className="num overflow-x-auto p-4 text-[12px] leading-relaxed"><Py code={code} /></pre>
        </div>,
      );
    }
  }
  return <div className="text-[13.5px]">{nodes}</div>;
}
