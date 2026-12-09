"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { animate } from "animejs";
import { useAuth } from "@/components/auth";
import { PageReveal } from "@/components/motion";
import { Field, Modal } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { compactInr, cx, inr, istTime } from "@/lib/format";
import { FLAT_NAV, NAV, matchNav } from "@/lib/nav";

export function Wordmark({ size = 34 }: { size?: number }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="disp leading-none" style={{ fontSize: size }}>
        Igris
      </span>
      <i className="block h-[7px] w-[7px] bg-ember" />
    </span>
  );
}

function NavList({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const active = matchNav(pathname);
  return (
    <nav className="space-y-5">
      {NAV.map((g) => (
        <div key={g.group}>
          <div className="lbl mb-2 px-5 text-faint">{g.group}</div>
          <ul>
            {g.items.map((i) => {
              const on = active?.href === i.href;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onClick={onNavigate}
                    className={cx(
                      "group relative flex items-baseline gap-3 px-5 py-[5px] text-[13px] transition-colors",
                      on ? "text-ink" : "text-mute hover:text-ink",
                    )}
                  >
                    <span className={cx("num w-4 text-[10px] transition-colors", on ? "text-ember" : "text-faint")}>{i.n}</span>
                    <span className={cx("transition-transform duration-300", !on && "group-hover:translate-x-1")}>{i.label}</span>
                    {on && <i className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 bg-ember" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function PaletteBody({ onClose, actions }: { onClose: () => void; actions: { label: string; hint: string; run: () => void }[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const items = useMemo(() => {
    const all = [
      ...FLAT_NAV.map((i) => ({ label: `${i.n}  ${i.label}`, hint: i.hint, run: () => router.push(i.href) })),
      ...actions,
    ];
    const s = q.trim().toLowerCase();
    return s ? all.filter((a) => (a.label + a.hint).toLowerCase().includes(s)) : all;
  }, [q, actions, router]);
  return (
    <>
      <input
        autoFocus
        className="inp mb-3 !text-[15px]"
        placeholder="Search pages and actions…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setSel(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setSel((s) => Math.min(items.length - 1, s + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSel((s) => Math.max(0, s - 1));
          } else if (e.key === "Enter" && items[sel]) {
            items[sel].run();
            onClose();
          }
        }}
      />
      <ul className="max-h-[340px] overflow-y-auto">
        {items.map((a, i) => (
          <li key={a.label}>
            <button
              onMouseEnter={() => setSel(i)}
              onClick={() => {
                a.run();
                onClose();
              }}
              className={cx("flex w-full items-baseline justify-between gap-4 px-2 py-2 text-left", i === sel && "bg-ink/10")}
            >
              <span className="text-[13px]">{a.label}</span>
              <span className="truncate text-[11px] text-mute">{a.hint}</span>
            </button>
          </li>
        ))}
        {!items.length && <li className="px-2 py-4 text-[12px] text-mute">No matches.</li>}
      </ul>
    </>
  );
}

function Palette({ open, onClose, actions }: { open: boolean; onClose: () => void; actions: { label: string; hint: string; run: () => void }[] }) {
  return (
    <Modal open={open} onClose={onClose} title="Jump to" width={560}>
      {open ? <PaletteBody onClose={onClose} actions={actions} /> : null}
    </Modal>
  );
}

function CapitalForm() {
  const app = useApp();
  const [val, setVal] = useState(() => String(Math.round(app.capital)));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = Number(val.replace(/[,₹\s]/g, ""));
  const valid = Number.isFinite(n) && n >= 0 && val.trim() !== "";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return setErr("Enter a valid amount in ₹.");
        setBusy(true);
        try {
          await app.setCapital(n);
          app.closeCapital();
        } catch (x) {
          setErr(x instanceof Error ? x.message : "Could not save.");
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-5"
    >
      <Field label="Capital (₹)" error={err} hint={valid ? `${inr(n)}  ·  ${compactInr(n)}` : undefined}>
        <input autoFocus className="inp !text-[20px]" inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value)} aria-invalid={!!err} />
      </Field>
      <p className="text-[11px] leading-relaxed text-mute">
        This is the capital base used by every simulated figure — PnL, VaR, optimizer weights and risk limits scale from it. It does not move real money.
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={app.closeCapital}>Cancel</button>
        <button className="btn btn-solid" disabled={busy}>{busy ? "Saving…" : "Save capital"}</button>
      </div>
    </form>
  );
}

function CapitalModal() {
  const app = useApp();
  return (
    <Modal open={app.capitalOpen} onClose={app.closeCapital} title="Edit current capital">
      {app.capitalOpen ? <CapitalForm /> : null}
    </Modal>
  );
}

function subscribeTheme(cb: () => void) {
  window.addEventListener("igris-theme-change", cb);
  return () => window.removeEventListener("igris-theme-change", cb);
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const app = useApp();
  const [drawer, setDrawer] = useState(false);
  const [cmd, setCmd] = useState(false);
  const theme = useSyncExternalStore<"dark" | "light">(
    subscribeTheme,
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
    () => "dark",
  );
  const banner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmd((v) => !v);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  useEffect(() => {
    if (app.killActive && banner.current) animate(banner.current, { opacity: [0, 1], translateY: [-12, 0], duration: 500, ease: "outExpo" });
  }, [app.killActive]);

  const flip = () => {
    const t = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem("igris-theme", t);
    } catch {}
    window.dispatchEvent(new Event("igris-theme-change"));
  };
  const cur = matchNav(pathname);
  const actions = [
    { label: "Toggle theme", hint: `Switch to ${theme === "dark" ? "bone paper" : "obsidian"}`, run: flip },
    { label: "Toggle Fresh 0 / Simulated Demo", hint: `Now: ${app.mode === "DEMO" ? "Simulated Demo" : "Fresh 0"}`, run: () => app.setMode(app.mode === "DEMO" ? "FRESH0" : "DEMO") },
    { label: "Edit capital", hint: inr(app.capital), run: app.openCapital },
    { label: "Sign out", hint: user?.email ?? "", run: () => logout() },
  ];

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[236px_minmax(0,1fr)]">
      {/* index rail */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line lg:flex">
        <div className="px-5 pb-5 pt-5">
          <Link href="/dashboard"><Wordmark /></Link>
          <div className="lbl mt-2 text-faint">Quant research workspace</div>
        </div>
        <div className="flex-1 overflow-y-auto pb-6">
          <NavList pathname={pathname} />
        </div>
        <div className="border-t border-line px-5 py-4">
          <div className="truncate text-[12px]">{user?.name}</div>
          <div className="truncate text-[11px] text-mute">{user?.email}</div>
          <div className="mt-3 flex gap-2">
            <button className="btn btn-sm flex-1" onClick={flip}>{theme === "dark" ? "Paper" : "Obsidian"}</button>
            <button className="btn btn-sm flex-1" onClick={() => logout()}>Sign out</button>
          </div>
        </div>
      </aside>

      {/* mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[264px] overflow-y-auto border-r border-line bg-bg py-6">
            <div className="mb-6 px-5"><Wordmark /></div>
            <NavList pathname={pathname} onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-40 flex h-12 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur md:px-8">
          <button className="lbl border border-line2 px-2 py-1.5 text-ink lg:hidden" onClick={() => setDrawer(true)} aria-label="Menu">
            Menu
          </button>
          <div className="hidden items-baseline gap-3 md:flex">
            <span className="num text-[11px] text-ember">{cur?.n ?? "··"}</span>
            <span className="lbl text-ink">{cur?.label ?? "Strategy workspace"}</span>
          </div>
          <div className="flex-1" />
          <button
            onClick={() => app.setMode(app.mode === "DEMO" ? "FRESH0" : "DEMO")}
            title="Toggle data mode"
            className={cx("lbl flex items-center gap-2 border px-2.5 py-1.5 transition-colors hover:bg-ink/10", app.mode === "DEMO" ? "border-warn text-warn" : "border-line2 text-ink")}
          >
            <i className={cx("block h-1.5 w-1.5", app.mode === "DEMO" ? "bg-warn blink" : "bg-mute")} />
            {app.mode === "DEMO" ? "Simulated demo" : "Fresh 0"}
          </button>
          <span className="num hidden text-[11px] text-mute md:inline">SYNC {app.lastSync ? istTime(app.lastSync) : "--:--:--"} IST</span>
          <button onClick={() => setCmd(true)} className="lbl hidden items-center gap-2 border border-line2 px-2.5 py-1.5 hover:text-ink sm:flex">
            Jump <kbd className="text-faint">⌘K</kbd>
          </button>
        </header>

        {app.killActive && (
          <div ref={banner} className="flex flex-wrap items-center justify-between gap-3 border-b border-loss bg-loss px-4 py-2.5 text-bg md:px-8">
            <span className="lbl !text-bg">● Emergency kill switch active — all simulated order routing is halted</span>
            <Link href="/dashboard/risk" className="lbl !text-bg underline">Open risk control</Link>
          </div>
        )}

        <main className="mx-auto max-w-[1480px] px-4 py-8 md:px-8 md:py-10">
          <PageReveal>{children}</PageReveal>
          <footer className="mt-16 border-t border-line pt-5 text-[11px] leading-relaxed text-faint">
            IGRIS is a research & paper-simulation workspace · execution mode PAPER · all amounts in ₹ (en-IN) · figures marked SIMULATED DEMO or SYNTHETIC_GBM come from a simulator and are never live exchange fills.
          </footer>
        </main>
      </div>

      <Palette open={cmd} onClose={() => setCmd(false)} actions={actions} />
      <CapitalModal />
    </div>
  );
}
