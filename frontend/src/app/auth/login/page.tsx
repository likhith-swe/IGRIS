"use client";

import { animate } from "animejs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { useAuth } from "@/components/auth";
import { Field } from "@/components/ui";
import { ApiError } from "@/lib/api";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errs, setErrs] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const fail = (e: typeof errs) => {
    setErrs(e);
    if (form.current) animate(form.current, { translateX: [0, -8, 8, -5, 5, 0], duration: 380, ease: "outQuad" });
  };

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: typeof errs = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = "Enter a valid email address.";
    if (!password) e.password = "Enter your password.";
    if (e.email || e.password) return fail(e);
    setErrs({});
    setBusy(true);
    try {
      await login(email.trim(), password);
      router.replace("/dashboard");
    } catch (x) {
      const a = x as ApiError;
      fail({ ...(a.fields ?? {}), form: a.fields ? undefined : a.message || "Could not sign in." });
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="lbl mb-4 text-ember">Access</div>
      <h1 className="disp text-[56px] leading-none">Sign in</h1>
      <p className="mt-3 text-[13px] text-mute">Resume your research workspace.</p>
      <form ref={form} onSubmit={submit} noValidate className="mt-10 space-y-7">
        <Field label="Email" error={errs.email}>
          <input className="inp" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@desk.in" aria-invalid={!!errs.email} />
        </Field>
        <Field label="Password" error={errs.password}>
          <input className="inp" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" aria-invalid={!!errs.password} />
        </Field>
        {errs.form && (
          <div role="alert" className="border-l-2 border-loss bg-raise px-3 py-2.5 text-[12px] text-loss">
            {errs.form}
          </div>
        )}
        <button className="btn btn-solid w-full !py-3.5" disabled={busy}>
          {busy ? "Signing in…" : "Sign in →"}
        </button>
      </form>
      <p className="mt-8 text-[12px] text-mute">
        New to IGRIS?{" "}
        <Link href="/auth/register" className="text-ink underline decoration-ember underline-offset-4">
          Create an account
        </Link>
      </p>
      <p className="mt-10 text-[11px] leading-relaxed text-faint">
        Sessions use an httpOnly cookie plus a short-lived in-memory token. Nothing is written to localStorage.
      </p>
    </div>
  );
}
