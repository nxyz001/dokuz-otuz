"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useApp, useNow } from "@/components/providers";
import { LiveStatus } from "@/components/LiveStatus";
import { useDayModel } from "@/components/DayPanels";
import { Seg, SourceNote, State } from "@/components/ui";
import { useAnalysis } from "@/lib/useData";
import { int, price } from "@/lib/format";
import { dayStory, levelName } from "@/engine/story";
import { levelLive, type DayModel } from "@/engine/model";
import { closeTs, findGaps } from "@/engine/bars";
import { addDays, DAY, fmt, fmtDay, isCashDay, sessionTime, tradingDay } from "@/engine/time";
import type { FullAnalysis } from "@/engine/analyze";
import { refOf } from "@/engine/levels";
import type { RefSet } from "@/engine/params";
import { BasicChart, Mark } from "./BasicChart";

const REF: Record<RefSet, string> = { on: "gecenin", r915: "açılıştan önceki 15 dakikanın", pm: "sabahın", pd: "önceki günün", asia: "Asya seansının", london: "Londra seansının" };
const ANS = { ok: ["Evet", "bg-bull text-panel"], no: ["Hayır", "bg-raise text-ink"], wait: ["Bekleniyor", "border border-line text-soft"], na: ["Veri yok", "bg-raise text-soft"] } as const;
/** 9:30 kuralının üç sorusu. */
function Opening({ a, m, at }: { a: FullAnalysis; m: DayModel; at: number }) {
  const { s, tz, tz2, tz2Name } = useApp(), cash = sessionTime(m.day, "09:30"), r = m.row, st = (k: string) => m.steps.find((x) => x.key === k)!.status, up = r?.firstDir === "UP";
  const J = s.params.judas.ref, ref = r?.ref ?? (a.days.every((d) => !refOf(d, J)) ? "pd" : J);
  const before = at < cash, j = st("judas"), c = st("confirm"), t = st("target"), next = m.steps.find((x) => x.key === "target")!.text;
  const rows: [string, keyof typeof ANS, string][] = [
    [`Fiyat açılışta ${REF[ref]} en yükseğini ya da en düşüğünü geçti mi?`, j, j === "ok" ? `${price(r!.sweptPrice!)} seviyesini ${up ? "yukarı" : "aşağı"} geçti, sonra geri geldi.` : j === "na" ? "Açılıştan önceki saatlerin verisi eksik." : j === "no" ? (r?.firstDir ? `İlk hareket ${up ? "yukarı" : "aşağı"} oldu, seviyeye ulaşmadı.` : "Belirgin bir ilk hareket olmadı.") : "Açılıştan sonraki yarım saate bakılır."],
    ["Sonra ters yöne döndü mü?", c, c === "ok" ? `Yön ${up ? "aşağı" : "yukarı"} döndü.` : c === "no" && j === "ok" ? "Dönüş gelmedi." : ""],
    ["Önünde yeni bir seviye var mı?", t, t === "ok" ? next : ""],
  ];
  return (
    <section>
      <h2 className="text-xl">Borsa açılışı, {fmt(cash, tz)} <span className="text-base font-normal text-soft">({tz2Name} {fmt(cash, tz2)})</span></h2>
      {before && <p className="mt-1 text-soft">Açılış henüz olmadı.</p>}
      <ul className="mt-3">{(j === "ok" ? rows : rows.slice(0, 1)).map(([q, a, x]) => (
        <li key={q} className="flex items-start justify-between gap-4 border-t border-line py-3.5"><div><p className="font-medium">{q}</p>{x && <p className="text-soft">{x}</p>}</div>
          <span className={`shrink-0 rounded-full px-3 py-0.5 text-sm font-semibold ${ANS[a][1]}`}>{ANS[a][0]}</span></li>
      ))}</ul>
    </section>
  );
}

