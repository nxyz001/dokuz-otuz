"use client";
import { useState } from "react";
import { useApp } from "@/components/providers";
import { DayLink } from "@/components/DayPanels";
import { Head, More, State } from "@/components/ui";
import { getJson, useFetch } from "@/lib/useData";
import { dateKey, fmtDay, NY, toLocal } from "@/engine/time";
import { INST_LABEL, Inst } from "@/lib/settings";
import { price, pts } from "@/lib/format";

interface Entry { id?: number; dayNy: string; instrumentId: Inst; setup: string; tags: string; notes: string; direction: "long" | "short" | null; screenshot: string | null; plannedEntry: number | null; plannedStop: number | null; plannedTarget: number | null; resultR: number | null }
const SETUPS = ["9:30 Judas", "Sweep + MSS + FVG", "Silver Bullet", "Turtle Soup", "OTE", "Breaker", "Yalnızca gözlem"];
const blank = (inst: Inst): Entry => ({ dayNy: dateKey(toLocal(Date.now(), NY)), instrumentId: inst, setup: SETUPS[0], tags: "", notes: "", direction: null, screenshot: null, plannedEntry: null, plannedStop: null, plannedTarget: null, resultR: null });
const plannedR = (e: Entry) => (e.plannedEntry !== null && e.plannedStop !== null && e.plannedTarget !== null && e.plannedEntry !== e.plannedStop ? Math.abs(e.plannedTarget - e.plannedEntry) / Math.abs(e.plannedEntry - e.plannedStop) : null);

/** Ekran görüntüsünü en fazla 1600 px genişliğe küçültüp webp olarak saklar. */
async function shrink(f: File): Promise<string> {
  const b = await createImageBitmap(f), k = Math.min(1, 1600 / b.width), c = document.createElement("canvas");
  c.width = b.width * k; c.height = b.height * k; c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL("image/webp", 0.82);
}
function NumIn({ label, v, set }: { label: string; v: number | null; set: (x: number | null) => void }) {
  return <label className="block">{label}<input type="number" step="any" className="field w-full" value={v ?? ""} onChange={(e) => set(e.target.value === "" ? null : Number(e.target.value))} /></label>;
}

