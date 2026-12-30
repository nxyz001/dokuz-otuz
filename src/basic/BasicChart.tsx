"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AreaSeries, CandlestickSeries, ColorType, createChart, CrosshairMode, IChartApi, IPriceLine, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, LastPriceAnimationMode, LineStyle, Logical, SeriesAttachedParameter, Time, UTCTimestamp } from "lightweight-charts";
import type { Bar, TF } from "@/engine/types";
import type { StoryItem } from "@/engine/story";
import { barAt, findGaps, lowerBound } from "@/engine/bars";
import { fmt, isCashDay, sessionTime, toLocal, tradingDay } from "@/engine/time";
import { useApp } from "@/components/providers";
import { ZoomBar, zoomBy } from "@/components/ZoomBar";
import { int, price } from "@/lib/format";
import type { AnyInst } from "@/lib/settings";
import { newMarkId, useMarks, type UserMark } from "@/lib/useMarks";
import { PinEditor, Pins, spot, type Pinned } from "./Pins";

const PAL = {
  light: { bg: "#ffffff", ink: "#1b222c", soft: "#5b6675", grid: "#eef1f4", accent: "#2a5cab", band: "rgba(42,92,171,.055)", top: "rgba(42,92,171,.24)", end: "rgba(42,92,171,0)", up: "#2f9e78", down: "#d9606b" },
  dark: { bg: "#1c2026", ink: "#e8ebef", soft: "#9ea9b7", grid: "#272d35", accent: "#8ab4f3", band: "rgba(138,180,243,.07)", top: "rgba(138,180,243,.26)", end: "rgba(138,180,243,0)", up: "#4fbf97", down: "#ee7f88" },
};
type Pal = (typeof PAL)["light"];
export interface Mark { price: number; name: string; up: boolean }
interface St { bars: Bar[]; tf: TF; c: Pal; line: boolean; marks: Mark[]; story: StoryItem[]; hot: number | null; tz: string; bands: [number, number][]; gaps: { i: number; text: string }[] }
const FONT = '"Sofia Sans Variable", sans-serif';

/** Borsa saatleri, iki yandaki en yakın seviye ve numaralı olaylar. */
class Layer implements ISeriesPrimitive<Time> {
  private chart!: IChartApi; private series!: ISeriesApi<"Area" | "Candlestick">; private req!: () => void; private st: St | null = null;
  onDraw?: (w: number, h: number) => void;
  attached(p: SeriesAttachedParameter<Time>) { this.chart = p.chart as IChartApi; this.series = p.series as ISeriesApi<"Area">; this.req = p.requestUpdate; }
  set(s: St) { this.st = s; this.req?.(); }
  private pane = (z: "bottom" | "top", fn: (g: CanvasRenderingContext2D, w: number, h: number) => void): IPrimitivePaneView => ({ zOrder: () => z, renderer: () => ({ draw: (t) => t.useMediaCoordinateSpace(({ context: g, mediaSize: m }) => { g.save(); if (this.st) fn(g, m.width, m.height); g.restore(); }) }) });
  private views = [this.pane("bottom", (g, w, h) => this.back(g, w, h)), this.pane("top", (g, w, h) => this.front(g, w, h))];
  paneViews() { return this.views; }
  private x(i: number) { return this.chart.timeScale().logicalToCoordinate(i as Logical) ?? -1e4; }
  private y(p: number) { return this.series.priceToCoordinate(p) ?? -1e4; }

