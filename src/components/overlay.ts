import type { IChartApi, ISeriesApi, ISeriesPrimitive, IPrimitivePaneView, SeriesAttachedParameter, Time, Logical } from "lightweight-charts";
import type { Level, Zone, ZoneType } from "@/engine/types";
import type { FullAnalysis } from "@/engine/analyze";
import type { Params } from "@/engine/params";
import { SESSION_KEYS, SESSION_LABEL } from "@/engine/params";
import type { Layer } from "@/lib/settings";
import { closeTs, findGaps, Gap, lowerBound } from "@/engine/bars";
import { isRollDay, sessionTime, sessionWindow } from "@/engine/time";
import { dealingRange, oteOf, zoneState } from "@/engine/zones";
import { LEVEL_LABEL, LEVEL_PLAIN, levelLive, ZONE_LABEL } from "@/engine/model";

export const COLORS = {
  dark: { bg: "#1c2026", ink: "#e8ebef", soft: "#9ea9b7", line: "#303742", grid: "#242a32", up: "#dfe4ea", down: "#76828f", bell: "#e9ab4e", bull: "#45b98f", bear: "#f0707c", fvg: "#8299e4", ob: "#b48be0", breaker: "#dc935a", other: "#9ea9b7" },
  light: { bg: "#ffffff", ink: "#1b222c", soft: "#5b6675", line: "#e2e6eb", grid: "#f3f5f7", up: "#ffffff", down: "#4a5563", bell: "#c47a12", bull: "#15835c", bear: "#c53a48", fvg: "#5673c4", ob: "#8a5bb5", breaker: "#b8672a", other: "#74808f" },
};
export type Palette = (typeof COLORS)["dark"];
export const zoneColor = (t: ZoneType, c: Palette) => (t === "fvg" || t === "ifvg" || t === "bpr" ? c.fvg : t === "ob" || t === "propulsion" ? c.ob : t === "breaker" || t === "mitigation" ? c.breaker : c.other);
const zoneLayer = (t: ZoneType): Layer => (t === "fvg" || t === "ifvg" || t === "bpr" ? "fvg" : t === "ob" ? "ob" : t === "breaker" || t === "mitigation" ? "breaker" : "other");

/**
 * Sade görünüm: fiyatın her iki yanında en yakın 3 alınmamış seviye ve 2 aktif bölge. Çok küçük ya da
 * seçilmiş bir bölgeyle üst üste binen bölgeler atlanır.
 */
function nearest({ a, at, lastIdx }: OverlayState): { zones: Zone[]; levels: Level[] } {
  const px = a.bars[lastIdx].c, min = 0.25 * (a.atr[lastIdx] || 0), zones: Zone[] = [], levels: Level[] = [];
  for (const up of [true, false]) {
    const zs = a.zones.filter((z) => (z.type === "fvg" || z.type === "ob") && z.ts <= at && z.top - z.bottom >= min && (up ? z.dir === "bear" && z.top > px : z.dir === "bull" && z.bottom < px) && !/invalidated|filled/.test(zoneState(z, at)))
      .sort((p, q) => (up ? p.bottom - q.bottom : q.top - p.top));
    let n = 0;
    for (const z of zs) { if (n === 2) break; if (zones.some((x) => x.bottom <= z.top && z.bottom <= x.top)) continue; zones.push(z); n++; }
    const seen = new Set<number>();
    for (const l of a.levels.filter((l) => l.side === (up ? "high" : "low") && !/^(OLD|EQ)/.test(l.type) && levelLive(l, at) && (up ? l.price > px : l.price < px)).sort((p, q) => Math.abs(p.price - px) - Math.abs(q.price - px))) {
      seen.add(l.price); if (seen.size > 3) break; levels.push(l);
    }
  }
  return { zones, levels };
}

