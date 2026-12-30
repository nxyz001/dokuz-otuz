"use client";
import { useEffect, useRef, useState } from "react";
import type { AnyInst } from "./settings";
import { getJson } from "./useData";

/** Kullanıcının grafiğe koyduğu işaret. ts, üstünde durduğu mumun açılışıdır (UTC). */
export interface UserMark { id: string; instrumentId: AnyInst; ts: number; price: number; note: string }
const NONE: UserMark[] = [];
export const newMarkId = () => Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(36).padStart(2, "0")).join("");

/** İşaretler ekranda hemen değişir, sunucuya sırayla yazılır. Yazılamazsa sunucudaki hali geri yüklenir. */
export function useMarks(inst: AnyInst) {
  const [st, set] = useState<{ inst: AnyInst; list: UserMark[]; ready: boolean; error: string | null }>({ inst, list: NONE, ready: false, error: null });
  const chain = useRef<Promise<unknown>>(Promise.resolve()), cur = useRef(inst); cur.current = inst;
  const load = (error: string | null = null) => getJson<UserMark[]>(`/api/marks?inst=${inst}`).then(
    (list) => { if (cur.current === inst) set({ inst, list, ready: true, error }); },
    (e) => { if (cur.current === inst) set((o) => ({ inst, list: o.inst === inst ? o.list : NONE, ready: false, error: `İşaretlerin yüklenemedi. ${e.message}` })); });
  useEffect(() => { void load(); }, [inst]); // eslint-disable-line react-hooks/exhaustive-deps
  const write = (change: (l: UserMark[]) => UserMark[], url: string, init: RequestInit) => {
    set((o) => (o.inst === inst ? { ...o, list: change(o.list), error: null } : o));
    chain.current = chain.current.then(() => getJson(url, init)).catch((e) => load(`İşaret kaydedilemedi. ${e.message}`));
  };
  const mine = st.inst === inst;
  return {
    list: mine ? st.list : NONE, ready: mine && st.ready, error: mine ? st.error : null,
    put: (m: UserMark) => write((l) => [...l.filter((x) => x.id !== m.id), m], "/api/marks", { method: "PUT", body: JSON.stringify(m) }),
    remove: (m: UserMark) => write((l) => l.filter((x) => x.id !== m.id), `/api/marks?${new URLSearchParams({ id: m.id, inst })}`, { method: "DELETE" }),
  };
}
