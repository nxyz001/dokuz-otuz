"use client";
import { useState } from "react";
import { int } from "@/lib/format";

/** HOD yukarı, LOD aşağı uzanan, 15 dakikalık dilimli ayna histogram. */
export function MirrorHistogram({ bins, n }: { bins: { label: string; sub: string; up: number; down: number }[]; n: number }) {
  const [h, setH] = useState<number | null>(null), max = Math.max(1, ...bins.flatMap((b) => [b.up, b.down]));
  const every = bins.length > 40 ? 8 : 2, b = h !== null ? bins[h] : null, p = (x: number) => (n ? Math.round((x / n) * 100) : 0);
  return (
    <figure>
      <div className="mb-2 flex flex-wrap items-center gap-5"><span className="flex items-center gap-2"><i className="size-2.5 rounded-[2px] bg-bull" />Günün yükseği</span><span className="flex items-center gap-2"><i className="size-2.5 rounded-[2px] bg-bear" />Günün düşüğü</span>
        <span className="min-h-6 text-soft" aria-live="polite">{b ? <><strong className="text-ink">{b.label}</strong> ({b.sub} New York): yüksek %{p(b.up)}, {int(b.up)} gün; düşük %{p(b.down)}, {int(b.down)} gün.</> : `${int(n)} gün. Dilimlerin üzerine gel.`}</span></div>
      <div className="flex h-64" onMouseLeave={() => setH(null)}>
        <div className="flex w-10 flex-col justify-between pr-2 text-right text-[12px] text-soft"><span>%{p(max)}</span><span>0</span><span>%{p(max)}</span></div>
        <div className="grid flex-1 border-y border-line" style={{ gridTemplateColumns: `repeat(${bins.length}, minmax(0,1fr))` }}>
          {bins.map((x, i) => (
            <div key={i} onMouseEnter={() => setH(i)} className={`flex flex-col items-center px-px ${h === i ? "bg-raise" : ""}`}>
              <div className="flex h-1/2 w-full items-end justify-center border-b border-soft"><i className="block w-full max-w-6 rounded-t-[4px] bg-bull" style={{ height: `${(x.up / max) * 96}%` }} /></div>
              <div className="flex h-1/2 w-full items-start justify-center"><i className="block w-full max-w-6 rounded-b-[4px] bg-bear" style={{ height: `${(x.down / max) * 96}%` }} /></div>
            </div>
          ))}
        </div>
      </div>
      <div className="ml-10 grid text-[12px] text-soft" style={{ gridTemplateColumns: `repeat(${bins.length}, minmax(0,1fr))` }}>{bins.map((x, i) => <span key={i} className="w-0 whitespace-nowrap">{i % every === 0 ? x.label : ""}</span>)}</div>
      <details className="more mt-3"><summary>Tablo olarak göster</summary>
        <div className="scroll max-h-72"><table className="tbl max-w-md"><thead><tr><th>Dilim</th><th>New York</th><th className="num">HOD</th><th className="num">LOD</th></tr></thead><tbody>{bins.map((x) => <tr key={x.sub}><td>{x.label}</td><td>{x.sub}</td><td className="num">{x.up}</td><td className="num">{x.down}</td></tr>)}</tbody></table></div></details>
    </figure>
  );
}