export function JournalPage() {
  const { inst } = useApp(), r = useFetch<Entry[]>("journal", () => getJson("/api/journal"));
  const [e, setE] = useState<Entry>(() => blank(inst)), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [busy, setBusy] = useState(false), [del, setDel] = useState<number | null>(null), [q, setQ] = useState(""), [form, setForm] = useState(false);
  const up = (x: Partial<Entry>) => setE({ ...e, ...x }), R = plannedR(e);
  const img = async (f?: File | null) => { if (!f) return; try { up({ screenshot: await shrink(f) }); } catch { setMsg({ ok: false, t: "Görüntü okunamadı. PNG, JPG veya WebP dene." }); } };
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true);
    try { await getJson("/api/journal", { method: "POST", body: JSON.stringify(e) }); setMsg({ ok: true, t: e.id ? "Kayıt güncellendi." : "Kayıt eklendi." }); setE(blank(inst)); setForm(false); r.reload(); }
    catch (x) { setMsg({ ok: false, t: (x as Error).message }); } finally { setBusy(false); }
  };
  const remove = async (id: number) => { try { await getJson(`/api/journal?id=${id}`, { method: "DELETE" }); setMsg({ ok: true, t: "Kayıt silindi." }); r.reload(); } catch (x) { setMsg({ ok: false, t: (x as Error).message }); } setDel(null); };
  const all = r.data ?? [], list = all.filter((x) => !q || `${x.setup} ${x.tags} ${x.notes}`.toLocaleLowerCase("tr").includes(q.toLocaleLowerCase("tr"))), res = list.filter((x) => x.resultR !== null);
  return (
    <>
      <Head title="Günlük" right={!form && <button className="btn btn-main" onClick={() => { setMsg(null); setForm(true); }}>Yeni kayıt</button>}><p>Gördüklerini, planını ve sonucu yaz. Kayıtlar yalnızca bu sitede durur, başka bir yere gönderilmez.</p></Head>
      {msg && <p role="status" className={`mb-4 ${msg.ok ? "text-bull" : "text-bear"}`}>{msg.t}</p>}
      <div className="space-y-4">
        {form && <form className="panel max-w-3xl space-y-4" onSubmit={save} onPaste={(ev) => { const f = [...ev.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { ev.preventDefault(); void img(f); } }}>
          <h2>{e.id ? "Kaydı düzenle" : "Yeni kayıt"}</h2>
          <div className="grid grid-cols-2 gap-3">
            <label>İşlem günü<input type="date" required className="field w-full" value={e.dayNy} onChange={(x) => up({ dayNy: x.target.value })} /></label>
            <label>Enstrüman<select className="field w-full" value={e.instrumentId} onChange={(x) => up({ instrumentId: x.target.value as Inst })}>{(["NQ", "NAS100"] as const).map((i) => <option key={i} value={i}>{INST_LABEL[i]}</option>)}</select></label>
            <label>Kurulum<select className="field w-full" value={e.setup} onChange={(x) => up({ setup: x.target.value })}>{SETUPS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label>Yön<select className="field w-full" value={e.direction ?? ""} onChange={(x) => up({ direction: (x.target.value || null) as Entry["direction"] })}><option value="">Belirtme</option><option value="long">Yükseliş</option><option value="short">Düşüş</option></select></label>
          </div>
          <label className="block">Not<textarea className="field h-32 w-full resize-y" value={e.notes} placeholder="Ne gördün, neden, sonra ne oldu?" onChange={(x) => up({ notes: x.target.value })} /></label>
          <label className="block">Etiketler<input className="field w-full" value={e.tags} placeholder="virgülle ayır: CPI, geç giriş" onChange={(x) => up({ tags: x.target.value })} /></label>
          <More title="Plan ve sonuç (isteğe bağlı)"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><NumIn label="Giriş" v={e.plannedEntry} set={(v) => up({ plannedEntry: v })} /><NumIn label="Stop" v={e.plannedStop} set={(v) => up({ plannedStop: v })} /><NumIn label="Hedef" v={e.plannedTarget} set={(v) => up({ plannedTarget: v })} /><NumIn label="Sonuç (R)" v={e.resultR} set={(v) => up({ resultR: v })} /></div></More>
          {R !== null && <p className="text-soft">Plandaki hedef {pts(R)} R.</p>}
          <label className="block">Ekran görüntüsü<input type="file" accept="image/png,image/jpeg,image/webp" className="field w-full" onChange={(x) => img(x.target.files?.[0])} /><span className="text-[13px] text-soft">Dosya seç ya da formdayken Ctrl+V ile yapıştır.</span></label>
          {e.screenshot && <div className="relative"><img src={e.screenshot} alt="Eklenecek ekran görüntüsü" className="w-full" /><button type="button" className="btn absolute right-2 top-2" onClick={() => up({ screenshot: null })}>Kaldır</button></div>}
          <div className="flex items-center gap-3"><button className="btn btn-main" disabled={busy}>{e.id ? "Değişiklikleri kaydet" : "Kaydı ekle"}</button><button type="button" className="btn" onClick={() => { setE(blank(inst)); setForm(false); }}>Vazgeç</button></div>
        </form>}
        {!r.data ? <State loading={!r.error} error={r.error} onRetry={r.reload} /> : (
          <section className="panel">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2>{all.length ? `${list.length} kayıt` : "Kayıtlar"}{res.length > 0 && <span className="font-normal text-soft">, sonucu yazılan {res.length} kayıtta toplam {pts(res.reduce((a, x) => a + x.resultR!, 0))} R</span>}</h2>{all.length > 0 && <input type="search" className="field" aria-label="Kayıtlarda ara" placeholder="Kayıtlarda ara" value={q} onChange={(x) => setQ(x.target.value)} />}</div>
            {!list.length ? <p className="text-soft">{all.length ? "Aramayla eşleşen kayıt yok." : "Henüz kayıt yok. Yeni kayıt düğmesiyle ilk gözlemini ekle."}</p> : (
              <ul>{list.map((x) => (
                <li key={x.id} className="grid gap-4 border-t border-line py-4 md:grid-cols-[1fr_260px]">
                  <div><h3>{x.setup}{x.direction && `, ${x.direction === "long" ? "yükseliş" : "düşüş"}`}</h3><p className="text-soft"><DayLink day={x.dayNy}>{fmtDay(x.dayNy)}</DayLink>, {INST_LABEL[x.instrumentId]}</p>
                    {x.notes && <p className="mt-2 max-w-[75ch] whitespace-pre-wrap">{x.notes}</p>}
                    {x.tags && <p className="mt-2 flex flex-wrap gap-1.5">{x.tags.split(",").map((t) => t.trim()).filter(Boolean).map((t) => <span key={t} className="rounded-md bg-raise px-2 py-0.5 text-sm">{t}</span>)}</p>}
                    <p className="mt-2 text-soft">{[x.plannedEntry !== null && `Giriş ${price(x.plannedEntry)}`, x.plannedStop !== null && `Stop ${price(x.plannedStop)}`, x.plannedTarget !== null && `Hedef ${price(x.plannedTarget)}`, x.resultR !== null && `Sonuç ${pts(x.resultR)} R`].filter(Boolean).join(", ")}</p>
                    <div className="mt-3 flex gap-2"><button className="btn" onClick={() => { setE(x); setForm(true); setMsg(null); scrollTo({ top: 0 }); }}>Düzenle</button>{del === x.id ? <><button className="btn !border-bear" onClick={() => remove(x.id!)}>Kalıcı olarak sil</button><button className="btn" onClick={() => setDel(null)}>Vazgeç</button></> : <button className="btn" onClick={() => setDel(x.id!)}>Sil</button>}</div></div>
                  {x.screenshot && <a href={x.screenshot} download={`gunluk-${x.dayNy}.webp`} title="Görüntüyü indir"><img src={x.screenshot} alt={`${x.setup} ekran görüntüsü`} className="w-full" /></a>}
                </li>
              ))}</ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}
