"use client";
import { useEffect, useRef, useState } from "react";
import { useApp } from "./providers";
import { fetchBars } from "@/lib/useData";
import { analyze } from "@/engine/analyze";
import { describeEvent } from "@/engine/model";
import { MIN, isCashDay, minuteOfDay, tradingDay } from "@/engine/time";
import { price } from "@/lib/format";

/** Site açıkken dakikada bir yeni mumları tarar ve kurallara uyan YENİ olayları bildirir. Yalnızca bilgi verir. */
export function AlertWatcher() {
  const { s, inst } = useApp(), cur = useRef({ s, inst }); cur.current = { s, inst };
  const [last, setLast] = useState<{ id: string; text: string } | null>(null);
  const on = s.alerts.browser || s.alerts.telegram;
  useEffect(() => {
    if (!on) return;
    const seen = new Set<string>(); let primed = false, busy = false;
    const tick = async () => {
      const now = Date.now(), { s, inst } = cur.current, m = minuteOfDay(now);
      if (busy || !isCashDay(tradingDay(now)) || (m >= 1020 && m < 1080)) return;
      busy = true;
      try {
        const main = await fetchBars(inst, "1m", { days: 4 });
        if (main.source === "sample" || !main.bars.length) return;
        const [peer, h] = await Promise.all([fetchBars(s.params.smtPeer, "1m", { days: 4, source: main.source }).then((x) => x.bars, () => []), fetchBars(inst, "15m", { days: 10 })]);
        const a = analyze(main.bars, "1m", main.tick, s.params, { name: s.params.smtPeer, bars: peer }), z = analyze(h.bars, "15m", main.tick, s.params);
        const fresh = now - 25 * MIN, out: { id: string; text: string }[] = [];
        for (const e of a.events) {
          if (e.ts < fresh || /^(OLD|EQ)/.test(e.refLabel ?? "")) continue;
          const mo = minuteOfDay(e.ts), inWin = mo > 570 && mo <= 570 + s.params.judas.windowMin;
          if ((e.type === "sweep" && s.alerts.sweep) || (e.type === "mss" && s.alerts.mss && inWin) || (e.type === "smt" && s.alerts.smt)) out.push({ id: e.id, text: describeEvent(e, price) });
        }
        const lb = main.bars[main.bars.length - 1];
        if (s.alerts.htfFvg) for (const f of z.zones)
          if (f.type === "fvg" && !f.tappedTs && lb.t >= f.ts && lb.l <= f.top && lb.h >= f.bottom) out.push({ id: "tap" + f.id, text: `Fiyat 15m ${f.dir === "bull" ? "bullish" : "bearish"} FVG'ye girdi (${price(f.bottom)} – ${price(f.top)})` });
        for (const x of out) {
          if (seen.has(x.id)) continue;
          seen.add(x.id);
          if (!primed) continue; // sayfa açılmadan önceki olaylar bildirilmez
          setLast(x);
          if (s.alerts.browser && "Notification" in window && Notification.permission === "granted") new Notification(`${inst}: ${x.text}`, { tag: x.id, body: "Bilgi amaçlıdır." });
          if (s.alerts.telegram) void fetch("/api/telegram", { method: "POST", body: JSON.stringify({ text: `${inst}: ${x.text}` }) });
        }
        primed = true;
      } catch { /* ağ hatası: bir sonraki turda yeniden denenir */ } finally { busy = false; }
    };
    void tick(); const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [on, inst]);
  if (!last) return null;
  return (
    <div role="status" className="fixed bottom-4 right-4 z-40 flex max-w-sm items-start gap-3 border-l-4 border-bell bg-raise p-3 shadow-lg">
      <p>{last.text}</p><button className="font-semibold text-soft" onClick={() => setLast(null)}>Kapat</button>
    </div>
  );
}
