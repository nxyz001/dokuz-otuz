"use client";
import { useMemo, useState } from "react";
import { convert, CsvTable, guessMapping, Mapping, parseCsv } from "@/data/csv";
import { getJson } from "@/lib/useData";
import { fmt } from "@/engine/time";
import { int } from "@/lib/format";
import { TF, TF_MS } from "@/engine/types";
import type { AnyInst } from "@/lib/settings";

const COLS: [keyof Mapping, string, boolean][] = [["date", "Tarih (ve saat)", false], ["time", "Ayrı saat sütunu", true], ["open", "Açılış", false], ["high", "Yüksek", false], ["low", "Düşük", false], ["close", "Kapanış", false], ["volume", "Hacim", true]];
export function CsvImport({ onDone }: { onDone: () => void }) {
  const [t, setT] = useState<CsvTable | null>(null), [m, setM] = useState<Mapping | null>(null), [inst, setInst] = useState<AnyInst>("NQ"), [tz, setTz] = useState("America/New_York"), [o, setO] = useState({ dayFirst: false, closeStamped: false }), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [prog, setProg] = useState<number | null>(null);
  const r = useMemo(() => (t && m ? convert(t, m, tz, o) : null), [t, m, tz, o]);
  const tf = (Object.keys(TF_MS) as TF[]).find((k) => r && TF_MS[k] === r.tfMin * 60_000);
  const load = async (f?: File) => { if (!f) return; setMsg(null); const x = parseCsv(await f.text()); if (!x.rows.length || x.rows[0].length < 5) { setT(null); return setMsg({ ok: false, t: "Dosyada en az beş sütunlu satır bulunamadı. Tarih, açılış, yüksek, düşük ve kapanış gerekir." }); } setT(x); setM(guessMapping(x)); };
  const save = async () => {
    if (!r || !tf) return;
    try {
      let n = 0;
      for (let i = 0; i < r.bars.length; i += 10_000) { setProg(i / r.bars.length); n += (await getJson<{ stored: number }>("/api/import", { method: "POST", body: JSON.stringify({ inst, tf, rows: r.bars.slice(i, i + 10_000).map((b) => [b.t, b.o, b.h, b.l, b.c, b.v]) }) })).stored; }
      setMsg({ ok: true, t: `${int(n)} mum eklendi. Kullanmak için ${inst === "NQ" || inst === "NAS100" ? `${inst} kaynağını` : "enstrümanın kaynağını"} CSV yap.` }); setT(null); onDone();
    } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } finally { setProg(null); }
  };
  const cols = t ? t.header ?? t.rows[0].map((_, i) => `${i + 1}. sütun`) : [];
  return (
    <div className="space-y-4">
      <input type="file" accept=".csv,.txt" aria-label="CSV dosyası" className="field w-full max-w-lg" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} />
      {t && m && r && (<>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {COLS.map(([k, l, opt]) => <label key={k}>{l}<select className="field w-full" value={m[k] ?? ""} onChange={(e) => setM({ ...m, [k]: e.target.value === "" ? null : Number(e.target.value) })}>{opt && <option value="">Yok</option>}{cols.map((c, i) => <option key={i} value={i}>{c} (örn. {t.rows[0][i]})</option>)}</select></label>)}
          <label>Enstrüman<select className="field w-full" value={inst} onChange={(e) => setInst(e.target.value as AnyInst)}><option value="NQ">NQ (vadeli)</option><option value="NAS100">NAS100 (CFD)</option><option value="ES">ES (SMT için)</option><option value="YM">YM (SMT için)</option></select></label>
          <label>Dosyadaki saat dilimi<select className="field w-full" value={tz} onChange={(e) => setTz(e.target.value)}><option value="America/New_York">New York (ET)</option><option value="America/Chicago">Chicago (CT)</option><option value="UTC">UTC</option><option value="Europe/Istanbul">İstanbul</option><option value="Europe/Athens">Broker GMT+2/+3 (Atina)</option></select></label>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1"><label className="flex items-center gap-2"><input type="checkbox" checked={o.dayFirst} onChange={(e) => setO({ ...o, dayFirst: e.target.checked })} />Tarihte önce gün yazıyor (31/12/2026)</label><label className="flex items-center gap-2"><input type="checkbox" checked={o.closeStamped} onChange={(e) => setO({ ...o, closeStamped: e.target.checked })} />Saat, mumun kapanış anını gösteriyor</label></div>
        <div className="bg-raise p-3">{r.bars.length ? <><p><strong>{int(r.bars.length)} mum</strong>, {tf ? `${tf} zaman dilimi` : `${r.tfMin} dakikalık aralık`}. New York saatiyle {fmt(r.bars[0].t, "America/New_York", "full")} ile {fmt(r.bars.at(-1)!.t, "America/New_York", "full")} arası.{r.bad > 0 && ` ${int(r.bad)} bozuk satır atlanacak.`}{r.dupes > 0 && ` ${int(r.dupes)} tekrar birleştirildi.`}</p><p className="mt-1 text-soft">İlk ve son saatin doğru göründüğünü kontrol et; yanlışsa saat dilimini değiştir.</p></> : <p>Hiçbir satır okunamadı. Sütun eşlemesini ve tarih biçimini kontrol et.</p>}
          {!tf && r.bars.length > 0 && <p className="mt-1 text-bell">Bu aralık desteklenmiyor. 1, 5, 15 dakikalık, saatlik, 4 saatlik veya günlük veri yükle.</p>}</div>
        <button className="btn btn-main" disabled={!tf || !r.bars.length || prog !== null} onClick={save}>{prog !== null ? `Yükleniyor, %${Math.round(prog * 100)}` : "Mumları içe aktar"}</button>
      </>)}
      {msg && <p role="status" className={msg.ok ? "" : "text-bear"}>{msg.t}</p>}
    </div>
  );
}
