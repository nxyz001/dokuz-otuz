"use client";
import { useApp } from "@/components/providers";
import { fmt, dateKey, sessionTime } from "@/engine/time";

/** Şematik çizimler: gerçek veri değildir, yalnızca kavramı gösterir. */
const Draw = ({ d, level, dot, name }: { d: string; level?: number; dot?: [number, number]; name: string }) => (
  <svg viewBox="0 0 200 110" className="w-full rounded-xl border border-line bg-panel" role="img" aria-label={name}>
    {level !== undefined && <line x1="12" x2="188" y1={level} y2={level} stroke="var(--ink)" strokeDasharray="5 5" opacity=".6" />}
    <path d={d} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    {dot && <circle cx={dot[0]} cy={dot[1]} r="6" fill="var(--accent)" stroke="var(--panel)" strokeWidth="2.5" />}
  </svg>
);
export function BasicGuide() {
  const { tz, tzName } = useApp(), open = fmt(sessionTime(dateKey(Date.now()), "09:30"), tz);
  const pics: [string, string, React.ReactNode][] = [
    ["Seviye", "Fiyatın daha önce döndüğü en yüksek ya da en düşük nokta. Grafikte kesikli çizgiyle durur.", <Draw key="a" name="Fiyatın altında kaldığı kesikli seviye çizgisi" level={28} d="M12 88 L45 58 L70 30 L98 66 L125 52 L150 74 L185 50" dot={[70, 30]} />],
    ["Seviyeyi geçti ama kalamadı", "Fiyat çizgiyi kısa süre aşar, sonra geri döner. Sitenin en çok baktığı durum budur.", <Draw key="b" name="Seviyeyi aşıp geri dönen fiyat" level={40} d="M12 92 L50 66 L82 50 L108 22 L128 48 L155 72 L186 86" dot={[108, 22]} />],
    ["Seviyeyi aştı", "Fiyat çizgiyi geçer ve öbür tarafta devam eder.", <Draw key="c" name="Seviyeyi aşıp devam eden fiyat" level={58} d="M12 94 L48 76 L76 84 L108 56 L135 42 L158 48 L186 18" dot={[108, 56]} />],
    ["Yön döndü", "Düşen fiyat son küçük tepesini aşarsa yön yukarı, çıkan fiyat son küçük dibini kırarsa yön aşağı dönmüş sayılır.", <Draw key="d" name="Düşüşten yükselişe dönen fiyat" d="M12 18 L48 52 L70 38 L108 92 L136 62 L152 74 L186 26" dot={[166, 54]} />],
  ];
  const words: [string, string][] = [
    ["NQ vadeli", "Amerika'nın 100 büyük şirketini izleyen Nasdaq-100 endeksinin vadeli işlem fiyatı. Neredeyse günün tamamında işlem görür."],
    ["NAS100", "Aynı endeksin kendisi. Yalnızca borsa açıkken değişir, bu yüzden gecesi yoktur."],
    ["Puan", "Fiyattaki bir birimlik değişim. 28.000'den 28.050'ye çıkış 50 puandır."],
    ["Borsa açılışı", `New York borsası orada 09:30'da açılır. Bugün bu, ${tzName} saatiyle ${open}. En hareketli an genelde budur.`],
    ["Gece, Asya ve Londra seansı", "New York açılmadan önceki saatler. O sırada oluşan en yüksek ve en düşük fiyatlar gün içinde seviye olarak izlenir."],
    ["Numaralar ve işaretler", "Grafikteki yuvarlak 1, 2, 3 numaralarını site koyar, altındaki listeyle eşleşirler ve taşınmazlar. Turuncu işaretler senindir: \"İşaret koy\" düğmesiyle eklenir, sürüklenerek taşınır, üstüne tıklayınca not yazılır ya da silinir."],
    ["Genel yön", "Son günlerde fiyatın tepeleri ve dipleri yükseliyor mu, alçalıyor mu? Bir tahmin değildir."],
  ];
  return (
    <>
      <div className="mb-6"><h1>Nasıl okunur?</h1><p className="mt-1 text-soft">Sitede gördüğün çizgiler ve sözcükler ne demek? Çizimler örnektir, gerçek fiyat değildir.</p></div>
      <div className="grid gap-x-8 gap-y-8 sm:grid-cols-2">{pics.map(([t, x, p]) => <section key={t}>{p}<h2 className="mt-3">{t}</h2><p className="max-w-[56ch] text-soft">{x}</p></section>)}</div>
      <dl className="mt-10 max-w-3xl">{words.map(([t, x]) => <div key={t} className="grid gap-x-8 gap-y-1 border-t border-line py-4 sm:grid-cols-[210px_1fr]"><dt className="font-semibold">{t}</dt><dd className="text-soft">{x}</dd></div>)}</dl>
    </>
  );
}
