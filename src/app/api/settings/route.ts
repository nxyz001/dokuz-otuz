import { getSettings, saveSettings } from "@/data/service";
import { settingsSchema } from "@/lib/settings";
import { guard, json } from "../util";
export const GET = guard(async () => json(await getSettings()));
export const PUT = guard(async (r: Request) => { const s = settingsSchema.parse(await r.json()); await saveSettings(s); return json(s); });
