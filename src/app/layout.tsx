import type { Metadata, Viewport } from "next";
import "./globals.css";
import { THEME_COLOR } from "@/lib/settings";
import { getSettings } from "@/data/service";
import { Providers } from "@/components/providers";
import { Shell } from "@/components/Shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Dokuz Otuz", template: "%s | Dokuz Otuz" }, description: "NAS100 ve NQ için ICT tarzı analiz, istatistik ve eğitim aracı. Emir göndermez, yatırım tavsiyesi değildir.", appleWebApp: { title: "Dokuz Otuz", statusBarStyle: "default" }, formatDetection: { telephone: false, date: false, address: false, email: false } };
/** Çentikli ekranlarda kenara kadar yayılır; güvenli boşluklar globals.css ve menüde verilir. */
export async function generateViewport(): Promise<Viewport> {
  const { theme } = await getSettings(), [light, dark] = THEME_COLOR;
  return { viewportFit: "cover", themeColor: theme === "system" ? [{ media: "(prefers-color-scheme: light)", color: light }, { media: "(prefers-color-scheme: dark)", color: dark }] : theme === "dark" ? dark : light };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  return <html lang="tr" data-theme={s.theme}><body><Providers initial={s}><Shell>{children}</Shell></Providers></body></html>;
}
