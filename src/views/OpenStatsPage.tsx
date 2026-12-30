"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp, useSaved } from "@/components/providers";
import { MirrorHistogram } from "@/components/Histogram";
import { JudasFields } from "@/components/ParamFields";
import { Head, LowNote, MIN_N, More, Pct, Seg, SourceNote, State, Tabs } from "@/components/ui";
import { getJson, useFetch } from "@/lib/useData";
import type { OpenRow } from "@/engine/openstats";
import { Frac, OpenSummary, summarize } from "@/engine/summary";
import { paramsHash, REF_SETS, REF_SET_LABEL, RefSet } from "@/engine/params";
import { AYLAR, GUNLER, MIN, fmt, sessionTime } from "@/engine/time";
import { pct, price, pts } from "@/lib/format";

interface Res { label: string; note: string | null; source: string; rows: OpenRow[]; random: Record<RefSet, OpenSummary> }
function Bars({ title, groups }: { title: string; groups: [string, Frac][] }) {
  return (
    <section><h3 className="mb-2">{title}</h3>
      <ul className="space-y-2.5">{groups.map(([l, f]) => (
        <li key={l} className="grid grid-cols-[104px_1fr_auto] items-center gap-3"><span className="truncate" title={l}>{l}</span>
          <span className="h-2 overflow-hidden rounded-full bg-raise"><i className={`block h-full rounded-full bg-accent ${f.n < MIN_N ? "opacity-45" : ""}`} style={{ width: `${f.n ? (f.k / f.n) * 100 : 0}%` }} /></span>
          <span className="w-28"><Pct f={f} /></span></li>
      ))}</ul>
    </section>
  );
}