const RANGES = [["day", "1 gün"], ["week", "1 hafta"], ["month", "1 ay"]] as const;
/** Basit görünümün iki sayfası: "Bugün" ve (past) "Geçmiş günler". */
export function BasicDay({ past = false }: { past?: boolean }) {
  const { s, inst, tz, update } = useApp(), now = useNow(30_000), router = useRouter(), q = useSearchParams().get("day");
  const [first] = useState(() => { let d = addDays(tradingDay(Date.now()), -1); while (!isCashDay(d)) d = addDays(d, -1); return d; });
  const day = past ? (q && /^\d{4}-\d\d-\d\d$/.test(q) ? q : first) : undefined;
  const [range, setRange] = useState<"day" | "week" | "month">("day"), [hot, setHot] = useState<number | null>(null), [pin, setPin] = useState<number | null>(null);
  const d = useAnalysis(inst, "5m", s.params, s.source[inst], { end: day, poll: past ? undefined : 60_000 }), a = d.a;
  const last = a?.bars.at(-1), at = last ? closeTs(last, "5m") : 0, m = useDayModel(a, d.htf, at), ctx = a && m ? a.days.find((x) => x.day === m.day) : undefined;
  const view = useMemo(() => {
    if (!a || !ctx) return null;
    const one = { bars: a.bars.slice(ctx.start, ctx.end), tf: "5m" as const };
    if (range === "day" || past) return one;
    const tf = range === "week" ? ("15m" as const) : ("1h" as const), h = d.htf.find((x) => x.tf === tf), end = h?.bars.at(-1)?.t; if (!h || !end) return one;
    const from = range === "week" ? sessionTime(a.days.slice(-5)[0].day, "18:00") : end - 31 * DAY;
    return { bars: h.bars.filter((b) => b.t >= from), tf };
  }, [a, ctx, range, past, d.htf]);
  const story = useMemo(() => (a && m && ctx ? dayStory(a, m.day, at).map((x) => ({ ...x, i: x.i - ctx.start })) : []), [a, m, ctx, at]);
  const near = useMemo(() => {
    if (!a || !m) return [];
    return [true, false].map((up) => a.levels.filter((l) => l.side === (up ? "high" : "low") && levelName(l.type) && levelLive(l, at) && (up ? l.price > m.price : l.price < m.price)).sort((x, y) => Math.abs(x.price - m.price) - Math.abs(y.price - m.price))[0] ?? null);
  }, [a, m, at]);
  const marks = useMemo<Mark[]>(() => near.flatMap((l, i) => (l ? [{ price: l.price, name: levelName(l.type), up: i === 0 }] : [])), [near]);

  const isToday = now !== null && m?.day === tradingDay(now), k = a && m ? a.days.findIndex((x) => x.day === m.day) : -1, prev = a && k > 0 ? a.bars[a.days[k - 1].end - 1].c : null, ch = m && prev !== null ? m.price - prev : null;
  const go = (x: string) => { setPin(null); setHot(null); router.replace(`/grafik?day=${x}`, { scroll: false }); };
  const step = (n: 1 | -1) => { let x = addDays(m?.day ?? day!, n); while (!isCashDay(x)) x = addDays(x, n); return x; }, fwd = past && m ? step(1) : "", canFwd = !!fwd && fwd <= tradingDay(Date.now());
  const hole = view && (range === "day" || past) ? findGaps(view.bars, view.tf).filter((g) => g.minutes > 60) : [];
  const focus = hot ?? pin, chartBox = useRef<HTMLElement>(null);
  // Telefonda liste grafiğin çok altında kalır: seçilen olayı göstermek için grafiğe çıkılır
  const pick = (n: number) => { setRange("day"); setPin(pin === n ? null : n); const el = chartBox.current; if (pin !== n && el && el.getBoundingClientRect().bottom < innerHeight * 0.4) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); };
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div><h1>{past ? "Geçmiş günler" : "Bugün"}</h1>
          <div className="mt-1 text-soft">{past ? <p>Bir gün seç, o gün neler olduğunu gör.</p> : <LiveStatus main={d.main} at={at} />}<SourceNote label={d.main?.label} note={d.main?.note} />
            {d.error && a && <p role="status" className="text-bell">{d.error} Son yüklenen veri gösteriliyor.</p>}</div></div>
        {past && <div className="flex items-center gap-2 max-sm:w-full"><button className="btn" aria-label="Önceki gün" onClick={() => go(step(-1))}><span className="max-sm:hidden">Önceki gün</span><span className="px-1 text-xl leading-none sm:hidden">‹</span></button><input type="date" aria-label="Gün seç" className="field max-sm:flex-1" value={day} max={tradingDay(Date.now())} onChange={(e) => e.target.value && go(e.target.value)} /><button className="btn" aria-label="Sonraki gün" disabled={!canFwd} onClick={() => go(fwd)}><span className="max-sm:hidden">Sonraki gün</span><span className="px-1 text-xl leading-none sm:hidden">›</span></button></div>}
      </div>
      {!a || !m || !view ? <State loading={d.loading} error={d.error} onRetry={d.reload} h="h-[560px]" /> : <>
        <section ref={chartBox} className="panel !p-0 scroll-mt-3 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-6 pb-3 pt-5 max-sm:px-4">
            <div>
              <p className="text-soft">{fmtDay(m.day)}{past && day !== m.day ? ". Seçtiğin gün işlem yok, önceki işlem günü gösteriliyor." : !isToday && !past ? " (son işlem günü)" : ""}</p>
              <p className="flex flex-wrap items-baseline gap-x-4"><span className="text-[2.75rem] font-semibold leading-tight tracking-tight max-sm:text-[2.25rem]">{price(m.price)}</span>
                {ch !== null && <span className={`text-lg font-semibold ${ch >= 0 ? "text-bull" : "text-bear"}`}>{ch >= 0 ? "▲" : "▼"} {price(Math.abs(ch))} puan <span className="text-base font-normal text-soft">önceki güne göre</span></span>}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!past && <Seg label="Süre" value={range} onChange={setRange} options={RANGES} />}
              <Seg label="Çizim" value={s.basicChart} onChange={(v) => update({ basicChart: v })} options={[["line", "Çizgi"], ["candles", "Mum"]]} />
            </div>
          </div>
          <BasicChart inst={inst} last={m.price} bars={view.bars} tf={view.tf} marks={marks} story={view.tf === "5m" ? story : []} hot={focus} label={`${inst} fiyat grafiği, ${fmtDay(m.day)}`} />
          {hole.length > 0 && <p className="px-6 pb-4 pt-2 text-sm text-soft max-sm:px-4">{hole.map((g) => `${fmt(g.from, tz)}–${fmt(g.to, tz)}`).join(", ")} arasında veri gelmedi.</p>}
        </section>

        <dl className="grid gap-x-10 gap-y-5 py-8 sm:grid-cols-3">
          {([["Genel yön", m.bias === "bull" ? "Yukarı" : m.bias === "bear" ? "Aşağı" : "Belirsiz", "Son günlerin gidişine göre"],
            ...near.map((l, i) => [i ? "Altındaki seviye" : "Üstündeki seviye", l ? price(l.price) : "Yok", l ? `${levelName(l.type)}, ${int(Math.abs(l.price - m.price))} puan uzakta` : i ? "Altındaki seviyelerin hepsi geçildi" : "Üstündeki seviyelerin hepsi geçildi"])] as string[][]).map(([t, v, x]) => (
            <div key={t}><dt className="text-soft">{t}</dt><dd className="text-2xl font-semibold">{v}</dd><dd className="text-soft">{x}</dd></div>))}
        </dl>

        <div className="grid items-start gap-x-14 gap-y-9 lg:grid-cols-2">
          <section>
            <h2 className="text-xl">Gün içinde neler oldu?</h2>
            {story.length ? <>
              <ol className="mt-3" onMouseLeave={() => setHot(null)}>{story.map((x) => (
                <li key={x.n} className="border-t border-line"><button className="grid w-full grid-cols-[28px_52px_1fr] items-start gap-x-2 py-3.5 text-left" aria-pressed={pin === x.n} onPointerEnter={(e) => { if (e.pointerType === "mouse") setHot(x.n); }} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setHot(x.n); }} onBlur={() => setHot(null)} onClick={() => pick(x.n)}>
                  <span className={`grid size-6 place-items-center rounded-full border-[1.5px] border-accent text-sm font-bold ${focus === x.n ? "bg-accent text-panel" : "text-accent"}`}>{x.n}</span><span className="text-soft">{fmt(x.ts, tz)}</span><span>{x.text}</span></button></li>))}</ol>
              <p className="border-t border-line pt-3 text-sm text-soft">Numaralar grafikteki yerleri gösterir; onları site koyar. Kendi işaretin için grafiğin altındaki &quot;İşaret koy&quot; düğmesini kullan.</p></> : <p className="mt-3 border-t border-line pt-3.5 text-soft">Henüz önemli bir seviye geçilmedi.</p>}
          </section>
          <Opening a={a} m={m} at={at} />
        </div>
      </>}
    </>
  );
}
