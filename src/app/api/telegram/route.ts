import { z } from "zod";
import { guard, json } from "../util";
/** Uyarı metnini kullanıcının kendi botuna iletir. Yalnızca .env'de iki anahtar da varsa çalışır; bilgi verir, emir göndermez. */
export const POST = guard(async (r: Request) => {
  const { text } = z.object({ text: z.string().min(1).max(400) }).parse(await r.json());
  const t = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!t || !chat) return json({ error: "Telegram anahtarları .env içinde yok." }, 409);
  const x = await fetch(`https://api.telegram.org/bot${t}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(10_000) });
  return x.ok ? json({ ok: true }) : json({ error: `Telegram ${x.status} yanıtı verdi.` }, 502);
});
