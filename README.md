# Dokuz Otuz

**Canlı site:** https://dokuz-otuz.vercel.app

NAS100 / NQ için ICT tarzı analiz ve eğitim sitesi. New York nakit açılışındaki (09:30 ET) ilk hareketi, likidite süpürmelerini, dönüşleri ve PD array'leri kurallarla bulur, sayar ve grafikte gösterir.

**Eğitim amaçlıdır, yatırım tavsiyesi değildir.** Site emir göndermez ve hiçbir broker hesabına bağlanmaz. İstenen özelliklerin tam metni: [docs/brief.md](docs/brief.md).

## Kurulum

Node.js 22 veya üstü gerekir. Anahtar gerekmez.

```powershell
npm install
```

```powershell
npm run dev
```

Site http://localhost:3000 adresinde açılır. İlk açılışta geçmiş mumlar indirildiği için birkaç saniye bekletir. Günlük kullanım için `npm run build`, ardından `npm start` daha hızlıdır.

| Komut | Ne yapar |
| --- | --- |
| `npm test` | Tespit motorunun ve CSV okuyucunun testleri |
| `npm run typecheck` | Tip denetimi |
| `npm run build` / `npm start` | Üretim sürümü |
| `npm run telefon` | Aynı Wi-Fi'daki telefona açar |

Site yalnızca bu bilgisayardan açılır (`localhost`). Veriler `data/dokuzotuz.db` dosyasında durur; yedek almak için site kapalıyken bu dosyayı kopyala.

## Sayfalar

| Sayfa | Ne işe yarar |
| --- | --- |
| Bugün | Son fiyat, genel yön, en yakın seviyeler, grafik ve kontrol listesi; altta seviyeler, bölgeler (PD Array Matrix), olaylar ve seans saatleri |
| Grafik | 1 dakikadan günlüğe mumlar, istenen güne gitme, tespit kuralları. "Sade" yalnızca en yakın seviye ve bölgeleri çizer; "Ayrıntılı" bütün katmanları ve elle aralık çizmeyi açar |
| 9:30 istatistikleri | İlk hareket, süpürme ve dönüş oranları; güne, aya, boşluğa göre kırılım; HOD/LOD saatleri |
| Dönüş tarayıcı (reversal) | Süpürme, MSS ve FVG'ye dönüş dizileri; satıra tıklayınca grafikte o an açılır |
| Bölge istatistikleri (PD array) | Bölge türüne göre dokunma, ortasına ulaşma, dolma ve tepki oranları |
| Gün tekrarı (replay) | Günü mum mum oynatır; yalnızca o anda bilinebilenler görünür |
| Günlük | Kurulum, not, plan, sonuç ve ekran görüntüsü kaydı |
| Sözlük | Kısa tanımlar, kural metni ve veriden bulunan gerçek örnekler |
| Ayarlar | Saat dilimi, tema, veri kaynağı, CSV, seans saatleri, bütün eşikler, haber günleri, uyarılar |

### Basit ve Detaylı görünüm

Site **Basit** görünümle açılır: Bugün, Geçmiş günler, İstatistik, Nasıl okunur?, Ayarlar. Tek fiyat grafiği vardır; numaralar altındaki cümlelere karşılık gelir. Yukarıdaki tablo **Detaylı** görünümün sayfalarıdır. Ayarlar'ın en üstündeki "Site görünümü" ikisi arasında geçiş yapar. İki görünüm aynı veriyi ve aynı kuralları kullanır; basit sayfaların kodu `src/basic`, günün cümleleri `src/engine/story.ts` içindedir.

Grafikler iki görünümde de fare tekerleğiyle ya da + / − düğmeleriyle yakınlaşır, sürüklenerek gezilir. Dakikalık yenileme yakınlaştırmayı bozmaz. İstanbul ve New York saati üst satırda birlikte durur; Basit'te saat dilimi seçimi yoktur, Detaylı ayarlarda vardır.

