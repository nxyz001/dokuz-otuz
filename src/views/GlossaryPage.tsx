"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers";
import { Head, Seg, SourceNote } from "@/components/ui";
import { useAnalysis } from "@/lib/useData";
import type { FullAnalysis } from "@/engine/analyze";
import { fmt, tradingDay } from "@/engine/time";
import { Example, TERMS } from "./glossary";

function Mini({ a, x, name }: { a: FullAnalysis; x: Example; name: string }) {
  const W = 420, H = 190, P = 12, bars = a.bars.slice(x.from, x.to + 1), n = bars.length;
  const ps = [...(x.box ?? []).flatMap((b) => [b.top, b.bottom]), ...(x.lines ?? []).flatMap((l) => [l.p0, l.p1])];
  const hi = Math.max(...bars.map((b) => b.h), ...ps), lo = Math.min(...bars.map((b) => b.l), ...ps), y = (p: number) => P + ((hi - p) / (hi - lo || 1)) * (H - 2 * P), w = W / n, X = (i: number) => (i - x.from + 0.5) * w;
  const cl = (v: number) => Math.max(0, Math.min(W, v));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg bg-bg" role="img" aria-label={`${name} için gerçek mumlardan örnek`}>
      {x.box?.map((b, i) => <g key={i}><rect x={cl(X(b.i0) - w / 2)} y={y(b.top)} width={Math.max(2, cl(X(b.i1)) - cl(X(b.i0) - w / 2))} height={Math.max(2, y(b.bottom) - y(b.top))} style={{ fill: b.color }} opacity={0.32} />{b.mid && <line x1={cl(X(b.i0))} x2={cl(X(b.i1))} y1={y(b.mid)} y2={y(b.mid)} style={{ stroke: b.color }} strokeDasharray="4 3" />}</g>)}
      {x.vline && <g><line x1={X(x.vline.i) - w / 2} x2={X(x.vline.i) - w / 2} y1={0} y2={H} stroke="var(--bell)" strokeWidth={1.5} /><text x={X(x.vline.i) + 2} y={H - 5} fontSize={12} fill="var(--ink)">{x.vline.label}</text></g>}
      {bars.map((b, i) => { const c = (i + 0.5) * w, up = b.c >= b.o, col = up ? "var(--bull)" : "var(--bear)"; return <g key={b.t} style={{ stroke: col, fill: col }}><line x1={c} x2={c} y1={y(b.h)} y2={y(b.l)} /><rect x={c - w * 0.32} width={w * 0.64} y={y(Math.max(b.o, b.c))} height={Math.max(1, Math.abs(y(b.o) - y(b.c)))} /></g>; })}
      {x.lines?.map((l, i) => { const right = X(l.i0) > W * 0.6; return <g key={i}><line x1={cl(X(l.i0))} x2={cl(X(l.i1))} y1={y(l.p0)} y2={y(l.p1)} style={{ stroke: l.color }} strokeWidth={2} /><text x={right ? cl(X(l.i1)) : cl(X(l.i0))} textAnchor={right ? "end" : "start"} y={Math.max(12, y(Math.max(l.p0, l.p1)) - 5)} fontSize={12} fill="var(--ink)" stroke="var(--bg)" strokeWidth={3} paintOrder="stroke">{l.label}</text></g>; })}
      {x.dots?.map((d, i) => { const yy = y(d.price) + (d.up ? 7 : -7), cx = X(d.i); return <g key={i}><path d={d.up ? `M${cx} ${yy - 4}l5 8h-10z` : `M${cx} ${yy + 4}l5 -8h-10z`} fill={d.up ? "var(--bull)" : "var(--bear)"} /><text x={Math.min(W - 40, Math.max(40, cx))} y={d.up ? Math.min(H - 3, yy + 17) : Math.max(11, yy - 8)} textAnchor="middle" fontSize={12} fill="var(--ink)" stroke="var(--bg)" strokeWidth={3} paintOrder="stroke">{d.label}</text></g>; })}
    </svg>
  );
}

export function GlossaryPage() {
  const { s, inst, tz } = useApp(), [tf, setTf] = useState<"1m" | "5m">("5m"), [q, setQ] = useState("");
  const d = useAnalysis(inst, tf, s.params, s.source[inst]);
  const ex = useMemo(() => new Map(d.a ? TERMS.map((t) => [t.id, t.find?.(d.a!, s.params) ?? null] as const) : []), [d.a, s.params]);
  const k = q.toLocaleLowerCase("tr"), list = TERMS.filter((t) => !k || `${t.name} ${t.text}`.toLocaleLowerCase("tr").includes(k)), groups = [...new Set(list.map((t) => t.group))];
  return (
    <>
      <Head title="Sözlük" right={<><input type="search" className="field" aria-label="Terim ara" placeholder="Terim ara" value={q} onChange={(e) => setQ(e.target.value)} /><Seg label="Örneklerin zaman dilimi" value={tf} onChange={setTf} options={[["5m", "5 dk örnek"], ["1m", "1 dk örnek"]]} /></>}>
        <p>Sitede geçen terimlerin kısa açıklamaları. Çoğunun yanında gerçek grafikten bir örnek var.</p><SourceNote label={d.main?.label} note={d.error ?? d.main?.note} />
      </Head>
      {!list.length && <p className="panel text-soft">Eşleşen terim yok.</p>}
      {groups.map((g) => (
        <section key={g} className="panel mb-4"><h2 className="mb-2">{g}</h2>
          {list.filter((t) => t.group === g).map((t) => { const x = ex.get(t.id); return (
            <article key={t.id} id={t.id} className="border-t border-line/70 py-4 first-of-type:border-0">
              <h3>{t.name}</h3><p className="mt-1 max-w-[72ch]">{t.text}</p>
              {(t.rule || t.find) && <details className="more mt-2"><summary>{x ? "Örneği ve kuralı göster" : t.rule ? "Kuralı göster" : "Örnek"}</summary>
                <div className="grid items-start gap-x-10 gap-y-3 pt-3 lg:grid-cols-[420px_minmax(0,1fr)]">
                  {x && d.a ? <Mini a={d.a} x={x} name={t.name} /> : t.find && <p className="text-soft">{d.loading ? "Örnek aranıyor." : "Eldeki veride örnek bulunamadı."}</p>}
                  <div className="max-w-[60ch] text-soft">{t.rule && <p>Kural: {t.rule}</p>}{x && <p className="mt-2">Örnek {fmt(x.ts, tz, "dmhm")}. <Link className="link" href={`/grafik?tf=${tf}&day=${tradingDay(x.ts)}&ts=${x.ts}`}>Grafikte aç</Link></p>}</div>
                </div></details>}
            </article>); })}
        </section>
      ))}
      <p className="text-sm text-soft">Bu kavramlar yoruma dayanır; kalıcı bir avantaj sağladıklarına dair bağımsız kanıt zayıftır.</p>
    </>
  );
}
