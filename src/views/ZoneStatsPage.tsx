"use client";
import { useState } from "react";
import { useApp, useSaved } from "@/components/providers";
import { Num } from "@/components/ParamFields";
import { Head, LowNote, MIN_N, More, Pct, Seg, SourceNote, State } from "@/components/ui";
import { getJson, useFetch } from "@/lib/useData";
import type { ZoneStat } from "@/engine/stats";
import { ZONE_LABEL } from "@/engine/model";
import { int, pct } from "@/lib/format";

type TFx = "1m" | "5m" | "15m" | "1h";
export function ZoneStatsPage() {
  const { s, inst, update } = useApp(), saved = useSaved(), P = s.params, [tf, setTf] = useState<TFx>("5m");
  const r = useFetch<{ label: string; note: string | null; rows: ZoneStat[]; random: ZoneStat[] }>(`${inst}|${tf}|${saved}|${s.source[inst]}`, () => getJson(`/api/zone-stats?inst=${inst}&tf=${tf}`));
  const U = "bölge";
  return (
    <>
      <Head title="Bölge istatistikleri" right={<Seg<TFx> label="Zaman dilimi" value={tf} onChange={setTf} options={[["1m", "1 dk"], ["5m", "5 dk"], ["15m", "15 dk"], ["1h", "1 sa"]]} />}>
        <p>FVG, Order Block ve diğer PD array&apos;ler oluştuktan sonraki {String(P.zoneStatHours).replace(".", ",")} saatte fiyat oraya geri döndü mü?</p><SourceNote label={r.data?.label} note={r.data?.note} />
      </Head>
      {!r.data ? <State loading={!r.error} error={r.error} onRetry={r.reload} /> : !r.data.rows.length ? <State /> : (
        <div>
          <section className="panel scroll">
            <table className="tbl min-w-[980px]">
              <thead><tr><th>Tür</th><th>Dokunuldu</th><th>Ortasına ulaştı</th><th className="w-[30%]">Tamamen doldu</th><th>Rastgele veride doldu</th><th>Ortadan {P.reactPoints} puan tepki</th></tr></thead>
              <tbody>{r.data.rows.map((x) => { const q = r.data!.random.find((y) => y.type === x.type); return (
                <tr key={x.type}><td className="font-semibold">{ZONE_LABEL[x.type]}</td><td><Pct f={{ k: x.tapped, n: x.n }} unit={U} /></td><td><Pct f={{ k: x.mid, n: x.n }} unit={U} /></td>
                  <td><div className="flex items-center gap-3"><span className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-raise"><i className={`block h-full rounded-full bg-fvg ${x.n < MIN_N ? "opacity-45" : ""}`} style={{ width: `${(x.filled / x.n) * 100}%` }} /></span><Pct f={{ k: x.filled, n: x.n }} unit={U} /></div></td>
                  <td className="text-soft">{q ? `${pct(q.filled, q.n)} (${int(q.n)} ${U})` : "–"}</td><td><Pct f={{ k: x.reacted, n: x.reactN }} unit={U} /></td></tr>); })}</tbody>
            </table>
            {r.data.rows.some((x) => x.n < MIN_N || x.reactN < MIN_N) && <LowNote />}
          </section>
          <div className="mt-4 space-y-3">
            <More title="Bu tablo nasıl okunur?"><p className="max-w-[72ch] text-soft">Dolma oranı bölgeyi değil, fiyatın dolaşma eğilimini de ölçer: küçük ve yakın bölgeler rastgele veride de sık dolar. Tepki oranı, bölge kapanışla bozulmadan önceki geri dönüştür ve ortaya dokunan mumdan sonraki mumla başlar.</p><p className="mt-2 max-w-[72ch] text-soft">Bölgenin ortası, FVG için CE, Order Block için mean threshold demektir. &quot;Rastgele veri&quot; sütunu aynı kuralların yapay, yönsüz fiyatta verdiği orandır.</p></More>
            <More title="Ölçüm ayarları"><div className="flex flex-wrap gap-x-10 gap-y-3">
            <label className="flex items-center gap-3">Dolma süresi (saat)<Num value={P.zoneStatHours} min={0.25} max={72} step={0.25} onChange={(v) => update({ params: { zoneStatHours: v } })} /></label>
            <label className="flex items-center gap-3">Tepki (puan)<Num value={P.reactPoints} min={1} max={1000} step={1} onChange={(v) => update({ params: { reactPoints: v } })} /></label>
            <label className="flex items-center gap-3">Tepki penceresi (dk)<Num value={P.horizonMin} min={5} max={600} step={5} onChange={(v) => update({ params: { horizonMin: v } })} /></label>
            </div></More>
          </div>
        </div>
      )}
    </>
  );
}
