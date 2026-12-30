NAS100 · 9:30 Manipülasyonu · Reversal · PD
Array — Site Brief’i

Bu belge iki iş görür:

  1. Dört kavramı (NAS100, 9:30 manipülasyonu, reversal, PD array) ve bunlara bağlı ICT
     terimlerini açıklar, her birini mumlardan (OHLC) nasıl tespit edebileceğini kurala döker.

  2. Bu kuralların bir analiz sitesine nasıl dönüşeceğini anlatır: sayfalar, grafik katmanları,
     istatistikler, veri kaynakları, teknoloji ve yapım sırası.

En sonda (Bölüm 10) bilgisayarındaki Claude Code’a doğrudan yapıştırabileceğin bir talimat
var. Belgenin tamamını Claude’a vermen en iyisi; Bölüm 10 tek başına da çalışır ama ayrıntılar
yukarıda.

0. Önce dürüst bir not

  • Bu kavramlar büyük ölçüde Michael Huddleston’ın “ICT (Inner Circle Trader)”

     eğitimlerinden gelir. Bunlar takdire dayalı (discretionary) kavramlardır. Aynı terimin farklı
     eğitmenlerde farklı tanımları vardır ve kalıcı bir avantaj sağladıklarına dair bağımsız,
     akademik kanıt zayıftır.

  • Bu yüzden site bir analiz ve eğitim aracı olmalı. Kuralları açık, parametreleri ayarlanabilir

     olmalı ve her istatistiğin yanında örneklem sayısı yazmalı.

  • Site hiçbir şekilde emir göndermemeli, broker hesabına bağlanmamalı. Yatırım tavsiyesi

     değildir; bunu sitenin altbilgisinde de yaz.

1. NAS100 nedir, hangi veriyle çalışılır?

Ad                Ne                             Not
NAS100 / US100 /
USTEC             Nasdaq-100 endeksinin          Fiyatı broker’a göre biraz değişir,
                  broker’ların sunduğu CFD       hacim verisi gerçek değildir (tick
NDX               versiyonu                      hacmi)

                  Nasdaq-100 endeksinin kendisi  Sadece 09:30–16:00 ET arası
                                                 hesaplanır, işlem görmez
NQ                CME E-mini Nasdaq-100 vadeli
                                                 ICT anlatımlarının çoğu NQ grafiği
                  kontratı                       üzerinedir. 1 puan = $20, tick =
                                                 0,25 puan = $5
MNQ               Micro E-mini Nasdaq-100
                                                 NQ’nun 1/10’u: 1 puan = $2, tick =
                                                 $0,50

                                                                                      1 / 18
Ad           Ne                                           Not
QQQ          Nasdaq-100’ü izleyen ETF                     Hisse saatleri, gerçek hacim

Karar: Arkadaşın vadeli mi CFD mi işlem yaptığı bilinmiyor, bu yüzden site ikisini de
desteklesin ve üstte bir enstrüman seçici olsun. Varsayılan NQ sürekli kontrat (continuous);
çünkü 23 saatlik seans, gerçek hacim ve uzun geçmiş var. İkinci seçenek NAS100 CFD. Tüm
tespitler ve istatistikler seçili enstrümana göre ayrı hesaplansın.

NQ seans bilgisi (New York saati, ET):

  • CME Globex: Pazar 18:00 – Cuma 17:00, her gün 17:00–18:00 arası bir saatlik ara.
  • Nakit (cash) seans / RTH: 09:30 – 16:00 ET. “9:30 açılışı” budur.
  • Kontrat ayları: Mart (H), Haziran (M), Eylül (U), Aralık (Z). Vade, ayın üçüncü cuması.

     Rollover genelde vadeden yaklaşık bir hafta önce yapılır. Sürekli kontrat verisinde roll
     günü fiyat atlaması olur: “back-adjusted” (düzeltilmiş) veri kullan ya da roll günlerini
     işaretle.

2. Zaman: seanslar, killzone’lar ve İstanbul saati

ICT’nin tüm zaman pencereleri New York saatine (America/New_York) göredir. Türkiye yıl
boyunca UTC+3’tür, ABD ise yaz saati uygular. Bu yüzden fark yılın bir kısmında 7, bir
kısmında 8 saattir.

  • EDT dönemi (Mart’ın 2. pazarı → Kasım’ın 1. pazarı): İstanbul = ET + 7 saat
  • EST dönemi (Kasım → Mart): İstanbul = ET + 8 saat
  • 2027’de ABD yaz saati 14 Mart’ta başlar, 7 Kasım’da biter.

Pencere (yaygın tanım)           ET                       İstanbul (EDT,  İstanbul (EST,
                                                          yaz)            kış)
Asya seansı                      20:00 – 00:00            03:00 – 07:00
                                                                          04:00 –
Gece yarısı açılışı (True Day /  00:00                    07:00           08:00
Midnight Open)
Londra killzone                  02:00 – 05:00                            08:00
NY AM killzone                   07:00 – 10:00 (bazıları
                                 08:30–11:00)             09:00 – 12:00   10:00 – 13:00
ABD makro verileri (CPI, NFP     genelde 08:30            14:00 – 17:00   15:00 – 18:00
vb.)
                                                          15:30           16:30

                                                                                        2 / 18
Pencere (yaygın tanım)           ET                       İstanbul (EDT,  İstanbul (EST,
                                                          yaz)            kış)
Nakit açılış (9:30)              09:30                    16:30           17:30
NY AM Silver Bullet              10:00 – 11:00            17:00 – 18:00   18:00 – 19:00
NY öğle (düşük olasılık / “dead  11:30 – 13:00 (bazıları  18:30 – 20:00   19:30 – 21:00
zone”)                           12:00–13:00)
NY PM seansı                     13:30 – 16:00            20:30 – 23:00   21:30 –
                                                          21:00 – 22:00   00:00
