"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ReactNode, useEffect } from "react";
import { useAuth } from "@/components/auth";
import { Wordmark } from "@/components/shell";

const Scene = dynamic(() => import("@/components/scene"), { ssr: false });

export function AuthStage({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "authed") router.replace("/dashboard");
  }, [status, router]);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(420px,0.85fr)]">
      <section className="relative h-[300px] overflow-hidden border-b border-line lg:h-auto lg:min-h-screen lg:border-b-0 lg:border-r">
        <Scene variant="terrain" className="absolute inset-0" />
        <div className="relative z-10 flex h-full flex-col justify-between p-6 md:p-10">
          <Wordmark size={40} />
          <div>
            <h2 className="disp max-w-[12ch] text-[44px] leading-[0.95] md:text-[84px]">
              Research the edge. <em className="text-ember">Simulate</em> the rest.
            </h2>
            <p className="mt-5 hidden max-w-md text-[13px] leading-relaxed text-mute md:block">
              Deterministic backtesting, paper replay and Power BI analytics for NIFTY, BANKNIFTY and SENSEX options. Every rupee is in ₹ and every fill is a simulation.
            </p>
          </div>
          <div className="lbl hidden justify-between text-faint md:flex">
            <span>Paper engine · INR · en-IN</span>
            <span>No live exchange fills</span>
          </div>
        </div>
      </section>
      <section className="flex items-center justify-center px-6 py-14 md:px-12">
        <div className="w-full max-w-[380px]">{children}</div>
      </section>
    </div>
  );
}
