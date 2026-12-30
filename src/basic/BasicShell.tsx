"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp, useNow } from "@/components/providers";
import { INSTRUMENTS, INST_LABEL } from "@/lib/settings";
import { HOUR, fmt, isCashDay, nextCashOpen, sessionTime, tradingDay } from "@/engine/time";
import { countdown } from "@/lib/format";

const NAV = [
  ["/", "Bugün", "Bugün", "M3 17l5-6 4 3 8-9M15 5h5v5"],
  ["/grafik", "Geçmiş günler", "Geçmiş", "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"],
  ["/istatistik", "İstatistik", "İstatistik", "M5 20v-7M12 20V5M19 20v-10"],
  ["/sozluk", "Nasıl okunur?", "Yardım", "M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"],
  ["/ayarlar", "Ayarlar", "Ayarlar", "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"],
] as const;
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" className="size-[22px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

function Clock() {
  const now = useNow(), { tz, tzName, tz2, tz2Name } = useApp(); if (now === null) return <div className="h-6" />;
  const today = tradingDay(now), since = now - sessionTime(today, "09:30"), live = isCashDay(today) && since >= 0 && since < 6.5 * HOUR;
  return <p className="flex flex-wrap gap-x-5 text-soft"><span>{live ? "Borsa açık" : <>Borsanın açılmasına <strong className="font-semibold text-ink">{countdown(nextCashOpen(now) - now)}</strong></>}</span>{[[tzName, tz], [tz2Name, tz2]].map(([n, z]) => <span key={n}>{n} <strong className="font-semibold text-ink">{fmt(now, z)}</strong></span>)}</p>;
}
/** Beş sayfalık sade çerçeve: masaüstünde solda, telefonda altta menü. */
export function BasicShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), { inst, setInst, saveError } = useApp();
  return (
    <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <a href="#icerik" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-panel focus:p-3">İçeriğe geç</a>
      <aside className="border-line bg-panel max-lg:contents lg:sticky lg:top-0 lg:h-dvh lg:border-r">
        <Link href="/" className="block px-7 pb-6 pt-6 text-xl font-bold tracking-tight max-lg:hidden">Dokuz Otuz</Link>
        <nav aria-label="Sayfalar" className="border-line bg-panel max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:flex max-lg:border-t max-lg:pb-[env(safe-area-inset-bottom)] max-lg:pl-[env(safe-area-inset-left)] max-lg:pr-[env(safe-area-inset-right)] lg:space-y-1 lg:px-3">
          {NAV.map(([h, l, short, d]) => { const on = path === h; return (
            <Link key={h} href={h} aria-current={on ? "page" : undefined} className={`flex items-center rounded-xl max-lg:flex-1 max-lg:flex-col max-lg:gap-0.5 max-lg:py-2 max-lg:text-[.8125rem] lg:gap-3 lg:px-4 lg:py-3 lg:text-[1.0625rem] ${on ? "font-semibold text-accent lg:bg-accent/10" : "text-ink hover:bg-raise max-lg:text-soft"}`}><Icon d={d} /><span className="max-lg:hidden">{l}</span><span className="lg:hidden">{short}</span></Link>); })}
        </nav>
      </aside>
      <div className="min-w-0 max-lg:pb-[calc(5rem+env(safe-area-inset-bottom))]">
        <header className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-4 lg:px-10 lg:pt-6">
          <div className="seg" role="group" aria-label="Fiyat">{INSTRUMENTS.map((i) => <button key={i} aria-pressed={inst === i} onClick={() => setInst(i)}>{INST_LABEL[i]}</button>)}</div>
          <Clock />
        </header>
        <main id="icerik" className="mx-auto max-w-[1180px] px-4 py-6 lg:px-10 lg:py-8">{saveError && <p role="alert" className="mb-3 text-bear">{saveError}</p>}{children}</main>
        <footer className="mx-auto flex max-w-[1180px] flex-wrap justify-between gap-x-8 gap-y-1 px-4 pb-8 pt-6 text-sm text-soft lg:px-10">
          <p>Eğitim amaçlıdır, yatırım tavsiyesi değildir.</p><p>Grafikler: <a className="underline" href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView Lightweight Charts</a></p>
        </footer>
      </div>
    </div>
  );
}
