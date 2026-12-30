"use client";
import { useEffect, useRef, useState } from "react";
import type { IChartApi, ISeriesApi, Logical } from "lightweight-charts";
import type { Bar } from "@/engine/types";
import { MARK_NOTE } from "@/lib/settings";
import type { UserMark } from "@/lib/useMarks";
import { price } from "@/lib/format";
import { fmt } from "@/engine/time";

export interface Pinned { m: UserMark; i: number }
export interface PinApi { chart: IChartApi; series: ISeriesApi<"Area"> | ISeriesApi<"Candlestick"> }
export const PinIcon = ({ className = "" }: { className?: string }) => <svg viewBox="0 0 32 40" className={className} aria-hidden="true"><path d="M16 39C16 39 4 25.5 4 15a12 12 0 1 1 24 0C28 25.5 16 39 16 39Z" fill="var(--bell)" stroke="var(--panel)" strokeWidth="2" /><circle cx="16" cy="15" r="4.5" fill="var(--panel)" /></svg>;

/** Ekrandaki noktayı mum ve fiyata çevirir. */
export function spot(api: PinApi, bars: Bar[], x: number, y: number) {
  const l = api.chart.timeScale().coordinateToLogical(x), p = api.series.coordinateToPrice(y); if (l === null || p === null || !bars.length) return null;
  const i = Math.min(bars.length - 1, Math.max(0, Math.round(l))); return { i, ts: bars[i].t, price: Math.max(0.01, Math.round((p as number) * 100) / 100) };
}

/** Kullanıcının işaretleri. Grafik her çizildiğinde `place` ile yerlerine oturur; sürüklenince yeni yere yazılır. */
export function Pins({ api, bars, pins, sel, tz, place, onSelect, onMove, onDelete }: {
  api: React.RefObject<PinApi | null>; bars: Bar[]; pins: Pinned[]; sel: string | null; tz: string; place: React.RefObject<(w: number, h: number) => void>;
  onSelect: (id: string) => void; onMove: (m: UserMark, to: { ts: number; price: number }) => void; onDelete: (m: UserMark) => void;
}) {
  const box = useRef<HTMLDivElement>(null), els = useRef(new Map<string, HTMLDivElement>()), at = useRef(new Map<string, { x: number; y: number }>()), size = useRef({ w: 0, h: 0 });
  const drag = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const put = (id: string, x: number, y: number, show: boolean) => {
    const el = els.current.get(id); if (!el) return; at.current.set(id, { x, y });
    el.style.visibility = show ? "visible" : "hidden"; el.style.transform = `translate(${x}px,${y}px)`;
    el.dataset.flip = String(y < 42); el.dataset.left = String(x > size.current.w - 190);
  };
  place.current = (w, h) => {
    const x = api.current, b = box.current; if (!x || !b) return; size.current = { w, h }; b.style.width = `${w}px`; b.style.height = `${h}px`;
    for (const { m, i } of pins) {
      if (drag.current?.moved && drag.current.id === m.id) continue;
      const px = x.chart.timeScale().logicalToCoordinate(i as Logical), py = x.series.priceToCoordinate(m.price);
      put(m.id, px ?? 0, py ?? 0, px !== null && py !== null && px >= -1 && px <= w + 1 && py >= 0 && py <= h);
    }
  };
  const drop = ({ m, i }: Pinned) => {
    const p = at.current.get(m.id), to = p && api.current && spot(api.current, bars, p.x, p.y);
    // Yalnızca yukarı aşağı taşındıysa saat aynen kalır (1 saatlik mumda 17:35, 17:00 olmasın)
    if (to) onMove(m, { ts: to.i === i ? m.ts : to.ts, price: to.price });
  };
  const end = () => { drag.current = null; place.current(size.current.w, size.current.h); };
  return (
    <div ref={box} className="pointer-events-none absolute left-0 top-0 z-[5] overflow-hidden">
      {pins.map((p) => { const { m, i } = p; return (
        <div key={m.id} ref={(el) => { if (el) els.current.set(m.id, el); else { els.current.delete(m.id); at.current.delete(m.id); } }} className="group absolute left-0 top-0 size-0" style={{ visibility: "hidden" }}>
          <button type="button" aria-pressed={sel === m.id} aria-label={`İşaretin: ${m.note || "not yok"}, ${fmt(m.ts, tz, "dmhm")}, ${price(m.price)}. Ok tuşlarıyla taşınır, Delete ile silinir.`} title="Taşımak için sürükle, not için tıkla"
            className={`pointer-events-auto absolute -left-[18px] bottom-0 h-[45px] w-9 cursor-grab touch-none select-none [-webkit-touch-callout:none] rounded-lg active:cursor-grabbing group-data-[flip=true]:bottom-auto group-data-[flip=true]:top-0 group-data-[flip=true]:rotate-180 ${sel === m.id ? "drop-shadow-[0_0_3px_var(--bell)]" : ""}`}
            onPointerDown={(e) => { if (e.button) return; const o = at.current.get(m.id); if (!o) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { id: m.id, sx: e.clientX, sy: e.clientY, ox: o.x - e.clientX, oy: o.y - e.clientY, moved: false }; }}
            onPointerMove={(e) => { const d = drag.current; if (!d || d.id !== m.id || (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5)) return; d.moved = true; put(m.id, Math.min(size.current.w, Math.max(0, e.clientX + d.ox)), Math.min(size.current.h, Math.max(0, e.clientY + d.oy)), true); }}
            onPointerUp={() => { const d = drag.current; if (!d || d.id !== m.id) return; if (d.moved) { drop(p); drag.current = null; } else { end(); onSelect(m.id); } }}
            onPointerCancel={end}
            onClick={(e) => { if (e.detail === 0) onSelect(m.id); }}
            onKeyDown={(e) => {
              if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); return onDelete(m); }
              const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0, dy = e.key === "ArrowUp" ? -4 : e.key === "ArrowDown" ? 4 : 0, o = at.current.get(m.id); if ((!dx && !dy) || !o || !api.current) return;
              e.preventDefault(); const j = Math.min(bars.length - 1, Math.max(0, i + dx)), to = dy ? spot(api.current, bars, o.x, o.y + dy) : null; onMove(m, { ts: dx ? bars[j].t : m.ts, price: to?.price ?? m.price });
            }}><PinIcon className="h-full w-full" /></button>
          {m.note && <span className="absolute -top-[42px] left-[18px] max-w-[170px] truncate rounded-md border border-bell bg-panel px-2 text-sm font-semibold leading-6 text-bell group-data-[flip=true]:top-[14px] group-data-[left=true]:left-auto group-data-[left=true]:right-[18px]">{m.note}</span>}
        </div>); })}
    </div>
  );
}