PM Silver Bullet                 14:00 – 15:00            00:00
                                                                          22:00 –
Futures günlük kapanış           17:00                                    23:00

                                                                          01:00

Kaynaklar arasında killzone saatleri birkaç dakika/saat farklılık gösterir; sitede bunları
ayarlanabilir yap.

Yazılım kuralı: Veriyi her zaman UTC sakla. Seans ve pencere hesaplarını
America/New_York saat dilimiyle yap (IANA tz veritabanı; elle +7/+8 ekleme). Ekranda
kullanıcı NY veya İstanbul saatini seçebilsin. “İşlem günü” (trading day) tanımı: ET 18:00’de
başlar, ertesi gün 17:00’de biter (CME mantığı). Gece yarısı açılışı ise ET 00:00’dır. Bu ikisini
karıştırma.

3. Likidite: her şeyin temeli

ICT’de fiyatın “likiditeyi almak” için belirli seviyelere gittiği varsayılır.

  • Buy-side liquidity (BSL): Belirgin tepelerin üstü (açığa satanların stop’ları, kırılım

     alıcılarının emirleri).

  • Sell-side liquidity (SSL): Belirgin diplerin altı.
  • Eşit tepeler / dipler (equal highs/lows, EQH/EQL): Birbirine çok yakın iki veya daha fazla

     tepe/dip. Daha “çekici” likidite sayılır. Tolerans: ör. ≤ 2–5 tick ya da ≤ 0,05 × ATR.

  • Referans seviyeler: Önceki gün yüksek/düşük (PDH/PDL), önceki hafta (PWH/PWL),

     Asya yüksek/düşük, Londra yüksek/düşük, gece (overnight / Globex) yüksek/düşük, pre-
     market yüksek/düşük, gece yarısı açılışı, 08:30 açılışı, NDOG/NWOG (yeni gün/hafta
     açılış boşlukları).

Likidite süpürmesi (sweep / raid / stop hunt) tespiti:

                                                                                   3 / 18
  sweep_high(level, bar): bar.high > level VE bar.close < level
                                               (fitil seviyenin üstüne çıktı ama gövde içeride

  kapandı)
  sweep_low(level, bar): bar.low < level VE bar.close > level
  # Daha gevşek varyant: seviye aşıldıktan sonra N mum içinde fiyat seviyenin
  altına geri dönerse

Her süpürmeyi bir olay (event) olarak kaydet: hangi seviye, saat, ne kadar aştı (tick), kaç
dakika sonra geri döndü.

4. 9:30 manipülasyonu (Judas Swing / Power of 3)

Ne anlama geliyor?

ICT’nin “Power of 3” (AMD) modeli günü üç evreye ayırır: Accumulation (birikim, ör.
Asya/gece sakin aralık), Manipulation (yanlış yöne sahte hareket), Distribution (asıl yöne
güçlü hareket).

Judas Swing: Seans açılışında fiyatın önce “yanlış” yöne gidip bir likiditeyi süpürmesi,
ardından tersine dönüp günün asıl yönünde ilerlemesi. NQ’da en çok konuşulan versiyon
09:30 nakit açılışından sonraki ilk 15–30 dakikadır: fiyat ör. gece yüksek/düşüğünü veya pre-
market seviyesini süpürür, sonra market structure shift ile döner.

Örnek bir yayımlanmış uygulama (TradingFinder “Judas Swing NY 9:30” göstergesi): 09:15–
09:30 arası yüksek/düşük işaretlenir, 09:30–09:45 arasında bu aralığın bir ucunun sahte
kırılması aranır, ardından ters yönde CISD/CHoCH kırılımı ve oluşan OB/FVG’ye dönüş giriş
bölgesi olarak gösterilir. Başka uygulamalar referans olarak gece yüksek/düşüğünü veya
9:30–10:00 açılış aralığını kullanır. Sitede referans seviyesi seçilebilir olsun.

Tespit algoritması (1 dakikalık veri)

her işlem günü için:                                                     veya
   refs = { ON_high, ON_low, premarket_high, premarket_low (08:00–09:29

09:15–09:29),
                    PDH, PDL, Asia_H/L, London_H/L }

   open930 = 09:30 mumunun açılışı
   pencere = 09:30 – 10:00 (ayarlanabilir: 09:30–09:45 / 09:30–10:30)

   1) İlk hareket: pencerede fiyatın open930'dan ilk X puan (ör.
0,15×ATR_günlük veya sabit 20 puan)

         uzaklaştığı yön → first_move_dir (UP/DOWN), first_move_time
   2) Manipülasyon: first_move yönünde bir referans seviye süpürüldü mü?
(sweep_high / sweep_low)
   3) Dönüş teyidi: süpürmeden sonra N dakika içinde ters yönde

                                                                                                4 / 18
               - market structure shift (Bölüm 5) VE/VEYA
               - displacement mumu VE/VEYA
               - fiyatın open930'un öbür tarafında kapanması
      4) Sonuç ölçümü:
               - reversal = (3) gerçekleşti mi
               - 10:30 / 11:00 / 16:00'da fiyat open930'a göre nerede
               - günün yükseği (HOD) ve düşüğü (LOD) hangi saatte oluştu
               - manipülasyon ucu günün yükseği/düşüğü oldu mu? (Judas tam çalıştı
  mı)
               - dönüşten sonra MFE (maksimum lehte hareket) ve MAE (maksimum aleyhte
  hareket), puan olarak
      her günü bir satır olarak `open_stats` tablosuna yaz

