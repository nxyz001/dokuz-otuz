"use client";
import type { Params } from "@/engine/params";
import { REF_SETS, REF_SET_LABEL } from "@/engine/params";
import { useApp } from "./providers";

type NumKey = { [K in keyof Params]: Params[K] extends number ? K : never }[keyof Params];
type F = { k: NumKey; label: string; min: number; max: number; step: number };
const n = (k: NumKey, label: string, min: number, max: number, step = 1): F => ({ k, label, min, max, step });
type Sel = { k: keyof Params; label: string; opts: [string | boolean, string][] };
const yn: Sel["opts"] = [[false, "Hayır"], [true, "Evet"]];

export const GROUPS: { title: string; hint: string; fields: (F | Sel)[] }[] = [
  { title: "Swing ve yapı", hint: "Swing, sağındaki n mum kapanınca teyit edilir.", fields: [
    n("swingN", "Swing fractal n", 1, 5), { k: "swingAllowEqual", label: "Eşit tepeye izin ver", opts: yn }, { k: "breakType", label: "Yapı kırılımı", opts: [["close", "Kapanışla"], ["wick", "Fitille"]] },
    n("mssLookback", "MSS için süpürmeden sonra en çok mum", 3, 300), { k: "mssNeedDisplacement", label: "MSS displacement istesin", opts: yn }, { k: "mssNeedFvg", label: "MSS FVG bıraksın", opts: yn }, { k: "cisdNeedSweep", label: "CISD süpürme istesin", opts: yn } ] },
  { title: "Likidite", hint: "Süpürme: fitil seviyenin ötesinde, kapanış içeride.", fields: [
    { k: "sweepMode", label: "Süpürme kuralı", opts: [["wick", "Fitil aşar, içeride kapanır"], ["return", "N mum içinde geri döner"]] }, n("sweepReturnBars", "Geri dönüş için mum (N)", 1, 60), n("sweepMaxBeyondBars", "Kırılmış sayılması için mum", 1, 240),
    n("eqTolTicks", "Eşit tepe/dip toleransı (tick)", 0, 40), n("eqTolAtr", "Eşit tepe/dip toleransı (ATR)", 0, 1, 0.01), n("oldSwingN", "Old High/Low fractal", 3, 50), n("oldMaxHours", "Old High/Low ömrü (saat)", 1, 240) ] },
  { title: "Displacement ve FVG", hint: "Gövde, ATR'nin k katı ve mumun belirli bir oranı olmalı.", fields: [
    n("atrPeriod", "ATR periyodu", 2, 100), n("dispK", "Displacement k (× ATR)", 0.5, 5, 0.1), n("dispBody", "En az gövde oranı", 0.1, 1, 0.05), n("fvgMinTicks", "En küçük FVG (tick)", 0, 200), n("fvgMinAtr", "En küçük FVG (× ATR)", 0, 3, 0.05) ] },
  { title: "Order Block ve diğerleri", hint: "Bölgenin sınırı ve geçerlilik şartı.", fields: [
    { k: "obZone", label: "Order Block bölgesi", opts: [["full", "Tam mum"], ["body", "Gövde"]] }, { k: "obNeed", label: "Order Block şartı", opts: [["either", "FVG veya kırılım"], ["fvg", "FVG"], ["break", "Swing kırılımı"], ["both", "İkisi birden"]] },
    n("rejWickRatio", "Rejection fitil oranı", 0.2, 0.95, 0.05), n("rejMinAtr", "Rejection en az fitil (× ATR)", 0, 5, 0.1), n("voidMinAtr", "Liquidity Void en az hareket (× ATR)", 1, 20, 0.5), n("zoneMaxBars", "Bölge takip süresi (mum)", 50, 20000, 50) ] },
  { title: "SMT ve dealing range", hint: "SMT için ES ve YM verisi aynı kaynaktan alınır.", fields: [
    { k: "smtPeer", label: "SMT karşılaştırması", opts: [["ES", "NQ – ES"], ["YM", "NQ – YM"]] }, n("smtSwingN", "SMT swing fractal", 1, 30), n("rangeSwingN", "Dealing range swing fractal", 3, 100) ] },
  { title: "İstatistik ölçümleri", hint: "Oranlar bu eşiklerle hesaplanır.", fields: [
    n("scanReturnMin", "FVG'ye dönüş süresi (dk)", 1, 600), n("horizonMin", "MFE/MAE ve tepki penceresi (dk)", 5, 600, 5), n("targetPoints", "Devam hedefi (puan)", 1, 1000), n("zoneStatHours", "Bölge dolma süresi (saat)", 0.25, 72, 0.25), n("reactPoints", "Bölge tepkisi (puan)", 1, 1000) ] },
];

