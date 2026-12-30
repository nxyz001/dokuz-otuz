import { describe, expect, it } from "vitest";
import * as E from "./index";
import { Bar, DEFAULT_PARAMS, Params } from "./index";
import { sampleBars } from "@/data/sample";
import { dayStory } from "./story";

const T0 = Date.UTC(2026, 5, 10, 14, 0); // 10:00 ET
const mk = (rows: number[][], t0 = T0, step = 60_000): Bar[] => rows.map(([o, h, l, c], i) => ({ t: t0 + i * step, o, h, l, c, v: 1 }));
const P = (x: Partial<Params> = {}): Params => ({ ...DEFAULT_PARAMS, ...x });
const loose = P({ fvgMinTicks: 0, fvgMinAtr: 0 });
const nan = (n: number) => new Array(n).fill(NaN);

describe("zaman", () => {
  it("9:30 ET yaz/kış geçiş haftalarında doğru dakikaya düşer", () => {
    // 2027: ABD yaz saati 14 Mart'ta başlar, 7 Kasım'da biter. Türkiye hep UTC+3.
    const ist = (d: string) => E.fmt(E.zonedToUtc(d, "09:30"), E.IST);
    expect(ist("2027-03-12")).toBe("17:30");
    expect(ist("2027-03-15")).toBe("16:30"); // ABD geçti, Avrupa 28 Mart'ta geçer
    expect(ist("2027-11-05")).toBe("16:30");
    expect(ist("2027-11-08")).toBe("17:30");
    expect(new Date(E.zonedToUtc("2027-03-15", "09:30")).toISOString()).toBe("2027-03-15T13:30:00.000Z");
    expect(new Date(E.zonedToUtc("2027-11-08", "09:30")).toISOString()).toBe("2027-11-08T14:30:00.000Z");
  });
  it("işlem günü 18:00 ET'de döner, gece yarısında değil", () => {
    expect(E.tradingDay(E.zonedToUtc("2026-06-09", "17:59"))).toBe("2026-06-09");
    expect(E.tradingDay(E.zonedToUtc("2026-06-09", "18:00"))).toBe("2026-06-10");
    expect(E.tradingDay(E.zonedToUtc("2026-06-10", "00:00"))).toBe("2026-06-10");
    expect(E.tradingDay(E.zonedToUtc("2026-06-07", "18:00"))).toBe("2026-06-08"); // pazar akşamı = pazartesi
  });
  it("Asya penceresi gece yarısını aşar", () => {
    const [a, b] = E.sessionWindow("2026-06-10", { start: "20:00", end: "00:00" });
    expect(a).toBe(E.zonedToUtc("2026-06-09", "20:00")); expect(b).toBe(E.zonedToUtc("2026-06-10", "00:00"));
  });
  it("tatil ve sıradaki açılış", () => {
    for (const d of ["2026-12-25", "2026-04-03", "2026-11-26", "2026-07-03", "2027-01-01", "2026-06-19"]) expect(E.isHoliday(d), d).toBe(true);
    expect(E.isHoliday("2026-12-24")).toBe(false);
    expect(E.nextCashOpen(Date.UTC(2026, 11, 25, 19, 0))).toBe(Date.UTC(2026, 11, 28, 14, 30));
  });
  it("roll günü vadeden 8 gün önceki perşembe", () => { expect(E.isRollDay("2026-12-10")).toBe(true); expect(E.isRollDay("2026-12-18")).toBe(false); });
});

describe("mumlar", () => {
  it("1m -> 5m, eksik dakika uydurmadan", () => {
    const b = mk([[1, 2, 0, 1], [1, 5, 1, 4], [4, 4, 3, 3], [3, 3, 2, 2], [2, 3, 1, 2], [2, 9, 2, 8]]); b.splice(2, 1);
    const r = E.resample(b, "5m");
    expect(r).toHaveLength(2); expect(r[0]).toMatchObject({ o: 1, h: 5, l: 0, c: 2, v: 4 }); expect(r[1].h).toBe(9);
    expect(E.findGaps(b, "1m")).toEqual([{ from: T0 + 120_000, to: T0 + 180_000, minutes: 1 }]);
  });
  it("günlük mum 18:00 ET'de başlar", () => {
    const a = E.zonedToUtc("2026-06-09", "16:59"), c = E.zonedToUtc("2026-06-09", "18:00");
    const r = E.resample([{ t: a, o: 1, h: 1, l: 1, c: 1, v: 1 }, { t: c, o: 2, h: 2, l: 2, c: 2, v: 1 }], "1d");
    expect(r.map((x) => x.t)).toEqual([E.zonedToUtc("2026-06-08", "18:00"), c]);
    expect(E.findGaps([{ t: a, o: 1, h: 1, l: 1, c: 1, v: 1 }, { t: c, o: 2, h: 2, l: 2, c: 2, v: 1 }], "1m")).toEqual([]);
  });
});

