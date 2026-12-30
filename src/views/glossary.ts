import type { FullAnalysis } from "@/engine/analyze";
import type { EngineEvent, ZoneType } from "@/engine/types";
import { dealingRange, oteOf } from "@/engine/zones";
import { LEVEL_LABEL } from "@/engine/model";
import { lowerBound } from "@/engine/bars";
import { MIN, sessionTime } from "@/engine/time";
import type { Params } from "@/engine/params";
import { openStats } from "@/engine/openstats";

export interface Example { from: number; to: number; box?: { i0: number; i1: number; top: number; bottom: number; mid?: number; color: string }[]; lines?: { i0: number; i1: number; p0: number; p1: number; label: string; color: string; dash?: boolean }[]; dots?: { i: number; price: number; up: boolean; label: string }[]; vline?: { i: number; label: string }; ts: number }
export interface Term { id: string; name: string; group: string; text: string; rule?: string; find?: (a: FullAnalysis, p: Params) => Example | null }

const win = (a: FullAnalysis, i0: number, i1: number, pad = 9) => ({ from: Math.max(0, i0 - pad), to: Math.min(a.bars.length - 1, i1 + pad) });
const lastFit = <T,>(xs: T[], ok: (x: T) => boolean) => { for (let i = xs.length - 1; i >= 0; i--) if (ok(xs[i])) return xs[i]; return null; };

const zone = (type: ZoneType, color: string) => (a: FullAnalysis): Example | null => {
  // Okunur bir örnek: yeterince büyük ve oluştuktan sonra dokunulmuş
  const big = (z: { top: number; bottom: number; confirmIdx: number }) => z.top - z.bottom > 0.35 * (a.atr[z.confirmIdx] || 0) && z.confirmIdx < a.bars.length - 10;
  const cand = a.zones.filter((z) => z.type === type && big(z)), z = lastFit(cand, (x) => !!x.tappedTs && lowerBound(a.bars, x.tappedTs) - x.confirmIdx < 40) ?? cand.at(-1);
  if (!z) return null;
  const i0 = lowerBound(a.bars, z.t), end = z.tappedTs ? lowerBound(a.bars, z.tappedTs) : z.confirmIdx + 8;
  return { ...win(a, i0, Math.min(end, z.confirmIdx + 45)), box: [{ i0, i1: Math.min(end, z.confirmIdx + 45) + 4, top: z.top, bottom: z.bottom, mid: z.mid, color }], ts: z.ts };
};
const ev = (pick: (e: EngineEvent) => boolean, label: string) => (a: FullAnalysis): Example | null => {
  const e = lastFit(a.events, (x) => pick(x) && x.i < a.bars.length - 6 && x.refT !== undefined && x.i - lowerBound(a.bars, x.refT) < 70);
  if (!e) return null;
  const i0 = lowerBound(a.bars, e.refT!), i1 = lowerBound(a.bars, e.t), col = e.dir === "bull" ? "var(--bull)" : "var(--bear)";
  return { ...win(a, i0, i1), lines: [{ i0, i1, p0: e.refPrice!, p1: e.type === "smt" ? e.price : e.refPrice!, label, color: col }], dots: e.type === "sweep" ? [{ i: i1, price: e.meta!.extreme!, up: e.dir === "bull", label: "Süpürme" }] : undefined, ts: e.ts };
};
const level = (type: string) => (a: FullAnalysis): Example | null => {
  const l = lastFit(a.levels, (x) => x.type === type && x.from < a.bars.at(-1)!.t); if (!l) return null;
  const i0 = lowerBound(a.bars, l.originT), i1 = Math.min(a.bars.length - 1, i0 + 60);
  return { ...win(a, i0, i1), lines: [{ i0, i1, p0: l.price, p1: l.price, label: LEVEL_LABEL[l.type], color: "var(--ink)" }], ts: l.originT };
};