  private back(g: CanvasRenderingContext2D, _w: number, h: number) {
    const s = this.st!, half = (this.x(1) - this.x(0)) / 2; g.font = `14px ${FONT}`; g.textBaseline = "top";
    for (const [i0, i1] of s.bands) {
      const x0 = this.x(i0) - half, x1 = this.x(i1) + half; g.fillStyle = s.c.band; g.fillRect(x0, 0, x1 - x0, h);
      if (s.bands.length === 1 && x1 - Math.max(0, x0) > 110) { g.fillStyle = s.c.soft; g.fillText("Borsa açık", Math.max(0, x0) + 10, 10); }
    }
    g.setLineDash([2, 4]); g.strokeStyle = s.c.soft; g.fillStyle = s.c.soft;
    for (const q of s.gaps) { const x = this.x(q.i) - half, t = g.measureText(q.text).width; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); if (x > t + 14) g.fillText(q.text, x - t - 10, 10); }
  }
  private front(g: CanvasRenderingContext2D, w: number, h: number) {
    this.onDraw?.(w, h);
    const s = this.st!, { c } = s; g.textBaseline = "middle";
    const pill = (x: number, y: number, t: string, bg: string, fg: string) => { const tw = g.measureText(t).width; g.fillStyle = bg; g.beginPath(); g.roundRect(x, y - 13, tw + 20, 26, 13); g.fill(); g.fillStyle = fg; g.fillText(t, x + 10, y + 1); };
    g.font = `600 14px ${FONT}`;
    for (const m of s.marks) {
      const y = this.y(m.price); if (y < 0 || y > h) continue;
      g.strokeStyle = c.ink; g.globalAlpha = 0.55; g.lineWidth = 1; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      pill(10, y > h - 58 ? y - 17 : y, m.name, c.ink, c.bg); // alttaki logonun üstüne gelmesin
    }
    const hot = s.story.find((x) => x.n === s.hot);
    if (hot && hot.level !== null) {
      const y = this.y(hot.level), x0 = Math.max(0, hot.levelFrom === null ? 0 : this.x(lowerBound(s.bars, hot.levelFrom)));
      g.strokeStyle = c.accent; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y); g.lineTo(this.x(hot.i), y); g.stroke();
    }
    g.textAlign = "center";
    const used: [number, number][] = [];
    for (const e of s.story) {
      const b = s.bars[e.i], at = this.x(e.i); if (!b || at < -4 || at > w + 4) continue; // ekranda olmayan olay kenara yığılmasın
      const above = e.dir === "bear", on = e.n === s.hot, r = on ? 14 : 11, x = Math.min(w - 14, Math.max(14, at)), base = this.y(s.line ? b.c : above ? b.h : b.l);
      let y = base + (above ? -22 : 22);
      while (used.some(([p, q]) => Math.hypot(p - x, q - y) < 25)) y += above ? -25 : 25;
      y = Math.min(h - 14, Math.max(14, y)); used.push([x, y]);
      g.strokeStyle = c.accent; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, base); g.stroke();
      g.fillStyle = on ? c.accent : c.bg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = on ? c.bg : c.accent; g.font = `700 13px ${FONT}`; g.fillText(String(e.n), x, y + 1);
    }
  }
}