Basit grafiğe "İşaret koy" düğmesiyle taşınabilir, silinebilir işaretler ve 60 karaktere kadar not eklenir. Mumun UTC zamanı ve fiyatla `user_marks` tablosunda, NQ ve NAS100 için ayrı ayrı saklanır; hesaplara ve istatistiklere girmez. Kod: `src/basic/Pins.tsx`, `src/lib/useMarks.ts`.

## Anahtarlar (isteğe bağlı)

`.env.example` dosyasını `.env` adıyla kopyala ve gerekenleri doldur. Anahtarı olmayan özellik Ayarlar'da "Anahtar ekleyince açılır" diye görünür, site hatasız çalışmaya devam eder.

| Anahtar | Ne açar |
| --- | --- |
| `DATABENTO_API_KEY` | NQ, ES ve YM için yıllarca 1 dakikalık geçmiş. Ücretlidir; yalnızca Ayarlar'daki düğmeyle indirir. |
| `OANDA_API_TOKEN` | NAS100_USD CFD mumları. Yalnızca fiyat okunur. `OANDA_ENV`: `practice` veya `live`. |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Uyarıları Telegram'a iletir. |
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | Yerel dosya yerine başka bir SQLite/libSQL veritabanı (ör. Turso). |

## Bilinen sınırlar

- **Örneklem küçük.** Yahoo 1 dakikalık veriyi yaklaşık son 29 gün, 5 ve 15 dakikalığı 59 gün verir. Site mumları biriktirir; geçmiş, site açıldıkça uzar. Güvenilir oran için Databento ya da CSV gerekir. 30'dan az örneğe dayanan oranlar sarı ve yıldızla işaretlenir.
- **Veri dakikada bir yenilenir, saniye saniye akmaz.** Yahoo vadeli fiyatları (NQ) kendi açıklamasına göre yaklaşık 10 dakika gecikmeli verir. Piyasanın açık olup olmadığı ve son mumun saati sayfanın üstünde yazar.
- **Yahoo eksik olabilir.** Resmî bir API değildir, haber vermeden değişebilir. Örneğin NQ'da 24 Aralık 2026 gecesinin 9,5 saati kaynakta yoktur.
- **NAS100, Yahoo'da endeksin kendisidir (^NDX).** Gece seansı olmadığı için Asya, Londra ve gece seviyeleri çıkmaz; 9:30 kuralı kendiliğinden önceki günün yüksek ve düşüğüne bakar. Gerçek CFD fiyatı için OANDA ya da CSV kullan.
- **ICT kavramları takdire dayalıdır.** Buradaki kurallar bir yorumdur. Başka eşik, başka sonuç verir.
- **Uyarılar yalnızca site bir sekmede açıkken çalışır** ve verinin gecikmesi kadar geç gelir.
- **Elle çizilen aralık iki enstrümanda ortaktır.** NQ'da çizdiğin aralık NAS100'e geçince yeniden çizilmelidir.
- **Databento, OANDA ve Telegram gerçek anahtarla denenmedi.** Kod belgelere göre yazıldı.

## Varsayımlar ve seçimler

Zaman ve veri

- Zaman damgaları UTC saklanır; seanslar `America/New_York` saat dilimiyle hesaplanır, elle +7/+8 yoktur.
- İşlem günü 18:00 ET'de başlar, 17:00 ET'de biter. Yarım günler (13:00 kapanış) istatistiğe girer.
- Yalnızca kapanmış mumlar gösterilir. Akan mum çizilmez.
- Eksik mumlar doldurulmaz, grafikte işaretlenir. Penceresinde 30 dakikadan uzun boşluk olan seanstan seviye üretilmez; 2 saatten uzun boşluğu olan gün PDH/PDL ve haftalık seviye kaynağı olmaz.
- Kaynaklar birbirine karışmaz. Seçili kaynakta hiç veri yoksa örnek veriye geçilir ve bu ekranda yazar.
- Roll günü, vade cumasından sekiz gün önceki perşembedir.

Tespit

