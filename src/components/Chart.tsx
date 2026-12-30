"use client";
import { useEffect, useRef, useState } from "react";
import { CandlestickSeries, ColorType, createChart, createSeriesMarkers, CrosshairMode, IChartApi, ISeriesApi, ISeriesMarkersPluginApi, SeriesMarker, Time, UTCTimestamp } from "lightweight-charts";
import type { FullAnalysis } from "@/engine/analyze";
import type { Bar } from "@/engine/types";
import { fmt, toLocal, tzOffset } from "@/engine/time";
import { LEVEL_LABEL, LEVEL_PLAIN, lastIdx as lastKnown } from "@/engine/model";
import { closeTs, lowerBound } from "@/engine/bars";
import { price } from "@/lib/format";
import { useApp } from "./providers";
import { ZoomBar, zoomBy } from "./ZoomBar";
import { COLORS, Overlay } from "./overlay";
import type { Layer } from "@/lib/settings";

interface Props {
  a: FullAnalysis; htf?: FullAnalysis[];
  /** Bu andan sonra bilinenler gizlenir (replay). Verilmezse tüm veri. */
  at?: number; focus?: number | null; layers?: Layer[]; onPick?: ((price: number) => void) | null; className?: string; label: string;
}

/** Lightweight Charts UTC gösterir; yerel saat için zaman eksenine yerel "duvar saati" verilir, asıl damgalar UTC kalır. */
export function Chart({ a, htf = [], at = Infinity, focus, layers, onPick, className = "h-[560px]", label }: Props) {
  const { s, tz, tz2, tz2Name, dark } = useApp();
  const box = useRef<HTMLDivElement>(null), api = useRef<{ chart: IChartApi; series: ISeriesApi<"Candlestick">; ov: Overlay; mk: ISeriesMarkersPluginApi<Time> } | null>(null);
  const prev = useRef<{ bars: Bar[]; n: number; key: string }>({ bars: [], n: 0, key: "" });
  const [hover, setHover] = useState<Bar | null>(null);
  const c = dark ? COLORS.dark : COLORS.light;
  const live = useRef({ a, tz, tz2, tz2Name, onPick }); live.current = { a, tz, tz2, tz2Name, onPick };
  const last = lastKnown(a, at);
  const simple = s.view === "simple" && !layers, active = layers ?? s.layers;

  useEffect(() => {
    const barAt = (logical?: number) => (logical === undefined ? null : live.current.a.bars[Math.round(logical)] ?? null);
    const chart = createChart(box.current!, {
      autoSize: true, crosshair: { mode: CrosshairMode.Normal }, timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 14, minBarSpacing: 0.3 },
      layout: { attributionLogo: true, fontFamily: '"Sofia Sans Variable", sans-serif', fontSize: 13 },
      localization: { locale: "tr-TR", priceFormatter: price, timeFormatter: (t: Time) => {
        const l = live.current, w = Number(t) * 1000, ts = w - tzOffset(w - tzOffset(w, l.tz), l.tz);
        return `${fmt(ts, l.tz, "dmhm")}  (${l.tz2Name} ${fmt(ts, l.tz2)})`;
      } },
    });
    const series = chart.addSeries(CandlestickSeries, { priceLineVisible: true, lastValueVisible: true, borderVisible: true });
    const ov = new Overlay(); series.attachPrimitive(ov);
    api.current = { chart, series, ov, mk: createSeriesMarkers(series, []) };
    chart.subscribeCrosshairMove((p) => setHover(p.point ? barAt(p.logical) : null));
    chart.subscribeClick((p) => { const f = live.current.onPick; if (f && p.point) { const v = series.coordinateToPrice(p.point.y); if (v !== null) f(Math.round(v * 4) / 4); } });
    prev.current = { bars: [], n: 0, key: "" };
    return () => { chart.remove(); api.current = null; };
  }, []);

  useEffect(() => {
    const x = api.current; if (!x) return;
    const classic = s.candles === "classic", up = classic ? c.bull : c.up, down = classic ? c.bear : c.down, edge = classic ? up : dark ? c.up : c.down;
    x.chart.applyOptions({ layout: { background: { type: ColorType.Solid, color: c.bg }, textColor: c.soft }, grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } }, rightPriceScale: { borderColor: c.line }, timeScale: { borderColor: c.line }, crosshair: { vertLine: { color: c.soft, labelBackgroundColor: dark ? "#3a434f" : "#4a5563" }, horzLine: { color: c.soft, labelBackgroundColor: dark ? "#3a434f" : "#4a5563" } } });
    x.series.applyOptions({ upColor: up, downColor: down, borderUpColor: edge, borderDownColor: down, wickUpColor: edge, wickDownColor: down, priceLineColor: c.soft });
  }, [c, dark, s.candles]);

  const home = (n: number) => {
    // Sade görünümde sağda seviye adları için yer kalır
    const W = Math.max(200, box.current!.clientWidth - 70), free = simple ? Math.min(150, W * 0.28) : 60, k = Math.round(Math.min(simple ? 140 : 190, (W - free) / (W < 480 ? 3 : 5)));
    api.current?.chart.timeScale().setVisibleLogicalRange({ from: n - k, to: n + (free * k) / (W - free) });
  };
  const dispOn = !simple && active.includes("displacement");
  useEffect(() => {
    const x = api.current; if (!x) return;
    const row = (i: number) => {
      const b = a.bars[i], d = dispOn ? a.displacement[i] : 0, col = s.candles === "classic" ? c.ink : d > 0 ? c.bull : c.bear;
      return { time: Math.floor(toLocal(b.t, tz) / 1000) as UTCTimestamp, open: b.o, high: b.h, low: b.l, close: b.c, ...(d ? (s.candles === "classic" ? { borderColor: col, wickColor: col } : { color: col, borderColor: col, wickColor: col }) : {}) };
    };
    const key = `${tz}|${dispOn}|${dark}|${s.candles}|${a.tf}|${simple}`, p = prev.current, n = last + 1;
    const same = p.key === key && (p.bars === a.bars || (p.n > 0 && p.bars[0]?.t === a.bars[0]?.t && p.bars[p.n - 1]?.t === a.bars[p.n - 1]?.t));
    if (same && n >= p.n && n - p.n < 60) for (let i = Math.max(0, p.n - 1); i < n; i++) x.series.update(row(i));
    else {
      const keep = same || (p.bars.length > 0 && p.key.split("|")[4] === a.tf && p.key.endsWith(`|${simple}`) && p.bars[0]?.t === a.bars[0]?.t) ? x.chart.timeScale().getVisibleLogicalRange() : null;
      x.series.setData(Array.from({ length: n }, (_, i) => row(i)));
      if (keep && !focus) x.chart.timeScale().setVisibleLogicalRange(keep);
      else if (!focus) home(n);
    }
    prev.current = { bars: a.bars, n, key };
  }, [a, last, tz, dispOn, dark, s.candles, c, focus, simple]);

  useEffect(() => {
    const x = api.current; if (!x || last < 0) return;
    const L = new Set(active), now = Math.min(at, closeTs(a.bars[last], a.tf));
    x.ov.set({ a, htf, at: now, lastIdx: last, layers: L, simple, freshOnly: s.freshOnly, params: s.params, c, price });
    const m: (SeriesMarker<Time> & { k: number })[] = [], T = (t: number) => Math.floor(toLocal(t, tz) / 1000) as UTCTimestamp;
    if (simple) {
      // Yalnızca bu işlem gününde alınan ana seviyeler
      const d0 = a.days.findLast((d) => d.start <= last)?.start ?? 0, by = new Map<string, { t: number; bear: boolean; names: string[] }>();
      for (const e of a.events) if (e.type === "sweep" && e.ts <= now && e.i >= d0 && !/^(OLD|EQ)/.test(e.refLabel!)) {
        const k = `${e.t}${e.dir}`, v = by.get(k) ?? { t: e.t, bear: e.dir === "bear", names: [] };
        v.names.push(LEVEL_PLAIN[e.refLabel as keyof typeof LEVEL_PLAIN]); by.set(k, v);
      }
      for (const v of by.values()) m.push({ k: v.t, time: T(v.t), position: v.bear ? "aboveBar" : "belowBar", shape: v.bear ? "arrowDown" : "arrowUp", color: c.soft, size: 1, text: `${v.names[0]}${v.names.length > 1 ? ` +${v.names.length - 1}` : ""} alındı` });
    } else if (L.has("sweeps")) {
      const by = new Map<string, { t: number; bear: boolean; names: string[] }>();
      for (const e of a.events) if (e.type === "sweep" && e.ts <= now) {
        const k = `${e.t}${e.dir}`, v = by.get(k) ?? { t: e.t, bear: e.dir === "bear", names: [] };
        if (!/^(OLD|EQ)/.test(e.refLabel!)) v.names.push(LEVEL_LABEL[e.refLabel as keyof typeof LEVEL_LABEL]);
        by.set(k, v);
      }
      for (const v of by.values()) m.push({ k: v.t, time: T(v.t), position: v.bear ? "aboveBar" : "belowBar", shape: v.bear ? "arrowDown" : "arrowUp", color: v.bear ? c.bear : c.bull, size: v.names.length ? 1.2 : 0.6, text: v.names.length > 2 ? `${v.names[0]} +${v.names.length - 1}` : v.names.join(", ") });
    }
    if (!simple && L.has("cisd")) for (const e of a.events) if (e.type === "cisd" && e.ts <= now) m.push({ k: e.t, time: T(e.t), position: e.dir === "bull" ? "belowBar" : "aboveBar", shape: "circle", color: e.dir === "bull" ? c.bull : c.bear, size: 0.7, text: "CISD" });
    if (!simple && L.has("swings")) for (const w of a.swings) if (w.ts <= now) m.push({ k: w.t, time: T(w.t), position: w.kind === "high" ? "aboveBar" : "belowBar", shape: "square", color: c.soft, size: 0, text: w.label + (w.intermediateTs && w.intermediateTs <= now ? " (orta)" : "") });
    x.mk.setMarkers(m.sort((p, q) => p.k - q.k));
  }, [a, htf, at, last, active, simple, s.freshOnly, s.params, c, tz]);

  useEffect(() => {
    const x = api.current; if (!x || !focus) return;
    const i = lowerBound(a.bars, focus);
    x.chart.timeScale().setVisibleLogicalRange({ from: i - 70, to: i + 70 });
  }, [focus, a]);

  const b = hover;
  return (<>
    <div className={`relative ${className} ${onPick ? "cursor-crosshair" : ""}`} role="img" aria-label={label}>
      <div ref={box} className="absolute inset-0" />
      {b && <p className="pointer-events-none absolute left-3 top-2 z-10 rounded-md bg-panel/90 px-2 py-0.5 text-sm text-soft"><span className="text-ink">{fmt(b.t, tz, "dmhm")}</span><span className="max-sm:hidden"> Açılış {price(b.o)}, yüksek {price(b.h)}, düşük {price(b.l)},</span> kapanış <span className="text-ink">{price(b.c)}</span></p>}
    </div>
    <ZoomBar reset="Son mumlara dön" onZoom={(f) => zoomBy(api.current?.chart, last + 1, f)} onReset={() => home(last + 1)} />
  </>);
}
