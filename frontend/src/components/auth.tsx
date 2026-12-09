"use client";

import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { SessionUser, authCall, refreshSession, resolveApiUrl, setToken } from "@/lib/api";

type Status = "loading" | "authed" | "anon";
type AuthCtx = {
  user: SessionUser | null;
  status: Status;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};
const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  // Restore the session from the httpOnly refresh cookie; the access token stays in memory only.
  useEffect(() => {
    let alive = true;
    refreshSession().then((s) => {
      if (!alive) return;
      if (s) {
        setUser(s.user);
        setStatus("authed");
      } else setStatus("anon");
    });
    return () => {
      alive = false;
    };
  }, []);

  // Rotate the short-lived access token before it expires (15 min TTL).
  useEffect(() => {
    if (status !== "authed") return;
    const t = setInterval(() => {
      refreshSession().then((s) => {
        if (!s) {
          setUser(null);
          setStatus("anon");
        }
      });
    }, 12 * 60 * 1000);
    return () => clearInterval(t);
  }, [status]);

  const login = useCallback(async (email: string, password: string) => {
    const s = await authCall("/api/auth/login", { email, password });
    setUser(s.user);
    setStatus("authed");
  }, []);
  const register = useCallback(async (name: string, email: string, password: string) => {
    const s = await authCall("/api/auth/register", { name, email, password });
    setUser(s.user);
    setStatus("authed");
  }, []);
  const logout = useCallback(async () => {
    await fetch(resolveApiUrl("/api/auth/logout"), { method: "POST", credentials: "include" }).catch(() => {});
    setToken(null);
    setUser(null);
    setStatus("anon");
  }, []);

  const value = useMemo(() => ({ user, status, login, register, logout }), [user, status, login, register, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
