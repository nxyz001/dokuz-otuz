"use client";
import { useMemo, useState } from "react";
import type { FullAnalysis } from "@/engine/analyze";
import { dealingRange, oteOf, rangePos, ZONE_STATE_LABEL } from "@/engine/zones";
import { lastIdx, LEVEL_PLAIN, MatrixRow, pdMatrix } from "@/engine/model";
import type { Params } from "@/engine/params";
import { useApp } from "./providers";
import { pct, price, pts } from "@/lib/format";

const dot = (t: string) => (/fvg|bpr/.test(t) ? "bg-fvg" : /ob|propulsion/.test(t) ? "bg-ob" : /breaker|mitigation/.test(t) ? "bg-breaker" : "bg-soft");
const MODES: [Params["rangeMode"], string][] = [["swing", "Son hareket"], ["day", "Bugün"], ["prevDay", "Önceki gün"], ["overnight", "Gece"], ["manual", "Elle çizilen"]];
const SHOW = 5;

function Side({ title, rows, empty }: { title: string; rows: MatrixRow[]; empty: string }) {
  const [all, setAll] = useState(false);
  return (
    <div className="min-w-0">
      <h3 className="border-b border-line pb-2">{title}</h3>
      {!rows.length ? <p className="py-3 text-soft">{empty}</p> : (
        <ul>{(all ? rows : rows.slice(0, SHOW)).map((x) => (
          <li key={x.key} className="grid grid-cols-[10px_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-line/60 py-2 last:border-0">
            <i className={`size-2.5 self-center rounded-[2px] ${dot(x.type)}`} />
            <span className="min-w-0"><span className="font-medium">{x.type === "old" ? LEVEL_PLAIN[x.dir === "bear" ? "OLD_H" : "OLD_L"] : x.label}</span> <span className="text-sm text-soft">{[x.tf, x.type !== "old" && ZONE_STATE_LABEL[x.state as keyof typeof ZONE_STATE_LABEL].toLocaleLowerCase("tr")].filter(Boolean).join(", ")}</span></span>
            <span className="text-right"><span className="whitespace-nowrap">{x.top === x.bottom ? price(x.top) : `${price(x.bottom)} – ${price(x.top)}`}</span><span className={`block text-sm ${x.inside ? "font-semibold text-accent" : "text-soft"}`}>{x.inside ? "fiyat içinde" : `${pts(x.dist)} puan`}</span></span>
          </li>
        ))}</ul>
      )}
      {rows.length > SHOW && <button className="link mt-2" onClick={() => setAll(!all)}>{all ? "Yalnızca en yakınlar" : `${rows.length - SHOW} tane daha`}</button>}
    </div>
  );
}

/** PD Array Matrix: fiyatın üstündeki ve altındaki aktif bölgeler, en yakın olan önce. */
export function Matrix({ a, htf, at }: { a: FullAnalysis; htf: FullAnalysis[]; at: number }) {
  const { s, update } = useApp(), i = lastIdx(a, at), px = a.bars[i]?.c;
  const r = useMemo(() => dealingRange(a.bars, a.rangeSwings, a.days, i, s.params), [a, i, s.params]);
  const m = useMemo(() => (r && px ? pdMatrix([...a.zones.filter((z) => z.type !== "vi"), ...htf.flatMap((h) => h.zones.filter((z) => z.type !== "vi" && z.type !== "ndog" && z.type !== "nwog"))], a.levels, r, px, at, s.freshOnly) : null), [a, htf, r, px, at, s.freshOnly]);
  const pos = m ? Math.min(1, Math.max(0, m.pos)) : 0;
  return (
    <div className="@container">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        {r && m ? (
          <div className="min-w-0 flex-1 basis-80">
            <p>Fiyat, aralığın <strong>{pct(rangePos(r, px), 1)}</strong> yüksekliğinde: <strong>{m.pos > 0.5 ? "pahalı taraf (premium)" : "ucuz taraf (discount)"}</strong></p>
            <div className="relative mt-3 flex h-1.5 gap-0.5" aria-hidden><i className="flex-1 rounded-l-full bg-bull/45" /><i className="flex-1 rounded-r-full bg-bear/45" /><i className="absolute -top-1 h-3.5 w-1 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${pos * 100}%` }} /></div>
            <div className="mt-1.5 flex justify-between text-sm text-soft"><span>{price(r.low)}</span><span>Orta {price(oteOf(r).eq)}</span><span>{price(r.high)}</span></div>
          </div>
        ) : <p className="text-soft">{s.params.rangeMode === "manual" ? "Grafik sayfasında \"Aralık çiz\" ile iki fiyat seç." : "Bu aralık için yeterli veri yok."}</p>}
        <label className="flex items-center gap-2 text-soft">Aralık<select className="field" value={s.params.rangeMode} onChange={(e) => update({ params: { rangeMode: e.target.value as Params["rangeMode"] } })}>{MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      {m && <div className="grid gap-x-12 gap-y-6 @2xl:grid-cols-2">
        <Side title="Fiyatın üstünde" rows={[...m.above].reverse()} empty="Üstte aktif bölge yok." />
        <Side title="Fiyatın altında" rows={m.below} empty="Altta aktif bölge yok." />
      </div>}
    </div>
  );
}
