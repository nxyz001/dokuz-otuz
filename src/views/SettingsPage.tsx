"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers";
import { ModeChoice } from "@/basic/ModeChoice";
import { CsvImport } from "@/components/CsvImport";
import { JudasFields, ParamGroups } from "@/components/ParamFields";
import { Head, Seg, Tabs } from "@/components/ui";
import { getJson, useFetch } from "@/lib/useData";
import { DEFAULT_SETTINGS, INSTRUMENTS, INST_LABEL, SOURCES, SOURCE_LABEL, Source } from "@/lib/settings";
import { DEFAULT_PARAMS, SESSION_KEYS, SESSION_LABEL, SESSION_PRESETS, SessionKey } from "@/engine/params";
import { addDays, dateKey, fmt, sessionTime } from "@/engine/time";
import { int } from "@/lib/format";

interface Src { keys: { databento: boolean; oanda: boolean; telegram: boolean }; extents: { inst: string; source: Source; tf: string; from: number; to: number; n: number }[] }
const Hint = ({ children }: { children: React.ReactNode }) => <p className="mb-5 max-w-[68ch] text-soft">{children}</p>;
const Row = ({ l, children }: { l: string; children: React.ReactNode }) => <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 py-3 last:border-0"><span>{l}</span>{children}</div>;