export interface OverlayState { a: FullAnalysis; htf: FullAnalysis[]; at: number; lastIdx: number; layers: Set<Layer>; simple: boolean; freshOnly: boolean; params: Params; c: Palette; price: (n: number) => string }

/** Bölgeler, seans arka planları, seviyeler ve yapı çizgileri: tek bir series primitive. */
export class Overlay implements ISeriesPrimitive<Time> {
  private chart!: IChartApi; private series!: ISeriesApi<"Candlestick">; private req!: () => void;
  private st: OverlayState | null = null; private gaps: Gap[] = []; private gapsOf: unknown = null; private boxes: number[][] = [];
  private near: { zones: Zone[]; levels: Level[] } = { zones: [], levels: [] };
  attached(p: SeriesAttachedParameter<Time>) { this.chart = p.chart as IChartApi; this.series = p.series as ISeriesApi<"Candlestick">; this.req = p.requestUpdate; }
  set(st: OverlayState) {
    this.st = st;
    if (this.gapsOf !== st.a.bars) { this.gapsOf = st.a.bars; this.gaps = findGaps(st.a.bars, st.a.tf); }
    if (st.simple) this.near = nearest(st);
    this.req?.();
  }
  private view = (z: "bottom" | "top", fn: (c: CanvasRenderingContext2D, w: number, h: number) => void): IPrimitivePaneView => ({
    zOrder: () => z, renderer: () => ({ draw: (t) => t.useMediaCoordinateSpace(({ context, mediaSize }) => { context.save(); fn(context, mediaSize.width, mediaSize.height); context.restore(); }) }),
  });
  private views: IPrimitivePaneView[] = [this.view("bottom", (c, w, h) => this.back(c, w, h)), this.view("top", (c, w, h) => this.front(c, w, h))];
  paneViews() { return this.views; }

  private x(i: number) { return this.chart.timeScale().logicalToCoordinate(i as Logical) ?? -1e4; }
  private y(p: number) { return this.series.priceToCoordinate(p); }
  private idx(t: number) { return lowerBound(this.st!.a.bars, t); }
  private range(): [number, number] { const r = this.chart.timeScale().getVisibleLogicalRange(); return r ? [Math.floor(r.from) - 1, Math.ceil(r.to) + 1] : [0, 0]; }

