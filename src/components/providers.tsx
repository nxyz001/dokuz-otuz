"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { THEME_COLOR, type Inst, type Settings } from "@/lib/settings";
import type { Params } from "@/engine/params";
import { IST, NY } from "@/engine/time";

type Patch = Partial<Omit<Settings, "params">> & { params?: Partial<Params> };
interface Ctx {
  s: Settings; update: (p: Patch) => void; replace: (s: Settings) => void; inst: Inst; setInst: (i: Inst) => void;
  tz: string; tz2: string; tzName: string; tz2Name: string; dark: boolean; saveError: string | null;
}
const C = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(C); if (!c) throw new Error("Providers eksik"); return c; };

const media = "(prefers-color-scheme: dark)";
const useSystemDark = () => useSyncExternalStore((f) => { const m = matchMedia(media); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia(media).matches, () => true);

export function Providers({ initial, children }: { initial: Settings; children: React.ReactNode }) {
  const [s, setS] = useState(initial), [inst, setI] = useState<Inst>("NQ"), [saveError, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), sys = useSystemDark();
  useEffect(() => { const v = localStorage.getItem("inst"); if (v === "NAS100") setI(v); }, []);
  useEffect(() => { document.documentElement.dataset.theme = s.theme; const c = THEME_COLOR[s.theme === "dark" || (s.theme === "system" && sys) ? 1 : 0]; document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => { m.content = c; }); }, [s.theme, sys]);

  const replace = useCallback((n: Settings) => {
    setS(n); clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await fetch("/api/settings", { method: "PUT", body: JSON.stringify(n) }).catch(() => null);
      setErr(r?.ok ? null : "Ayarlar kaydedilemedi; değişiklik bu sekmede geçerli.");
      if (r?.ok) window.dispatchEvent(new Event("settings-saved"));
    }, 350);
  }, []);
  const cur = useRef(s); cur.current = s;
  const update = useCallback((p: Patch) => {
    const n = { ...cur.current, ...p, params: { ...cur.current.params, ...p.params } } as Settings;
    cur.current = n; replace(n);
  }, [replace]);
  const setInst = useCallback((i: Inst) => { setI(i); localStorage.setItem("inst", i); }, []);
  const v = useMemo<Ctx>(() => {
    const ist = s.tz === "ist";
    return { s, update, replace, inst, setInst, saveError, tz: ist ? IST : NY, tz2: ist ? NY : IST, tzName: ist ? "İstanbul" : "New York", tz2Name: ist ? "New York" : "İstanbul", dark: s.theme === "dark" || (s.theme === "system" && sys) };
  }, [s, update, replace, inst, setInst, sys, saveError]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

/** Saniyede bir güncellenen saat. Sunucuda null döner, böylece hidrasyon uyuşmazlığı olmaz. */
export function useNow(step = 1000): number | null {
  const [n, set] = useState<number | null>(null);
  useEffect(() => { set(Date.now()); const t = setInterval(() => set(Date.now()), step); return () => clearInterval(t); }, [step]);
  return n;
}

/** Ayar kaydı sunucuya ulaştıkça artar; sunucuda hesaplanan istatistikler buna göre yeniden çekilir. */
export function useSaved(): number {
  const [n, set] = useState(0);
  useEffect(() => { const f = () => set((x) => x + 1); window.addEventListener("settings-saved", f); return () => window.removeEventListener("settings-saved", f); }, []);
  return n;
}