describe("swing", () => {
  const b = mk([[5, 6, 4, 5], [5, 9, 5, 8], [8, 8, 6, 6], [6, 7, 3, 4], [4, 8, 4, 7]]);
  it("n=1 fractal ve teyit gecikmesi", () => {
    const s = E.findSwings(b, "1m", 1);
    expect(s.map((x) => [x.kind, x.i, x.confirmIdx, x.price])).toEqual([["high", 1, 2, 9], ["low", 3, 4, 3]]);
    expect(s[0].ts).toBe(b[2].t + 60_000);
  });
  it("sağdaki mum yoksa swing yok", () => expect(E.findSwings(b.slice(0, 2), "1m", 1)).toHaveLength(0));
  it("eşit tepe varsayılan olarak swing değildir", () => {
    const q = mk([[1, 5, 1, 2], [2, 5, 1, 2], [2, 4, 1, 2]]);
    expect(E.findSwings(q, "1m", 1).filter((x) => x.kind === "high")).toHaveLength(0);
    expect(E.findSwings(q, "1m", 1, true).filter((x) => x.kind === "high")).toHaveLength(1);
  });
});

describe("süpürme", () => {
  const w = { sweepMode: "wick" as const, sweepReturnBars: 2, sweepMaxBeyondBars: 5 };
  it("fitil üstte, kapanış içeride", () => {
    const b = mk([[8, 9, 7, 8], [8, 12, 8, 9]]);
    expect(E.scanSweep(b, 10, "high", 0, 2, w).hit).toEqual({ idx: 1, breach: 1, extreme: 12, extremeIdx: 1 });
    expect(E.scanSweep(b, 6, "low", 0, 2, w).hit).toBeUndefined();
  });
  it("üstte kapanış süpürme değildir; sonra dönüş süpürmedir", () => {
    const b = mk([[8, 9, 7, 8], [8, 12, 8, 11], [11, 13, 11, 12], [12, 12, 8, 9]]);
    expect(E.scanSweep(b.slice(0, 3), 10, "high", 0, 3, w).hit).toBeUndefined();
    expect(E.scanSweep(b, 10, "high", 0, 4, w).hit).toMatchObject({ idx: 3, breach: 1, extreme: 13 });
  });
  it("çok uzun dışarıda kalan seviye kırılmıştır", () => {
    const b = mk([[8, 9, 7, 8], ...Array.from({ length: 8 }, () => [11, 12, 11, 11]), [11, 11, 8, 9]]);
    expect(E.scanSweep(b, 10, "high", 0, b.length, w)).toEqual({ brokenIdx: 7 });
  });
  it("fiyat zaten seviyenin üstündeyse önce içeri dönmeli", () => {
    const b = mk([[12, 13, 11, 12], [12, 13, 9, 9], [9, 11, 8, 9]]);
    expect(E.scanSweep(b, 10, "high", 1, 3, w).hit?.idx).toBe(2);
  });
});