  private back(g: CanvasRenderingContext2D, w: number, h: number) {
    const s = this.st; if (!s) return;
    if (s.simple) return this.simpleBack(g, w, h);
    this.boxes = [];
    const { a, at, layers: L, c, params: p, lastIdx } = s, [v0, v1] = this.range(), half = (this.x(1) - this.x(0)) / 2;
    g.font = '12px "Sofia Sans Variable", sans-serif'; g.textBaseline = "top";
    const days = a.days.filter((d) => d.end > v0 && d.start < v1 && d.start <= lastIdx);
    const intraday = a.tf === "1m" || a.tf === "5m" || a.tf === "15m";
    if (L.has("sessions") && intraday) for (const d of days) {
      for (const k of SESSION_KEYS) {
        if (!p.sessions[k].on) continue;
        const [t0, t1] = sessionWindow(d.day, p.sessions[k]), i0 = this.idx(t0), i1 = Math.min(this.idx(t1), lastIdx + 1);
        if (i1 <= i0 || i1 < v0 || i0 > v1) continue;
        const x0 = this.x(i0) - half, x1 = this.x(i1) - half, sb = k.startsWith("sb");
        g.fillStyle = sb ? c.bell : c.soft; g.globalAlpha = sb ? 0.09 : k === "lunch" ? 0.03 : 0.085; g.fillRect(x0, 0, x1 - x0, h);
        const name = SESSION_LABEL[k];
        g.globalAlpha = 0.9; g.fillStyle = c.soft;
        if (x1 - Math.max(0, x0) > g.measureText(name).width + 10) g.fillText(name, Math.max(0, x0) + 5, sb ? 40 : 24);
      }
      const b = this.idx(sessionTime(d.day, "09:30"));
      if (b < d.end && b <= lastIdx && b >= d.start) {
        const x = this.x(b) - half;
        g.globalAlpha = 0.9; g.strokeStyle = c.bell; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        g.fillStyle = c.bell; g.fillText("9:30", x + 4, h - 18);
      }
    }
    if (L.has("range") || L.has("ote")) {
      const r = dealingRange(a.bars, a.rangeSwings, a.days, lastIdx, p);
      if (r) {
        const x0 = this.x(p.rangeMode === "manual" ? Math.max(0, lastIdx - 120) : this.idx(r.fromT)), x1 = this.x(lastIdx) + 40, o = oteOf(r);
        const yT = this.y(r.high), yB = this.y(r.low), yE = this.y(o.eq);
        if (yT !== null && yB !== null && yE !== null) {
          if (L.has("range")) {
            g.globalAlpha = 0.1; g.fillStyle = c.bear; g.fillRect(x0, yT, x1 - x0, yE - yT); g.fillStyle = c.bull; g.fillRect(x0, yE, x1 - x0, yB - yE);
            this.line(g, x0, yT, x1, yT, c.ink, 1); this.line(g, x0, yB, x1, yB, c.ink, 1); this.line(g, x0, yE, x1, yE, c.ink, 1, [5, 4]);
            g.globalAlpha = 1; g.fillStyle = c.ink; g.fillText("Premium", x0 + 4, yT + 3); g.fillText("EQ %50", x0 + 4, yE + 3); g.fillText("Discount", x0 + 4, yB - 16);
          }
          if (L.has("ote")) {
            const ya = this.y(o.a), yb = this.y(o.b), ys = this.y(o.sweet);
            if (ya !== null && yb !== null && ys !== null) {
              g.globalAlpha = 0.16; g.fillStyle = c.bell; g.fillRect(x0, Math.min(ya, yb), x1 - x0, Math.abs(yb - ya));
              this.line(g, x0, ys, x1, ys, c.bell, 1, [4, 3]); g.globalAlpha = 1; g.fillStyle = c.bell; g.fillText("OTE 0,62 – 0,79", x1 - 90, Math.min(ya, yb) + 2);
            }
            for (const [t, v] of [["−0,27", o.ext27], ["−0,62", o.ext62]] as const) { const y = this.y(v); if (y !== null) { this.line(g, x0, y, x1, y, c.bell, 1, [2, 4]); g.globalAlpha = 1; g.fillStyle = c.bell; g.fillText(t, x1 - 32, y + 2); } }
          }
        }
      }
    }
    // Yeni bölgeler etiket yerini önce alır; üst üste binen etiket yazılmaz, bölge yine çizilir.
    for (let i = a.zones.length - 1; i >= 0; i--) if (L.has(zoneLayer(a.zones[i].type))) this.zone(g, a.zones[i], false, v0, v1, w);
    if (L.has("htf")) for (const f of s.htf) for (const z of f.zones) if (z.type === "fvg" || z.type === "ob" || z.type === "breaker") this.zone(g, z, true, v0, v1, w);
    if (L.has("gaps")) {
      g.textBaseline = "top";
      for (const q of this.gaps) {
        const i = this.idx(q.to); if (i < v0 || i > v1 || i > lastIdx) continue;
        const x = this.x(i) - half; this.line(g, x, 0, x, h, c.soft, 1, [2, 5]);
        g.globalAlpha = 0.9; g.fillStyle = c.soft; if (half > 1.5) g.fillText(`eksik ${q.minutes} dk`, x + 3, h - 34);
      }
      for (const d of days) if (isRollDay(d.day) && d.start >= v0) { const x = this.x(d.start) - half; this.line(g, x, 0, x, h, c.breaker, 1, [6, 4]); g.fillStyle = c.breaker; g.globalAlpha = 1; g.fillText("Kontrat roll günü", x + 4, 40); }
    }
    void at;
  }

