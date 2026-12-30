import "server-only";
import { Bar, TF, TF_MS } from "@/engine/types";
import { AnyInst, Source } from "@/lib/settings";
import { DAY } from "@/engine/time";

/** Tüm dış kaynakların ortak arayüzü. Yalnızca fiyat okur; hiçbir sağlayıcıda emir veya hesap işlemi yoktur. */
export interface DataProvider {
  id: Source;
  envKey?: string;
  available(): boolean;
  /** Yalnızca KAPANMIŞ mumları, UTC ms ile döndürür. */
  fetchCandles(inst: AnyInst, tf: TF, fromUtc: number, toUtc: number): Promise<Bar[]>;
}

const get = async (url: string, init: RequestInit = {}) => {
  const r = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status} yanıtı verdi`);
  return r;
};
const ok = (b: Bar) => [b.o, b.h, b.l, b.c].every((x) => Number.isFinite(x) && x > 0) && b.h >= b.l;

const Y_SYM: Record<AnyInst, string> = { NQ: "NQ=F", NAS100: "^NDX", ES: "ES=F", YM: "YM=F" };
/** Yahoo'nun geriye dönük sınırları (gün) ve istek başına en uzun aralık. */
export const Y_LIMIT: Partial<Record<TF, [back: number, chunk: number]>> = { "1m": [29, 7], "5m": [59, 59], "15m": [59, 59], "1h": [729, 729] };

export const yahoo: DataProvider = {
  id: "yahoo",
  available: () => true,
  async fetchCandles(inst, tf, from, to) {
    const lim = Y_LIMIT[tf];
    if (!lim) return [];
    const start = Math.max(from, Date.now() - lim[0] * DAY), jobs: [number, number][] = [];
    for (let a = start; a < to; a += lim[1] * DAY) jobs.push([a, Math.min(to, a + lim[1] * DAY)]);
    const parts = await Promise.all(jobs.map(async ([a, b]) => {
      const u = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(Y_SYM[inst])}?interval=${tf}&period1=${Math.floor(a / 1000)}&period2=${Math.ceil(b / 1000)}&includePrePost=true`;
      const j = await (await get(u, { headers: { "User-Agent": "Mozilla/5.0" } })).json();
      const r = j?.chart?.result?.[0], q = r?.indicators?.quote?.[0];
      if (!r?.timestamp || !q) return [];
      const ms = TF_MS[tf], known = (r.meta?.regularMarketTime ?? 0) * 1000;
      // Piyasa akarken son mum yarımdır; borsa saatine göre kapanmamış mumlar atılır.
      const limit = Date.now() - known < 30 * 60_000 ? known + 1500 : Infinity;
      const out: Bar[] = [];
      (r.timestamp as number[]).forEach((s, i) => {
        const t = s * 1000;
        if (t % ms !== 0 || t + ms > limit || q.close[i] == null) return; // null dakika = eksik, doldurulmaz
        const bar = { t, o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i] ?? 0 };
        if (ok(bar)) out.push(bar);
      });
      return out;
    }));
    return parts.flat();
  },
};

/** Databento (CME Globex MDP 3.0), hacme göre sürekli kontrat, 1m OHLCV. Kullanım ücretlidir; yalnızca elle başlatılır. */
export const databento: DataProvider = {
  id: "databento", envKey: "DATABENTO_API_KEY",
  available: () => !!process.env.DATABENTO_API_KEY,
  async fetchCandles(inst, tf, from, to) {
    if (tf !== "1m" || inst === "NAS100") return [];
    const headers = { Authorization: "Basic " + Buffer.from(process.env.DATABENTO_API_KEY + ":").toString("base64") };
    const range = await (await get("https://hist.databento.com/v0/metadata.get_dataset_range?dataset=GLBX.MDP3", { headers })).json();
    const end = Math.min(to, Date.parse(range.end));
    if (!(end > from)) return [];
    const body = new URLSearchParams({
      dataset: "GLBX.MDP3", symbols: `${inst}.v.0`, stype_in: "continuous", schema: "ohlcv-1m",
      start: new Date(from).toISOString(), end: new Date(end).toISOString(), encoding: "json", pretty_px: "true", pretty_ts: "true",
    });
    const r = await fetch("https://hist.databento.com/v0/timeseries.get_range", { method: "POST", headers, body, signal: AbortSignal.timeout(180_000) });
    if (!r.ok) throw new Error(`Databento ${r.status} yanıtı verdi`);
    return (await r.text()).split("\n").filter(Boolean).map((line) => {
      const x = JSON.parse(line);
      return { t: Math.floor(Date.parse(x.hd.ts_event) / 60_000) * 60_000, o: +x.open, h: +x.high, l: +x.low, c: +x.close, v: +x.volume };
    }).filter(ok);
  },
};

const O_SYM: Record<AnyInst, string> = { NQ: "NAS100_USD", NAS100: "NAS100_USD", ES: "SPX500_USD", YM: "US30_USD" };
/** OANDA v20 fiyat mumları (orta fiyat). Yalnızca /instruments/.../candles uç noktası kullanılır. */
export const oanda: DataProvider = {
  id: "oanda", envKey: "OANDA_API_TOKEN",
  available: () => !!process.env.OANDA_API_TOKEN,
  async fetchCandles(inst, tf, from, to) {
    if (tf !== "1m") return [];
    const host = process.env.OANDA_ENV === "live" ? "api-fxtrade" : "api-fxpractice", out: Bar[] = [];
    for (let a = from, k = 0; a < to && k < 200; k++) {
      const u = `https://${host}.oanda.com/v3/instruments/${O_SYM[inst]}/candles?price=M&granularity=M1&count=5000&from=${new Date(a).toISOString()}`;
      const j = await (await get(u, { headers: { Authorization: `Bearer ${process.env.OANDA_API_TOKEN}` } })).json();
      const c = (j.candles ?? []) as { complete: boolean; time: string; volume: number; mid: Record<"o" | "h" | "l" | "c", string> }[];
      for (const x of c) if (x.complete) out.push({ t: Date.parse(x.time), o: +x.mid.o, h: +x.mid.h, l: +x.mid.l, c: +x.mid.c, v: x.volume });
      const last = c.at(-1);
      if (!last || c.length < 5000) break;
      a = Date.parse(last.time) + 60_000;
    }
    return out.filter((b) => b.t < to && ok(b));
  },
};
export const PROVIDERS = { yahoo, databento, oanda };