export function Num({ value, onChange, min, max, step, id }: { value: number; onChange: (v: number) => void; min: number; max: number; step: number; id?: string }) {
  return <input id={id} type="number" className="field w-24 text-right" defaultValue={value} key={value} min={min} max={max} step={step}
    onBlur={(e) => { const v = Math.min(max, Math.max(min, Number(e.target.value))); if (e.target.value && Number.isFinite(v)) { const r = step >= 1 ? Math.round(v) : v; e.target.value = String(r); if (r !== value) onChange(r); } else e.target.value = String(value); }}
    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />;
}

export function ParamGroups({ compact }: { compact?: boolean }) {
  const { s, update } = useApp(), P = s.params;
  return (
    <div className={compact ? "space-y-2" : "grid gap-x-10 gap-y-6 lg:grid-cols-2 2xl:grid-cols-3"}>
      {GROUPS.map((g) => {
        const body = (
          <div className="space-y-2">
            {g.fields.map((f) => (
              <label key={f.k} className="flex items-center justify-between gap-3"><span>{f.label}</span>
                {"opts" in f
                  ? <select className="field max-w-44" value={String(P[f.k])} onChange={(e) => update({ params: { [f.k]: f.opts.find((o) => String(o[0]) === e.target.value)![0] } })}>{f.opts.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}</select>
                  : <Num value={P[f.k]} min={f.min} max={f.max} step={f.step} onChange={(v) => update({ params: { [f.k]: v } })} />}
              </label>
            ))}
          </div>
        );
        return compact ? <details key={g.title} className="border-t border-line pt-2"><summary className="font-semibold">{g.title}</summary><div className="pt-2">{body}</div></details>
          : <section key={g.title}><h3>{g.title}</h3><p className="mb-3 text-[13px] text-soft">{g.hint}</p>{body}</section>;
      })}
    </div>
  );
}

export function JudasFields() {
  const { s, update } = useApp(), J = s.params.judas, set = (x: Partial<typeof J>) => update({ params: { judas: { ...J, ...x } } });
  const C = [["mss", "MSS"], ["displacement", "Displacement mumu"], ["openCross", "09:30 açılışının öbür tarafında kapanış"]] as const;
  return (
    <div className="space-y-2">
      <label className="flex items-center justify-between gap-3">Pencere<select className="field" value={J.windowMin} onChange={(e) => set({ windowMin: Number(e.target.value) as 15 | 30 | 60 })}><option value={15}>09:30–09:45</option><option value={30}>09:30–10:00</option><option value={60}>09:30–10:30</option></select></label>
      <label className="flex items-center justify-between gap-3">Referans<select className="field max-w-56" value={J.ref} onChange={(e) => set({ ref: e.target.value as typeof J.ref })}>{REF_SETS.map((r) => <option key={r} value={r}>{REF_SET_LABEL[r]}</option>)}</select></label>
      <label className="flex items-center justify-between gap-3">İlk hareket eşiği<select className="field" value={J.firstMove} onChange={(e) => set({ firstMove: e.target.value as "atr" | "points" })}><option value="atr">Günlük ATR katı</option><option value="points">Sabit puan</option></select></label>
      <label className="flex items-center justify-between gap-3">{J.firstMove === "atr" ? "Eşik (× günlük ATR)" : "Eşik (puan)"}{J.firstMove === "atr" ? <Num value={J.firstMoveAtr} min={0.01} max={2} step={0.01} onChange={(v) => set({ firstMoveAtr: v })} /> : <Num value={J.firstMovePoints} min={1} max={1000} step={1} onChange={(v) => set({ firstMovePoints: v })} />}</label>
      <label className="flex items-center justify-between gap-3">Teyit süresi (dk)<Num value={J.confirmMin} min={1} max={240} step={1} onChange={(v) => set({ confirmMin: v })} /></label>
      <fieldset><legend className="mb-1">Dönüş teyidi sayılanlar</legend>
        {C.map(([k, l]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--bell-fill)]" checked={J.confirmBy.includes(k)} disabled={J.confirmBy.length === 1 && J.confirmBy[0] === k} onChange={(e) => set({ confirmBy: e.target.checked ? [...J.confirmBy, k] : J.confirmBy.filter((x) => x !== k) })} />{l}</label>)}
      </fieldset>
      <label className="flex items-center justify-between gap-3">Teyit birleşimi<select className="field" value={J.confirmMode} onChange={(e) => set({ confirmMode: e.target.value as "any" | "all" })}><option value="any">Herhangi biri</option><option value="all">Hepsi</option></select></label>
    </div>
  );
}