  private simpleBack(g: CanvasRenderingContext2D, w: number, h: number) {
    const { a, c, lastIdx } = this.st!, [v0, v1] = this.range(), half = (this.x(1) - this.x(0)) / 2;
    g.font = '13px "Sofia Sans Variable", sans-serif'; g.textBaseline = "top";
    for (const z of this.near.zones) {
      const x0 = Math.max(-5, this.x(this.idx(z.t))), yt = this.y(z.top), yb = this.y(z.bottom); if (yt === null || yb === null || x0 > w) continue;
      g.globalAlpha = 0.16; g.fillStyle = zoneColor(z.type, c); g.fillRect(x0, yt, w - x0, Math.max(2, yb - yt));
    }
    if (a.tf === "1m" || a.tf === "5m" || a.tf === "15m") for (const d of a.days) {
      const i = this.idx(sessionTime(d.day, "09:30")); if (i < v0 || i > v1 || i > lastIdx || i < d.start || i >= d.end) continue;
      const x = this.x(i) - half; this.line(g, x, 0, x, h, c.bell, 1, [4, 4]); g.globalAlpha = 1; g.fillStyle = c.bell; g.fillText("9:30 açılışı", x + 6, 8);
    }
    for (const q of this.gaps) {
      const i = this.idx(q.to); if (q.minutes <= 30 || i < v0 || i > v1 || i > lastIdx) continue;
      const x = this.x(i) - half, t = `${q.minutes < 120 ? `${q.minutes} dakika` : `${Math.round(q.minutes / 60)} saat`} veri yok`;
      this.line(g, x, 0, x, h, c.soft, 1, [2, 4]); g.globalAlpha = 1; g.fillStyle = c.soft; g.fillText(t, x - g.measureText(t).width - 6, h - 22);
    }
  }
  private simpleFront(g: CanvasRenderingContext2D, w: number, h: number) {
    const { a, at, c, lastIdx } = this.st!, [v0, v1] = this.range(), tag: { y: number; t: string; col: string }[] = [];
    g.font = '13px "Sofia Sans Variable", sans-serif'; g.textBaseline = "middle";
    for (const l of this.near.levels) {
      const y = this.y(l.price); if (y === null || y < 0 || y > h) continue;
      this.line(g, Math.max(0, this.x(this.idx(l.originT))), y, w, y, c.soft, 1); tag.push({ y, t: LEVEL_PLAIN[l.type], col: c.ink });
    }
    for (const z of this.near.zones) { const y = this.y(z.mid); if (y !== null && y > 0 && y < h) tag.push({ y, t: ZONE_LABEL[z.type], col: zoneColor(z.type, c) }); }
    // Yazılar sağda tek sütunda durur; aynı yükseklikte olanlar tek satırda birleşir
    tag.sort((p, q) => p.y - q.y);
    const rows: { y: number; t: string[]; col: string }[] = [];
    for (const l of tag) { const p = rows.at(-1); if (p && l.y - p.y < 17) { if (!p.t.includes(l.t)) p.t.push(l.t); p.col = c.ink; } else rows.push({ y: l.y, t: [l.t], col: l.col }); }
    for (const r of rows) {
      const t = r.t.length > 2 ? `${r.t[0]} +${r.t.length - 1}` : r.t.join(", "), tw = g.measureText(t).width;
      g.globalAlpha = 0.9; g.fillStyle = c.bg; g.fillRect(w - tw - 14, r.y - 9, tw + 10, 18); g.globalAlpha = 1; g.fillStyle = r.col; g.fillText(t, w - tw - 9, r.y + 0.5);
    }
    const day = a.days.findLast((d) => d.start <= lastIdx); if (!day) return;
    for (const e of a.events) {
      if (e.type !== "mss" || e.ts > at || e.i < day.start) continue;
      const i0 = this.idx(e.refT!), i1 = this.idx(e.t), y = this.y(e.refPrice!); if (y === null || i1 < v0 || i0 > v1) continue;
      const x0 = this.x(i0), x1 = this.x(i1), up = e.dir === "bull", col = up ? c.bull : c.bear;
      this.line(g, x0, y, x1, y, col, 2); g.globalAlpha = 1; g.fillStyle = col; g.fillText("MSS", (x0 + x1) / 2 - g.measureText("MSS").width / 2, y + (up ? -10 : 11));
    }
  }

