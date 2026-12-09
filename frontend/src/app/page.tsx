"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/auth";
import { Splash } from "@/components/gate";

// Entry redirect: hydrated session -> /dashboard, otherwise -> /auth/login
export default function Home() {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authed") router.replace("/dashboard");
    else if (status === "anon") router.replace("/auth/login");
  }, [status, router]);

  return <Splash />;
}