Sitede bu kavramdan çıkan özellikler
  • 9:30 paneli: Bugünün referans seviyeleri, 9:30’a geri sayım (NY ve İstanbul saatinde),

     canlıysa süpürme anında işaret.

  • İstatistik sayfası: “İlk 30 dakikadaki hareket kaç günde tersine döndü?” Gün bazında

     (Pazartesi–Cuma), ay bazında, haber günü / normal gün, gap up / gap down günleri,
     hangi seviyenin süpürüldüğüne göre kırılım. Her kutuda yüzde + gün sayısı.

  • HOD/LOD saat histogramı: Günün yüksek ve düşüğünün hangi 15 dakikalık dilimde

     oluştuğu.

  • Gün tekrar oynatıcı (replay): Seçilen günü dakika dakika oynatıp tespit edilen olayları

     görme.

5. Reversal (dönüş) kavramları

5.1 Swing noktaları (her şeyin temel taşı)

  swing_high(i, n): bar[i].high, solundaki n ve sağındaki n mumun high'ından
  büyük (veya eşit, ayar)
  swing_low(i, n): bar[i].low, solundaki n ve sağındaki n mumun low'undan
  küçük
  n = 1 → "3 mumlu fractal" (ICT'nin kısa vadeli swing'i), n = 2..5 daha büyük
  yapı
  DİKKAT: swing ancak n mum sonra teyit edilir. Backtest'te bu gecikmeyi uygula
  (look-ahead bias yok).

ICT ayrıca kısa/orta/uzun vadeli swing ayrımı yapar: iki kısa vadeli dip arasında daha yüksek
olan kısa vadeli dip orta vadeli dip sayılır. Bunu ikinci aşamada ekle.

                                                                                                                                                                                                                                                      5 / 18
5.2 Market structure: BOS, CHoCH, MSS

  • BOS (Break of Structure): Trend yönünde son swing’in kırılması (yükselişte son swing

     high’ın üstünde kapanış).

  • CHoCH (Change of Character) / MSS (Market Structure Shift): Trende karşı ilk kırılım.

     Düşüş trendinde son lower high’ın üstünde kapanış = olası yükseliş dönüşü. ICT’nin MSS
     tanımında kırılımın displacement ile olması ve öncesinde likidite süpürülmüş olması
     beklenir.

mss_bullish:  önceki K mum içinde sweep_low gerçekleşti              ÜSTÜNDE
kapandı       VE sonra bir mum, süpürmeden önceki son swing_high'ın  varsayılan

mss_bearish:  VE (isteğe bağlı) kırılan mum displacement mumu
Kırılım tipi  VE (isteğe bağlı) kırılım sırasında FVG oluştu
close         tersi
              ayarı: kapanışla mı (close) yoksa fitille mi (wick) —

5.3 Displacement

Kurumsal emir akışını gösterdiği varsayılan güçlü, tek yönlü, geniş gövdeli mum(lar).

displacement(bar):  |close − open| ≥ k × ATR(14)  (k        varsayılan  1,2–
1,5)

                    VE gövde / (high − low) ≥ 0,6–0,7
                    (isteğe bağlı) hareket bir FVG bıraktı

5.4 CISD (Change in State of Delivery)

Daha yeni ICT anlatımlarında kullanılan, MSS’nin daha erken bir versiyonu: son düşüş
mum(lar)ının açılış seviyesinin (yükselişe dönüşte) yukarı kapanışla geçilmesi. Bearish için
son yükseliş mumlarının açılışının altında kapanış.

  cisd_bullish: ardışık düşüş mumlarından oluşan son serinin ilk mumunun open'ı
  = cisd_level

                           bir mum cisd_level'in üstünde kapanırsa → CISD

5.5 SMT Divergence (Smart Money Technique)

Birbiriyle korele iki/üç endeks arasında uyumsuzluk: NQ yeni bir düşük yaparken ES (S&P
500) veya YM (Dow) önceki düşüğünü kırmazsa → olası yükseliş dönüşü (bullish SMT).
Tepelerde tersi.

                                                                                         6 / 18
  aynı zaman aralığında, aynı referansa göre (ör. son swing low veya London
  low):

      bullish_smt: NQ.low < NQ.ref_low VE ES.low > ES.ref_low (veya tersi: ES
  kırdı, NQ kırmadı)

      bearish_smt: NQ.high > NQ.ref_high VE ES.high < ES.ref_high
  Gereksinim: ES ve YM verisi de, NQ ile birebir aynı zaman damgalarında

5.6 Turtle Soup

Eski bir tepe/dip veya eşit tepe/dibin kısa süreli kırılıp geri dönülmesi; pratikte “sweep +
MSS” kombinasyonudur. Ayrı bir etiket olarak gösterilebilir.

Sitede bu kavramlardan çıkan özellikler
  • Grafikte swing etiketleri (HH, HL, LH, LL), BOS/MSS çizgileri, displacement mumlarının

     renklendirilmesi, SMT çizgileri (iki grafik yan yana veya NQ grafiğinde işaret).

  • Reversal tarayıcı: “Sweep → MSS → FVG’ye dönüş” dizisinin oluştuğu tüm anları

     listeleyen tablo, tıklayınca grafikte o ana gider.

  • İstatistik: MSS’den sonra fiyatın X puan devam etme oranı, displacement’lı ve

     displacement’sız MSS karşılaştırması, SMT olan ve olmayan dönüşler.

6. PD Array (Premium / Discount Array)

6.1 Dealing range, premium, discount, equilibrium
  • Dealing range: Belirgin bir swing low ile swing high arası (ör. günlük aralık, önceki gün

     aralığı, son impuls hareketi, gece aralığı).

  • Equilibrium (EQ): Aralığın %50’si.
  • Premium: %50’nin üstü → ICT’ye göre satış aranacak bölge.
  • Discount: %50’nin altı → alış aranacak bölge.
  • OTE (Optimal Trade Entry): İmpuls hareketinin %62–%79 geri çekilme bölgesi; %70,5

     “ideal” seviye olarak anılır. Hedef olarak −%27 ve −%62 genişlemeleri (extension)
     kullanılır.

                                                                                                                                                                                                                                                      7 / 18