/** Seçili işaretin notu: grafiğin hemen altında açılır. */
export function PinEditor({ m, tz, fresh, onSave, onDelete, onClose }: { m: UserMark; tz: string; fresh: boolean; onSave: (note: string) => void; onDelete: () => void; onClose: () => void }) {
  const [note, setNote] = useState(m.note), input = useRef<HTMLInputElement>(null), save = () => { const n = note.trim(); if (n !== m.note) onSave(n); };
  // Telefonda kutu alt menünün altında ya da ekranın dışında kalabilir: açılınca görünür yere kaydırılır
  useEffect(() => { if (fresh) input.current?.focus({ preventScroll: true }); input.current?.form?.scrollIntoView({ block: "nearest" }); }, [fresh]);
  return (
    <form className="scroll-mb-[calc(6rem+env(safe-area-inset-bottom))] lg:scroll-mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-5 py-3 max-sm:px-4" onSubmit={(e) => { e.preventDefault(); save(); onClose(); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <p className="flex items-center gap-2"><PinIcon className="h-6" /><span><strong className="font-semibold">{price(m.price)}</strong> <span className="text-soft">{fmt(m.ts, tz, "dmhm")}</span></span></p>
      <input ref={input} className="field min-w-[180px] flex-1 max-sm:basis-full" aria-label="İşaretin notu" placeholder="Kısa not yaz" maxLength={MARK_NOTE} value={note} onChange={(e) => setNote(e.target.value)} onBlur={save} />
      <button type="submit" className="btn btn-main">Tamam</button><button type="button" className="btn text-bear" onClick={onDelete}>Sil</button>
    </form>
  );
}
