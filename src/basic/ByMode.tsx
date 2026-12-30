"use client";
import { useApp } from "@/components/providers";
import { TodayPage } from "@/views/TodayPage";
import { ChartPage } from "@/views/ChartPage";
import { OpenStatsPage } from "@/views/OpenStatsPage";
import { GlossaryPage } from "@/views/GlossaryPage";
import { SettingsPage } from "@/views/SettingsPage";
import { BasicDay } from "./BasicDay";
import { BasicStats } from "./BasicStats";
import { BasicGuide } from "./BasicGuide";
import { BasicSettings } from "./ModeChoice";

const PAGES = {
  today: [() => <BasicDay key="today" />, TodayPage], chart: [() => <BasicDay key="past" past />, ChartPage], stats: [BasicStats, OpenStatsPage], glossary: [BasicGuide, GlossaryPage], settings: [BasicSettings, SettingsPage],
} as const;
/** Aynı adres, seçili görünüme göre basit ya da detaylı sayfayı açar. */
export function ByMode({ page }: { page: keyof typeof PAGES }) {
  const { s } = useApp(), Page = PAGES[page][s.mode === "basic" ? 0 : 1];
  return <Page />;
}