  private zone(g: CanvasRenderingContext2D, z: Zone, htf: boolean, v0: number, v1: number, w: number) {
    const s = this.st!, { at, lastIdx, c } = s;
    if (z.ts > at) return;
    const st = zoneState(z, at), dead = st === "invalidated" || st === "filled";
    if (s.freshOnly && st !== "fresh") return;
    if (htf && dead) return;
    const endTs = st === "invalidated" ? z.invalidatedTs! : st === "filled" ? z.filledTs! : 0;
    // Bölge, teyit edildiği mumdan önce çizilmez; HTF bölgeleri kapanış anından başlar.
    const i0 = this.idx(htf ? z.ts : z.t), i1 = dead ? this.idx(endTs) : lastIdx + 4;
    if (i1 < v0 || i0 > v1) return;
    const x0 = Math.max(-5, this.x(i0)), x1 = Math.min(w + 5, this.x(i1)), yt = this.y(z.top), yb = this.y(z.bottom);
    if (yt === null || yb === null || x1 - x0 < 1) return;
    const col = zoneColor(z.type, c), hgt = Math.max(1.5, yb - yt);
    g.fillStyle = col; g.globalAlpha = dead ? 0.07 : htf ? 0.08 : st === "fresh" ? 0.3 : st === "tapped" ? 0.2 : 0.12;
    g.fillRect(x0, yt, x1 - x0, hgt);
    if (dead) return;
    g.globalAlpha = htf ? 0.95 : 0.55; g.strokeStyle = col; g.lineWidth = htf ? 2 : 1; g.setLineDash([]); g.strokeRect(x0, yt, x1 - x0, hgt);
    if (hgt > 5) { const m = this.y(z.mid); if (m !== null) this.line(g, x0, m, x1, m, col, 1, [4, 4]); }
    if (hgt > 11 || htf) {
      const t = `${z.tf} ${ZONE_LABEL[z.type]}${z.dir === "bull" ? " +" : " −"}`, tw = g.measureText(t).width;
      const tx = htf ? Math.max(0, x0) + 5 : Math.min(x1, w) - tw - 5, ty = yt + hgt / 2;
      if (x1 - Math.max(0, x0) > tw + 8 && !this.boxes.some((b) => tx < b[0] + b[2] + 4 && tx + tw + 4 > b[0] && Math.abs(ty - b[1]) < 13)) { this.boxes.push([tx, ty, tw]); g.globalAlpha = 1; g.fillStyle = c.ink; g.textBaseline = "middle"; g.fillText(t, tx, ty); g.textBaseline = "top"; }
    }
  }

  private line(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, col: string, w = 1, dash: number[] = []) {
    g.globalAlpha = 0.9; g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
  }

