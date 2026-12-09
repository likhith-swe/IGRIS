"use client";

import { useRouter } from "next/navigation";
import { ReactNode, useEffect } from "react";
import { useAuth } from "@/components/auth";
import { Shell, Wordmark } from "@/components/shell";
import { AppProvider } from "@/lib/app-state";

export function Splash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6">
      <Wordmark size={48} />
      <div className="relative h-px w-40 overflow-hidden bg-line2">
        <div className="absolute inset-0 bg-ember" style={{ animation: "sweep 1.1s cubic-bezier(.7,0,.3,1) infinite" }} />
      </div>
    </div>
  );
}

export function Gate({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "anon") router.replace("/auth/login");
  }, [status, router]);
  if (status !== "authed") return <Splash />;
  return (
    <AppProvider>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}
