"use client";
import { useMemo, useState } from "react";
import { useApp, useNow } from "@/components/providers";
import { Chart } from "@/components/Chart";
import { DayRibbon } from "@/components/DayRibbon";
import { LiveStatus } from "@/components/LiveStatus";
import { Matrix } from "@/components/Matrix";
import { Checklist, EventFeed, Levels, Summary, useDayModel } from "@/components/DayPanels";
import { Head, LayerPanel, Seg, SourceNote, State, Tabs, ViewSwitch } from "@/components/ui";
import { useAnalysis } from "@/lib/useData";
import { closeTs, findGaps } from "@/engine/bars";
import { fmt, fmtDay, tradingDay } from "@/engine/time";

const T = [["1m", "1 dk"], ["5m", "5 dk"], ["15m", "15 dk"]] as const;
export function TodayPage() {
  const { s, inst, tz } = useApp(), [tf, setTf] = useState<"1m" | "5m" | "15m">("5m"), [focus, setFocus] = useState<number | null>(null);
  const now = useNow(30_000);
  const d = useAnalysis(inst, tf, s.params, s.source[inst], { poll: 60_000 });
  const lastBar = d.a?.bars.at(-1), at = lastBar ? closeTs(lastBar, tf) : 0, m = useDayModel(d.a, d.htf, at);
  const holes = useMemo(() => (d.a && m ? findGaps(d.a.bars, tf).filter((g) => g.minutes > 30 && tradingDay(g.from) === m.day) : []), [d.a, m, tf]);
  const isToday = now !== null && m?.day === tradingDay(now), a = d.a;
  return (
    <>
      <Head title={!m || isToday ? "Bugün" : `Son işlem günü: ${fmtDay(m.day)}`}>
        <LiveStatus main={d.main} at={at} />
        <SourceNote label={d.main?.label} note={d.main?.note} />
        {d.error && a && <p role="status" className="text-bell">{d.error} Son yüklenen veri gösteriliyor.</p>}
      </Head>
      {!a || !m ? <State loading={d.loading} error={d.error} onRetry={d.reload} /> : (
        <>
          <Summary a={a} m={m} at={at} />
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            <section className="panel !p-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <Seg label="Zaman dilimi" value={tf} onChange={(v) => { setTf(v); setFocus(null); }} options={T} />
                <ViewSwitch />
              </div>
              <Chart a={a} htf={d.htf} focus={focus} label={`${inst} ${tf} mum grafiği`} className="h-[520px] max-md:h-[380px]" />
              <LayerPanel />
              {holes.length > 0 && <p role="status" className="border-t border-line px-5 py-3 text-sm text-soft">Yahoo {holes.map((g) => `${fmt(g.from, tz)}–${fmt(g.to, tz)}`).join(", ")} arasında veri vermedi. Bu saatlerin seviyeleri hesaplanmadı.</p>}
            </section>
            <Checklist m={m} />
          </div>
          <div className="mt-4">
            <Tabs label="Günün ayrıntıları" items={[
              { id: "seviye", title: "Seviyeler", body: () => <Levels a={a} m={m} at={at} /> },
              { id: "bolge", title: "Bölgeler", body: () => <Matrix a={a} htf={d.htf} at={at} /> },
              { id: "olay", title: "Olaylar", body: () => <EventFeed a={a} m={m} at={at} onPick={(t) => { setFocus(t); scrollTo({ top: 0, behavior: "smooth" }); }} /> },
              { id: "seans", title: "Seans saatleri", body: () => <DayRibbon day={m.day} now={now} /> },
            ]} />
          </div>
        </>
      )}
    </>
  );
}
