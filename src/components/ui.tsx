"use client";
import { useId, useState } from "react";
import { Frac } from "@/engine/summary";
import { int, pct } from "@/lib/format";
import { LAYERS, LAYER_LABEL, Layer } from "@/lib/settings";
import { useApp } from "./providers";

export function Seg<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>;
}

/** Bir seferde tek bölüm gösterir. Kapalı bölümler çizilmez. */
export function Tabs({ items, label, bare, start }: { items: readonly { id: string; title: string; body: () => React.ReactNode }[]; label: string; bare?: boolean; start?: string }) {
  const [cur, setCur] = useState(start ?? items[0].id), id = useId(), on = items.find((x) => x.id === cur) ?? items[0];
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return;
    e.preventDefault(); const n = items[(items.indexOf(on) + d + items.length) % items.length]; setCur(n.id); document.getElementById(`${id}-${n.id}`)?.focus();
  };
  return (
    <section className={bare ? "" : "panel !pt-2"}>
      <div className="tabs" role="tablist" aria-label={label} onKeyDown={key}>
        {items.map((x) => <button key={x.id} id={`${id}-${x.id}`} role="tab" type="button" aria-selected={x === on} aria-controls={`${id}-body`} tabIndex={x === on ? 0 : -1} onClick={() => setCur(x.id)}>{x.title}</button>)}
      </div>
      <div id={`${id}-body`} role="tabpanel" aria-labelledby={`${id}-${on.id}`} className="pt-5">{on.body()}</div>
    </section>
  );
}
export const More = ({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) => <details className={`more ${className}`}><summary>{title}</summary><div className="pt-3">{children}</div></details>;

export const MIN_N = 30;
/** Yüzde her zaman örneklem sayısıyla birlikte; 30'dan azsa sayı yıldızla işaretlenir (bkz. LowNote). */
export function Pct({ f, big, unit = "gün" }: { f: Frac; big?: boolean; unit?: string }) {
  const low = f.n < MIN_N;
  return (
    <span className="whitespace-nowrap">
      <span className={big ? "text-[2.5rem] font-semibold leading-none tracking-tight" : "font-semibold"}>{pct(f.k, f.n)}</span>{" "}
      <span className={`text-sm ${low ? "text-bell" : "text-soft"}`} title={low ? `Yalnızca ${f.n} ${unit}: bu oran güvenilir değildir` : `${f.k} / ${f.n} ${unit}`}>{int(f.n)} {unit}{low && "*"}</span>
    </span>
  );
}
export const LowNote = () => <p className="mt-4 text-sm text-bell">* {MIN_N}&apos;dan az örnek. Bu oranlar henüz güvenilir değildir.</p>;

export function Head({ title, children, right }: { title: string; children?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div><h1>{title}</h1>{children && <div className="mt-1 max-w-[68ch] text-soft">{children}</div>}</div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}
/** Kaynak adı yalnızca gerçek veri değilse ya da sorun varsa öne çıkar. */
export function SourceNote({ label, note }: { label?: string; note?: string | null }) {
  if (note) return <p role="status" className="mt-1 text-bell">{note}</p>;
  return label && !label.startsWith("Yahoo Finance") ? <p className="mt-1">Veri: {label}.</p> : null;
}
export function State({ loading, error, onRetry, h = "h-[420px]" }: { loading?: boolean; error?: string | null; onRetry?: () => void; h?: string }) {
  return (
    <div className={`panel grid ${h} place-items-center text-center`}>
      {error ? <div role="alert"><p>{error}</p>{onRetry && <button className="btn mt-3" onClick={onRetry}>Yeniden dene</button>}</div> : loading ? <p role="status" className="text-soft">Veri yükleniyor. İlk açılışta birkaç saniye sürebilir.</p> : <p className="text-soft">Bu aralıkta veri yok. Başka bir gün veya veri kaynağı seç.</p>}
    </div>
  );
}

export function ViewSwitch() {
  const { s, update } = useApp();
  return <Seg label="Grafik görünümü" value={s.view} onChange={(v) => update({ view: v })} options={[["simple", "Sade"], ["full", "Ayrıntılı"]]} />;
}
const KEY: Partial<Record<Layer, string>> = { fvg: "bg-fvg", ob: "bg-ob", breaker: "bg-breaker", ote: "bg-bell" };
/** Ayrıntılı görünümde çizilecekler. Sade görünümde seçim yoktur. */
export function LayerPanel() {
  const { s, update } = useApp();
  if (s.view === "simple") return null;
  return (
    <details className="more border-t border-line px-5 py-3">
      <summary>Grafikte neler görünsün? ({s.layers.length} seçili)</summary>
      <div className="grid gap-x-6 gap-y-2 pt-3 sm:grid-cols-2 lg:grid-cols-4">
        {LAYERS.map((l) => (
          <label key={l} className="flex items-center gap-2">
            <input type="checkbox" checked={s.layers.includes(l)} onChange={(e) => update({ layers: e.target.checked ? [...s.layers, l] : s.layers.filter((x) => x !== l) })} />
            {KEY[l] && <i className={`size-2.5 rounded-[2px] ${KEY[l]}`} />}{LAYER_LABEL[l]}
          </label>
        ))}
        <label className="flex items-center gap-2"><input type="checkbox" checked={s.freshOnly} onChange={(e) => update({ freshOnly: e.target.checked })} />Yalnızca dokunulmamış bölgeler</label>
      </div>
    </details>
  );
}