describe("FVG", () => {
  const b = mk([[10, 11, 9, 10], [10, 11, 9, 11], [11, 16, 11, 15], [15, 17, 13, 16], [16, 18, 15, 17]]);
  it("5 mumda tam bir bullish FVG", () => {
    const f = E.fvgSeeds(b, nan(5), "1m", 0.25, loose);
    expect(f).toHaveLength(1); expect(f[0]).toMatchObject({ dir: "bull", bottom: 11, top: 13, confirmIdx: 3 });
  });
  it("bearish FVG aynası", () => {
    const m = b.map((x) => ({ ...x, o: 30 - x.o, h: 30 - x.l, l: 30 - x.h, c: 30 - x.c }));
    expect(E.fvgSeeds(m, nan(5), "1m", 0.25, loose)[0]).toMatchObject({ dir: "bear", top: 19, bottom: 17 });
  });
  it("minimum boyut ve eksik dakika filtresi", () => {
    expect(E.fvgSeeds(b, nan(5), "1m", 0.25, P({ fvgMinTicks: 9 }))).toHaveLength(0);
    const g = b.map((x, i) => (i > 2 ? { ...x, t: x.t + 60_000 } : x));
    expect(E.fvgSeeds(g, nan(5), "1m", 0.25, loose)).toHaveLength(0);
  });
  it("yaşam döngüsü: fresh, tapped, CE, filled, invalidated", () => {
    const c = b.concat(mk([[17, 17, 12.5, 14], [14, 14, 11.5, 13], [13, 13, 10.5, 12], [12, 12, 9, 10]], T0 + 5 * 60_000));
    const z = E.trackZone(c, "1m", E.fvgSeeds(c, nan(9), "1m", 0.25, loose)[0], 100);
    const at = (i: number) => E.zoneState(z, c[i].t + 60_000);
    expect([4, 5, 6, 7, 8].map(at)).toEqual(["fresh", "tapped", "mitigated", "filled", "invalidated"]);
  });
});

describe("yapı ve dönüş", () => {
  it("displacement gövde ve ATR şartı", () => {
    const b = mk([[10, 11, 9, 10], [10, 14, 10, 14], [14, 20, 10, 15]]);
    expect([...E.findDisplacement(b, [2, 2, 2], 1.5, 0.6)]).toEqual([0, 1, 0]);
  });
  // tepe 12 (i=1), dip süpürülür (i=4), 12 üstünde kapanış (i=6)
  const b = mk([[10, 11, 10, 11], [11, 12, 10, 10], [10, 10.5, 8.5, 9], [9, 9.6, 8.6, 9], [9, 9.5, 7, 9], [9, 11.5, 8.8, 11], [11, 14, 11, 13.5]]);
  it("MSS: süpürmeden önceki swing high üstünde kapanış", () => {
    const sw = E.findSwings(b, "1m", 1);
    const m = E.mssAfterSweep(b, sw, new Int8Array(7), 4, 7, "bull", 10, DEFAULT_PARAMS);
    expect(m).toMatchObject({ idx: 6, displacement: false }); expect(m!.swing.price).toBe(12);
    expect(E.mssAfterSweep(b, sw, new Int8Array(7), 4, 7, "bull", 1, DEFAULT_PARAMS)).toBeNull();
    expect(E.mssAfterSweep(b, sw, new Int8Array(7), 4, 7, "bull", 10, P({ mssNeedDisplacement: true }))).toBeNull();
  });
  it("BOS ve CHoCH ayrımı; fitil seçeneği", () => {
    const c = mk([[5, 6, 4, 5], [5, 8, 5, 6], [6, 7, 5, 6], [6, 10, 6, 9], [9, 9, 5.5, 8], [8, 9.5, 8, 9], [9, 9, 5, 5.2]]);
    const s = E.findStructure(c, E.findSwings(c, "1m", 1), new Int8Array(7), "1m", DEFAULT_PARAMS);
    expect(s.map((e) => [e.type, e.dir, e.i])).toEqual([["bos", "bull", 3], ["choch", "bear", 6]]);
    const d = mk([[5, 6, 4, 5], [5, 8, 5, 6], [6, 7, 5, 6], [6, 10, 6, 7]]);
    expect(E.findStructure(d, E.findSwings(d, "1m", 1), new Int8Array(4), "1m", DEFAULT_PARAMS)).toHaveLength(0);
    expect(E.findStructure(d, E.findSwings(d, "1m", 1), new Int8Array(4), "1m", P({ breakType: "wick" }))).toHaveLength(1);
  });
  it("CISD: düşüş serisinin ilk açılışının üstünde kapanış", () => {
    const c = mk([[10, 11, 9, 10.5], [10.5, 10.6, 9, 9.5], [9.5, 9.6, 8, 8.5], [8.5, 10, 8.5, 9.8], [9.8, 11, 9.7, 10.8]]);
    const r = E.findCisd(c, [], "1m", P({ cisdNeedSweep: false })).filter((e) => e.dir === "bull");
    expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ i: 4, price: 10.5 });
  });
  it("eşit tepeler toleransla eşleşir, arada aşan mum varsa eşleşmez", () => {
    const c = mk([[1, 5, 1, 2], [2, 10, 2, 3], [3, 6, 2, 3], [3, 9.5, 3, 4], [4, 5, 3, 4]]);
    const s = E.findSwings(c, "1m", 1);
    expect(E.equalLevels(c, s, nan(5), 0.25, DEFAULT_PARAMS).filter((l) => l.type === "EQH")).toMatchObject([{ price: 10 }]);
    expect(E.equalLevels(c, s, nan(5), 0.25, P({ eqTolTicks: 1 })).filter((l) => l.type === "EQH")).toHaveLength(0);
  });
  it("SMT: NQ daha düşük dip, peer daha yüksek dip", () => {
    const nq = mk([[10, 11, 10, 10], [10, 10, 7, 9], [9, 11, 9, 10], [10, 10, 6, 9], [9, 11, 9, 10]]);
    const es = mk([[10, 11, 10, 10], [10, 10, 7, 9], [9, 11, 9, 10], [10, 10, 8, 9], [9, 11, 9, 10]]);
    const p = P({ smtSwingN: 1 }), s = E.findSwings(nq, "1m", 1);
    const r = E.findSmt(nq, s, [], [], { name: "ES", bars: es, levels: [] }, "1m", p).filter((e) => e.dir === "bull");
    expect(r).toHaveLength(1); expect(r[0].ts).toBe(nq[4].t + 60_000);
    expect(E.findSmt(nq, s, [], [], { name: "ES", bars: nq, levels: [] }, "1m", p)).toHaveLength(0);
    expect(E.findSmt(nq, s, [], [], { name: "ES", bars: es.slice(3), levels: [] }, "1m", p)).toHaveLength(0);
  });
});

