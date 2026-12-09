"use client";

import { ReactNode, RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/lib/format";
import { useDraw } from "./motion";
import type { Candle } from "@/lib/quant";

function useWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(Math.max(220, el.clientWidth));
    const ro = new ResizeObserver(([e]) => setW(Math.max(220, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
const mm = (a: number[]) => {
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of a) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return [lo, hi] as const;
};

export const PALETTE = ["var(--ember)", "var(--ink)", "var(--gain)", "var(--warn)", "var(--mute)", "var(--faint)"];

/* ───────── Line / area / band ───────── */
export type Series = { name: string; data: number[]; color?: string; dashed?: boolean; fill?: boolean; width?: number };
export function LineChart({
  series,
  height = 220,
  xLabels,
  yFmt = (n) => String(Math.round(n)),
  band,
  baseline,
  live,
  className,
}: {
  series: Series[];
  height?: number;
  xLabels?: string[];
  yFmt?: (n: number) => string;
  band?: { lo: number[]; hi: number[] };
  baseline?: number;
  live?: boolean;
  className?: string;
}) {
  const [ref, w] = useWidth();
  const sig = series.map((s) => `${s.data.length}:${s.data[s.data.length - 1]}`).join("|");
  const svg = useDraw(live ? [] : [sig]);
  const [hov, setHov] = useState<number | null>(null);
  const L = 56;
  const R = 10;
  const T = 10;
  const B = xLabels ? 22 : 8;
  const iw = w - L - R;
  const ih = height - T - B;
  const all = series.flatMap((s) => s.data).concat(band ? [...band.lo, ...band.hi] : []);
  if (baseline !== undefined) all.push(baseline);
  let [mn, mx] = all.length ? mm(all) : [0, 1];
  if (mn === mx) {
    mn -= 1;
    mx += 1;
  }
  const pad = (mx - mn) * 0.07;
  mn -= pad;
  mx += pad;
  const n = Math.max(2, ...series.map((s) => s.data.length));
  const X = (i: number) => L + (i / (n - 1)) * iw;
  const Y = (v: number) => T + (1 - (v - mn) / (mx - mn)) * ih;
  const step = Math.max(1, Math.ceil(n / Math.max(iw, 1)));
  const idxs = (len: number) => {
    const o: number[] = [];
    for (let i = 0; i < len; i += step) o.push(i);
    if (o[o.length - 1] !== len - 1) o.push(len - 1);
    return o;
  };
  const path = (d: number[]) => idxs(d.length).map((i, k) => `${k ? "L" : "M"}${X(i).toFixed(1)} ${Y(d[i]).toFixed(1)}`).join("");
  const ticks = [0, 1, 2, 3, 4].map((t) => mn + ((mx - mn) * t) / 4);
  const xt = xLabels ? Array.from({ length: Math.min(6, xLabels.length) }, (_, k) => Math.round((k / (Math.min(6, xLabels.length) - 1 || 1)) * (xLabels.length - 1))) : [];
  const bandPath = band
    ? idxs(band.hi.length).map((i, k) => `${k ? "L" : "M"}${X(i).toFixed(1)} ${Y(band.hi[i]).toFixed(1)}`).join("") +
      idxs(band.lo.length).reverse().map((i) => `L${X(i).toFixed(1)} ${Y(band.lo[i]).toFixed(1)}`).join("") + "Z"
    : "";
  return (
    <div ref={ref} className={cx("relative", className)}>
      <svg
        ref={svg}
        width={w}
        height={height}
        role="img"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHov(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - L) / iw) * (n - 1)))));
        }}
        onMouseLeave={() => setHov(null)}
      >
        {ticks.map((t, k) => (
          <g key={k}>
            <line x1={L} x2={w - R} y1={Y(t)} y2={Y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={L - 8} y={Y(t) + 3} textAnchor="end" fontSize={9} fill="var(--faint)" fontFamily="var(--font-mono)">
              {yFmt(t)}
            </text>
          </g>
        ))}
        {xt.map((i, k) => (
          <text key={k} x={X(i)} y={height - 6} fontSize={9} fill="var(--faint)" fontFamily="var(--font-mono)" textAnchor={k === 0 ? "start" : k === xt.length - 1 ? "end" : "middle"}>
            {xLabels?.[i]}
          </text>
        ))}
        {baseline !== undefined && <line x1={L} x2={w - R} y1={Y(baseline)} y2={Y(baseline)} stroke="var(--mute)" strokeDasharray="3 4" />}
        {band && <path d={bandPath} fill="var(--ember)" opacity={0.12} />}
        {series.map((s, k) => {
          const c = s.color ?? PALETTE[k % PALETTE.length];
          const d = path(s.data);
          return (
            <g key={s.name + k}>
              {s.fill && s.data.length > 1 && (
                <path d={`${d}L${X(s.data.length - 1).toFixed(1)} ${Y(mn)}L${X(0)} ${Y(mn)}Z`} fill={c} opacity={0.08} />
              )}
              <path data-draw pathLength={1} d={d} fill="none" stroke={c} strokeWidth={s.width ?? 1.5} strokeDasharray={s.dashed ? "4 4" : undefined} strokeLinejoin="round" />
            </g>
          );
        })}
        {hov !== null && (
          <g>
            <line x1={X(hov)} x2={X(hov)} y1={T} y2={T + ih} stroke="var(--ink)" opacity={0.35} />
            {series.map((s, k) => s.data[hov] !== undefined && <circle key={k} cx={X(hov)} cy={Y(s.data[hov])} r={3} fill="var(--bg)" stroke={s.color ?? PALETTE[k % PALETTE.length]} strokeWidth={1.5} />)}
          </g>
        )}
      </svg>
      {hov !== null && (
        <div className="pointer-events-none absolute right-2 top-1 border border-line2 bg-panel px-2 py-1 font-mono text-[10px] leading-4">
          {xLabels && <div className="text-mute">{xLabels[hov]}</div>}
          {series.map((s, k) => s.data[hov] !== undefined && (
            <div key={k} style={{ color: s.color ?? PALETTE[k % PALETTE.length] }}>
              {series.length > 1 ? `${s.name} ` : ""}
              {yFmt(s.data[hov])}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────── Vertical bars ───────── */
export function VBars({
  data,
  height = 200,
  fmt = (n) => String(Math.round(n)),
  axisFmt,
  selected,
  onSelect,
  highlight,
  className,
}: {
  data: { label: string; value: number }[];
  height?: number;
  fmt?: (n: number) => string;
  axisFmt?: (n: number) => string;
  selected?: string | null;
  onSelect?: (label: string) => void;
  highlight?: string;
  className?: string;
}) {
  const [ref, w] = useWidth();
  const T = 16;
  const B = 22;
  const ih = height - T - B;
  let [mn, mx] = mm(data.map((d) => d.value).concat(0));
  if (mn === mx) mx = mn + 1;
  const Y = (v: number) => T + (1 - (v - mn) / (mx - mn)) * ih;
  const bw = w / data.length;
  const showVals = data.length <= 14 && w / data.length > 38;
  void axisFmt;
  return (
    <div ref={ref} className={className}>
      <svg width={w} height={height} role="img">
        <line x1={0} x2={w} y1={Y(0)} y2={Y(0)} stroke="var(--line2)" />
        {data.map((d, i) => {
          const y0 = Y(0);
          const y1 = Y(d.value);
          const dim = selected && selected !== d.label;
          const fill = d.label === highlight ? "var(--ember)" : d.value >= 0 ? "var(--gain)" : "var(--loss)";
          return (
            <g key={d.label} onClick={() => onSelect?.(d.label)} style={{ cursor: onSelect ? "pointer" : "default" }} opacity={dim ? 0.3 : 1}>
              <rect x={i * bw} y={0} width={bw} height={height} fill="transparent" />
              <rect
                x={i * bw + bw * 0.19}
                y={Math.min(y0, y1)}
                width={bw * 0.62}
                height={Math.max(1, Math.abs(y1 - y0))}
                fill={fill}
                opacity={0.9}
                style={{ transformBox: "fill-box", transformOrigin: d.value >= 0 ? "50% 100%" : "50% 0%", animation: `grow .8s ${i * 35}ms cubic-bezier(.16,1,.3,1) both` }}
              />
              {showVals && (
                <text x={i * bw + bw / 2} y={d.value >= 0 ? y1 - 4 : y1 + 11} textAnchor="middle" fontSize={9} fill="var(--mute)" fontFamily="var(--font-mono)">
                  {fmt(d.value)}
                </text>
              )}
              <text x={i * bw + bw / 2} y={height - 6} textAnchor="middle" fontSize={9} fill={d.label === highlight ? "var(--ember)" : "var(--faint)"} fontFamily="var(--font-mono)">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ───────── Horizontal bars (HTML) ───────── */
export function HBars({
  data,
  fmt = (n) => String(Math.round(n)),
  selected,
  onSelect,
  labelW = 150,
  signed = true,
}: {
  data: { label: string; value: number; color?: string }[];
  fmt?: (n: number) => string;
  selected?: string | null;
  onSelect?: (label: string) => void;
  labelW?: number;
  signed?: boolean;
}) {
  let [mn, mx] = mm(data.map((d) => d.value).concat(0));
  if (mn === mx) mx = mn + 1;
  const span = mx - mn;
  const zero = (-mn / span) * 100;
  return (
    <div className="space-y-1.5">
      {data.map((d, i) => {
        const left = d.value >= 0 ? zero : zero - (Math.abs(d.value) / span) * 100;
        const width = (Math.abs(d.value) / span) * 100;
        const dim = selected && selected !== d.label;
        return (
          <div
            key={d.label}
            onClick={() => onSelect?.(d.label)}
            className={cx("grid items-center gap-3 py-0.5 transition-opacity", onSelect && "cursor-pointer hover:bg-ink/5", dim && "opacity-30")}
            style={{ gridTemplateColumns: `${labelW}px minmax(0,1fr) auto` }}
          >
            <span className="truncate text-[11px] text-mute" title={d.label}>{d.label}</span>
            <span className="relative block h-[10px] bg-ink/5">
              <span
                className="absolute top-0 block h-full"
                style={{
                  left: `${left}%`,
                  width: `${Math.max(width, 0.6)}%`,
                  background: d.color ?? (signed ? (d.value >= 0 ? "var(--gain)" : "var(--loss)") : "var(--ember)"),
                  transformOrigin: d.value >= 0 ? "left" : "right",
                  animation: `growx .8s ${i * 40}ms cubic-bezier(.16,1,.3,1) both`,
                }}
              />
              {mn < 0 && <span className="absolute top-0 block h-full w-px bg-line2" style={{ left: `${zero}%` }} />}
            </span>
            <span className="num min-w-[72px] text-right text-[11px]">{fmt(d.value)}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ───────── Candles ───────── */
export type Marker = { i: number; price: number; kind: "entry" | "exit" | "signal"; side?: "up" | "down"; label?: string };
export type Level = { price: number; label: string; color?: string; dashed?: boolean };
export function CandleChart({
  candles,
  visible,
  height = 320,
  levels = [],
  markers = [],
  className,
}: {
  candles: Candle[];
  visible?: number;
  height?: number;
  levels?: Level[];
  markers?: Marker[];
  className?: string;
}) {
  const [ref, w] = useWidth();
  const vis = Math.min(visible ?? candles.length, candles.length);
  const L = 6;
  const R = 62;
  const T = 12;
  const B = 12;
  const iw = w - L - R;
  const ih = height - T - B;
  const shown = candles.slice(0, vis);
  const prices = shown.flatMap((c) => [c.h, c.l]).concat(levels.map((l) => l.price));
  let [mn, mx] = prices.length ? mm(prices) : [0, 1];
  const pad = (mx - mn) * 0.08 || 1;
  mn -= pad;
  mx += pad;
  const Y = (p: number) => T + (1 - (p - mn) / (mx - mn)) * ih;
  const bw = iw / Math.max(candles.length, 1);
  const cw = Math.max(2, bw * 0.62);
  const X = (i: number) => L + i * bw + bw / 2;
  return (
    <div ref={ref} className={className}>
      <svg width={w} height={height} role="img">
        {[0, 1, 2, 3, 4].map((k) => {
          const p = mn + ((mx - mn) * k) / 4;
          return (
            <g key={k}>
              <line x1={L} x2={w - R} y1={Y(p)} y2={Y(p)} stroke="var(--line)" />
              <text x={w - R + 6} y={Y(p) + 3} fontSize={9} fill="var(--faint)" fontFamily="var(--font-mono)">
                {p.toFixed(1)}
              </text>
            </g>
          );
        })}
        {shown.map((c, i) => {
          const up = c.c >= c.o;
          const col = up ? "var(--gain)" : "var(--loss)";
          return (
            <g key={i}>
              <line x1={X(i)} x2={X(i)} y1={Y(c.h)} y2={Y(c.l)} stroke={col} />
              <rect x={X(i) - cw / 2} y={Math.min(Y(c.o), Y(c.c))} width={cw} height={Math.max(1, Math.abs(Y(c.o) - Y(c.c)))} fill={up ? "transparent" : col} stroke={col} />
            </g>
          );
        })}
        {levels.map((l, k) => (
          <g key={k}>
            <line x1={L} x2={w - R} y1={Y(l.price)} y2={Y(l.price)} stroke={l.color ?? "var(--ember)"} strokeDasharray={l.dashed === false ? undefined : "5 4"} />
            <rect x={w - R} y={Y(l.price) - 8} width={R - 2} height={16} fill={l.color ?? "var(--ember)"} />
            <text x={w - R + 4} y={Y(l.price) + 3} fontSize={9} fill="var(--bg)" fontFamily="var(--font-mono)" fontWeight={600}>
              {l.label}
            </text>
          </g>
        ))}
        {markers.filter((m) => m.i < vis).map((m, k) => {
          const x = X(m.i);
          const y = Y(m.price);
          const dn = m.side === "down";
          return (
            <g key={k}>
              {m.kind === "exit" ? (
                <circle cx={x} cy={y} r={5} fill="var(--bg)" stroke="var(--ink)" strokeWidth={1.5} />
              ) : (
                <path d={dn ? `M${x - 6} ${y - 10}L${x + 6} ${y - 10}L${x} ${y}Z` : `M${x - 6} ${y + 10}L${x + 6} ${y + 10}L${x} ${y}Z`} fill={m.kind === "entry" ? "var(--ember)" : "var(--ink)"} />
              )}
              {m.label && (
                <text x={x} y={dn ? y - 15 : y + 22} fontSize={9} textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-mono)">
                  {m.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ───────── Heat grid ───────── */
export function HeatGrid({
  rows,
  cols,
  values,
  fmt,
  domain,
  rowW = 64,
  cell = 34,
  hotCol,
  mono,
  className,
}: {
  mono?: boolean;
  rows: string[];
  cols: string[];
  values: (number | null)[][];
  fmt: (n: number) => string;
  domain?: number;
  rowW?: number;
  cell?: number;
  hotCol?: string;
  className?: string;
}) {
  const flat = values.flat().filter((v): v is number => v !== null);
  const max = domain ?? Math.max(1e-9, ...flat.map((v) => Math.abs(v)));
  return (
    <div className={cx("overflow-x-auto", className)}>
      <div className="grid min-w-max gap-px bg-line" style={{ gridTemplateColumns: `${rowW}px repeat(${cols.length}, minmax(52px,1fr))` }}>
        <div className="bg-panel" />
        {cols.map((c) => (
          <div key={c} className={cx("bg-panel py-2 text-center lbl", c === hotCol && "text-ember")}>{c}</div>
        ))}
        {rows.map((r, ri) => (
          <HeatRow key={r} label={r} vals={values[ri]} fmt={fmt} max={max} cell={cell} mono={mono} />
        ))}
      </div>
    </div>
  );
}
function HeatRow({ label, vals, fmt, max, cell, mono }: { mono?: boolean; label: string; vals: (number | null)[]; fmt: (n: number) => string; max: number; cell: number }) {
  return (
    <>
      <div className="flex items-center bg-panel pr-2 lbl" style={{ height: cell }}>{label}</div>
      {vals.map((v, i) => (
        <div
          key={i}
          className="num flex items-center justify-center bg-panel text-[10.5px] transition-transform hover:scale-[1.06]"
          style={{
            height: cell,
            background: v === null ? undefined : `color-mix(in srgb, var(--${mono ? "ember" : v >= 0 ? "gain" : "loss"}) ${Math.round(Math.min(1, Math.abs(v) / max) * 62)}%, var(--panel))`,
          }}
        >
          {v === null ? <span className="text-faint">·</span> : fmt(v)}
        </div>
      ))}
    </>
  );
}

/* ───────── Gauge / meter / stack / spark ───────── */
const toneFor = (r: number) => (r < 0.6 ? "var(--gain)" : r < 0.85 ? "var(--warn)" : "var(--loss)");
export function Gauge({ value, max, display, label, sub }: { value: number; max: number; display: ReactNode; label: string; sub?: ReactNode }) {
  const r = Math.max(0, Math.min(1, value / (max || 1)));
  const cx0 = 100;
  const cy0 = 96;
  const rad = 80;
  const pt = (a: number) => [cx0 + rad * Math.cos(Math.PI - a), cy0 - rad * Math.sin(Math.PI - a)];
  const arc = (a1: number) => {
    const [x0, y0] = pt(0);
    const [x1, y1] = pt(a1);
    return `M${x0} ${y0}A${rad} ${rad} 0 ${a1 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
  };
  return (
    <div className="text-center">
      <svg viewBox="0 0 200 118" className="mx-auto w-full max-w-[240px]">
        <path d={arc(Math.PI - 0.0001)} fill="none" stroke="var(--line2)" strokeWidth={6} />
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const a = t * Math.PI;
          const [x0, y0] = [cx0 + (rad + 8) * Math.cos(Math.PI - a), cy0 - (rad + 8) * Math.sin(Math.PI - a)];
          const [x1, y1] = [cx0 + (rad + 13) * Math.cos(Math.PI - a), cy0 - (rad + 13) * Math.sin(Math.PI - a)];
          return <line key={t} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--faint)" />;
        })}
        {r > 0.002 && <path d={arc(Math.max(0.01, r * Math.PI - 0.0001))} fill="none" stroke={toneFor(r)} strokeWidth={6} style={{ transition: "stroke .4s" }} />}
        <text x={100} y={88} textAnchor="middle" fontSize={22} fill="var(--ink)" fontFamily="var(--font-mono)">{display}</text>
        <text x={100} y={110} textAnchor="middle" fontSize={9} fill="var(--mute)" fontFamily="var(--font-mono)" letterSpacing="1.4">{(r * 100).toFixed(0)}% USED</text>
      </svg>
      <div className="lbl mt-1 text-ink">{label}</div>
      {sub && <div className="mt-1 text-[11px] text-mute">{sub}</div>}
    </div>
  );
}

export function Meter({ value, max, label, right }: { value: number; max: number; label: ReactNode; right?: ReactNode }) {
  const r = Math.max(0, Math.min(1, value / (max || 1)));
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="lbl">{label}</span>
        <span className="num text-[11px] text-mute">{right}</span>
      </div>
      <div className="relative h-[6px] bg-ink/10">
        <div className="absolute inset-y-0 left-0 transition-[width] duration-700" style={{ width: `${r * 100}%`, background: toneFor(r) }} />
        {[25, 50, 75].map((t) => <i key={t} className="absolute top-0 h-full w-px bg-bg" style={{ left: `${t}%` }} />)}
      </div>
    </div>
  );
}

export function StackBar({ items, fmt }: { items: { label: string; value: number; color?: string }[]; fmt: (n: number) => string }) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  return (
    <div>
      <div className="flex h-[26px] gap-px">
        {items.map((it, i) => (
          <div
            key={it.label}
            title={`${it.label} ${fmt(it.value)}`}
            className="relative origin-left transition-[flex-grow] duration-700"
            style={{ flexGrow: Math.max(it.value, 0.0001), flexBasis: 0, background: it.color ?? PALETTE[i % PALETTE.length], animation: `growx .9s ${i * 90}ms cubic-bezier(.16,1,.3,1) both` }}
          />
        ))}
      </div>
      <div className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {items.map((it, i) => (
          <div key={it.label} className="flex items-center justify-between gap-3 text-[12px]">
            <span className="flex items-center gap-2 text-mute">
              <i className="block h-2 w-2" style={{ background: it.color ?? PALETTE[i % PALETTE.length] }} />
              {it.label}
            </span>
            <span className="num">
              {fmt(it.value)} <span className="text-faint">· {((it.value / total) * 100).toFixed(1)}%</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Spark({ data, color = "var(--ink)", w = 80, h = 22 }: { data: number[]; color?: string; w?: number; h?: number }) {
  if (data.length < 2) return null;
  const [mn, mx] = mm(data);
  const d = data.map((v, i) => `${i ? "L" : "M"}${((i / (data.length - 1)) * w).toFixed(1)} ${(h - 2 - ((v - mn) / (mx - mn || 1)) * (h - 4)).toFixed(1)}`).join("");
  return (
    <svg width={w} height={h}>
      <path d={d} fill="none" stroke={color} strokeWidth={1.2} />
    </svg>
  );
}
