"use client";
import { useRef } from "react";
import { useApp } from "./providers";
import { HOUR, MIN, fmt, sessionTime, sessionWindow } from "@/engine/time";
import { SESSION_KEYS, SESSION_LABEL } from "@/engine/params";

const SHORT = { asia: "Asya", london: "Londra", nyam: "NY AM", sbam: "Silver Bullet", lunch: "Öğle", pm: "NY PM", sbpm: "Silver Bullet" } as const;

/**
 * İşlem gününü 18:00'den 17:00 ET'ye tek şeritte gösterir: üstte birinci, altta ikinci saat dilimi.
 * onScrub verilirse oynatma çubuğu olarak çalışır.
 */
export function DayRibbon({ day, now, onScrub, marks }: { day: string; now: number | null; onScrub?: (ts: number) => void; marks?: { ts: number; dir: "bull" | "bear"; label: string }[] }) {
  const { s, tz, tz2, tzName, tz2Name } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const a = sessionTime(day, "18:00"), len = sessionTime(day, "17:00") - a;
  const x = (t: number) => `${(Math.min(1, Math.max(0, (t - a) / len)) * 100).toFixed(3)}%`;
  const hours = Array.from({ length: 24 }, (_, i) => a + i * HOUR).filter((t) => t < a + len);
  const bell = sessionTime(day, "09:30");
  const pick = (e: React.PointerEvent) => {
    if (!onScrub || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    onScrub(a + Math.round((Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * len) / MIN) * MIN);
  };
  const scrub = onScrub && now !== null ? {
    role: "slider", tabIndex: 0, "aria-label": "Oynatma anı", "aria-valuemin": 0, "aria-valuemax": len / MIN, "aria-valuenow": Math.round((now - a) / MIN), "aria-valuetext": fmt(now, tz),
    onKeyDown: (e: React.KeyboardEvent) => {
      const d = { ArrowRight: 1, ArrowLeft: -1, PageUp: 15, PageDown: -15 }[e.key];
      if (d) { e.preventDefault(); onScrub(Math.min(a + len, Math.max(a, now + d * MIN))); }
    },
  } : {};
  const ruler = (z: string, main: boolean) => (
    <div className={`relative h-5 text-[13px] ${main ? "text-ink" : "text-soft"}`}>
      {hours.map((t, i) => <span key={t} className={`absolute -translate-x-1/2 max-md:first:translate-x-0 ${i % 2 ? "hidden" : ""} ${i % 4 ? "@max-[620px]:hidden" : ""}`} style={{ left: x(t) }}>{fmt(t, z)}</span>)}
    </div>
  );
  return (
    <div className="flex gap-3">
      <div className="hidden w-[66px] shrink-0 flex-col justify-between text-[13px] leading-5 md:flex"><span>{tzName}</span><span className="text-soft">{tz2Name}</span></div>
      <div className="@container min-w-0 flex-1">
        {ruler(tz, true)}
        <div ref={ref} {...scrub} onPointerDown={(e) => { if (onScrub) { e.currentTarget.setPointerCapture(e.pointerId); pick(e); } }} onPointerMove={(e) => e.buttons === 1 && pick(e)}
          className={`relative h-9 rounded-md bg-raise ${onScrub ? "cursor-ew-resize touch-none" : ""}`}>
          {hours.map((t) => <i key={t} className="absolute inset-y-0 w-px bg-line/60" style={{ left: x(t) }} />)}
          {SESSION_KEYS.filter((k) => s.params.sessions[k].on).map((k) => {
            const [p, q] = sessionWindow(day, s.params.sessions[k]), sb = k.startsWith("sb");
            return (
              <div key={k} title={`${SESSION_LABEL[k]} ${fmt(p, tz)}–${fmt(q, tz)}`} style={{ left: x(p), width: `${((q - p) / len) * 100}%` }}
                className={`absolute overflow-hidden whitespace-nowrap px-1.5 text-[13px] leading-9 ${sb ? "bottom-0 h-1 bg-bell/60 text-transparent" : `inset-y-0 rounded-md border-x-2 border-panel ${k === "lunch" ? "bg-line/40 text-soft" : "bg-accent/15 text-ink"}`}`}>{SHORT[k]}</div>
            );
          })}
          {marks?.map((m, i) => <i key={i} title={m.label} className={`absolute top-0 h-2 w-[3px] -translate-x-1/2 ${m.dir === "bull" ? "bg-bull" : "bg-bear"}`} style={{ left: x(m.ts) }} />)}
          <div className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-bell" style={{ left: x(bell) }} title={`Nakit açılış 09:30 New York, ${fmt(bell, tz)} ${tzName}`} />
          {now !== null && now >= a && now <= a + len && (
            <div className="pointer-events-none absolute -inset-y-1.5 w-0.5 -translate-x-1/2 bg-ink" style={{ left: x(now) }}><i className="absolute -left-[4px] -top-0.5 size-2.5 rounded-full bg-ink" /></div>
          )}
        </div>
        {ruler(tz2, false)}
      </div>
    </div>
  );
}