describe("Order Block, Breaker, Mitigation", () => {
  const p = P({ fvgMinTicks: 0, fvgMinAtr: 0, atrPeriod: 2 });
  const zones = (b: Bar[], q = p) => {
    const a = E.analyze(b, "1m", 0.25, q); return a.zones;
  };
  // yükseliş, son yükseliş mumu i=4 [12.4,13.6], aşağı displacement i=5
  const pre = [[10, 10.6, 9.8, 10.4], [10.4, 11, 9.4, 10.8], [10.8, 11.6, 10.6, 11.4], [11.4, 12.2, 11.3, 12.1], [12.4, 13.6, 12.4, 13.2], [13, 13.1, 9.9, 10], [10, 10.3, 9.8, 10.1]];
  it("bearish OB = displacement'tan önceki son yükseliş mumu; gövde seçeneği", () => {
    expect(zones(mk(pre)).filter((z) => z.type === "ob")).toMatchObject([{ dir: "bear", top: 13.6, bottom: 12.4 }]);
    expect(zones(mk(pre), { ...p, obZone: "body" }).find((z) => z.type === "ob")).toMatchObject({ top: 13.6, bottom: 12.4, mid: 12.8 });
  });
  it("likidite alınıp kırılırsa Breaker, alınmadan kırılırsa Mitigation", () => {
    const up = [[10.2, 12, 10.1, 11.9], [11.9, 14.5, 11.8, 14.2]];
    expect(zones(mk([...pre, ...up])).filter((z) => z.type === "mitigation")).toMatchObject([{ dir: "bull", top: 13.6 }]);
    const raid = [...pre.slice(0, 6), [10, 10.3, 9, 10.1], ...up];
    expect(zones(mk(raid)).filter((z) => z.type === "breaker")).toMatchObject([{ dir: "bull", top: 13.6 }]);
  });
});

describe("dealing range", () => {
  const r: E.DealingRange = { low: 100, high: 200, dir: "bull", fromT: 0, toT: 0, source: "" };
  it("EQ, OTE, uzantı ve konum", () => {
    const o = E.oteOf(r);
    expect(o.eq).toBe(150); expect(o.a).toBeCloseTo(138); expect(o.sweet).toBeCloseTo(129.5); expect(o.b).toBeCloseTo(121); expect(o.ext27).toBeCloseTo(227);
    expect(E.rangePos(r, 175)).toBe(0.75);
    expect(E.oteOf({ ...r, dir: "bear" }).a).toBeCloseTo(162);
  });
});

