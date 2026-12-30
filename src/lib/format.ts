const nf = (d: number) => new Intl.NumberFormat("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d });
const n2 = nf(2), n1 = nf(1), n0 = nf(0);
export const price = (x: number) => n2.format(x);
export const pts = (x: number) => n1.format(x);
export const int = (x: number) => n0.format(x);
export const pct = (k: number, n: number) => (n ? `%${n0.format((k / n) * 100)}` : "–");
export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), p = (x: number) => String(x).padStart(2, "0");
  const hms = `${p(Math.floor((s % 86400) / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  return d ? `${d} gün ${Math.floor((s % 86400) / 3600)} saat` : hms;
}