range_low, range_high seçilir (otomatik: son anlamlı swing'ler; manuel:
kullanıcı çizer)
eq = (range_high + range_low) / 2
yükseliş bacağı için retracement seviyeleri: level(p) = range_high − p ×
(range_high − range_low)
OTE = [level(0.62), level(0.79)], sweet spot = level(0.705)
konum% = (price − range_low) / (range_high − range_low) → >0,5 premium, <0,5
discount

6.2 PD array türleri ve tespit kuralları

Fair Value Gap (FVG) — üç mumlu dengesizlik:

bullish FVG (BISI): bar[i-2].high < bar[i].low     → bölge = [bar[i-2].high,

bar[i].low]

bearish FVG (SIBI): bar[i-2].low > bar[i].high → bölge = [bar[i].high,

bar[i-2].low]

orta mum (bar[i-1]) genelde displacement mumudur

filtre: boşluk ≥ min_size (tick veya ATR yüzdesi)

CE (Consequent Encroachment) = bölgenin %50'si

durumlar: formed → tapped (fiyat bölgeye girdi) → CE'ye ulaştı → filled

(tamamen doldu)

→ invalidated (fiyat bölgenin öbür tarafında KAPANDI)

  • Inversion FVG (IFVG): Gövdeyle tersine kırılan FVG; rolü değişir (bullish FVG altında

     kapanış olursa artık direnç gibi izlenir).

  • BPR (Balanced Price Range): Zıt yönlü iki FVG’nin üst üste binen kısmı.
  • Volume Imbalance: İki ardışık mumun gövdeleri arasında boşluk olup fitillerin üst üste

     binmesi.

  • Liquidity Void: Tek yönlü, art arda büyük mumlarla oluşan geniş dengesiz alan (çoklu

     FVG birleşimi gibi düşünülebilir).

  • NDOG / NWOG: Yeni gün açılış boşluğu (17:00 kapanış ile 18:00 açılış arası) / yeni hafta

     açılış boşluğu (Cuma kapanış ile Pazar açılış arası).

Order Block (OB):

                                                                              8 / 18
  bullish OB: yukarı yönlü displacement'tan (ve tercihen BOS/MSS'den) hemen
  önceki SON düşüş mumu

                        (veya ardışık düşüş mumları grubu)
                        bölge = o mumun [low, high] (bazı tanımlar: [low, open] = gövde)
  bearish OB: aşağı yönlü displacement'tan önceki son yükseliş mumu
  Mean Threshold = OB'nin %50'si (gövde bazlı tanımda open–close ortası)
  geçerlilik filtresi: sonraki hareket OB'den sonra bir FVG bırakmalı ve/veya
  bir swing'i kırmalı
  invalidation: fiyat OB'nin öbür ucunun ötesinde kapanırsa → breaker adayı

Breaker Block: Başarısız olmuş bir OB’nin rol değiştirmesi. Bullish breaker örneği: fiyat bir
swing low’u süpürür (likidite alır), sonra yukarı displacement ile önceki swing high’ı kırar;
süpürmeden önceki yükselişteki son yükseliş mumu (artık kırılmış bearish taraf) destek
olarak izlenir. Kısaca: “likidite alındıktan sonra kırılan OB”. Bearish breaker tersi.

Mitigation Block: Breaker’a benzer ama likidite süpürmesi olmadan oluşur: fiyat yeni bir
dip/tepe yapamadan (ör. higher low ile) yapıyı kırar. Kırılan bölge, önceki pozisyonların
“zararsız kapatıldığı” yer olarak izlenir. Breaker genelde daha yüksek olasılıklı kabul edilir.
Rejection Block: Bir tepe veya dipteki uzun fitiller; bölge = fitil kısmı (gövde ucundan fitil
ucuna).

Propulsion Block: Bir OB’ye dokunup ondan güç alarak yeni bir hareket başlatan mum;
kendisi de bir sonraki geri çekilmede destek/direnç olarak izlenir.
Old High / Old Low: Daha önceki belirgin tepe ve dipler (likidite seviyeleri).

6.3 PD Array Matrix (öncelik sırası)

ICT eğitimlerinde yaygın aktarılan sıralama (yukarıdan aşağı, premium tarafı; discount tarafı
bunun aynasıdır):

  1. Old High
  2. Rejection Block
  3. Bearish Order Block
  4. Fair Value Gap (SIBI)
  5. Liquidity Void
  6. Bearish Breaker
  7. Mitigation Block

— Equilibrium (%50) —
Discount tarafı: Mitigation Block, Bullish Breaker, Liquidity Void, FVG (BISI), Bullish OB,
Rejection Block, Old Low.

                                                                                                                                                                                                                                                      9 / 18
Bu sıralama kaynağa göre değişir. Sitede bir “PD Array Matrix” paneli olsun: seçili dealing
range içinde, fiyatın üstünde ve altında kalan tüm aktif bölgeleri türüne ve fiyata göre
listelesin, fiyatın premium/discount yüzdesini göstersin.

Sitede bu kavramdan çıkan özellikler
  • Grafikte dikdörtgen bölgeler (renk = tür, şeffaflık = durum), CE/Mean Threshold kesikli

     çizgisi, etiket (ör. “1m FVG”, “15m OB”).

  • Çoklu zaman dilimi (MTF): 1m grafikte 15m ve 1H bölgeleri de görünsün (daha kalın

     kenarlık). HTF PD array’ler, LTF girişler: ICT’nin temel akışı budur.

  • Bölge yaşam döngüsü: formed / tapped / mitigated / invalidated; “dokunulmamış (fresh)

     bölgeleri göster” filtresi.

  • İstatistik: FVG’lerin yüzde kaçı X saat içinde doldu, CE’ye dokunduktan sonra tepki (X

     puan geri dönüş) oranı; OB’lerde mean threshold tepkisi; türe ve zaman dilimine göre.

7. Hepsini birleştiren “model” (sitenin ana senaryosu)

