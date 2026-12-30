import { allExtents } from "@/data/service";
import { databento, oanda } from "@/data/providers";
import { guard, json } from "../util";
export const GET = guard(async () => json({
  keys: { databento: databento.available(), oanda: oanda.available(), telegram: !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) },
  extents: await allExtents(),
}));
