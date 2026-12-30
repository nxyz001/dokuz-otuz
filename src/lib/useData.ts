"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Bar, TF } from "@/engine/types";
import { analyze, FullAnalysis } from "@/engine/analyze";
import type { Params } from "@/engine/params";
import type { AnyInst, Source } from "./settings";

export interface BarsRes { inst: AnyInst; tf: TF; source: Source; wanted: Source; note: string | null; label: string; tick: number; bars: Bar[] }

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(url, init); } catch { throw new Error("Sunucuya ulaşılamadı. Uygulamanın çalıştığından emin ol."); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error ?? `Sunucu ${r.status} yanıtı verdi.`);
  return j as T;
}
export async function fetchBars(inst: AnyInst, tf: TF, o: { end?: string; source?: Source; days?: number } = {}): Promise<BarsRes> {
  const q = new URLSearchParams({ inst, tf });
  if (o.end) q.set("end", o.end); if (o.source) q.set("source", o.source); if (o.days) q.set("days", String(o.days));
  const j = await getJson<Omit<BarsRes, "bars"> & { bars: number[][] }>(`/api/bars?${q}`);
  return { ...j, bars: j.bars.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })) };
}

/** Basit veri kancası: anahtar değişince yeniden çeker, poll verilirse tazeler. Eski yanıtlar yok sayılır. */
export function useFetch<T>(key: string | null, fn: () => Promise<T>, poll?: number) {
  const [st, set] = useState<{ key: string | null; data: T | null; error: string | null }>({ key: null, data: null, error: null });
  const f = useRef(fn); f.current = fn;
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!key) return;
    let dead = false, at = Date.now();
    const run = () => { at = Date.now(); return f.current().then((data) => { if (!dead) set({ key, data, error: null }); }, (e) => { if (!dead) set((o) => ({ key, data: o.key === key ? o.data : null, error: e.message })); }); };
    run();
    const t = poll ? setInterval(() => { if (!document.hidden) run(); }, poll) : undefined;
    // Telefon kilitliyken sayaç durur; ekrana dönünce beklemeden tazelenir
    const back = () => { if (poll && !document.hidden && Date.now() - at >= poll) run(); };
    document.addEventListener("visibilitychange", back);
    return () => { dead = true; clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [key, poll, n]);
  return { data: st.key === key ? st.data : null, error: st.key === key ? st.error : null, reload: useCallback(() => setN((x) => x + 1), []) };
}

interface Loaded { main: BarsRes; peer: Bar[]; htf: { tf: TF; bars: Bar[] }[] }
const HTF_OF: Record<TF, TF[]> = { "1m": ["15m", "1h"], "5m": ["15m", "1h"], "15m": ["1h", "4h"], "1h": ["4h", "1d"], "4h": ["1d"], "1d": [] };

export function useAnalysis(inst: AnyInst, tf: TF, params: Params, source: Source, o: { end?: string; poll?: number } = {}) {
  const peer = params.smtPeer;
  const r = useFetch<Loaded>(`${inst}|${tf}|${o.end ?? ""}|${peer}|${source}`, async () => {
    const main = await fetchBars(inst, tf, { end: o.end });
    const [p, ...h] = await Promise.all([
      fetchBars(peer, tf, { end: o.end, source: main.source }).then((x) => x.bars, () => []),
      ...HTF_OF[tf].map((t) => fetchBars(inst, t, { end: o.end }).then((x) => ({ tf: t, bars: x.source === main.source ? x.bars : [] }), () => ({ tf: t, bars: [] as Bar[] }))),
    ]);
    return { main, peer: p, htf: h };
  }, o.poll);
  const d = r.data;
  const a = useMemo<FullAnalysis | null>(() => (d && d.main.bars.length ? analyze(d.main.bars, tf, d.main.tick, params, { name: peer, bars: d.peer }) : null), [d, tf, params, peer]);
  const htf = useMemo(() => (d ? d.htf.filter((x) => x.bars.length).map((x) => analyze(x.bars, x.tf, d.main.tick, params)) : []), [d, params]);
  return { a, htf, main: d?.main ?? null, hasPeer: !!d?.peer.length, error: r.error, loading: !d && !r.error, reload: r.reload };
}
