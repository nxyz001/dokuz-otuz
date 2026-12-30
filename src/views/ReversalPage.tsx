"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp, useSaved } from "@/components/providers";
import { Num } from "@/components/ParamFields";
import { Head, LowNote, MIN_N, Pct, Seg, SourceNote, State, Tabs } from "@/components/ui";
import { getJson, useFetch } from "@/lib/useData";
import type { ReversalRow } from "@/engine/stats";
import { Frac, median } from "@/engine/summary";
import { levelLabel, LEVEL_PLAIN } from "@/engine/model";
import { fmt, tradingDay } from "@/engine/time";
import { price, pts } from "@/lib/format";

interface Res { label: string; note: string | null; rows: ReversalRow[]; hasPeer: boolean }
export function ReversalPage() {
  const { s, inst, tz, update } = useApp(), router = useRouter(), saved = useSaved(), P = s.params;
  const [tf, setTf] = useState<"1m" | "5m" | "15m">("5m"), [f, setF] = useState({ dir: "", level: "ref", fvg: false, disp: false, smt: false }), [lim, setLim] = useState(40);
  const r = useFetch<Res>(`${inst}|${tf}|${saved}|${s.source[inst]}`, () => getJson(`/api/reversals?inst=${inst}&tf=${tf}&days=${tf === "1m" ? 35 : 60}`));
  const rows = useMemo(() => (r.data?.rows ?? []).filter((x) => (!f.dir || x.dir === f.dir) && (f.level === "all" || !/^(OLD|EQ)/.test(x.level)) && (!f.fvg || x.tapTs) && (!f.disp || x.displacement) && (!f.smt || x.smt)).reverse(), [r.data, f]);
  const done = rows.filter((x) => x.complete), rate = (g: (x: ReversalRow) => boolean): Frac => { const y = done.filter(g); return { k: y.filter((x) => x.hitTarget).length, n: y.length }; };
  const Line = ({ l, g }: { l: string; g: (x: ReversalRow) => boolean }) => { const y = done.filter(g); return <tr><td>{l}</td><td>{y.length ? <Pct f={{ k: y.filter((x) => x.mfe > x.mae).length, n: y.length }} unit="dönüş" /> : "–"}</td><td><Pct f={rate(g)} unit="dönüş" /></td><td className="num">{y.length ? `${pts(median(y.map((x) => x.mfe))!)} / ${pts(median(y.map((x) => x.mae))!)}` : "–"}</td></tr>; };
  const chk = (k: "fvg" | "disp" | "smt", l: string) => <label className="flex items-center gap-2 pb-2"><input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />{l}</label>;
  const main = { k: done.filter((x) => x.mfe > x.mae).length, n: done.length };
  return (
    <>
      <Head title="Dönüş tarayıcı" right={<Seg label="Zaman dilimi" value={tf} onChange={setTf} options={[["1m", "1 dk"], ["5m", "5 dk"], ["15m", "15 dk"]]} />}>
        <p>Fiyatın bir seviyeyi alıp ters yöne döndüğü anlar (reversal): önce süpürme, ardından MSS, ardından FVG&apos;ye dönüş.</p><SourceNote label={r.data?.label} note={r.data?.note} />
      </Head>
      {!r.data ? <State loading={!r.error} error={r.error} onRetry={r.reload} /> : (
        <>
          <section className="panel mb-4">
            <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
              <div><h2 className="mb-3 text-base font-medium">Lehte gidiş, aleyhte gidişten büyüktü</h2><Pct f={main} big unit="dönüş" /><p className="mt-2 text-sm text-soft">Asıl ölçü budur. %50 civarı, yazı tura demektir.</p></div>
              <div><h2 className="mb-3 text-base font-medium">Dönüşten sonra {P.targetPoints} puan gitti</h2><Pct f={rate(() => true)} big unit="dönüş" /><p className="mt-2 text-sm text-soft">Piyasa oynaksa bu oran tek başına da yüksek çıkar.</p></div>
            </div>
          </section>
          <Tabs label="Tarayıcı ayrıntıları" items={[
            { id: "liste", title: `Dönüş listesi (${rows.length})`, body: () => <>
              <div className="mb-4 flex flex-wrap items-end gap-x-5 gap-y-3">
                <label>Yön<br /><select className="field" value={f.dir} onChange={(e) => setF({ ...f, dir: e.target.value })}><option value="">Hepsi</option><option value="bull">Yükseliş</option><option value="bear">Düşüş</option></select></label>
                <label>Alınan seviye<br /><select className="field" value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="ref">Yalnızca ana seviyeler</option><option value="all">Eşit ve eski tepe/dipler dahil</option></select></label>
                {chk("fvg", "FVG'ye dönüş oldu")}{chk("disp", "Displacement var")}{chk("smt", "SMT var")}
              </div>
              {!rows.length ? <p className="text-soft">Bu seçimlerle dönüş yok. Süzgeci gevşet ya da başka bir zaman dilimi seç.</p> : <div className="scroll"><table className="tbl min-w-[820px]">
                <thead><tr><th>Zaman</th><th>Yön</th><th>Alınan seviye</th><th>Teyitler</th><th>FVG ve dönüş saati</th><th className="num" title="MFE / MAE, puan">Lehte / aleyhte</th></tr></thead>
                <tbody>{rows.slice(0, lim).map((x) => (
                  <tr key={x.id} className="go" title={`MSS ${price(x.mssPrice)}, seviye ${x.excessTicks} tick aşıldı`} onClick={() => router.push(`/grafik?tf=${tf}&day=${tradingDay(x.mssTs)}&ts=${x.mssTs}`)}>
                    <td><button className="link whitespace-nowrap">{fmt(x.mssTs, tz, "dmhm")}</button></td><td className={`font-medium ${x.dir === "bull" ? "text-bull" : "text-bear"}`}>{x.dir === "bull" ? "Yükseliş" : "Düşüş"}</td>
                    <td>{LEVEL_PLAIN[x.level as keyof typeof LEVEL_PLAIN] ?? levelLabel(x.level)} <span className="text-sm text-soft">{price(x.levelPrice)}{x.turtle ? ", Turtle Soup" : ""}</span></td><td>{[x.displacement && "Displacement", x.cisd && "CISD", x.smt && "SMT"].filter(Boolean).join(", ") || <span className="text-soft">Yok</span>}</td>
                    <td>{x.fvgTop ? <>{price(x.fvgBottom!)} – {price(x.fvgTop)} <span className="text-sm text-soft">{x.tapTs ? fmt(x.tapTs, tz) : "dönülmedi"}</span></> : <span className="text-soft">Yok</span>}</td><td className="num">{x.complete ? `${pts(x.mfe)} / ${pts(x.mae)}` : <span className="text-soft">Sürüyor</span>}</td></tr>
                ))}</tbody></table>{rows.length > lim && <button className="btn mt-4" onClick={() => setLim(lim + 100)}>Daha fazla göster</button>}</div>}
              <p className="mt-4 text-sm text-soft">Bir satıra tıklayınca grafikte o an açılır.</p></> },
            { id: "kosul", title: "Koşullara göre", body: () => <div className="scroll">
              <table className="tbl min-w-[640px]"><thead><tr><th>Koşul</th><th>Lehte &gt; aleyhte</th><th>{P.targetPoints} puana ulaştı</th><th className="num">Ortanca lehte / aleyhte (puan)</th></tr></thead><tbody>
                <Line l="Tümü" g={() => true} /><Line l="Displacement ile" g={(x) => x.displacement} /><Line l="Displacement olmadan" g={(x) => !x.displacement} />
                {r.data!.hasPeer && <><Line l={`SMT var (${P.smtPeer})`} g={(x) => x.smt} /><Line l="SMT yok" g={(x) => !x.smt} /></>}
                <Line l="FVG'ye dönüş olan" g={(x) => !!x.tapTs} /><Line l="FVG'ye dönüş olmayan" g={(x) => !x.tapTs} /></tbody></table>
              {!r.data!.hasPeer && <p className="mt-3 text-bell">{P.smtPeer} verisi bulunamadı, SMT karşılaştırması yapılamıyor.</p>}
              <LowNote /></div> },
            { id: "olcum", title: "Ölçüm ayarları", body: () => <div className="max-w-xl space-y-3">
              <label className="flex items-center justify-between gap-3">Hedef (puan)<Num value={P.targetPoints} min={1} max={1000} step={1} onChange={(v) => update({ params: { targetPoints: v } })} /></label>
              <label className="flex items-center justify-between gap-3">Dönüşten sonra bakılan süre (dk)<Num value={P.horizonMin} min={5} max={600} step={5} onChange={(v) => update({ params: { horizonMin: v } })} /></label>
              <label className="flex items-center justify-between gap-3">FVG&apos;ye dönüş için beklenen süre (dk)<Num value={P.scanReturnMin} min={1} max={600} step={1} onChange={(v) => update({ params: { scanReturnMin: v } })} /></label>
              <p className="pt-2 text-soft">Lehte (MFE) ve aleyhte (MAE) gidiş, FVG&apos;ye dönüş mumunun kapanışından ölçülür; dönüş yoksa MSS kapanışından.</p></div> },
          ]} />
          {main.n < MIN_N && <LowNote />}
        </>
      )}
    </>
  );
}