ICT tarzı tipik bir NQ günü akışı, sitenin “bugün” sayfasında adım adım işaretlenmeli:
  1. HTF yön (bias): Günlük/4H grafikte fiyat hangi likiditeye gidiyor (draw on liquidity)?
     Hangi PD array içinde? Premium mı discount mu?
  2. Seviyeleri işaretle: PDH/PDL, Asya, Londra, gece yüksek/düşük, gece yarısı açılışı, eşit
     tepe/dipler.
  3. 9:30 Judas: Açılışta bir seviye süpürüldü mü?
  4. Reversal teyidi: Displacement’lı MSS veya CISD; varsa SMT (NQ vs ES).
  5. Giriş bölgesi (sadece gösterim): MSS’nin bıraktığı FVG / OB, tercihen dealing range’in
     doğru tarafında (alış için discount, OTE).
  6. Hedef (sadece gösterim): Karşı taraftaki likidite (ör. gece yüksek, PDH).

Site bu adımların her birini otomatik etiketler ve bir kontrol listesi olarak gösterir; kullanıcıya
“işlem yap” demez.

8. Site tasarımı

8.1 Sayfalar

  1. Bugün / Canlı panel: NQ grafiği (1m/5m/15m geçişli), otomatik seviyeler, killzone arka
     plan renkleri, 9:30 geri sayımı, Bölüm 7 kontrol listesi, aktif PD array listesi, son olaylar
     akışı (sweep, MSS, FVG oluştu).

                                                                                                                                                                                                                                                    10 / 18
  2. Grafik / Analiz: Serbest tarih seçimi, tüm katmanlar aç/kapa (swing, yapı, FVG, OB,
     breaker, PD range, OTE, seanslar, SMT), parametre paneli.

  3. 9:30 İstatistikleri: Bölüm 4’teki tablolar ve grafikler, filtreler (tarih aralığı, gün, haber
     günü, gap).

  4. Reversal tarayıcı: Tüm sweep→MSS→FVG dizileri, sonuçları (MFE/MAE), tıkla-grafiğe-
     git.

  5. PD Array istatistikleri: Bölüm 6 istatistikleri.
  6. Replay: Bir günü hızlandırılmış oynatma, tespitler gerçek zamanlı ortaya çıksın (look-

     ahead olmadan).
  7. Günlük (journal): Elle girilen not, ekran görüntüsü, etiketler (setup türü), planlanan

     giriş/stop/hedef ve sonuç (R). Broker bağlantısı yok.
  8. Öğren / Sözlük: Bu belgedeki tanımlar, her terimin yanında grafikten gerçek bir örnek

     (tespit motorunun bulduğu).
  9. Ayarlar: Saat dilimi (NY / İstanbul), killzone saatleri, tespit parametreleri, veri kaynağı,

     tema.

8.2 Uyarılar (alert) — ikinci aşama

  • Kurallar: “fiyat Londra düşüğünü süpürdü”, “09:30–10:00’da MSS”, “fiyat 15m FVG’ye

     girdi”, “SMT oluştu”.

  • Kanallar: tarayıcı bildirimi; isteğe bağlı Telegram bot (kullanıcının kendi token’ı ile).
  • Uyarılar sadece bilgi verir, hiçbir zaman emir göndermez.

8.3 Teknoloji önerisi

  • Frontend: Next.js (App Router) + TypeScript + Tailwind CSS.
  • Grafik: TradingView Lightweight Charts v5 (ücretsiz, açık kaynak). Mumlar için

     candlestick series; işaretler için createSeriesMarkers ; dikdörtgen bölgeler, seans arka
     planları ve çizgiler için series primitives / pane primitives eklentileri (resmi plugin
     örneklerinde dikdörtgen çizimi var). Lisansı TradingView atıf logosunu/bağlantısını
     korumayı istiyor; açık bırak.

  • Tespit motoru: Saf TypeScript, framework’ten bağımsız bir paket ( /packages/engine ).

     Girdi: mum dizisi + parametreler. Çıktı: seviyeler, olaylar, bölgeler. Hem tarayıcıda
     (canlı/replay) hem sunucuda (toplu istatistik) aynı kod çalışsın. Her kural için birim
     testleri.

  • Veri saklama: Başlangıçta yerel SQLite (Drizzle ORM veya better-sqlite3) ya da analiz

     için DuckDB. Birkaç yıllık 1m NQ verisi ≈ 1,5–2 milyon satır, bu ikisi rahat taşır. İleride
     Postgres/Timescale.

                                                                                                                                                                                                                                                    11 / 18
  • Zaman: date-fns-tz veya Temporal (polyfill) ile America/New_York ; tüm zaman

     damgaları UTC milisaniye.

  • İsteğe bağlı: Ağır backtest/istatistik için Python + pandas betikleri; ama tek dil (TS) daha

     basit.

8.4 Veri modeli (öneri)

  instruments(id, symbol, kind[futures|cfd|etf], tick_size, point_value,
  source)
  candles(instrument_id, tf, ts_utc, open, high, low, close, volume)
  PK(instrument_id, tf, ts_utc)
  trading_days(instrument_id, day_ny, midnight_open, open_930, close_1600,

                          pdh, pdl, asia_h, asia_l, london_h, london_l, on_h, on_l, pm_h,
  pm_l,

                          hod, hod_time, lod, lod_time, is_news_day, news_tags)
  levels(id, instrument_id, day_ny, type, price, created_ts, swept_ts)
  zones(id, instrument_id, tf,
  type[fvg|ifvg|bpr|ob|breaker|mitigation|rejection|propulsion|void|ndog|nwog],

             direction[bull|bear], top, bottom, mid, created_ts, tapped_ts,
  mitigated_ts, invalidated_ts, params_hash, meta_json)
  events(id, instrument_id, tf,
  type[sweep|bos|mss|cisd|displacement|smt|judas], direction,

               ts, price, ref_id, meta_json)
  open_stats(instrument_id, day_ny, weekday, first_move_dir, first_move_time,
  swept_ref,

                      reversal, reversal_time, price_1030, price_1100, close_vs_open,
                      judas_extreme_is_hod_lod, mfe_pts, mae_pts, params_hash)
  journal_entries(id, created_at, day_ny, tags, setup, notes, screenshot_path,

                               planned_entry, planned_stop, planned_target, result_r)
  settings(key, value_json)

