"use client";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { Chart } from "@/components/Chart";
import { DayRibbon } from "@/components/DayRibbon";
import { Checklist, EventFeed, useDayModel } from "@/components/DayPanels";
import { Head, LayerPanel, Seg, SourceNote, State, ViewSwitch } from "@/components/ui";
import { useAnalysis } from "@/lib/useData";
import { describeEvent } from "@/engine/model";
import { TF_MS } from "@/engine/types";
import { addDays, dateKey, fmt, fmtDay, isCashDay, NY, sessionTime, toLocal, tradingDay, MIN } from "@/engine/time";
import { price } from "@/lib/format";

const prevCash = (d: string) => { do d = addDays(d, -1); while (!isCashDay(d)); return d; };
export function ReplayPage() {
  const { s, inst, tz, tzName, tz2, tz2Name } = useApp();
  const [day, setDay] = useState(() => prevCash(dateKey(toLocal(Date.now(), NY)))), [tf, setTf] = useState<"1m" | "5m">("1m"), [at, setAt] = useState(() => sessionTime(day, "09:15")), [play, setPlay] = useState(false), [speed, setSpeed] = useState(4);
  const d = useAnalysis(inst, tf, s.params, s.source[inst], { end: day }), end = sessionTime(day, "17:00"), start = sessionTime(day, "18:00");
  const move = (t: number) => setAt(Math.min(end, Math.max(start + TF_MS[tf], t)));
  const pickDay = (x: string) => { if (!x) return; setDay(x); setPlay(false); setAt(sessionTime(x, "09:15")); };
  useEffect(() => {
    if (!play || !d.a) return;
    const t = setInterval(() => setAt((x) => { const n = Math.min(end, x + TF_MS[tf]); if (n >= end) setPlay(false); return n; }), 1000 / speed);
    return () => clearInterval(t);
  }, [play, speed, tf, end, d.a]);
  const m = useDayModel(d.a, d.htf, at), hasDay = !!d.a && tradingDay(d.a.bars.at(-1)!.t) === day;
  const marks = useMemo(() => (d.a?.events ?? []).filter((e) => (e.type === "mss" || (e.type === "sweep" && !/^(OLD|EQ)/.test(e.refLabel!))) && e.ts <= at && e.ts > start).map((e) => ({ ts: e.ts, dir: e.dir, label: `${fmt(e.ts, tz)} ${describeEvent(e, price)}` })), [d.a, at, start, tz]);
  return (
    <>
      <Head title="Gün tekrarı" right={<>
        <button className="btn" aria-label="Önceki işlem günü" onClick={() => pickDay(prevCash(day))}>‹</button><input type="date" className="field" aria-label="Oynatılacak gün" value={day} max={dateKey(toLocal(Date.now(), NY))} onChange={(e) => pickDay(e.target.value)} />
        
      </>}><p>Geçmiş bir günü baştan izle. Ekranda yalnızca o anda bilinebilecek şeyler görünür.</p><SourceNote label={d.main?.label} note={d.main?.note} /></Head>
      <section className="panel mb-4">
        <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-3">
          <button className="btn btn-main w-24" disabled={!hasDay} onClick={() => { if (at >= end) setAt(sessionTime(day, "09:15")); setPlay(!play); }}>{play ? "Durdur" : "Oynat"}</button>
          <button className="btn" onClick={() => { setPlay(false); move(at - TF_MS[tf]); }} aria-label="Bir mum geri">‹ Mum</button><button className="btn" onClick={() => { setPlay(false); move(at + TF_MS[tf]); }} aria-label="Bir mum ileri">Mum ›</button>
          <button className="btn" onClick={() => move(sessionTime(day, "09:30") - 5 * MIN)}>9:30&apos;a git</button>
          <Seg label="Hız" value={speed} onChange={setSpeed} options={[[1, "1×"], [4, "4×"], [10, "10×"], [25, "25×"]]} />
          <p className="ml-auto"><span className="text-2xl font-semibold leading-none">{fmt(at, tz)}</span> <span className="text-soft">{tzName}, {fmt(at, tz2)} {tz2Name}</span></p>
        </div>
        <DayRibbon day={day} now={at} onScrub={(t) => { setPlay(false); move(Math.floor(t / TF_MS[tf]) * TF_MS[tf]); }} marks={marks} />
      </section>
      {!d.a ? <State loading={d.loading} error={d.error} onRetry={d.reload} /> : !hasDay ? <State error={`${fmtDay(day)} için mum yok. Tatil, hafta sonu ya da kaynağın sınırı olabilir; başka bir gün seç.`} /> : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="panel !p-0 overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><Seg label="Zaman dilimi" value={tf} onChange={setTf} options={[["1m", "1 dk"], ["5m", "5 dk"]]} /><ViewSwitch /></div><Chart key={day + inst} a={d.a} htf={d.htf} at={at} label={`${inst} ${day} tekrar oynatma grafiği`} className="h-[540px] max-md:h-[380px]" /><LayerPanel /></section>
          <div className="space-y-4">{m && <><Checklist m={m} /><section className="panel"><h2 className="mb-2">Olaylar</h2><EventFeed a={d.a} m={m} at={at} /></section></>}</div>
        </div>
      )}
    </>
  );
}