describe("9:30 istatistiği", () => {
  /** Düz bir gün kurar, verilen dakikaları (ET) değiştirir. */
  const day = (over: Record<string, number[]>) => {
    const a = E.sessionTime("2026-06-10", "18:00"), out: Bar[] = [];
    for (let m = 0; m < 1380; m++) {
      const t = a + m * 60_000, k = E.fmt(t, E.NY), z = m % 2 ? 0.5 : 0;
      const [o, h, l, c] = over[k] ?? [100, 100.5 + z, 99.5 - z, 100];
      out.push({ t, o, h, l, c, v: 1 });
    }
    return out;
  };
  const p = P({ judas: { ...DEFAULT_PARAMS.judas, firstMove: "points", firstMovePoints: 3 } });
  const base = { "03:00": [100, 104, 99, 100], "05:00": [100, 101, 95, 100] };
  it("yukarı Judas: gece yükseği süpürülür, dönüş teyit edilir", () => {
    const b = day({ ...base, "09:31": [100, 103.5, 100, 103], "09:32": [103, 106, 102, 103], "09:33": [103, 103, 98, 98.2], "09:40": [98, 98, 90, 97] });
    const r = E.openStats(b, "1m", p, ["on"])[0];
    expect(r).toMatchObject({ day: "2026-06-10", firstDir: "UP", sweptPrice: 104, sweepExcess: 2, reversal: true, openCross: true, extreme: 106, extremeIsDayExtreme: true });
    expect(E.fmt(r.sweepTs!, E.NY)).toBe("09:33"); expect(E.fmt(r.reversalTs!, E.NY)).toBe("09:34");
    expect(r.mfe).toBeCloseTo(8.2); expect(E.fmt(r.hodTs!, E.NY)).toBe("09:32"); expect(E.fmt(r.lodTs!, E.NY)).toBe("09:40");
  });
  it("süpürme yoksa dönüş sayılmaz; referans yoksa null", () => {
    const b = day({ ...base, "09:31": [100, 103.5, 100, 103] });
    expect(E.openStats(b, "1m", p, ["on"])[0]).toMatchObject({ firstDir: "UP", sweepTs: null, reversal: false });
    expect(E.openStats(b, "1m", p, ["pd"])[0].refHigh).toBeNull();
  });
});

describe("veri boşluğu", () => {
  const day = "2026-06-10", at = (hm: string) => E.sessionTime(day, hm);
  const run = (a: number, b: number): Bar[] => Array.from({ length: (b - a) / 300_000 }, (_, i) => ({ t: a + i * 300_000, o: 100, h: 101, l: 99, c: 100, v: 1 }));
  const next = run(E.sessionTime("2026-06-11", "18:00"), E.sessionTime("2026-06-11", "10:00"));
  it("tam günde gece, Londra ve PDH vardır", () => {
    const [d, n] = E.buildDays([...run(at("18:00"), at("17:00")), ...next], "5m", P());
    expect(d.on).not.toBeNull(); expect(d.london).not.toBeNull(); expect(d.partial).toBe(false); expect(n.prev).toBe(d);
  });
  it("gecenin yarısı eksikse gece aralığı ve ertesi günün PDH'si üretilmez", () => {
    const [d, n] = E.buildDays([...run(at("18:00"), at("00:00")), ...run(at("09:30"), at("17:00")), ...next], "5m", P());
    expect(d.asia).not.toBeNull(); expect(d.on).toBeNull(); expect(d.london).toBeNull(); expect(d.open930).not.toBeNull(); expect(d.partial).toBe(true); expect(n.prev).toBeNull();
  });
});

