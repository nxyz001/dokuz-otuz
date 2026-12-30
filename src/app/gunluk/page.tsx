import type { Metadata } from "next";
import { JournalPage } from "@/views/JournalPage";
export const metadata: Metadata = { title: "Günlük" };
export default function Page() { return <JournalPage />; }
