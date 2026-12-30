"use client";
import { useMemo } from "react";
import type { FullAnalysis } from "@/engine/analyze";
import { DayModel, describeEvent, dayModel, levelLive, LEVEL_PLAIN } from "@/engine/model";
import { refOf } from "@/engine/levels";
import { fmt, sessionTime } from "@/engine/time";
import { useApp } from "./providers";
import { price, pts } from "@/lib/format";
import Link from "next/link";

export function useDayModel(a: FullAnalysis | null, htf: FullAnalysis[], at: number) {
  const { s } = useApp();
  return useMemo(() => {
    if (!a) return null;
    // Endeks verisinde gece seansı hiç yoktur; seçili referans hiçbir günde oluşmuyorsa önceki güne bakılır.
    const J = s.params.judas, none = J.ref !== "pd" && a.days.every((d) => !refOf(d, J.ref));
    const m = dayModel(a, htf.find((h) => h.tf === "1h") ?? null, at, none ? { ...s.params, judas: { ...J, ref: "pd" } } : s.params, price), j = none && m?.steps.find((x) => x.key === "judas");
    if (j) j.text += " Bu veride gece seansı olmadığı için önceki günün yüksek ve düşüğüne bakıldı.";
    return m;
  }, [a, htf, at, s.params]);
}

/** En üstteki özet: fiyat, yön ve iki yandaki en yakın seviye. */
export function Summary({ a, m, at }: { a: FullAnalysis; m: DayModel; at: number }) {
  const near = (up: boolean) => a.levels.filter((l) => l.side === (up ? "high" : "low") && !/^(OLD|EQ)/.test(l.type) && levelLive(l, at) && (up ? l.price > m.price : l.price < m.price)).sort((x, y) => Math.abs(x.price - m.price) - Math.abs(y.price - m.price))[0];
  const i = a.days.findIndex((d) => d.day === m.day), prev = i > 0 ? a.bars[a.days[i - 1].end - 1].c : null, ch = prev === null ? null : m.price - prev;
  const up = near(true), down = near(false);
  const Cell = ({ t, v, sub, wide }: { t: string; v: string; sub: string; wide?: boolean }) => <div className={`${wide ? "max-sm:col-span-2" : ""} border-line lg:border-l lg:pl-6`}><dt className="text-sm text-soft">{t}</dt><dd className="mt-0.5 text-lg font-semibold">{v}</dd><dd className="text-sm text-soft">{sub}</dd></div>;
  const lv = (l: typeof up, no: string) => (l ? { v: LEVEL_PLAIN[l.type], sub: `${price(l.price)}, ${pts(Math.abs(l.price - m.price))} puan uzakta` } : { v: "Yok", sub: no });
  return (
    <dl className="panel mb-4 grid items-start gap-x-6 gap-y-5 grid-cols-2 lg:grid-cols-[1.3fr_1fr_1.2fr_1.2fr]">
      <div className="max-sm:col-span-2"><dt className="text-sm text-soft">Son fiyat</dt><dd className="text-[2.25rem] font-semibold leading-tight tracking-tight">{price(m.price)}</dd>
        {ch !== null && <dd className="text-sm"><span className={`font-semibold ${ch >= 0 ? "text-bull" : "text-bear"}`}>{ch >= 0 ? "+" : "−"}{price(Math.abs(ch))} puan</span> <span className="text-soft">önceki kapanışa göre</span></dd>}</div>
      <Cell wide t="Genel yön" v={m.bias === "bull" ? "Yukarı" : m.bias === "bear" ? "Aşağı" : "Belirsiz"} sub="1 saatlik grafiğe göre" />
      <Cell t="Üstteki en yakın seviye" {...lv(up, "Üstte alınmamış seviye kalmadı")} />
      <Cell t="Alttaki en yakın seviye" {...lv(down, "Altta alınmamış seviye kalmadı")} />
    </dl>
  );
}

