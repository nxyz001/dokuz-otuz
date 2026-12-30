import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { DDL } from "./schema";

const g = globalThis as unknown as { __db?: Promise<LibSQLDatabase> };

async function open(): Promise<LibSQLDatabase> {
  // Vercel'in Turso bağlantısı TURSO_ adlarını kendisi tanımlar
  let url = process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL;
  if (!url) {
    // Vercel'de proje klasörü yazılamaz; DATABASE_URL yoksa geçici klasör kullanılır (kalıcı değildir).
    const dir = process.env.VERCEL ? "/tmp" : path.join(process.cwd(), "data");
    mkdirSync(dir, { recursive: true });
    url = "file:" + path.join(dir, "dokuzotuz.db").replaceAll("\\", "/");
  }
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN });
  if (url.startsWith("file:")) { await client.execute("PRAGMA journal_mode=WAL"); await client.execute("PRAGMA synchronous=NORMAL"); await client.execute("PRAGMA busy_timeout=5000"); }
  await client.batch(DDL, "write");
  return drizzle(client);
}
export const db = () => (g.__db ??= open().catch((e) => { g.__db = undefined; throw e; }));
