// Siteyi aynı Wi-Fi'daki telefonlara açar: npm run telefon
import { spawn, spawnSync } from "node:child_process";
import { networkInterfaces } from "node:os";
import { createRequire } from "node:module";

const next = createRequire(import.meta.url).resolve("next/dist/bin/next"), port = process.env.PORT ?? "3100";
const ip = Object.values(networkInterfaces()).flat().find((a) => a && a.family === "IPv4" && !a.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))?.address;
if (!ip) { console.error("Wi-Fi bağlantısı bulunamadı. Bilgisayarı ağa bağlayıp yeniden dene."); process.exit(1); }
console.log("Site hazırlanıyor, yaklaşık bir dakika sürer...");
const b = spawnSync(process.execPath, [next, "build"], { encoding: "utf8" });
if (b.status !== 0) { console.error(b.stdout, b.stderr); process.exit(1); }
console.log(`\n  Telefonda Safari'yi aç ve bu adrese git:  http://${ip}:${port}\n\n  Telefon aynı Wi-Fi'da olmalı. Bu ağdaki herkes siteyi açıp ayarları değiştirebilir.\n  Kapatmak için Ctrl+C.\n`);
spawn(process.execPath, [next, "start", "-H", ip, "-p", port], { stdio: ["inherit", "ignore", "inherit"] }).on("exit", (c) => process.exit(c ?? 0));