params_hash : istatistiği hangi parametrelerle hesapladığını kaydet; parametre değişince
yeniden hesapla.

                                                                                                                                                                                                                                                    12 / 18
8.5 Veri kaynakları

Kaynak               Ne verir               Maliyet / limit (Aralık  Not
Databento (CME       NQ/MNQ/ES/YM           2026’da okunan)
Globex MDP 3.0)      tick’ten 1m OHLCV’ye,                           En temiz kaynak. 1m
                     2010’dan beri          Kullandıkça öde, GB      bar verisi küçüktür,
FirstRate Data                              başına (CME              krediyle yıllarca veri
                     NQ 1m/5m/30m/1h/1d,    geçmişi                  indirilebilir.
Massive (eski adı    sürekli kontrat        $0,50/GB’tan             Python/HTTP API,
Polygon.io)          2008’den               başlıyor), yeni          CSV/DBN çıktı
                                            hesaba $125 kredi;
Yahoo Finance        Vadeli işlem           aylık planlar da var     Unadjusted /
(yfinance, NQ=F )    tick/quote/agregat                              absolute / ratio-
                                            Tek seferlik paket       adjusted seçenekleri;
OANDA v20 API        Ücretsiz intraday      satışı; güncelleme       saat dilimini dosyada
( NAS100_USD )                              aboneliği yıllık         doğrula
                     NAS100 CFD mumları     $99,95
TradingView’dan      (M1’e kadar)                                    Varlık sınıfı ayrı
CSV dışa aktarma                            EOD ücretsiz,            fiyatlanır, güncel
                     Grafikteki veri        gecikmeli $29–79,        fiyatı kendi
                                            gerçek zamanlı           sitesinden kontrol et
                                            $199/ay civarı
                                            (kaynak: edgeful         Prototip ve “bugün”
                                            karşılaştırması)         paneli için yeterli;
                                                                     resmi API değil,
                                            1m sadece son ~30        bozulabilir
                                            gün (istek başına 7
                                            gün), 5m/15m son         CFD fiyatıdır
                                            60 gün, 1h son 730       (NQ’dan farklı).
                                            gün                      Türkiye’den hesap
                                                                     açılıp
                                            Demo hesapla             açılamayacağını
                                            ücretsiz; istek          kontrol et
                                            başına en çok 5000
                                            mum                      Hızlı başlangıç için
                                                                     elle CSV içe aktarma
                                            Ücretli TradingView
                                            planı gerekir

Karar (kimseye sormadan çalışacak şekilde): Site kutudan çıktığı gibi, hiçbir hesap veya API
anahtarı olmadan çalışmalı. Bunun için bir DataProvider arayüzü yaz:
fetchCandles(symbol, tf, fromUtc, toUtc) . Kaynaklar şu sırayla:

                                                                     13 / 18
  1. Örnek veri (sentetik): Uygulamayla birlikte gelen, gerçekçi NQ benzeri birkaç günlük 1m
     veri. İnternet yoksa da her sayfa çalışsın.

  2. Yahoo Finance (ücretsiz, anahtar yok, varsayılan canlı kaynak): NQ için NQ=F , ES için
      ES=F , YM için YM=F . NAS100 CFD için ücretsiz anahtarsız kaynak olmadığından yaklaşık
     karşılık olarak ^NDX (sadece 09:30–16:00 nakit seans) kullanılsın ve ekranda “CFD
     yerine endeks verisi” diye etiketlensin.

  3. CSV içe aktarma (her zaman açık): Databento, FirstRate, TradingView veya broker’dan
     indirilen CSV’ler, sütun eşleme ekranıyla. Her iki enstrümana da yüklenebilir.

  4. İsteğe bağlı ücretli/anahtarlı adaptörler: Databento (NQ/ES/YM, uzun geçmiş) ve
     OANDA ( NAS100_USD gerçek CFD verisi). Sadece .env içinde anahtar varsa devreye
     girsin; yoksa ayarlar sayfasında “anahtar ekleyince açılır” diye görünsün.

SMT için ES (ve YM) verisini NQ ile aynı kaynaktan çek.
Veri hijyeni: eksik dakikaları işaretle (doldurma), roll günlerini işaretle, 17:00–18:00 arasını
boşluk olarak bırak, tüm kaynakları UTC’ye çevir.

8.6 Yapım sırası

Aşama 1 — MVP (önce bu):

  1. Proje iskeleti (Next.js + TS + Tailwind + SQLite), Türkçe arayüz.
  2. CSV içe aktarıcı + candles tablosu + 1m’den 5m/15m/1h/4h/1d üretme (resample, NY

     gününe göre).
  3. Grafik sayfası: mumlar, zaman dilimi geçişi, NY/İstanbul saat seçimi, killzone arka planları.
  4. Tespit motoru v1: swing noktaları, seans seviyeleri (Asya/Londra/gece/PDH/PDL/gece

     yarısı açılışı), sweep, FVG (+CE, durumlar), displacement, BOS/MSS. Birim testleriyle.
  5. Grafik katmanları + aç/kapa paneli.
  6. 9:30 istatistik sayfası (Bölüm 4 algoritması) ve HOD/LOD histogramı.
Aşama 2:

  7. OB, breaker, mitigation, IFVG, BPR, dealing range + premium/discount + OTE, PD Array
     Matrix paneli.

  8. Çoklu zaman dilimi bölgeleri (HTF bölgeleri LTF grafikte).
  9. Reversal tarayıcı + MFE/MAE.
