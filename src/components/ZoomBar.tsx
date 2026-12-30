"use client";
import type { IChartApi } from "lightweight-charts";

const MIN_BARS = 12;
/** Görünen aralığı daraltır ya da genişletir. Son mum ekrandaysa sağ kenar, değilse orta nokta sabit kalır. */
export function zoomBy(chart: IChartApi | undefined, n: number, f: number, clamp = false) {
  const t = chart?.timeScale(), r = t?.getVisibleLogicalRange(); if (!t || !r) return;
  const len = Math.max(MIN_BARS, (r.to - r.from) * f), pin = r.to >= n - 1.5;
  let from = pin ? r.to - len : (r.from + r.to) / 2 - len / 2, to = from + len;
  if (clamp) { if (len >= n) return t.fitContent(); if (from < -0.5) { from = -0.5; to = from + len; } if (to > n - 0.5) { to = n - 0.5; from = to - len; } }
  t.setVisibleLogicalRange({ from, to });
}
export function ZoomBar({ onZoom, onReset, reset, short, off = false, hint, children }: { onZoom: (f: number) => void; onReset: () => void; reset: string; short?: string; off?: boolean; hint?: React.ReactNode; children?: React.ReactNode }) {
  const b = "btn grid !size-9 pointer-coarse:!size-11 max-sm:!size-11 place-items-center !p-0 text-xl leading-none";
  return (
    <div className="flex flex-wrap items-center gap-2 px-5 py-3 max-sm:px-4">
      <button type="button" className={b} aria-label="Yakınlaştır" title="Yakınlaştır" onClick={() => onZoom(0.6)}>+</button>
      <button type="button" className={b} aria-label="Uzaklaştır" title="Uzaklaştır" disabled={off} onClick={() => onZoom(1 / 0.6)}>−</button>
      <button type="button" className="btn max-sm:!px-3" disabled={off} aria-label={reset} onClick={onReset}><span className={short ? "max-sm:hidden" : ""}>{reset}</span>{short && <span className="sm:hidden">{short}</span>}</button>
      {children}
      <p className="ml-2 text-sm max-sm:ml-0 max-sm:basis-full text-soft">{hint ?? <><span className="pointer-coarse:hidden">Fare tekerleğiyle yakınlaştır, basılı tutup sürükleyerek gez.</span><span className="hidden pointer-coarse:inline">İki parmakla yakınlaştır, sürükleyerek gez, fiyatı görmek için basılı tut.</span></>}</p>
    </div>
  );
}
