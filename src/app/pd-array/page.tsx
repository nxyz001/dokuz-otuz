import type { Metadata } from "next";
import { ZoneStatsPage } from "@/views/ZoneStatsPage";
export const metadata: Metadata = { title: "Bölge istatistikleri" };
export default function Page() { return <ZoneStatsPage />; }
