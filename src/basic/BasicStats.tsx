"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useApp, useSaved } from "@/components/providers";
import { MIN_N, SourceNote, State } from "@/components/ui";
import { getJson, useFetch } from "@/lib/useData";
import type { OpenRow } from "@/engine/openstats";
import { OpenSummary, summarize } from "@/engine/summary";
import type { RefSet } from "@/engine/params";
import { addDays, AYLAR, fmtDay, weekday } from "@/engine/time";
import { pct } from "@/lib/format";

interface Res { label: string; note: string | null; rows: OpenRow[]; random: Record<RefSet, OpenSummary> }
const REF: Record<RefSet, string> = { on: "gecenin en yüksek ya da en düşük fiyatını", r915: "açılıştan önceki 15 dakikanın en yüksek ya da en düşük fiyatını", pm: "sabahın en yüksek ya da en düşük fiyatını", pd: "önceki günün en yüksek ya da en düşük fiyatını", asia: "Asya seansının en yüksek ya da en düşük fiyatını", london: "Londra seansının en yüksek ya da en düşük fiyatını" };
type Kind = "back" | "stay" | "none";
// \uFE0E: iPhone oku emojiye çevirmesin
const KIND: Record<Kind, [string, string, string]> = { back: ["Geçti, sonra döndü", "bg-accent text-panel", "↩\uFE0E"], stay: ["Geçti, dönmedi", "bg-accent/20 text-ink", "→"], none: ["Geçmedi", "bg-panel text-soft ring-1 ring-inset ring-line", ""] };
const kind = (r: OpenRow): Kind => (r.sweepTs ? (r.reversal ? "back" : "stay") : "none");

/** 9:30 istatistiğinin tek cümlelik ve takvimli hali. Hesap ayrıntılı sayfayla aynıdır. */
export function BasicStats() {
  const { s, inst } = useApp(), saved = useSaved(), J = s.params.judas;
  const r = useFetch<Res>(`${inst}|5m|${saved}|${s.source[inst]}`, () => getJson(`/api/open-stats?inst=${inst}&tf=5m`));
  const ref: RefSet = r.data && !r.data.rows.some((x) => x.ref === J.ref && x.refHigh !== null) ? "pd" : J.ref;
  const rows = useMemo(() => (r.data?.rows ?? []).filter((x) => x.ref === ref && x.refHigh !== null), [r.data, ref]);
  const weeks = useMemo(() => { const m = new Map<string, Map<number, OpenRow>>(); for (const x of rows) { const w = addDays(x.day, 1 - weekday(x.day)); m.set(w, (m.get(w) ?? new Map()).set(weekday(x.day), x)); } return [...m].sort(([p], [q]) => (p < q ? -1 : 1)); }, [rows]);
  const swept = rows.filter((x) => x.sweepTs).length, back = rows.filter((x) => kind(x) === "back").length, rnd = r.data ? r.data.random[ref].reversedOfSwept : null, sum = summarize(rows);
  return (
    <>
      <div className="mb-5"><h1>İstatistik</h1><div className="mt-1 text-soft"><p>Borsa açılınca fiyat önce bir seviyeyi geçip sonra ters yöne dönüyor mu?</p><SourceNote label={r.data?.label} note={r.data?.note} /></div></div>
      {!r.data ? <State loading={!r.error} error={r.error} onRetry={r.reload} /> : !rows.length ? <State /> : <>
        <section className="panel !px-7 !py-7 max-sm:!px-5">
          <p className="max-w-[34ch] text-[1.75rem] font-semibold leading-snug tracking-tight max-sm:text-[1.4rem]">Son {rows.length} günden <span className="text-accent">{swept} tanesinde</span> fiyat seviyeyi geçti. Bunlardan <span className="text-accent">{back} tanesinde</span> geri döndü.</p>
          <div className="mt-6 flex h-9 max-w-3xl gap-[2px] overflow-hidden rounded-lg" role="img" aria-label={`${back} gün geçti ve döndü, ${swept - back} gün geçti ve dönmedi, ${rows.length - swept} gün geçmedi`}>
            {([["back", back], ["stay", swept - back], ["none", rows.length - swept]] as [Kind, number][]).map(([k, n]) => n > 0 && <span key={k} style={{ flexGrow: n, flexBasis: 0 }} className={`grid place-items-center font-semibold ${KIND[k][1]}`}>{n}</span>)}
          </div>
          <p className="mt-6 max-w-[68ch] text-soft">Dönüş oranı {pct(sum.reversedOfSwept.k, sum.reversedOfSwept.n)} ({sum.reversedOfSwept.n} gün). Tamamen rastgele bir fiyatta aynı kural {rnd ? pct(rnd.k, rnd.n) : "–"} veriyor. İki sayı birbirine yakınsa kuralın bir üstünlüğü yok demektir.{sum.reversedOfSwept.n < MIN_N && <strong className="font-semibold text-bell"> Seviyenin geçildiği gün sayısı {MIN_N}&apos;dan az, bu yüzden oran henüz güvenilir değil.</strong>}</p>
          <p className="mt-2 max-w-[68ch] text-soft">Seviye derken açılıştan sonraki ilk {J.windowMin} dakikada {REF[ref]} geçmesine bakılır.</p>
        </section>
        <section className="mt-9">
          <h2 className="text-xl">Gün gün</h2>
          <div className="mb-4 mt-1 flex flex-wrap items-center justify-between gap-x-8 gap-y-3"><p className="text-soft">Bir gün seç, o günün grafiği açılsın.</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-1">{(["back", "stay", "none"] as Kind[]).map((k) => <li key={k} className="flex items-center gap-2"><span aria-hidden className={`grid size-5 place-items-center rounded text-sm font-bold ${KIND[k][1]}`}>{KIND[k][2]}</span>{KIND[k][0]}</li>)}</ul></div>
          <div className="grid max-w-3xl grid-cols-[repeat(5,minmax(0,1fr))] gap-1.5">
            {["Pzt", "Sal", "Çar", "Per", "Cum"].map((x) => <span key={x} className="pb-1 text-sm text-soft">{x}</span>)}
            {weeks.flatMap(([w, m]) => [1, 2, 3, 4, 5].map((n) => { const x = m.get(n); if (!x) return <span key={w + n} aria-hidden />; const [t, cls, sign] = KIND[kind(x)];
              return <Link key={w + n} href={`/grafik?day=${x.day}`} title={`${fmtDay(x.day)}: ${t}`} aria-label={`${fmtDay(x.day)}: ${t}`} className={`flex h-12 items-center justify-between rounded-lg px-3 font-semibold hover:outline hover:outline-2 hover:outline-accent max-sm:px-2 ${cls}`}><span>{Number(x.day.slice(8))}<span className="ml-1 text-sm font-normal max-sm:hidden">{AYLAR[Number(x.day.slice(5, 7)) - 1]}</span></span><span aria-hidden>{sign}</span></Link>; }))}
          </div>
        </section></>}
    </>
  );
}