export function OpenStatsPage() {
  const { s, inst, tz, tzName } = useApp(), router = useRouter(), saved = useSaved(), J = s.params.judas;
  const [tf, setTf] = useState<"1m" | "5m">("1m"), [picked, setRef] = useState<RefSet | null>(null), [f, setF] = useState({ from: "", to: "", wd: "", gap: "", news: "", roll: false }), [scope, setScope] = useState<"rth" | "day">("rth");
  const hash = useMemo(() => paramsHash(s.params), [s.params]);
  const r = useFetch<Res>(`${inst}|${tf}|${saved}|${s.source[inst]}`, () => getJson(`/api/open-stats?inst=${inst}&tf=${tf}`));
  const rows = useMemo(() => (r.data?.rows ?? []).filter((x) => (!f.from || x.day >= f.from) && (!f.to || x.day <= f.to) && (!f.wd || x.weekday === Number(f.wd)) && (!f.gap || (x.gap !== null && (f.gap === "up" ? x.gap > 0 : x.gap < 0))) && (!f.news || (f.news === "yes") === !!s.newsDays[x.day]) && !(f.roll && x.roll)), [r.data, f, s.newsDays]);
  // Seçim yapılmadıysa ayardaki referans; o hiç oluşmuyorsa (endekste gece seansı yok) önceki gün
  const ref: RefSet = picked ?? (r.data && !r.data.rows.some((x) => x.ref === J.ref && x.refHigh !== null) ? "pd" : J.ref);
  const mine = useMemo(() => rows.filter((x) => x.ref === ref), [rows, ref]), sum = useMemo(() => summarize(mine), [mine]), rnd = r.data?.random[ref];
  const rate = (xs: OpenRow[]) => summarize(xs).reversedOfSwept;
  const by = <K extends string>(keys: K[], fn: (x: OpenRow) => K | null): [string, Frac][] => keys.map((k) => [k, rate(mine.filter((x) => fn(x) === k))]);
  const months = [...new Set(mine.map((x) => x.day.slice(0, 7)))].sort(), mName = (k: string) => `${AYLAR[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`;
  const news = Object.keys(s.newsDays).length;
  const bins = useMemo(() => {
    const n = scope === "rth" ? 26 : 92, start = scope === "rth" ? "09:30" : "18:00", d0 = mine.at(-1)?.day ?? "2026-12-10", a0 = sessionTime(d0, start);
    const out = Array.from({ length: n }, (_, i) => ({ label: fmt(a0 + i * 15 * MIN, tz), sub: fmt(a0 + i * 15 * MIN, "America/New_York"), up: 0, down: 0 }));
    for (const x of mine) { const a = sessionTime(x.day, start), k = (t: number | null) => (t === null ? -1 : Math.floor((t - a) / (15 * MIN))); const u = k(scope === "rth" ? x.hodTs : x.hodDayTs), l = k(scope === "rth" ? x.lodTs : x.lodDayTs); if (out[u]) out[u].up++; if (out[l]) out[l].down++; }
    return out;
  }, [mine, scope, tz]);
  const set = (x: Partial<typeof f>) => setF({ ...f, ...x });
  const Big = ({ t, a, b, sub }: { t: string; a: Frac; b?: Frac; sub: string }) => (
    <div><h2 className="mb-3 text-base font-medium">{t}</h2><Pct f={a} big /><p className="mt-2 text-sm text-soft">{sub}{b && <> Rastgele veride {pct(b.k, b.n)}.</>}</p></div>
  );
  const active = [f.from, f.to, f.wd, f.gap, f.news, f.roll].filter(Boolean).length, low = mine.length < MIN_N;
  return (
    <>
      <Head title="9:30 istatistikleri" right={<Seg label="Veri" value={tf} onChange={setTf} options={[["1m", "1 dk veri"], ["5m", "5 dk veri, daha uzun"]]} />}>
        <p>Borsa açılınca fiyat önce bir seviyeyi alıp sonra ters yöne döndü mü?</p>
        <SourceNote label={r.data?.label} note={r.data?.note} />
      </Head>
      <form className="mb-4" onSubmit={(e) => e.preventDefault()}>
        <label className="flex flex-wrap items-center gap-x-3 gap-y-1">Hangi seviyeye göre?<select className="field" value={ref} onChange={(e) => setRef(e.target.value as RefSet)}>{REF_SETS.map((k) => <option key={k} value={k}>{REF_SET_LABEL[k]}</option>)}</select></label>
        <More title={active ? `Günleri süz (${active} açık)` : "Günleri süz"} className="mt-3">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <label>Başlangıç<br /><input type="date" className="field" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
            <label>Bitiş<br /><input type="date" className="field" value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
            <label>Gün<br /><select className="field" value={f.wd} onChange={(e) => set({ wd: e.target.value })}><option value="">Hepsi</option>{[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{GUNLER[d]}</option>)}</select></label>
            <label>Açılış boşluğu (gap)<br /><select className="field" value={f.gap} onChange={(e) => set({ gap: e.target.value })}><option value="">Hepsi</option><option value="up">Yukarı</option><option value="down">Aşağı</option></select></label>
            <label>Haber günü<br /><select className="field" value={f.news} disabled={!news} title={news ? undefined : "Ayarlar sayfasından haber günü ekleyince açılır"} onChange={(e) => set({ news: e.target.value })}><option value="">{news ? "Hepsi" : "Liste boş"}</option><option value="yes">Haber günleri</option><option value="no">Normal günler</option></select></label>
            <label className="flex items-center gap-2 pb-2"><input type="checkbox" checked={f.roll} onChange={(e) => set({ roll: e.target.checked })} />Roll günlerini çıkar</label>
            {active > 0 && <button type="button" className="btn" onClick={() => setF({ from: "", to: "", wd: "", gap: "", news: "", roll: false })}>Süzgeci temizle</button>}
          </div>
        </More>
      </form>
      {!r.data ? <State loading={!r.error} error={r.error} onRetry={r.reload} /> : !mine.length ? <State /> : (
        <>
          <section className="panel mb-4">
            {!sum.days && <p className="mb-4 text-bell">Bu veride seçili seviye hiç oluşmuyor{inst === "NAS100" ? ". Endeks verisinde gece seansı yok; \"Önceki gün\" seçeneğini dene" : ""}.</p>}
            <div className="grid gap-x-10 gap-y-7 md:grid-cols-3">
              <Big t="1. İlk hareket seviyeyi aldı" a={sum.swept} b={rnd?.swept} sub="Tüm günler içinde." />
              <Big t="2. Sonra ters yöne döndü" a={sum.reversedOfSwept} b={rnd?.reversedOfSwept} sub="Seviyenin alındığı günler içinde." />
              <Big t="3. O uç, günün ucu oldu" a={sum.extremeOfReversed} b={rnd?.extremeOfReversed} sub="Dönüşün geldiği günler içinde." />
            </div>
            <p className="mt-6 max-w-[80ch] border-t border-line pt-4 text-soft">{low && <strong className="font-semibold text-bell">Yalnızca {mine.length} gün var, bu oranlardan sonuç çıkarmak için az. </strong>}&quot;Rastgele veri&quot;, aynı kuralların yapay ve yönsüz fiyatta verdiği orandır. İki sayı yakınsa kural bir şey göstermiyor demektir.</p>
          </section>
          <Tabs label="İstatistik ayrıntıları" items={[
            { id: "seviye", title: "Seviyelere göre", body: () => <div className="scroll">
              <table className="tbl min-w-[760px]"><thead><tr><th>Seviye</th><th>Alındı</th><th>Sonra döndü</th><th>Rastgele veride döndü</th><th>Günün ucu oldu</th></tr></thead>
                <tbody>{REF_SETS.map((k) => { const x = summarize(rows.filter((y) => y.ref === k)), q = r.data!.random[k]; return (
                  <tr key={k} className="go" onClick={() => setRef(k)}><td><button className={`text-left ${k === ref ? "font-semibold text-accent" : "font-medium"}`}>{REF_SET_LABEL[k]}</button></td><td><Pct f={x.swept} /></td><td><Pct f={x.reversedOfSwept} /></td><td className="text-soft">{pct(q.reversedOfSwept.k, q.reversedOfSwept.n)}</td><td><Pct f={x.extremeOfReversed} /></td></tr>); })}</tbody></table><LowNote /></div> },
            { id: "kirilim", title: "Güne göre", body: () => <>
              <p className="mb-5 text-soft">Seviye alındıktan sonra dönüş gelme oranı. Referans: {REF_SET_LABEL[ref]}.</p>
              <div className="grid gap-x-14 gap-y-8 lg:grid-cols-2">
                <Bars title="Haftanın günü" groups={by(["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma"], (x) => GUNLER[x.weekday] as "Salı")} />
                <Bars title="Ay" groups={months.slice(-12).map((m) => [mName(m), rate(mine.filter((x) => x.day.startsWith(m)))])} />
                <Bars title="Açılış boşluğu (gap)" groups={by(["Yukarı", "Aşağı"], (x) => (x.gap === null || x.gap === 0 ? null : x.gap > 0 ? "Yukarı" : "Aşağı"))} />
                <Bars title="Alınan taraf" groups={by(["Yüksek", "Düşük"], (x) => (x.firstDir === "UP" ? "Yüksek" : x.firstDir ? "Düşük" : null))} />
                {news > 0 && <Bars title="Haber günü" groups={by(["Haber günü", "Normal gün"], (x) => (s.newsDays[x.day] ? "Haber günü" : "Normal gün"))} />}
              </div><LowNote /></> },
            { id: "saat", title: "Saate göre", body: () => <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2>Günün yükseği ve düşüğü saat kaçta oluştu?</h2><Seg label="Kapsam" value={scope} onChange={setScope} options={[["rth", "Borsa saatleri"], ["day", "Tüm gün"]]} /></div>
              <MirrorHistogram bins={bins} n={mine.length} /></> },
            { id: "gunler", title: "Gün gün", body: () => <div className="scroll max-h-[620px]">
              <p className="mb-3 text-soft">Bir güne tıklayınca grafiği açılır. Saatler {tzName} saatidir.</p>
              <table className="tbl min-w-[860px]"><thead><tr><th>Gün</th><th>İlk hareket</th><th>Alınan seviye</th><th>Dönüş</th><th className="num">11:00 farkı</th><th className="num">16:00 farkı</th><th className="num" title="MFE / MAE, puan">Lehte / aleyhte</th></tr></thead>
                <tbody>{[...mine].reverse().map((x) => (
                  <tr key={x.day} className="go" onClick={() => router.push(`/grafik?tf=${tf}&day=${x.day}&ts=${sessionTime(x.day, "09:45")}`)}>
                    <td><button className="link">{x.day.slice(8)} {AYLAR[Number(x.day.slice(5, 7)) - 1]}</button> <span className="text-sm text-soft">{GUNLER[x.weekday]}{x.roll ? ", roll" : ""}{s.newsDays[x.day] ? `, ${s.newsDays[x.day]}` : ""}</span></td>
                    <td>{x.firstDir ? `${x.firstDir === "UP" ? "Yukarı" : "Aşağı"} ${fmt(x.firstTs!, tz)}` : <span className="text-soft">Yok</span>}</td><td>{x.sweepTs ? <span title={`${pts(x.sweepExcess!)} puan aşıldı`}>{price(x.sweptPrice!)}, {fmt(x.sweepTs, tz)}</span> : <span className="text-soft">Alınmadı</span>}</td><td>{x.reversal ? `${fmt(x.reversalTs!, tz)}${x.extremeIsDayExtreme ? ", günün ucu" : ""}` : x.sweepTs ? <span className="text-soft">Gelmedi</span> : ""}</td>
                    <td className="num">{x.p1100 !== null ? pts(x.p1100 - x.open930) : ""}</td><td className="num">{x.p1600 !== null ? pts(x.p1600 - x.open930) : ""}</td><td className="num">{x.mfe !== null ? `${pts(x.mfe)} / ${pts(x.mae!)}` : ""}</td></tr>
                ))}</tbody></table></div> },
            { id: "ek", title: "Ek ölçümler", body: () => <><dl className="max-w-2xl divide-y divide-line/70">
              {([["Dönüşten 16:00'ya kadar ortanca lehte / aleyhte gidiş (MFE / MAE)", <span key="m" className="whitespace-nowrap"><span className="font-semibold">{sum.mfe === null ? "–" : `${Math.round(sum.mfe)} / ${Math.round(sum.mae!)}`}</span> <span className="text-sm text-soft">puan, {sum.reversedOfSwept.k} gün</span></span>],
                ["Seviye alındı ve 11:00'de fiyat ters taraftaydı", <Pct key="a" f={sum.oppSwept} />], ["Seviye alınmadı ama 11:00'de fiyat ters taraftaydı", <Pct key="b" f={sum.oppNotSwept} />],
                ["Dönüş MSS ile teyit edildi", <Pct key="c" f={sum.mss} />], ["Dönüş displacement ile teyit edildi", <Pct key="d" f={sum.displacement} />], ["Fiyat açılışın öbür tarafında kapandı", <Pct key="e" f={sum.openCross} />]] as [string, React.ReactNode][]).map(([l, v]) => <div key={l} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2.5"><dt>{l}</dt><dd>{v}</dd></div>)}</dl><LowNote /></> },
            { id: "kural", title: "Kurallar", body: () => <div className="max-w-xl"><p className="mb-4 text-soft">Bir değer değişince istatistik baştan hesaplanır.</p><JudasFields /><p className="mt-4 text-sm text-soft">Parametre özeti {hash}</p></div> },
          ]} />
        </>
      )}
    </>
  );
}
