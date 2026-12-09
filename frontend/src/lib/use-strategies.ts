"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { StrategyDef, TEMPLATES } from "@/lib/templates";

export type StrategyRow = {
  id: string | number;
  name: string;
  description: string | null;
  category: StrategyDef["category"];
  instrument: string;
  timeframe: string;
  direction: StrategyDef["direction"];
  target?: number;
  targetPts?: number;
  stopLoss?: number;
  stopLossPts?: number;
  status: string;
  entryLogic?: string;
  exitLogic?: string;
};

export const fromRow = (r: StrategyRow): StrategyDef => ({
  id: String(r.id),
  name: r.name,
  description: r.description ?? "",
  category: r.category,
  instrument: r.instrument,
  timeframe: r.timeframe,
  direction: r.direction,
  targetPts: Number(r.target ?? r.targetPts ?? 0),
  stopLossPts: Number(r.stopLoss ?? r.stopLossPts ?? 0),
  status: r.status,
  entryLogic: r.entryLogic ?? "",
  exitLogic: r.exitLogic ?? "",
});

export function useStrategies() {
  const [user, setUser] = useState<StrategyDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    api<StrategyRow[] | { strategies: StrategyRow[] }>("/api/strategies")
      .then((r) => {
        const list = Array.isArray(r) ? r : r.strategies;
        setUser(list.map(fromRow));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let alive = true;
    api<StrategyRow[] | { strategies: StrategyRow[] }>("/api/strategies")
      .then((r) => {
        if (!alive) return;
        const list = Array.isArray(r) ? r : r.strategies;
        setUser(list.map(fromRow));
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : "Failed to load");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { user, all: [...user, ...TEMPLATES], loading, error, reload };
}
