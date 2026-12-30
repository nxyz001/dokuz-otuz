"use client";
import { useApp, useNow } from "./providers";
import type { BarsRes } from "@/lib/useData";
import { fmt, isCashDay, minuteOfDay, tradingDay } from "@/engine/time";

/** Verinin ne kadar güncel olduğunu tek cümleyle söyler. */
export function LiveStatus({ main, at }: { main: BarsRes | null; at: number }) {
  const now = useNow(15_000), { tz, inst } = useApp();
  if (!main || now === null || !at) return null;
  const m = minuteOfDay(now), day = tradingDay(now), open = isCashDay(day) && (inst === "NAS100" ? m >= 570 && m < 960 : m < 1020 || m >= 1080);
  const age = Math.round((now - at) / 60_000), yahoo = main.source === "yahoo", live = open && age <= 30;
  if (main.source !== "yahoo" && main.source !== "oanda") return <p>Kayıtlı veri gösteriliyor, canlı değil. Son mum {fmt(at, tz, "dmhm")}.</p>;
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-medium text-ink"><i aria-hidden className={`mr-2 inline-block size-2 rounded-full ${live ? "bg-bull" : open ? "bg-bell" : "bg-soft"}`} />{live ? "Piyasa açık" : open ? "Yeni fiyat gelmiyor" : "Piyasa kapalı"}</span>
      <span>Son mum {fmt(at, tz, live ? "hm" : "dmhm")}. {live ? "Dakikada bir yenilenir." : open ? `Kaynak ${age} dakikadır yeni veri vermedi.` : "Açılınca fiyat kendiliğinden yenilenir."}{live && yahoo && inst === "NQ" ? " Yahoo vadeli fiyatı yaklaşık 10 dakika gecikmeli verir." : ""}</span>
    </p>
  );
}
