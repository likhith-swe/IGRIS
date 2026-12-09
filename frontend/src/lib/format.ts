const nf = (d: number) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const cache = new Map<number, Intl.NumberFormat>();
const fmt = (d: number) => {
  let f = cache.get(d);
  if (!f) {
    f = nf(d);
    cache.set(d, f);
  }
  return f;
};

/** ₹ with Indian digit grouping (en-IN). */
export function inr(n: number, o: { d?: number; sign?: boolean } = {}): string {
  const d = o.d ?? 0;
  if (!Number.isFinite(n)) return "₹—";
  const r = Math.round(Math.abs(n) * 10 ** d) / 10 ** d;
  const body = `₹${fmt(d).format(r)}`;
  if (n < 0 && r !== 0) return `-${body}`;
  return o.sign && r !== 0 ? `+${body}` : body;
}
export function num(n: number, d = 2): string {
  return Number.isFinite(n) ? fmt(d).format(n) : "—";
}
export function pct(n: number, d = 2, sign = false): string {
  if (!Number.isFinite(n)) return "—";
  return `${sign && n > 0 ? "+" : ""}${fmt(d).format(n)}%`;
}
export function compactInr(n: number): string {
  const a = Math.abs(n);
  const s = n < 0 ? "-" : "";
  if (a >= 1e7) return `${s}₹${fmt(2).format(a / 1e7)} Cr`;
  if (a >= 1e5) return `${s}₹${fmt(2).format(a / 1e5)} L`;
  return inr(n);
}
export const tone = (n: number) => (n > 0 ? "text-gain" : n < 0 ? "text-loss" : "text-mute");
export const cx = (...a: Array<string | false | null | undefined>) => a.filter(Boolean).join(" ");
export function istTime(d: Date | number = new Date()): string {
  return new Date(d).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour12: false });
}
export function istDate(d: Date | number): string {
  return new Date(d).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
