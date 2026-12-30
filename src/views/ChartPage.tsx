"use client";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { Chart } from "@/components/Chart";
import { LiveStatus } from "@/components/LiveStatus";
import { Matrix } from "@/components/Matrix";
import { ParamGroups } from "@/components/ParamFields";
import { Head, LayerPanel, Seg, SourceNote, State, Tabs, ViewSwitch } from "@/components/ui";
import { useAnalysis } from "@/lib/useData";
import { TFS, TF } from "@/engine/types";
import { closeTs } from "@/engine/bars";
import { addDays, dateKey, sessionTime, toLocal, NY, fmtDay } from "@/engine/time";
import { DEFAULT_PARAMS } from "@/engine/params";
import { price } from "@/lib/format";

export function ChartPage() {
  const q = useSearchParams(), { s, inst, update } = useApp();
  const qTf = q.get("tf") as TF | null, qDay = q.get("day"), qTs = Number(q.get("ts")) || null;
  const [tf, setTf] = useState<TF>(qTf && TFS.includes(qTf) ? qTf : "5m"), [day, setDay] = useState(qDay && /^\d{4}-\d\d-\d\d$/.test(qDay) ? qDay : ""), [focus, setFocus] = useState<number | null>(qTs);
  const [pick, setPick] = useState<number[] | null>(null);
  const d = useAnalysis(inst, tf, s.params, s.source[inst], { end: day || undefined, poll: day ? undefined : 60_000 });
  const at = d.a ? closeTs(d.a.bars.at(-1)!, tf) : 0, today = useMemo(() => dateKey(toLocal(Date.now(), NY)), []);
  const go = (n: string) => { setDay(n); setFocus(null); };
  return (
    <>
      <Head title="Grafik" right={<>
        <button className="btn" aria-label="Önceki gün" onClick={() => go(addDays(day || today, -1))}>‹</button>
        <input type="date" aria-label="İşlem günü" className="field" value={day} max={today} onChange={(e) => go(e.target.value)} />
        <button className="btn" aria-label="Sonraki gün" disabled={!day} onClick={() => go(day >= today ? "" : addDays(day, 1))}>›</button>
        {(day || focus) && <button className="btn" onClick={() => go("")}>Son veriye dön</button>}
      </>}>
        {day ? <p>{fmtDay(day)} sonuna kadar.</p> : <LiveStatus main={d.main} at={at} />}
        <SourceNote label={d.main?.label} note={d.main?.note} />
      </Head>
      {!d.a ? <State loading={d.loading} error={d.error} onRetry={d.reload} h="h-[620px]" /> : (
        <>
          <section className="panel !p-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <Seg label="Zaman dilimi" value={tf} onChange={(v) => { setTf(v); setFocus(day ? sessionTime(day, "09:30") : null); }} options={TFS.map((t) => [t, { "1m": "1 dk", "5m": "5 dk", "15m": "15 dk", "1h": "1 sa", "4h": "4 sa", "1d": "Gün" }[t]] as const)} />
              <div className="flex flex-wrap items-center gap-2">
                {s.view === "full" && <button className={`btn ${pick ? "btn-main" : ""}`} aria-pressed={!!pick} onClick={() => setPick(pick ? null : [])}>{pick ? (pick.length ? "İkinci fiyata tıkla" : "İlk fiyata tıkla") : "Aralık çiz"}</button>}
                <ViewSwitch />
              </div>
            </div>
            <Chart a={d.a} htf={d.htf} focus={focus} label={`${inst} ${tf} mum grafiği`} className="h-[640px] max-md:h-[440px]"
              onPick={pick ? (p) => {
                if (!pick.length) return setPick([p]);
                update({ params: { rangeMode: "manual", manualLow: Math.min(pick[0], p), manualHigh: Math.max(pick[0], p) }, layers: s.layers.includes("range") ? s.layers : [...s.layers, "range"] }); setPick(null);
              } : null} />
            <LayerPanel />
          </section>
          <div className="mt-4">
            <Tabs label="Grafik ayrıntıları" items={[
              { id: "bolge", title: "Bölgeler", body: () => <Matrix a={d.a!} htf={d.htf} at={at} /> },
              { id: "param", title: "Tespit kuralları", body: () => <>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="max-w-[68ch] text-soft">Motorun neyi sayacağını belirleyen eşikler. Emin değilsen olduğu gibi bırak.{s.params.rangeMode === "manual" && s.params.manualLow !== null && ` Elle çizilen aralık: ${price(s.params.manualLow)} – ${price(s.params.manualHigh!)}.`}</p><button className="btn" onClick={() => update({ params: { ...DEFAULT_PARAMS, sessions: s.params.sessions } })}>Varsayılana dön</button></div>
                <ParamGroups /></> },
            ]} />
          </div>
        </>
      )}
    </>
  );
}
