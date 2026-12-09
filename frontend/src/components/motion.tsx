"use client";

import { animate, stagger } from "animejs";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useLayoutEffect, useRef } from "react";

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Staggered page entrance: every `[data-r]` element rises in with anime.js. */
export function PageReveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("[data-r]"));
    if (!items.length) return;
    items.forEach((i) => (i.style.opacity = "0"));
    const a = animate(items, {
      opacity: [0, 1],
      translateY: [18, 0],
      delay: stagger(55),
      duration: 800,
      ease: "outExpo",
      onComplete: () => items.forEach((i) => (i.style.transform = "")),
    });
    return () => {
      a.cancel();
      items.forEach((i) => {
        i.style.opacity = "";
        i.style.transform = "";
      });
    };
  }, [path]);
  return <div ref={ref}>{children}</div>;
}

/** Number that eases to its new value (anime.js). Formatting is up to the caller. */
export function CountUp({
  value,
  format,
  className,
  from,
}: {
  value: number;
  format: (n: number) => string;
  className?: string;
  from?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const cur = useRef(from ?? 0);
  const fmt = useRef(format);
  useEffect(() => {
    fmt.current = format;
  });
  useEffect(() => {
    if (reduced()) {
      cur.current = value;
      if (ref.current) ref.current.textContent = fmt.current(value);
      return;
    }
    const o = { v: cur.current };
    const a = animate(o, {
      v: value,
      duration: 1000,
      ease: "outExpo",
      onUpdate: () => {
        cur.current = o.v;
        if (ref.current) ref.current.textContent = fmt.current(o.v);
      },
    });
    return () => {
      a.pause();
    };
  }, [value]);
  return (
    <span ref={ref} className={className}>
      {format(value)}
    </span>
  );
}

/** Draws every <path data-draw> inside the ref'd element on mount / key change. */
export function useDraw(deps: unknown[]) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg || reduced()) return;
    const paths = Array.from(svg.querySelectorAll<SVGPathElement>("path[data-draw]"));
    if (!paths.length) return;
    paths.forEach((p) => {
      p.style.strokeDasharray = "1";
      p.style.strokeDashoffset = "1";
    });
    const a = animate(paths, {
      strokeDashoffset: [1, 0],
      duration: 1100,
      ease: "inOutQuart",
      onComplete: () => paths.forEach((p) => (p.style.strokeDasharray = "none")),
    });
    return () => {
      a.cancel();
      paths.forEach((p) => {
        p.style.strokeDasharray = "none";
        p.style.strokeDashoffset = "0";
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}