- Her olay "bilindiği an" ile saklanır. Replay ve istatistik bu ana göre süzer; bir test, verinin her önekinde aynı sonucun çıktığını doğrular.
- Orta vadeli dip/tepe (ITL/ITH) standart ICT tanımıyla alındı: iki komşu kısa vadeli dipten daha düşük dip. Brief'teki cümle farklı okunabiliyordu.
- Displacement, bir önceki mumun ATR'siyle ölçülür; büyük mum kendi eşiğini yükseltmez.
- 9:30 dönüş teyidi varsayılanı: MSS ya da 09:30 açılışının öbür tarafında kapanış, 30 dakika içinde.
- Bütün eşikler tek dosyadadır: [src/engine/params.ts](src/engine/params.ts). Hesap kuralı değişirse aynı dosyadaki `ENGINE_VERSION` artırılır.

İstatistik

- Her oranın yanında örneklem sayısı yazar. "Rastgele yürüyüş" sütunu, aynı kuralların yönsüz yapay veride verdiği orandır; ikisi yakınsa kural bilgi taşımıyor demektir.
- Tarayıcıda ölçü "MFE > MAE" oranıdır; yönsüz piyasada %50 civarı beklenir.
- Örnek veri rastgele yürüyüştür, içine bilerek ICT davranışı konmamıştır.
- Komisyon, kayma ve makas hesaba katılmaz.

Teknik

- SQLite için `better-sqlite3` yerine `@libsql/client` seçildi: yeni Node sürümlerinde derleme istemez ve Turso ile de çalışır.
- Seviyeler, bölgeler ve olaylar saklanmaz, mumlardan hesaplanır; böylece eşik değişince eski sonuç kalmaz. 9:30 satırları tabloda önbelleklenir.
- Varsayılan görünüm açık tema, yeşil/kırmızı mum ve sade grafiktir. Koyu tema menünün altında; nötr mumlar ve ayrıntılı grafik Ayarlar'dadır.
- Haber günleri Ayarlar'da elle girilir. Günlük ekran görüntüleri veritabanında webp olarak durur.
- Lightweight Charts'ın TradingView logosu lisans gereği açıktır.

## Klasörler

- `src/engine`: saf tespit ve istatistik kuralları, testleriyle
- `src/data`: veri kaynakları, CSV, önbellek
- `src/db`: tablo tanımları ve bağlantı
- `src/app`: sayfa yolları ve API uçları; `src/views`, `src/components`: arayüz

## iPhone'da kullanım

Aynı Wi-Fi'daki bir telefondan açmak için bilgisayarda:

```bash
npm run telefon
```

Komut siteyi derler ve telefonda açılacak adresi yazar (`http://192.168...:3100`). Yalnızca pencere açıkken çalışır. `SITE_CODE` tanımlı değilse aynı ağdaki herkes siteyi açıp ayarları değiştirebilir; güvenmediğin bir Wi-Fi'da çalıştırma. Uzaktaki biri için site yayınlanmalıdır (aşağıya bak).

Uygulama gibi açmak için: Safari'de Paylaş düğmesi, "Ana Ekrana Ekle". İnternetsiz çalışmaz. Telefon kilitliyken veri yenilenmez, ekrana dönünce hemen tazelenir. iOS 16.4 ve üstü gerekir.

## Erişim kodu

`SITE_CODE` tanımlıysa site açılmadan önce kod sorulur; sayfalar ve bütün API uçları kapalıdır. Kod en az 10 karakter olmalı. Bilgisayarda boş bırakılabilir. Vercel'de ya `SITE_CODE` ya da açıkça `SITE_PUBLIC=evet` gerekir; ikisi de yoksa site herkese kapalı kalır (503). 2026-12-30'dan beri yayındaki site kodsuzdur (`SITE_PUBLIC=evet`): adresi bilen herkes açabilir, ama herkes yalnızca kendi verisini görür. Fiyat çekme ve veritabanı kotası herkese açıktır. Kodu geri getirmek için Vercel'de `SITE_CODE` ekle ve `SITE_PUBLIC`'i sil.