10. SMT (ES verisi) + CISD.
11. Replay modu (look-ahead’siz).

Aşama 3:
12. Canlı veri (Yahoo/OANDA/Databento live) ve “Bugün” paneli.
13. Uyarılar (tarayıcı, Telegram).

                                                                                                                                                                                                                                                    14 / 18
14. Günlük (journal) modülü.
15. Sözlük sayfası (tanım + gerçek örnek).
16. İsteğe bağlı: ekonomik takvim içe aktarma (haber günü filtresi), mobil uyumluluk, deploy.

8.7 Doğrulama
  • Her tespit kuralı için elle hazırlanmış küçük mum dizileriyle birim testi (ör. tam olarak bir

     bullish FVG içeren 5 mum).

  • Yaz/kış saati geçiş haftaları için test: ABD saati değişip Avrupa/Türkiye değişmediği

     haftalarda 9:30’un doğru dakikaya düştüğünü doğrula.

  • Backtest’te swing teyit gecikmesi ve “bölge ancak 3. mum kapanınca oluşur” kuralı

     uygulanmalı (geleceği görmeme).

  • İstatistik sayfasında her yüzdelik değerin yanında örneklem (gün sayısı) gösterilmeli;

     30’dan az örnekte uyarı.

9. Kaynaklar (okunan sayfalar)

  • TradingFinder, “ICT Setup 03 — Judas Swing NY 9:30am, CHoCH, FVG”
  • “ICT PD Array Matrix” göstergesi (TradingView)
  • LuxAlgo, Fair Value Gap kavram sayfası
  • “ICT Breaker & Mitigation Blocks Explained” (TradingView)
  • Complete Trader’s Edge, breaker / OTE / premium-discount rehberi
  • “Ultimate Guide to Master ICT Killzones” (TradingView)
  • Databento futures sayfası
  • FirstRate Data NQ
  • edgeful, vadeli veri API karşılaştırması (edgeful’un kendi yazısı, ona yanlı olabilir)
  • yfinance intraday limitleri (GitHub issue)
  • OANDA v20 Instrument endpoints
  • Lightweight Charts eklenti dokümanı

10. Claude Code’a yapıştırılacak talimat

Aşağıdaki metni olduğu gibi Claude Code’a ver. Bu belgenin tamamını da aynı klasöre
docs/brief.md olarak koy; Claude ayrıntılara oradan bakar. Talimat Claude’un hiç soru
sormadan baştan sona yapmasını ister; bilinmeyen her seçimde iki seçeneği birden kurar ve
varsayımlarını README’ye yazar.

                                                                                                                                                                                                                                                    15 / 18
Bir arkadaşım için NAS100 / NQ (Nasdaq-100) üzerine ICT tarzı bir ANALİZ ve
EĞİTİM sitesi yapmanı istiyorum.
Ayrıntılı araştırma ve tanımlar docs/brief.md dosyasında. Önce onu baştan
sona oku.

ÇALIŞMA ŞEKLİ
- Bana HİÇ SORU SORMA. Ne başlamadan önce ne de çalışırken. Arkadaşımdan
aldığım başka bilgi yok.
- Bir konuda karar gerekiyorsa aşağıdaki varsayılanı kullan. Aşağıda olmayan
bir konuda makul olanı seç.

   İki seçenek arasında hangisinin istendiği bilinmiyorsa İKİSİNİ DE yap ve
arayüzde seçilebilir bırak.
- Aldığın her kararı ve varsayımı README.md'deki "Varsayımlar ve seçimler"
bölümüne yaz.
- Tüm adımları arka arkaya bitir, ara onay bekleme. Her adımın sonunda
uygulama çalışır durumda olsun ve testler geçsin.
- Sonunda README'de: nasıl kurulur/çalıştırılır, hangi sayfa ne yapar, hangi
API anahtarı neyi açar, bilinen sınırlar.

ÖNEMLİ KURALLAR
- Site hiçbir zaman emir göndermeyecek, hiçbir broker hesabına bağlanmayacak.
Sadece analiz, istatistik, görselleştirme ve not tutma.
- Altbilgide "Eğitim amaçlıdır, yatırım tavsiyesi değildir" yazsın.
- Arayüz dili Türkçe. Teknik terimler (FVG, Order Block, MSS, SMT vb.)
İngilizce kalabilir.
- Tüm zaman damgalarını UTC sakla. Seans hesaplarını America/New_York saat
dilimiyle yap (elle +7/+8 ekleme yok).
- Tespit kuralları brief.md Bölüm 3–6'daki tanımlara göre olsun; tüm eşikler
ayarlanabilir parametre olsun.
- Backtest ve istatistiklerde geleceği görme (look-ahead) olmasın: swing'ler
n mum sonra, FVG 3. mum kapanınca teyit edilir.

KARARLAR (bunları sormadan uygula)
1. Enstrüman: İKİSİ DE. Üstte seçici: "NQ (vadeli)" varsayılan, "NAS100
(CFD)" ikinci. Tespitler ve istatistikler enstrümana göre ayrı.

     NQ için sürekli kontrat; roll günlerini işaretle.
2. Veri: Kutudan çıktığı gibi, hesap/anahtar olmadan çalışsın. Sıra:

     a) Uygulamayla gelen sentetik örnek veri (internet yoksa da her sayfa
çalışsın),

     b) Yahoo Finance (anahtar yok): NQ=F, ES=F, YM=F; NAS100 için ücretsiz CFD
kaynağı olmadığından ^NDX

          (sadece nakit seans) kullan ve "CFD yerine endeks verisi" diye