describe("geleceği görmeme", () => {
  const all = sampleBars("NQ", Date.UTC(2026, 0, 9, 22)), es = sampleBars("ES", Date.UTC(2026, 0, 9, 22));
  const bars = all.slice(-4200), peer = es.slice(-4200);
  const known = (a: E.FullAnalysis, at: number) => ({
    ev: a.events.filter((e) => e.ts <= at).map((e) => `${e.id}|${e.i}|${e.price}|${e.meta?.displacement}|${e.meta?.smt}`),
    zn: a.zones.filter((z) => z.ts <= at).map((z) => `${z.id}|${z.top}|${z.bottom}|${E.zoneState(z, at)}`),
    lv: a.levels.filter((l) => l.from <= at).map((l) => `${l.id}|${l.price}|${E.levelLive(l, at)}`).sort(),
    sw: a.swings.filter((s) => s.ts <= at).map((s) => `${s.t}|${s.label}|${(s.intermediateTs ?? Infinity) <= at}`),
  });
  const p = P({ zoneMaxBars: 5000 });
  const full = E.analyze(bars, "1m", 0.25, p, { name: "ES", bars: peer });
  it("tüm tespit türleri örnek veride görülür", () => {
    const t = new Set([...full.events.map((e) => e.type), ...full.zones.map((z) => z.type)]);
    for (const x of ["sweep", "bos", "choch", "mss", "cisd", "displacement", "smt", "fvg", "ifvg", "bpr", "ob", "breaker", "mitigation", "rejection", "propulsion", "ndog"]) expect(t.has(x as never), x).toBe(true);
  });
  it("her bölge, olay ve seviyenin kimliği tektir", () => {
    for (const xs of [full.zones, full.events, full.levels]) { const ids = xs.map((x) => x.id); expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]); }
  });
  it("kırılan seviye, teyit anında değil geçildiği mumda gösterilir", () => {
    const b = E.resample(sampleBars("NQ", Date.UTC(2026, 0, 9, 22)).slice(-14000), "5m"), a = E.analyze(b, "5m", 0.25, DEFAULT_PARAMS); let n = 0;
    for (const d of a.days) for (const x of dayStory(a, d.day, Infinity)) if (/hemen geri dönmedi\.$/.test(x.text)) {
      n++; const up = x.dir === "bull", beyond = (v: number) => (up ? v > x.level! : v < x.level!);
      expect(beyond(b[x.i].c)).toBe(true); expect(x.i === d.start || !beyond(b[x.i - 1].c)).toBe(true);
    }
    expect(n).toBeGreaterThan(0);
  });
  it("günün cümleleri sırayla gider, en çok altıdır ve ileriyi göstermez", () => {
    let seen = 0;
    for (const d of full.days) {
      const end = bars[d.end - 1].t + 60_000, all = dayStory(full, d.day, end); seen += all.length;
      expect(all.length).toBeLessThanOrEqual(6);
      expect(all.map((x) => x.n)).toEqual(all.map((_, i) => i + 1));
      for (const x of all) { expect(x.ts).toBeLessThanOrEqual(end); expect(x.i).toBeGreaterThanOrEqual(d.start); expect(x.i).toBeLessThan(d.end); expect(x.text).not.toMatch(/undefined|null/); }
      const n = (d.start + d.end) >> 1, at = bars[n - 1].t + 60_000, pre = E.analyze(bars.slice(0, n), "1m", 0.25, p, { name: "ES", bars: peer.filter((b) => b.t < at) });
      expect(dayStory(pre, d.day, at).map((x) => x.text)).toEqual(dayStory(full, d.day, at).map((x) => x.text));
    }
    expect(seen).toBeGreaterThan(3);
  });
  it.each([700, 1501, 2222, 2790, 3333, 4100])("ilk %i mumla hesap = tam hesabın o ana kadarki hali", (n) => {
    const at = bars[n - 1].t + 60_000;
    const pre = E.analyze(bars.slice(0, n), "1m", 0.25, p, { name: "ES", bars: peer.filter((b) => b.t < at) });
    expect(known(pre, at)).toEqual(known(full, at));
  });
});

describe("işaretin durduğu mum", () => {
  const T = Date.UTC(2026, 0, 5, 15), M = 60_000, bar = (t: number) => ({ t, o: 1, h: 1, l: 1, c: 1, v: 1 }), b = [0, 5, 10, 60, 65].map((m) => bar(T + m * M));
  it("anı içeren mumu bulur, boşlukta önceki muma düşer", () => { expect([0, 4, 5, 12, 40, 60, 69].map((m) => E.barAt(b, "5m", T + m * M))).toEqual([0, 0, 1, 2, 2, 3, 4]); });
  it("gösterilen günün dışındaki işareti göstermez", () => { expect([E.barAt(b, "5m", T - 1), E.barAt(b, "5m", T + 70 * M), E.barAt([], "5m", T)]).toEqual([-1, -1, -1]); });
});