export function BasicChart({ inst, bars, tf, marks = [], story = [], hot = null, label, last }: { inst: AnyInst; last: number; bars: Bar[]; tf: TF; marks?: Mark[]; story?: StoryItem[]; hot?: number | null; label: string }) {
  const { s, tz, tz2, tz2Name, dark } = useApp(), c = dark ? PAL.dark : PAL.light, line = s.basicChart === "line";
  const box = useRef<HTMLDivElement>(null), api = useRef<{ chart: IChartApi; series: ISeriesApi<"Area"> | ISeriesApi<"Candlestick">; layer: Layer; now: IPriceLine } | null>(null);
  const [zoomed, setZoomed] = useState(false), shown = useRef({ key: "", n: 0 });
  const [tip, setTip] = useState<{ x: number; b: Bar } | null>(null), place = useRef<(w: number, h: number) => void>(() => {});
  // Kullanıcının kendi işaretleri
  const own = useMarks(inst), [placing, setPlacing] = useState(false), [sel, setSel] = useState<{ id: string; fresh: boolean } | null>(null), [gone, setGone] = useState<UserMark | null>(null);
  const pins = useMemo<Pinned[]>(() => own.list.flatMap((m) => { const i = barAt(bars, tf, m.ts); return i < 0 ? [] : [{ m, i }]; }), [own.list, bars, tf]), chosen = pins.find((p) => p.m.id === sel?.id)?.m;
  const add = (x: number, y: number) => {
    const to = placing && own.ready && api.current && spot(api.current, bars, x, y); if (!to) return;
    const m = { id: newMarkId(), instrumentId: inst, ts: to.ts, price: to.price, note: "" }; own.put(m); setPlacing(false); setGone(null); setSel({ id: m.id, fresh: true });
  };
  const del = (m: UserMark) => { own.remove(m); setSel(null); setGone(m); };
  const live = useRef({ bars, marks, pins, add }); live.current = { bars, marks, pins, add };
  useEffect(() => { setPlacing(false); setSel(null); setGone(null); }, [inst]);
  useEffect(() => { if (!placing) return; const f = (e: KeyboardEvent) => { if (e.key === "Escape") setPlacing(false); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [placing]);
  const intraday = tf === "1m" || tf === "5m" || tf === "15m";
  const extra = useMemo(() => {
    const days = [...new Set(bars.map((b) => tradingDay(b.t)))], bands: [number, number][] = [];
    if (intraday) for (const d of days) { if (!isCashDay(d)) continue; const i0 = lowerBound(bars, sessionTime(d, "09:30")), i1 = lowerBound(bars, sessionTime(d, "16:00")) - 1; if (i1 > i0) bands.push([i0, i1]); }
    const gaps = days.length > 1 ? [] : findGaps(bars, tf).filter((q) => q.minutes > 60).map((q) => ({ i: lowerBound(bars, q.to), text: `${Math.round(q.minutes / 60)} saat veri yok` }));
    return { bands, gaps };
  }, [bars, tf, intraday]);

  useEffect(() => {
    const phone = box.current!.clientWidth < 520; // dar ekranda fiyat sütunu küçülür, grafiğe yer kalır
    const chart = createChart(box.current!, {
      autoSize: true, handleScroll: { vertTouchDrag: false, horzTouchDrag: true, mouseWheel: true, pressedMouseMove: true }, handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: false, axisDoubleClickReset: false },
      layout: { attributionLogo: true, fontFamily: FONT, fontSize: phone ? 12 : 14, background: { type: ColorType.Solid, color: c.bg }, textColor: c.soft },
      grid: { vertLines: { visible: false }, horzLines: { color: c.grid } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.14, bottom: 0.18 } }, timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, minBarSpacing: 0.1, fixLeftEdge: true, fixRightEdge: true },
      crosshair: { mode: CrosshairMode.Magnet, horzLine: { visible: false, labelVisible: false }, vertLine: { color: c.soft, width: 1, style: LineStyle.Solid, labelVisible: false } },
      localization: { locale: "tr-TR", priceFormatter: (p: number) => (phone ? int(p) : price(p)) },
    });
    // En yakın seviyeler makul uzaklıktaysa çizime dahil edilir; çok uzaktakiler fiyatı ezmesin diye dışarıda kalır.
    const scale = (orig: () => { priceRange: { minValue: number; maxValue: number } | null } | null) => {
      const r = orig(); if (!r?.priceRange) return r;
      let { minValue: lo, maxValue: hi } = r.priceRange; const pad = (hi - lo) * 0.35, a = lo - pad, b = hi + pad;
      for (const m of live.current.marks) if (m.price > a && m.price < b) { lo = Math.min(lo, m.price); hi = Math.max(hi, m.price); }
      // Kendi işaretin, ekrandaki bir mumun üstündeyse ve fiyatı ezmeyecekse hep görünür kalır
      const v = chart.timeScale().getVisibleLogicalRange(), wide = r.priceRange.maxValue - r.priceRange.minValue;
      for (const { m, i } of live.current.pins) if (v && i >= v.from - 0.5 && i <= v.to + 0.5 && m.price > r.priceRange.minValue - wide && m.price < r.priceRange.maxValue + wide) { lo = Math.min(lo, m.price); hi = Math.max(hi, m.price); }
      return { ...r, priceRange: { minValue: lo, maxValue: hi } };
    };
    const series = line
      ? chart.addSeries(AreaSeries, { lineColor: c.accent, lineWidth: 2, topColor: c.top, bottomColor: c.end, crosshairMarkerRadius: 5, crosshairMarkerBorderColor: c.bg, lastPriceAnimation: LastPriceAnimationMode.OnDataUpdate, priceLineVisible: false, lastValueVisible: false, autoscaleInfoProvider: scale })
      : chart.addSeries(CandlestickSeries, { upColor: c.up, downColor: c.down, wickUpColor: c.up, wickDownColor: c.down, borderVisible: false, priceLineVisible: false, lastValueVisible: false, autoscaleInfoProvider: scale });
    const layer = new Layer(); series.attachPrimitive(layer); layer.onDraw = (w, h) => place.current(w, h);
    // Kütüphanenin kendi etiketi yakınlaştırınca ekrandaki son mumu gösterir; bu çizgi hep gerçek son fiyatta durur
    const now = series.createPriceLine({ price: 0, lineVisible: false, axisLabelVisible: false, color: c.accent, axisLabelColor: c.accent, axisLabelTextColor: c.bg, title: "" });
    api.current = { chart, series, layer, now };
    chart.subscribeCrosshairMove((p) => { const b = p.point && p.logical !== undefined ? live.current.bars[Math.round(p.logical)] : null; setTip(b ? { x: p.point!.x, b } : null); });
    chart.subscribeClick((p) => { if (p.point) live.current.add(p.point.x, p.point.y); });
    const wide = { current: true }; shown.current = { key: "", n: 0 };
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { const n = live.current.bars.length; if (r) { wide.current = r.to - r.from >= n - 2; setZoomed(!wide.current); } });
    const fit = new ResizeObserver(() => { if (wide.current) chart.timeScale().fitContent(); }); fit.observe(box.current!);
    return () => { fit.disconnect(); chart.remove(); api.current = null; };
  }, [c, line]);

  useEffect(() => {
    const x = api.current; if (!x) return;
    const ts = x.chart.timeScale(), key = `${tf}|${bars[0]?.t}`, old = shown.current, r = ts.getVisibleLogicalRange();
    // Dakikalık yenileme yakınlaştırmayı bozmaz; sağ kenardaysa yeni mumla birlikte kayar
    const keep = old.key === key && r && r.to - r.from < old.n - 2 ? r : null, move = keep && keep.to >= old.n - 1.5 ? bars.length - old.n : 0;
    const T = (t: number) => Math.floor(toLocal(t, tz) / 1000) as UTCTimestamp;
    if (line) (x.series as ISeriesApi<"Area">).setData(bars.map((b) => ({ time: T(b.t), value: b.c })));
    else (x.series as ISeriesApi<"Candlestick">).setData(bars.map((b) => ({ time: T(b.t), open: b.o, high: b.h, low: b.l, close: b.c })));
    x.now.applyOptions({ price: last, axisLabelVisible: true }); // başlıktaki fiyatla aynı; 15 dk ve 1 sa mumların sonu birkaç puan farklı olabiliyor
    if (keep) ts.setVisibleLogicalRange({ from: keep.from + move, to: keep.to + move }); else ts.fitContent();
    shown.current = { key, n: bars.length };
  }, [bars, tf, line, tz, c, last]);
  // Listeden seçilen olay ekranın dışındaysa oraya gidilir
  useEffect(() => {
    const t = api.current?.chart.timeScale(), r = t?.getVisibleLogicalRange(), e = story.find((x) => x.n === hot); if (!t || !r || !e || (e.i >= r.from && e.i <= r.to)) return;
    const len = r.to - r.from, from = Math.min(bars.length - 0.5 - len, Math.max(-0.5, e.i - len / 2)); t.setVisibleLogicalRange({ from, to: from + len });
  }, [hot, story, bars]);
  useEffect(() => { api.current?.layer.set({ bars, tf, c, line, marks, story, hot, tz, ...extra }); }, [bars, tf, c, line, marks, story, hot, tz, extra, pins]);

  const W = box.current?.clientWidth ?? 0;
  return (<>
    <div className="relative h-[440px] max-md:h-[340px] [@media(max-height:500px)]:h-[270px]">
      <div ref={box} role="img" aria-label={label} className={`absolute inset-0 ${placing ? "[&_*]:!cursor-crosshair" : ""}`} />
      <Pins api={api} bars={bars} pins={pins} sel={chosen?.id ?? null} tz={tz} place={place} onSelect={(id) => { setGone(null); setSel(sel?.id === id ? null : { id, fresh: false }); }} onMove={(m, to) => own.put({ ...m, ...to })} onDelete={del} />
      {tip && <p className="pointer-events-none absolute top-2 z-10 whitespace-nowrap rounded-lg bg-ink px-3 py-1.5 text-sm text-panel" style={{ left: Math.max(4, Math.min(W - 270, tip.x + 12)) }}><strong className="font-semibold">{price(tip.b.c)}</strong> <span className="opacity-75">{fmt(tip.b.t, tz, "dmhm")}, {tz2Name} {fmt(tip.b.t, tz2)}</span></p>}
    </div>
    {chosen && <PinEditor key={chosen.id} m={chosen} tz={tz} fresh={!!sel?.fresh} onSave={(note) => own.put({ ...chosen, note })} onDelete={() => del(chosen)} onClose={() => setSel(null)} />}
    {gone && <p role="status" className="border-t border-line px-5 py-3 text-soft max-sm:px-4">İşaret silindi. <button type="button" className="link ml-1" onClick={() => { own.put(gone); setGone(null); }}>Geri al</button></p>}
    {own.error && <p role="alert" className="border-t border-line px-5 py-3 text-bell max-sm:px-4">{own.error}</p>}
    <ZoomBar off={!zoomed} reset="Tümünü göster" short="Tümü" onZoom={(f) => zoomBy(api.current?.chart, bars.length, f, true)} onReset={() => api.current?.chart.timeScale().fitContent()}
      hint={placing ? <span className="font-semibold text-bell">Grafikte istediğin yere <span className="pointer-coarse:hidden">tıkla</span><span className="hidden pointer-coarse:inline">dokun</span>.</span> : pins.length ? <><span className="pointer-coarse:hidden">İşaretini sürükleyerek taşı, not için üstüne tıkla.</span><span className="hidden pointer-coarse:inline">İşaretini sürükleyerek taşı, not için üstüne dokun. Fiyatı görmek için basılı tut.</span></> : undefined}>
      <button type="button" className={`btn ${placing ? "" : "!border-bell text-bell"}`} disabled={!own.ready} onClick={() => { setPlacing(!placing); setSel(null); setGone(null); }}>{placing ? "Vazgeç" : "İşaret koy"}</button>
    </ZoomBar>
  </>);
}