  private front(g: CanvasRenderingContext2D, w: number, h: number) {
    const s = this.st; if (!s) return;
    if (s.simple) return this.simpleFront(g, w, h);
    const { a, at, layers: L, c, lastIdx } = s, [v0, v1] = this.range();
    g.font = '12px "Sofia Sans Variable", sans-serif'; g.textBaseline = "middle";
    if (L.has("levels")) {
      const labels: { y: number; t: string; x: number }[] = [];
      for (const l of a.levels) {
        if (l.from > at) continue;
        const old = l.type === "OLD_H" || l.type === "OLD_L", eq = l.type === "EQH" || l.type === "EQL";
        const stop = Math.min(l.sweptTs && l.sweptTs <= at ? l.sweptTs : Infinity, l.brokenTs && l.brokenTs <= at ? l.brokenTs : Infinity);
        if ((old || eq) && (stop < Infinity || l.to < at)) continue;
        const i0 = this.idx(eq || old ? l.originT : l.from), end = Math.min(stop, l.to), i1 = end >= at ? lastIdx + 4 : this.idx(end);
        if (i1 < v0 || i0 > v1) continue;
        const y = this.y(l.price); if (y === null || y < 0 || y > h) continue;
        const x0 = this.x(i0), x1 = Math.min(w, this.x(i1)), open = l.side === "open";
        this.line(g, x0, y, x1, y, open ? c.bell : c.ink, old ? 0.6 : 1.1, open ? [2, 3] : eq ? [6, 3] : []);
        if (stop < Infinity) { g.globalAlpha = 1; g.strokeStyle = c.ink; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x1 - 3, y - 3); g.lineTo(x1 + 3, y + 3); g.moveTo(x1 + 3, y - 3); g.lineTo(x1 - 3, y + 3); g.stroke(); }
        if (!old && stop === Infinity && end >= at) labels.push({ y, x: x1, t: LEVEL_LABEL[l.type] });
      }
      // Aynı yükseklikteki etiketler tek satırda birleşir
      labels.sort((p, q) => p.y - q.y);
      const out: { y: number; x: number; t: string[] }[] = [];
      for (const l of labels) { const p = out.at(-1); if (p && l.y - p.y < 13) { if (!p.t.includes(l.t)) p.t.push(l.t); } else out.push({ y: l.y, x: l.x, t: [l.t] }); }
      for (const l of out) {
        const t = l.t.length > 3 ? `${l.t.slice(0, 2).join(", ")} +${l.t.length - 2}` : l.t.join(", "), tw = g.measureText(t).width, x = Math.min(w - tw - 6, l.x + 4);
        g.globalAlpha = 0.86; g.fillStyle = c.bg; g.fillRect(x - 3, l.y - 7, tw + 6, 14); g.globalAlpha = 1; g.fillStyle = c.ink; g.fillText(t, x, l.y + 0.5);
      }
    }
    for (const e of a.events) {
      if (e.ts > at || e.refT === undefined) continue;
      const st = e.type === "bos" || e.type === "choch";
      if (!(st ? L.has("structure") : e.type === "mss" ? L.has("mss") : e.type === "smt" ? L.has("smt") : false)) continue;
      const i0 = this.idx(e.refT), i1 = this.idx(e.t);
      if (i1 < v0 || i0 > v1) continue;
      const y0 = this.y(e.refPrice!), y1 = this.y(e.type === "smt" ? e.price : e.refPrice!);
      if (y0 === null || y1 === null) continue;
      const x0 = this.x(i0), x1 = this.x(i1), col = e.dir === "bull" ? c.bull : c.bear, up = e.dir === "bull";
      this.line(g, x0, y0, x1, y1, col, e.type === "mss" ? 2.2 : 1.2, e.type === "smt" ? [5, 3] : []);
      const t = e.type === "mss" ? "MSS" : e.type === "smt" ? `SMT ${e.meta?.peer ?? ""}` : e.type === "bos" ? "BOS" : "CHoCH", tw = g.measureText(t).width;
      if (!st || x1 - x0 > tw) {
        const tx = (x0 + x1) / 2 - tw / 2, ty = (y0 + y1) / 2 + ((e.type === "smt" ? !up : up) ? -9 : 9);
        if (!st) { g.globalAlpha = 0.86; g.fillStyle = c.bg; g.fillRect(tx - 2, ty - 7, tw + 4, 14); }
        g.globalAlpha = 1; g.fillStyle = c.ink; g.fillText(t, tx, ty);
      }
    }
  }
}
export { closeTs };