etiketle. Yahoo sınırları: 1m ~30 gün, 5m/15m 60 gün, 1h 730 gün.

          İndirilen veriyi veritabanında biriktir ki zamanla geçmiş uzasın.
     c) CSV içe aktarma (sütun eşleme ekranıyla), her iki enstrümana da,
     d) İsteğe bağlı adaptörler: Databento (DATABENTO_API_KEY) ve OANDA

                                                                                                                                                                                                                                               16 / 18
NAS100_USD (OANDA_API_TOKEN).
          Anahtar .env'de yoksa ayarlarda "anahtar ekleyince açılır" diye

görünsün, hata vermesin.
3. Saat gösterimi: İKİSİ DE. Varsayılan İstanbul (Europe/Istanbul), yanında
küçük NY saati; ayarlardan tersine çevrilebilsin.
4. Killzone ve pencereler: brief.md Bölüm 2 tablosu varsayılan; kaynaklar
arası farklılık olan yerlerde (NY AM 07:00–10:00 ve 08:30–11:00,

     öğle 11:30–13:00 ve 12:00–13:00) iki tanım da hazır seçenek olsun,
kullanıcı saatleri elle de değiştirebilsin.
5. 9:30 penceresi: varsayılan 09:30–10:00; 09:30–09:45 ve 09:30–10:30 da
seçilebilsin. Judas referansı: gece yüksek/düşüğü varsayılan;

     09:15–09:30 aralığı, pre-market, PDH/PDL, Asya ve Londra da seçilebilsin,
istatistik sayfası hepsini ayrı ayrı göstersin.
6. Tanım farkları: Order Block bölgesi tam mum [low, high] varsayılan, gövde
seçeneği de olsun. Yapı kırılımı kapanışla varsayılan,

     fitil seçeneği de olsun. Swing fractal n=1 varsayılan (2–5 seçilebilir).
Displacement k=1.5×ATR(14), gövde oranı ≥0.6.
7. SMT: ES ve YM ikisi de; varsayılan karşılaştırma NQ–ES.
8. Kurulum: yerel çalışır (npm run dev). Ayrıca internete koymaya hazır olsun
(Vercel'e uygun yapı, SQLite yerine Postgres'e geçiş notu README'de).

     Deploy etme, sadece hazır bırak.
9. Uyarılar: tarayıcı bildirimi varsayılan açık; Telegram ancak
TELEGRAM_BOT_TOKEN ve TELEGRAM_CHAT_ID .env'de varsa.

TEKNOLOJİ
- Next.js (App Router) + TypeScript + Tailwind CSS
- Grafik: TradingView Lightweight Charts v5 (bölgeler/seans arka planları
için series/pane primitives, işaretler için createSeriesMarkers;

   atıf logosunu kapatma)
- Tespit motoru: framework'ten bağımsız saf TypeScript paketi (src/engine),
Vitest ile birim testleri
- Veritabanı: yerel SQLite (Drizzle ORM). Veri modeli için brief.md Bölüm
8.4'ü temel al, instruments tablosuna iki enstrümanı ekle.
- Tarih/saat: date-fns-tz

YAPIM SIRASI (hepsini bitir)
1. Proje iskeleti, Türkçe layout, enstrüman seçici, ayarlar sayfası (saat
dilimi, killzone saatleri, tespit parametreleri, veri kaynakları).
2. DataProvider arayüzü + sentetik örnek veri + Yahoo adaptörü + CSV içe
aktarıcı; 1m'den 5m/15m/1h/4h/1d üretimi (NY gününe göre).
3. Grafik sayfası: mumlar, zaman dilimi geçişi, killzone/seans arka planları,
katman aç/kapa paneli.
4. Tespit motoru v1 + testleri: swing high/low, seans seviyeleri (Asya,
Londra, gece, pre-market, PDH/PDL, gece yarısı açılışı, 9:30 açılışı),

     likidite süpürmesi, eşit tepe/dip, FVG (CE ve durum yaşam döngüsü),
displacement, BOS ve MSS. Grafik katmanları.

                                                                                                                                                                                                                                               17 / 18
5. "9:30 İstatistikleri": brief.md Bölüm 4 algoritması; open_stats tablosu;
tersine dönme oranı; gün, ay, gap yönü, süpürülen seviyeye göre

     kırılımlar; HOD/LOD saat histogramı (15 dk). Her yüzdenin yanında gün
sayısı, 30'dan azsa uyarı.
6. Order Block, Breaker, Mitigation, IFVG, BPR, Rejection/Propulsion; dealing
range, premium/discount, equilibrium, OTE (0.62/0.705/0.79);

     PD Array Matrix paneli; çoklu zaman dilimi bölgeleri.
7. Reversal tarayıcı (sweep → MSS → FVG'ye dönüş, MFE/MAE), CISD, SMT
divergence.
8. Replay modu (look-ahead'siz, hız ayarlı).
9. "Bugün" paneli: seviyeler, 9:30 geri sayımı (İstanbul ve NY), kontrol
listesi (brief.md Bölüm 7), olay akışı; Yahoo'dan dakikalık yenileme.
10. Databento ve OANDA adaptörleri (anahtarla açılan), uyarılar,
günlük/journal modülü, sözlük sayfası (tanım + motorun bulduğu gerçek örnek).
11. README: kurulum, sayfalar, anahtarlar, "Varsayımlar ve seçimler", bilinen
sınırlar.
KALİTE
- Yaz/kış saati geçiş haftaları için testler yaz (ABD saati değişip Türkiye
değişmediğinde 9:30 doğru dakikaya düşmeli).
- Eksik dakikaları uydurma; boşlukları işaretle.
- Parametreler tek bir config/şema dosyasında; her tespit fonksiyonunun
başında hangi kuralı uyguladığını anlatan kısa yorum.
- Bir dış kaynak çalışmazsa (Yahoo erişilemezse) uygulama çökmesin; örnek
veriye ve CSV'ye düşsün, ekranda kısa bir not göstersin.

                                                                                                                                                                                                                                               18 / 18