export const TERMS: Term[] = [
  { id: "nq", group: "Piyasa", name: "NAS100, NDX, NQ, MNQ, QQQ", text: "NDX endeksin kendisidir ve yalnızca 09:30–16:00 ET arasında hesaplanır. NAS100 (US100, USTEC) broker CFD'sidir; fiyatı broker'a göre değişir. NQ, CME vadeli kontratıdır: 1 puan 20 dolar, tick 0,25 puan. MNQ onun onda biridir. QQQ ise ETF'tir." },
  { id: "gun", group: "Piyasa", name: "İşlem günü ve gece yarısı açılışı", text: "CME işlem günü 18:00 ET'de başlar, ertesi gün 17:00'de biter. Gece yarısı açılışı (Midnight Open) ise 00:00 ET'deki fiyattır. İkisi farklı şeydir.", find: level("MIDNIGHT") },
  { id: "killzone", group: "Piyasa", name: "Killzone", text: "ICT'de hareketin beklendiği saat pencereleri: Asya, Londra, NY AM, NY PM ve Silver Bullet saatleri. Hepsi New York saatine göredir; İstanbul'la fark yazın 7, kışın 8 saattir." },
  { id: "bsl", group: "Likidite", name: "BSL ve SSL", text: "Buy-side liquidity belirgin tepelerin üstünde, sell-side liquidity belirgin diplerin altında biriktiği varsayılan stop ve kırılım emirleridir.", find: level("ON_H") },
  { id: "eq", group: "Likidite", name: "Eşit tepe / dip (EQH, EQL)", text: "Birbirine çok yakın iki veya daha fazla tepe ya da dip. Daha çekici likidite sayılır.", rule: "İki swing arasındaki fark ≤ tolerans ve arada ikisini aşan mum yok.", find: (a) => level("EQH")(a) },
  { id: "sweep", group: "Likidite", name: "Likidite süpürmesi (sweep)", text: "Fiyatın bir seviyeyi kısa süre aşıp geri dönmesi. Stop hunt veya raid de denir.", rule: "high > seviye ve close < seviye (dipte tersi).", find: ev((e) => e.type === "sweep" && !/^(OLD|PW)/.test(e.refLabel!), "Seviye") },
  { id: "turtle", group: "Likidite", name: "Turtle Soup", text: "Eski bir tepe veya dibin kısa süre kırılıp geri dönülmesi. Pratikte süpürme ve MSS birleşimidir.", find: ev((e) => e.type === "sweep" && !!e.meta?.turtle, "Eski uç") },
  { id: "po3", group: "9:30", name: "Power of 3 (AMD)", text: "Günün üç evresi: birikim (sakin gece aralığı), manipülasyon (yanlış yöne hareket) ve dağıtım (asıl yöne hareket)." },
  { id: "judas", group: "9:30", name: "Judas Swing", text: "Açılışta fiyatın önce yanlış yöne gidip bir likiditeyi alması, sonra dönüp günün asıl yönünde ilerlemesi.", rule: "09:30 sonrası ilk hareket yönünde referans süpürülür, ardından ters yönde teyit gelir.",
    find: (a, p) => { const r = lastFit(openStats(a.bars, a.tf, p), (x) => x.reversal); if (!r) return null; const i = lowerBound(a.bars, sessionTime(r.day, "09:30")), i1 = lowerBound(a.bars, r.reversalTs!); return { from: Math.max(0, i - 12), to: Math.min(a.bars.length - 1, i1 + 18), vline: { i, label: "9:30" }, lines: [{ i0: i - 10, i1, p0: r.sweptPrice!, p1: r.sweptPrice!, label: "Süpürülen seviye", color: r.firstDir === "UP" ? "var(--bear)" : "var(--bull)" }], ts: sessionTime(r.day, "09:30") + 15 * MIN }; } },
  { id: "swing", group: "Dönüş", name: "Swing high / low", text: "Sağındaki ve solundaki n mumdan daha yüksek (veya düşük) olan mum. Diğer her şeyin temel taşıdır.", rule: "n mum sonra teyit edilir; istatistikte bu gecikme uygulanır.", find: (a) => { const w = lastFit(a.bigSwings, (x) => x.confirmIdx < a.bars.length - 2); return w && { ...win(a, w.i, w.i, 18), dots: [{ i: w.i, price: w.price, up: w.kind === "low", label: w.kind === "high" ? "Swing high" : "Swing low" }], ts: w.t }; } },
  { id: "bos", group: "Dönüş", name: "BOS", text: "Break of Structure: trend yönündeki son swing'in kırılması.", find: ev((e) => e.type === "bos", "BOS") },
  { id: "choch", group: "Dönüş", name: "CHoCH", text: "Change of Character: trende karşı ilk kırılım.", find: ev((e) => e.type === "choch", "CHoCH") },
  { id: "mss", group: "Dönüş", name: "MSS", text: "Market Structure Shift: likidite süpürüldükten sonra yapının ters yönde kırılması. ICT tanımında kırılımın displacement ile olması beklenir.", rule: "Süpürmeden sonra K mum içinde, süpürmeden önceki son ters swing'in ötesinde kapanış.", find: ev((e) => e.type === "mss" && !!e.meta?.displacement, "MSS") },
  { id: "disp", group: "Dönüş", name: "Displacement", text: "Güçlü, tek yönlü ve geniş gövdeli mum. Kurumsal emir akışını gösterdiği varsayılır.", rule: "Gövde ≥ k × ATR ve gövde / mum boyu ≥ oran.", find: (a) => { const e = lastFit(a.events, (x) => x.type === "displacement" && x.i < a.bars.length - 6); if (!e) return null; const b = a.bars[e.i]; return { ...win(a, e.i, e.i, 14), dots: [{ i: e.i, price: e.dir === "bull" ? b.l : b.h, up: e.dir === "bull", label: "Displacement" }], ts: e.ts }; } },
  { id: "cisd", group: "Dönüş", name: "CISD", text: "Change in State of Delivery: MSS'nin daha erken biçimi. Son düşüş mumları serisinin ilk açılışı yukarı kapanışla geçilir; düşüş için tersi.", find: ev((e) => e.type === "cisd", "Seri açılışı") },
  { id: "smt", group: "Dönüş", name: "SMT Divergence", text: "Korele endekslerin ayrışması: NQ yeni dip yaparken ES önceki dibini kırmazsa olası yükseliş dönüşü sayılır. Tepelerde tersi.", find: ev((e) => e.type === "smt" && e.refLabel === "swing", "NQ") },
  { id: "range", group: "PD Array", name: "Dealing range, premium, discount", text: "Belirgin bir dip ile tepe arasıdır. Yarısı equilibrium, üstü premium (ICT'ye göre satış tarafı), altı discount (alış tarafı).", find: (a, p) => { const r = dealingRange(a.bars, a.rangeSwings, a.days, a.bars.length - 1, { ...p, rangeMode: "swing" }); if (!r) return null; const i0 = lowerBound(a.bars, r.fromT), i1 = a.bars.length - 1, o = oteOf(r); return { from: Math.max(0, i0 - 5), to: i1, box: [{ i0, i1, top: r.high, bottom: o.eq, color: "var(--bear)" }, { i0, i1, top: o.eq, bottom: r.low, color: "var(--bull)" }], ts: r.toT }; } },
  { id: "ote", group: "PD Array", name: "OTE", text: "Optimal Trade Entry: impuls hareketinin %62–%79 geri çekilme bölgesi; %70,5 ideal kabul edilir. −%27 ve −%62 uzantıları hedef olarak kullanılır.", find: (a, p) => { const r = dealingRange(a.bars, a.rangeSwings, a.days, a.bars.length - 1, { ...p, rangeMode: "swing" }); if (!r) return null; const i0 = lowerBound(a.bars, r.fromT), i1 = a.bars.length - 1, o = oteOf(r); return { from: Math.max(0, i0 - 5), to: i1, box: [{ i0, i1, top: Math.max(o.a, o.b), bottom: Math.min(o.a, o.b), mid: o.sweet, color: "var(--bell)" }], ts: r.toT }; } },
  { id: "fvg", group: "PD Array", name: "Fair Value Gap (FVG)", text: "Üç mumun birinci ve üçüncüsü arasında kalan boşluk. Ortası Consequent Encroachment (CE) adını alır.", rule: "Yükselişte 1. mumun yükseği < 3. mumun düşüğü. 3. mum kapanınca oluşur.", find: zone("fvg", "var(--fvg)") },
  { id: "ifvg", group: "PD Array", name: "Inversion FVG (IFVG)", text: "Gövdeyle ters yönde kırılan FVG. Rolü değişir: destekse direnç gibi izlenir.", find: zone("ifvg", "var(--fvg)") },
  { id: "bpr", group: "PD Array", name: "Balanced Price Range (BPR)", text: "Zıt yönlü iki FVG'nin üst üste binen kısmı.", find: zone("bpr", "var(--fvg)") },
  { id: "vi", group: "PD Array", name: "Volume Imbalance", text: "Ardışık iki mumun gövdeleri arasında boşluk varken fitillerin üst üste binmesi.", find: zone("vi", "var(--soft)") },
  { id: "void", group: "PD Array", name: "Liquidity Void", text: "Art arda gelen büyük, tek yönlü mumların bıraktığı geniş dengesiz alan.", find: zone("void", "var(--soft)") },
  { id: "ndog", group: "PD Array", name: "NDOG ve NWOG", text: "Yeni gün açılış boşluğu 17:00 kapanışı ile 18:00 açılışı, yeni hafta açılış boşluğu cuma kapanışı ile pazar açılışı arasındadır.", find: (a) => zone("nwog", "var(--soft)")(a) ?? zone("ndog", "var(--soft)")(a) },
  { id: "ob", group: "PD Array", name: "Order Block", text: "Displacement'tan hemen önceki son ters mum. Yarısı Mean Threshold'dur.", rule: "Hareket FVG bırakmalı veya bir swing kırmalı. Öbür uçta kapanış bölgeyi bozar.", find: zone("ob", "var(--ob)") },
  { id: "breaker", group: "PD Array", name: "Breaker Block", text: "Likidite alındıktan sonra kırılan Order Block. Rolü tersine döner.", find: zone("breaker", "var(--breaker)") },
  { id: "mitigation", group: "PD Array", name: "Mitigation Block", text: "Breaker'a benzer ama likidite süpürülmeden, yeni dip veya tepe yapılmadan oluşur.", find: zone("mitigation", "var(--breaker)") },
  { id: "rejection", group: "PD Array", name: "Rejection Block", text: "Bir tepe veya dipteki uzun fitil. Bölge, gövde ucundan fitil ucuna kadardır.", find: zone("rejection", "var(--soft)") },
  { id: "propulsion", group: "PD Array", name: "Propulsion Block", text: "Bir Order Block'a dokunup ondan güç alarak yeni hareket başlatan mum.", find: zone("propulsion", "var(--ob)") },
];
