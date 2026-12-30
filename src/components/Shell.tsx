"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp, useNow } from "./providers";
import { AlertWatcher } from "./AlertWatcher";
import { BasicShell } from "@/basic/BasicShell";
import { INSTRUMENTS, INST_LABEL } from "@/lib/settings";
import { HOUR, fmt, isCashDay, nextCashOpen, sessionTime, tradingDay } from "@/engine/time";
import { countdown } from "@/lib/format";

const NAV: [string, [string, string][]][] = [
  ["Canlı", [["/", "Bugün"], ["/grafik", "Grafik"]]],
  ["Geçmişe bak", [["/istatistik", "9:30 istatistikleri"], ["/reversal", "Dönüş tarayıcı"], ["/pd-array", "Bölge istatistikleri"], ["/replay", "Gün tekrarı"]]],
  ["Diğer", [["/gunluk", "Günlük"], ["/sozluk", "Sözlük"], ["/ayarlar", "Ayarlar"]]],
];

function Clock() {
  const now = useNow(), { tz, tz2, tzName, tz2Name } = useApp();
  if (now === null) return <div className="h-6" />;
  const open = nextCashOpen(now), today = tradingDay(now), since = now - sessionTime(today, "09:30"), live = isCashDay(today) && since >= 0 && since < 6.5 * HOUR;
  return (
    <p className="flex flex-wrap items-baseline gap-x-5 text-soft">
      <span title={live ? "New York 09:30 açılışından beri" : `Sıradaki açılış: ${fmt(open, tz, "dmhm")} ${tzName}, New York 09:30`}>{live ? "Borsa açık, açılıştan beri" : "Borsanın açılışına"} <strong className="font-semibold text-ink">{countdown(live ? since : open - now)}</strong></span>
      <span>{tzName} <strong className="font-semibold text-ink">{fmt(now, tz)}</strong></span>
      <span>{tz2Name} <strong className="font-semibold text-ink">{fmt(now, tz2)}</strong></span>
    </p>
  );
}

function ThemeButton() {
  const { dark, update } = useApp();
  return <button className="rounded-lg px-3 py-1.5 text-left text-soft hover:bg-raise hover:text-ink" onClick={() => update({ theme: dark ? "light" : "dark" })}>{dark ? "Açık temaya geç" : "Koyu temaya geç"}</button>;
}

export function Shell({ children }: { children: React.ReactNode }) {
  return useApp().s.mode === "basic" ? <><BasicShell>{children}</BasicShell><AlertWatcher /></> : <DetailedShell>{children}</DetailedShell>;
}
function DetailedShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), { inst, setInst, saveError } = useApp(), [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  return (
    <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <a href="#icerik" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-panel focus:p-3">İçeriğe geç</a>
      <aside className="border-line bg-panel max-lg:border-b lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:border-r">
        <div className="flex items-center justify-between px-6 py-3 lg:pb-4 lg:pt-6">
          <Link href="/" className="text-xl font-bold tracking-tight">Dokuz Otuz</Link>
          <button className="btn lg:hidden" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}>{menu ? "Kapat" : "Menü"}</button>
        </div>
        <div id="menu" className={`flex-1 flex-col px-3 pb-4 ${menu ? "flex" : "hidden"} lg:flex`}>
          <nav aria-label="Sayfalar" className="flex-1 space-y-5">
            {NAV.map(([g, xs]) => (
              <div key={g}><p className="px-3 pb-1 text-sm text-soft">{g}</p>
                {xs.map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className={`block rounded-lg px-3 py-1.5 ${path === h ? "bg-raise font-semibold text-ink" : "hover:bg-raise"}`}>{l}</Link>)}
              </div>
            ))}
          </nav>
          <div className="mt-5 flex flex-col"><ThemeButton /></div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-4 lg:px-8 lg:pt-5">
          <div className="seg" role="group" aria-label="Enstrüman">
            {INSTRUMENTS.map((i) => <button key={i} aria-pressed={inst === i} onClick={() => setInst(i)}>{INST_LABEL[i]}</button>)}
          </div>
          <Clock />
        </header>
        <main id="icerik" className="mx-auto max-w-[1500px] px-4 py-6 lg:px-8">
          {saveError && <p role="alert" className="mb-3 text-bear">{saveError}</p>}
          {children}
        </main>
        <footer className="mx-auto flex max-w-[1500px] flex-wrap justify-between gap-x-8 gap-y-1 px-4 pb-8 pt-2 text-sm text-soft lg:px-8">
          <p>Eğitim amaçlıdır, yatırım tavsiyesi değildir. Site emir göndermez ve broker hesabına bağlanmaz.</p>
          <p>Grafikler: <a className="underline" href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView Lightweight Charts</a></p>
        </footer>
      </div>
      <AlertWatcher />
    </div>
  );
}