- Tek kod vardır, kişisel hesap yoktur. Kodu bilen herkes aynı ayarları, işaretleri ve günlüğü görür ve değiştirir.
- Giriş 180 gün hatırlanır. Kodu değiştirmek herkesi çıkarır (Vercel'de değişiklikten sonra yeniden yayınlamak gerekir).
- 15 dakikada adres başına 10, toplamda 200 yanlış denemeden sonra giriş geçici olarak durur. Girmiş olanlar etkilenmez. Bunun için yanlış denemelerin IP adresi saklanır; bir günden eskiler, sonraki yanlış denemede silinir.

## Ziyaretçiye özel veri

Hesap ve giriş yoktur. Siteyi ilk açan her tarayıcıya tahmin edilemez rastgele bir numara (`zid` çerezi, 2 yıl) verilir; ayarlar, işaretler, günlük ve CSV ile yüklenen mumlar bu numaraya bağlı saklanır. Fiyat verisi (Yahoo) herkesin ortak kullandığı veridir.

- Başka tarayıcıdan, başka cihazdan ya da çerezler silindikten sonra açan yeni numara alır ve boş başlar. Telefon ile bilgisayar aynı kişi için ayrı verilerdir.
- iPhone'da Safari ile "Ana Ekrana Ekle" ile açılan uygulamanın çerezleri ayrı tutulabilir. Arkadaşın siteyi doğrudan ana ekrandaki simgeden kullanmalı, ikisini karıştırmamalı. Gerçek iPhone'da denenmedi.
- Numara bir şifre değildir: numarayı bilen veriyi görür. Numara yalnızca çerezde durur ve çerez `HttpOnly`'dir.
- Sınırlar: ziyaretçi başına en fazla 500 işaret ve 200 günlük kaydı.
- Numaradan önceki kurulumdan kalan tek kişilik kayıtlar (ayarlar, işaretler, günlük, CSV mumları), sayfayı tarayıcıda ilk açan ziyaretçiye geçer. Yeni kurulumda eski kayıt yoktur.
- Telegram ve Databento/OANDA anahtarları yalnızca `.env`'de varsa çalışır ve herkes için ortaktır; yayında bu anahtarları tanımlama.

## Vercel'de yayınlama

Site 2026-12-27'de yayınlandı: https://dokuz-otuz.vercel.app. Kod değişince yeniden yayınlamak için: `npx vercel@latest deploy --prod`. Kurulumda gerekenler:

1. Vercel hesabı. Ücretsiz Hobby planı yalnızca kişisel ve ticari olmayan kullanım içindir.
2. Vercel Marketplace'ten Turso veritabanı. Projeye bağlanınca `TURSO_DATABASE_URL` ve `TURSO_AUTH_TOKEN` kendiliğinden tanımlanır (`DATABASE_URL` ve `DATABASE_AUTH_TOKEN` da kullanılabilir, onlar önceliklidir). Bağlanmazsa veri geçici klasöre yazılır ve silinir.
3. `SITE_CODE` ortam değişkeni.
4. Yayından sonra Yahoo verisinin geldiğini kontrol et; Yahoo sunucu adreslerini engelleyebilir. Engellerse site örnek veri gösterir ve bunu yazar.

Bilgisayardaki `data` klasörü (ayarlar, işaretler, günlük) yayına gitmez; yayındaki site boş başlar.

## SQLite'tan Postgres'e geçiş

1. `src/db/schema.ts` içinde `sqliteTable` yerine `pgTable`, zaman damgalarında `bigint({ mode: "number" })`, sayılarda `doublePrecision` kullan; ham `DDL` metnini de Postgres'e uyarla.
2. `src/db/client.ts` içinde sürücüyü `drizzle-orm/node-postgres` yap ve `PRAGMA` satırlarını kaldır.
3. `src/data/service.ts` içindeki `onConflictDoUpdate` çağrıları Postgres'te de geçerlidir; `count()` sonucunun sayı döndüğünü kontrol et.
4. Mumları `candles` tablosundan aktar; diğer önbellekler kendiliğinden yeniden oluşur. `journal_entries` ve `settings` tablolarını da taşı.