export function SettingsPage() {
  const { s, update, replace, tz } = useApp(), P = s.params, src = useFetch<Src>("sources", () => getJson("/api/sources")), keys = src.data?.keys;
  const [perm, setPerm] = useState<string>("default"), [news, setNews] = useState(() => Object.entries(s.newsDays).sort().map(([d, t]) => `${d} ${t}`).join("\n")), [newsMsg, setNewsMsg] = useState(""), [reset, setReset] = useState(false);
  const [dl, setDl] = useState({ provider: "databento" as "databento" | "oanda", inst: "NQ", from: addDays(dateKey(Date.now()), -90), to: dateKey(Date.now()) }), [dlMsg, setDlMsg] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => setPerm("Notification" in window ? Notification.permission : "unsupported"), []);
  const ses = (k: SessionKey, x: Partial<(typeof P.sessions)["asia"]>) => update({ params: { sessions: { ...P.sessions, [k]: { ...P.sessions[k], ...x } } } });
  const saveNews = () => {
    const out: Record<string, string> = {}; let bad = 0;
    for (const l of news.split("\n")) { const m = l.trim().match(/^(\d{4}-\d\d-\d\d)[\s,;]*(.*)$/); if (m) out[m[1]] = (m[2] || "Haber").slice(0, 60); else if (l.trim()) bad++; }
    update({ newsDays: out }); setNewsMsg(`${Object.keys(out).length} haber günü kaydedildi.${bad ? ` ${bad} satır okunamadı; biçim: 2026-12-10 CPI` : ""}`);
  };
  const download = async () => { setBusy(true); setDlMsg("İndiriliyor."); try { const r = await getJson<{ stored: number }>("/api/fetch", { method: "POST", body: JSON.stringify(dl) }); setDlMsg(`${int(r.stored)} mum kaydedildi.`); src.reload(); } catch (e) { setDlMsg((e as Error).message); } finally { setBusy(false); } };
  const locked = (x: Source) => (x === "databento" && !keys?.databento) || (x === "oanda" && !keys?.oanda), al = (x: Partial<typeof s.alerts>) => update({ alerts: { ...s.alerts, ...x } });
  return (
    <>
      <Head title="Ayarlar" right={reset ? <><button className="btn !border-bear" onClick={() => { replace({ ...DEFAULT_SETTINGS, newsDays: s.newsDays }); setReset(false); }}>Tüm ayarları sıfırla</button><button className="btn" onClick={() => setReset(false)}>Vazgeç</button></> : <button className="btn" onClick={() => setReset(true)}>Varsayılana dön</button>}><p>Değişiklikler hemen kaydedilir.</p></Head>
      <ModeChoice />
      <Tabs label="Ayar bölümleri" items={[
        { id: "gorunum", title: "Görünüm", body: () => <div className="max-w-3xl">
          <Row l="Saatler"><Seg label="Ana saat dilimi" value={s.tz} onChange={(v) => update({ tz: v })} options={[["ist", "İstanbul"], ["ny", "New York"]]} /></Row>
          <Row l="Grafik görünümü"><Seg label="Grafik görünümü" value={s.view} onChange={(v) => update({ view: v })} options={[["simple", "Sade"], ["full", "Ayrıntılı"]]} /></Row>
          <Row l="Tema"><Seg label="Tema" value={s.theme} onChange={(v) => update({ theme: v })} options={[["light", "Açık"], ["dark", "Koyu"], ["system", "Sistem"]]} /></Row>
          <Row l="Mum renkleri"><Seg label="Mum renkleri" value={s.candles} onChange={(v) => update({ candles: v })} options={[["classic", "Yeşil / kırmızı"], ["neutral", "Nötr"]]} /></Row></div> },
        { id: "veri", title: "Veri", body: () => <div className=""><Hint>Seçili kaynakta veri yoksa site örnek veriye geçer ve bunu ekranda yazar. Kaynaklar birbirine karışmaz.</Hint>
          {INSTRUMENTS.map((i) => <Row key={i} l={INST_LABEL[i]}><select className="field" value={s.source[i]} onChange={(e) => update({ source: { ...s.source, [i]: e.target.value as Source } })}>{SOURCES.map((x) => <option key={x} value={x} disabled={locked(x)}>{SOURCE_LABEL[x]}{x === "yahoo" && i === "NAS100" ? " (^NDX, CFD yerine endeks)" : ""}{locked(x) ? ", anahtar ekleyince açılır" : ""}</option>)}</select></Row>)}
          <div className="mt-4 grid gap-3 sm:grid-cols-3">{([["databento", "Databento", "DATABENTO_API_KEY", "NQ, ES, YM için uzun geçmiş. Ücretlidir."], ["oanda", "OANDA", "OANDA_API_TOKEN", "NAS100_USD gerçek CFD fiyatı."], ["telegram", "Telegram", "TELEGRAM_BOT_TOKEN ve TELEGRAM_CHAT_ID", "Uyarıları kendi botuna iletir."]] as const).map(([k, l, env, t]) => <div key={k} className="rounded-lg bg-raise p-4"><h3>{l}</h3><p className="text-soft">{t}</p><p className="mt-1">{keys?.[k] ? "Anahtar bulundu, kullanıma açık." : <>Anahtar ekleyince açılır: <code className="break-all">{env}</code></>}</p></div>)}</div>
          {(keys?.databento || keys?.oanda) && <div className="mt-4 flex flex-wrap items-end gap-3"><label>Kaynak<br /><select className="field" value={dl.provider} onChange={(e) => setDl({ ...dl, provider: e.target.value as "oanda" })}>{keys.databento && <option value="databento">Databento</option>}{keys.oanda && <option value="oanda">OANDA</option>}</select></label><label>Enstrüman<br /><select className="field" value={dl.inst} onChange={(e) => setDl({ ...dl, inst: e.target.value })}>{["NQ", "NAS100", "ES", "YM"].map((x) => <option key={x}>{x}</option>)}</select></label><label>Başlangıç<br /><input type="date" className="field" value={dl.from} onChange={(e) => setDl({ ...dl, from: e.target.value })} /></label><label>Bitiş<br /><input type="date" className="field" value={dl.to} onChange={(e) => setDl({ ...dl, to: e.target.value })} /></label><button className="btn btn-main" disabled={busy} onClick={download}>1 dk mumları indir</button><span role="status">{dlMsg}</span></div>}
          <h3 className="mb-2 mt-6">CSV içe aktar</h3><p className="mb-3 text-soft">Databento, FirstRate, TradingView, MetaTrader ve benzeri dosyalar. Sütunlar otomatik eşlenir, gerekirse değiştir.</p><CsvImport onDone={src.reload} />
          {!!src.data?.extents.length && <div className="scroll mt-6 max-h-80"><h3 className="mb-2">Kayıtlı mumlar</h3><table className="tbl min-w-[560px]"><thead><tr><th>Enstrüman</th><th>Kaynak</th><th>Dilim</th><th>İlk mum</th><th>Son mum</th><th className="num">Mum</th></tr></thead><tbody>{src.data.extents.map((x) => <tr key={x.inst + x.source + x.tf}><td>{x.inst}</td><td>{SOURCE_LABEL[x.source]}</td><td>{x.tf}</td><td>{fmt(x.from, tz, "full")}</td><td>{fmt(x.to, tz, "full")}</td><td className="num">{int(x.n)}</td></tr>)}</tbody></table></div>}</div> },
        { id: "seanslar", title: "Seans saatleri", body: () => <div className=""><Hint>Hepsi New York saatiyle girilir. İstanbul karşılığı bugünün saat farkına göre yanda yazar.</Hint>
          <div className="scroll"><table className="tbl min-w-[620px]"><thead><tr><th>Göster</th><th>Pencere</th><th>Başlangıç</th><th>Bitiş</th><th>İstanbul</th><th>Hazır tanım</th></tr></thead><tbody>
            {SESSION_KEYS.map((k) => { const w = P.sessions[k], d = dateKey(Date.now()); return <tr key={k}><td><input type="checkbox" aria-label={`${SESSION_LABEL[k]} göster`} checked={w.on} onChange={(e) => ses(k, { on: e.target.checked })} /></td><td>{SESSION_LABEL[k]}</td>
              {(["start", "end"] as const).map((f) => <td key={f}><input type="time" className="field" aria-label={`${SESSION_LABEL[k]} ${f === "start" ? "başlangıç" : "bitiş"}`} value={w[f]} onChange={(e) => e.target.value && ses(k, { [f]: e.target.value })} /></td>)}
              <td className="text-soft">{fmt(sessionTime(d, w.start), "Europe/Istanbul")}–{fmt(sessionTime(d, w.end), "Europe/Istanbul")}</td>
              <td>{SESSION_PRESETS[k] && <select className="field" aria-label={`${SESSION_LABEL[k]} hazır tanım`} value={SESSION_PRESETS[k]!.findIndex(([a, b]) => a === w.start && b === w.end)} onChange={(e) => { const x = SESSION_PRESETS[k]![Number(e.target.value)]; if (x) ses(k, { start: x[0], end: x[1] }); }}><option value={-1}>Elle</option>{SESSION_PRESETS[k]!.map(([a, b], i) => <option key={a + b} value={i}>{a}–{b}</option>)}</select>}</td></tr>; })}
          </tbody></table></div>
          <button className="btn mt-3" onClick={() => update({ params: { sessions: DEFAULT_PARAMS.sessions } })}>Seansları varsayılana döndür</button></div> },
        { id: "judas", title: "9:30 kuralları", body: () => <div className="max-w-3xl"><Hint>Bugün paneli ve istatistik sayfası bu kuralları kullanır.</Hint><div className="max-w-lg"><JudasFields /></div></div> },
        { id: "parametreler", title: "Tespit kuralları", body: () => <div className=""><Hint>Her eşik burada. İstatistikler hangi değerlerle hesaplandığını da kaydeder.</Hint><ParamGroups /></div> },
        { id: "uyarilar", title: "Uyarılar", body: () => <div className="max-w-3xl"><Hint>Site açıkken dakikada bir kontrol edilir. Yalnızca bilgi verir.</Hint>
          <Row l="Tarayıcı bildirimi"><span className="flex items-center gap-3"><input type="checkbox" aria-label="Tarayıcı bildirimi" checked={s.alerts.browser} onChange={(e) => al({ browser: e.target.checked })} />{perm === "granted" ? "İzin verildi" : perm === "denied" ? "Tarayıcı engelliyor; adres çubuğundaki site izinlerinden aç" : perm === "unsupported" ? "Bu tarayıcı desteklemiyor" : <button className="btn" onClick={async () => setPerm(await Notification.requestPermission())}>Bildirimlere izin ver</button>}</span></Row>
          <Row l="Telegram"><span className="flex items-center gap-3"><input type="checkbox" aria-label="Telegram uyarısı" disabled={!keys?.telegram} checked={s.alerts.telegram && !!keys?.telegram} onChange={(e) => al({ telegram: e.target.checked })} />{keys?.telegram ? "Açık" : "Anahtar ekleyince açılır"}</span></Row>
          {([["sweep", "Referans seviye süpürüldü"], ["mss", "9:30 penceresinde MSS"], ["htfFvg", "Fiyat 15 dakikalık FVG'ye girdi"], ["smt", "SMT oluştu"]] as const).map(([k, l]) => <Row key={k} l={l}><input type="checkbox" aria-label={l} checked={s.alerts[k]} onChange={(e) => al({ [k]: e.target.checked })} /></Row>)}</div> },
        { id: "haber", title: "Haber günleri", body: () => <div className="max-w-3xl"><Hint>CPI, NFP, FOMC gibi günleri ekle; istatistik sayfasında haber günü filtresi açılır.</Hint>
          <label className="block">Her satıra bir gün<textarea className="field h-36 w-full max-w-lg resize-y" value={news} placeholder={"2026-12-10 CPI\n2026-12-16 FOMC"} onChange={(e) => setNews(e.target.value)} /></label><div className="mt-2 flex items-center gap-3"><button className="btn btn-main" onClick={saveNews}>Haber günlerini kaydet</button><span role="status" className="text-soft">{newsMsg}</span></div></div> },
      ]} />
    </>
  );
}