const MARK = { ok: ["bg-bull text-panel", "✓", "Tamam"], wait: ["border border-line text-soft", "", "Bekleniyor"], no: ["bg-raise text-soft", "–", "Olmadı"], na: ["bg-raise text-soft", "?", "Veri yok"] } as const;
/** Günün kontrol listesi. Gerçekleşen adımın açıklaması görünür, diğerlerininki istenince açılır. */
export function Checklist({ m }: { m: DayModel }) {
  return (
    <section className="panel">
      <h2>Günün kontrol listesi</h2>
      <p className="mb-4 text-sm text-soft">Bir satıra tıklayınca nedeni açılır.</p>
      <ol>
        {m.steps.map((x, i) => (
          <li key={x.key} className="border-t border-line/70 first:border-0">
            <details>
              <summary className="grid list-none grid-cols-[24px_1fr_auto] items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                <span aria-hidden className={`grid size-6 place-items-center rounded-full text-sm font-semibold ${MARK[x.status][0]}`}>{MARK[x.status][1] || i + 1}</span>
                <span className="font-medium">{x.title}</span><span className="text-sm text-soft">{MARK[x.status][2]}</span>
              </summary>
              <p className="pb-3 pl-9 text-soft">{x.text}</p>
            </details>
          </li>
        ))}
      </ol>
      <p className="mt-3 border-t border-line pt-3 text-sm text-soft">Kuralların ne bulduğunu gösterir, işlem önerisi değildir.</p>
    </section>
  );
}

export function Levels({ a, m, at }: { a: FullAnalysis; m: DayModel; at: number }) {
  const { tz } = useApp();
  const rows = a.levels.filter((l) => l.from <= at && l.to >= sessionTime(m.day, "17:00") && l.from < sessionTime(m.day, "17:00") && !/^(OLD|EQ)/.test(l.type)).sort((x, y) => y.price - x.price);
  let put = false;
  if (!rows.length) return <p className="text-soft">Bu gün için referans seviye yok.</p>;
  const now = <tr key="px"><td className="!border-0 bg-raise font-semibold rounded-l-lg !pl-3">Şu anki fiyat</td><td className="num !border-0 bg-raise font-semibold">{price(m.price)}</td><td className="!border-0 bg-raise" /><td className="!border-0 bg-raise rounded-r-lg" /></tr>;
  const body = rows.flatMap((l) => {
    const out = [];
    if (!put && l.price < m.price) { put = true; out.push(now); }
    const sw = l.sweptTs && l.sweptTs <= at, br = l.brokenTs && l.brokenTs <= at, open = l.side === "open";
    out.push(<tr key={l.id} className={sw || br || open ? "text-soft" : ""}><td className="!pl-3">{LEVEL_PLAIN[l.type]}</td><td className="num">{price(l.price)}</td><td className="num text-soft">{pts(l.price - m.price)}</td><td>{open ? "Açılış fiyatı" : sw ? `Alındı ${fmt(l.sweptTs!, tz)}` : br ? `Kırıldı ${fmt(l.brokenTs!, tz)}` : <span className="font-medium">Alınmadı</span>}</td></tr>);
    return out;
  });
  if (!put) body.push(now);
  return <div className="scroll"><table className="tbl max-w-3xl min-w-[26rem]"><thead><tr><th className="!pl-3">Seviye</th><th className="num">Fiyat</th><th className="num">Uzaklık (puan)</th><th>Durum</th></tr></thead><tbody>{body}</tbody></table></div>;
}

export function EventFeed({ a, m, at, onPick }: { a: FullAnalysis; m: DayModel; at: number; onPick?: (ts: number) => void }) {
  const { tz } = useApp(), from = sessionTime(m.day, "18:00");
  const ev = a.events.filter((e) => e.ts <= at && e.ts > from && (e.type === "mss" || e.type === "smt" || e.type === "cisd" || (e.type === "sweep" && !/^(OLD|EQ)/.test(e.refLabel ?? "")))).slice(-60).reverse();
  if (!ev.length) return <p className="text-soft">Bu işlem gününde henüz olay yok.</p>;
  return (
    <ol className="scroll max-h-[420px] max-w-3xl">
      {ev.map((e) => {
        const body = <><span className="text-soft">{fmt(e.ts, tz)}</span><span><i aria-hidden className={`mr-2 inline-block size-2 rounded-full ${e.dir === "bull" ? "bg-bull" : "bg-bear"}`} />{describeEvent(e, price)}</span></>, cls = "grid w-full grid-cols-[52px_1fr] gap-2 py-2 text-left";
        return <li key={e.id} className="border-b border-line/60 last:border-0">{onPick ? <button title="Grafikte göster" onClick={() => onPick(e.t)} className={`${cls} hover:bg-raise`}>{body}</button> : <div className={cls}>{body}</div>}</li>;
      })}
    </ol>
  );
}
export const DayLink = ({ day, ts, children }: { day: string; ts?: number; children: React.ReactNode }) => <Link className="link" href={`/grafik?day=${day}${ts ? `&ts=${ts}` : ""}`}>{children}</Link>;
