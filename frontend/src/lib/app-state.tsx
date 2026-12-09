"use client";

import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

export type Mode = "DEMO" | "FRESH0";
export const TICK_KEYS = ["NIFTY 50", "BANKNIFTY", "SENSEX", "INDIA VIX"] as const;
export type TickKey = (typeof TICK_KEYS)[number];
export type Tick = { px: number; open: number; dir: 1 | -1 | 0 };
export type Ticks = Record<TickKey, Tick>;

const BASE: Record<TickKey, number> = { "NIFTY 50": 24350.45, BANKNIFTY: 52410.8, SENSEX: 80120.3, "INDIA VIX": 13.42 };
const OPEN: Record<TickKey, number> = { "NIFTY 50": 24288.1, BANKNIFTY: 52196.35, SENSEX: 79905.6, "INDIA VIX": 13.78 };

type StateRes = { capital: number; mode: Mode; killSwitch: boolean; modules: string[] };
type Ctx = {
  capital: number;
  mode: Mode;
  loaded: boolean;
  killActive: boolean;
  modules: string[];
  ticks: Ticks;
  lastSync: Date | null;
  capitalOpen: boolean;
  demo: boolean;
  setMode: (m: Mode) => void;
  setCapital: (n: number) => Promise<void>;
  setKillActive: (b: boolean) => void;
  setModules: (m: string[]) => void;
  openCapital: () => void;
  closeCapital: () => void;
};
const C = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [capital, setCap] = useState(1_000_000);
  const [mode, setModeS] = useState<Mode>("DEMO");
  const [loaded, setLoaded] = useState(false);
  const [killActive, setKillActive] = useState(false);
  const [modules, setModulesS] = useState<string[]>([]);
  const [capitalOpen, setCapitalOpen] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [ticks, setTicks] = useState<Ticks>(() => {
    const t = {} as Ticks;
    TICK_KEYS.forEach((k) => (t[k] = { px: BASE[k], open: OPEN[k], dir: 0 }));
    return t;
  });

  useEffect(() => {
    api<StateRes>("/api/state")
      .then((s) => {
        setCap(s.capital);
        setModeS(s.mode);
        setKillActive(s.killSwitch);
        setModulesS(s.modules ?? []);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
    api<{ active?: boolean; kill_switch_active?: boolean }>("/engine/risk/kill-switch")
      .then((r) => setKillActive(Boolean(r.active ?? r.kill_switch_active)))
      .catch(() => {});
  }, []);

  // Simulated tick stream — a random walk, never an exchange feed.
  useEffect(() => {
    const t0 = setTimeout(() => setLastSync(new Date()), 0);
    const id = setInterval(() => {
      setTicks((prev) => {
        const next = { ...prev };
        TICK_KEYS.forEach((k) => {
          const p = prev[k].px;
          const z = (Math.random() + Math.random() + Math.random() - 1.5) * 2;
          const px = k === "INDIA VIX" ? Math.min(30, Math.max(9, p + z * 0.025)) : p * (1 + z * 0.00009);
          next[k] = { px, open: prev[k].open, dir: px > p ? 1 : px < p ? -1 : 0 };
        });
        return next;
      });
      setLastSync(new Date());
    }, 1500);
    return () => {
      clearTimeout(t0);
      clearInterval(id);
    };
  }, []);

  const setMode = useCallback((m: Mode) => {
    setModeS(m);
    api("/api/state", { method: "PUT", body: { mode: m } }).catch(() => {});
  }, []);
  const setCapital = useCallback(async (n: number) => {
    const s = await api<StateRes>("/api/state", { method: "PUT", body: { capital: n } });
    setCap(s.capital);
  }, []);
  const setModules = useCallback((m: string[]) => {
    setModulesS(m);
    api("/api/state", { method: "PUT", body: { modules: m } }).catch(() => {});
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      capital,
      mode,
      loaded,
      killActive,
      modules,
      ticks,
      lastSync,
      capitalOpen,
      demo: mode === "DEMO",
      setMode,
      setCapital,
      setKillActive,
      setModules,
      openCapital: () => setCapitalOpen(true),
      closeCapital: () => setCapitalOpen(false),
    }),
    [capital, mode, loaded, killActive, modules, ticks, lastSync, capitalOpen, setMode, setCapital, setModules],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useApp() {
  const c = useContext(C);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}
