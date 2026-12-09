"use client";

import { animate } from "animejs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { useAuth } from "@/components/auth";
import { Field } from "@/components/ui";
import { ApiError } from "@/lib/api";

type E = { name?: string; email?: string; password?: string; form?: string };

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errs, setErrs] = useState<E>({});
  const [busy, setBusy] = useState(false);

  const fail = (e: E) => {
    setErrs(e);
    if (form.current) animate(form.current, { translateX: [0, -8, 8, -5, 5, 0], duration: 380, ease: "outQuad" });
  };

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: E = {};
    if (name.trim().length < 2) e.name = "Enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = "Enter a valid email address.";
    if (password.length < 8) e.password = "Password must be at least 8 characters.";
    if (Object.keys(e).length) return fail(e);
    setErrs({});
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      router.replace("/dashboard");
    } catch (x) {
      const a = x as ApiError;
      fail({ ...(a.fields ?? {}), form: a.fields ? undefined : a.message || "Could not create account." });
      setBusy(false);
    }
  }

  const strength = Math.min(4, Math.floor(password.length / 4) + (/[^a-zA-Z0-9]/.test(password) ? 1 : 0));

  return (
    <div>
      <div className="lbl mb-4 text-ember">New workspace</div>
      <h1 className="disp text-[56px] leading-none">Register</h1>
      <p className="mt-3 text-[13px] text-mute">Starts at a Fresh 0 baseline — you decide when to load demo data.</p>
      <form ref={form} onSubmit={submit} noValidate className="mt-10 space-y-7">
        <Field label="Full name" error={errs.name}>
          <input className="inp" autoComplete="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Aarav Mehta" aria-invalid={!!errs.name} />
        </Field>
        <Field label="Email" error={errs.email}>
          <input className="inp" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@desk.in" aria-invalid={!!errs.email} />
        </Field>
        <Field label="Password" error={errs.password} hint="Minimum 8 characters.">
          <input className="inp" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" aria-invalid={!!errs.password} />
          <span className="mt-2 flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className="block h-[2px] flex-1 transition-colors" style={{ background: i < strength ? "var(--ember)" : "var(--line2)" }} />
            ))}
          </span>
        </Field>
        {errs.form && (
          <div role="alert" className="border-l-2 border-loss bg-raise px-3 py-2.5 text-[12px] text-loss">
            {errs.form}
          </div>
        )}
        <button className="btn btn-solid w-full !py-3.5" disabled={busy}>
          {busy ? "Creating…" : "Create account →"}
        </button>
      </form>
      <p className="mt-8 text-[12px] text-mute">
        Already registered?{" "}
        <Link href="/auth/login" className="text-ink underline decoration-ember underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
