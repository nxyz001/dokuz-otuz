import type { Metadata } from "next";
import { ByMode } from "@/basic/ByMode";
import { getSettings } from "@/data/service";
export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getSettings()).mode === "basic" ? "Nasıl okunur?" : "Sözlük" });
export default function Page() { return <ByMode page="glossary" />; }
