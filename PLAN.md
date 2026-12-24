# ArcDrivers — Yol planı

Hedef: pürüzsüz oynanış ve arkadaşların tek linkle tarayıcıdan oynaması.
Durum işaretleri: `[ ]` yapılacak, `[x]` bitti. Her faz ayrı commit; faz sonunda `bun run build`.

## Mevcut durum (2026-12-23)

- `bun run build` geçiyor; JS 590 kB (gzip 155 kB). Konsol hatası görülmedi.
- 3 dk'lık simülasyon (60 FPS adım, çarpışma kapalı, Alper): aşılamaz 3 şerit duvarı 0, iç içe geçen trafik 0. (Eski ölçüm; güncel kurallar Faz 6'da.)
- JS + çizim komutu maliyeti masaüstünde ~1,2 ms/kare. GPU ve gerçek telefon ölçülmedi.
- Çalışma dalı: `pruzsuz-oynanis`.

## Faz 0 — Güvenli zemin (bitti)

- [x] TS geçişi commit edildi, `package-lock.json` silindi, three tip sürümü 0.180'e eşitlendi.
- [ ] `src/models/ModelLoader.ts` kullanılmıyor ama AGENTS.md isteğe bağlı GLB desteğinden söz ettiği için duruyor. GLB gelmeyecekse sil.

## Faz 1 — Hatalar ve pürüzler (bitti)

- [x] Bellek sızıntısı: geometriler `src/models/SharedGeometry.ts` önbelleğinden. Yeni model eklerken `shared*` yardımcılarını kullan.
- [x] Hız yumuşakça artar; üst sınır Faz 6'da kaldırıldı.
- [x] 3. canda engel çarpması hatası giderildi.
- [x] Yatma ve sönüm FPS'ten bağımsız (30/60/144'te aynı eğri).
- [x] Duraklatma: `P`/`Esc`, düğme, sekme gizlenince otomatik; ses de askıya alınır.
- [x] Güç sinematiği koşuda ilk kez 2,1 sn, sonra replik bitene kadar (~1,2–1,4 sn).
- [x] Bitiş sinematiği "GEÇ" düğmesi, `Enter` veya boşlukla atlanır.
- [x] Gizli ekranlardaki düğmeler odak almaz; sürüşte `Enter` koşuyu baştan başlatmaz.

## Faz 2 — Yeni özellikler (yayından önce)

Kapsamı kullanıcı belirliyor.

- [x] Sinematik: balon bantların içinde ve konuşanın hemen üstünde, HUD gizli, kamera dönüşü aracın çevresinden.
- [x] Börta: trafiğin %40'ı kaçar (`PANIC_SHARE`), kalanına çarpmak can götürür. Engellerden hâlâ etkilenmez.
- [x] Burak: driftte yandan çarpma bedava, önden çarpma ve engeller can götürür.
- [x] Umut: tank dönüşümü sinematikte (replik bitince); askerler (`Obstacles.ts`) tankta kovalar, ezilmez, can götürür.
- [x] İlk 60 sn'de engeller ~9/dk; Faz 6'da mesafeyle sıklaşan üretime geçildi.
- [x] Güç açıkken ekran kenarı karakter rengiyle parlar (`.power-frame`), son 1,5 sn yanıp söner.
- [x] Seçim ekranı: karakter renginde poster fonu (`makeStageTexture`), yüz şeritleri, kesik harfler, konuşan karakterler. Replikler `Characters.ts` içinde (`selectLines`, `startLines`, `ambientLines`, `hitLines`, `nearMissLines`).
- [x] Tüm arayüz ve sinematikler poster dilinde. Oyunun kendisi siyah-beyaz (`--brand` / `BRAND_COLOR`), ana ekran dört sürücünün rengini taşır (`--crew` / `CREW_COLORS`); `--stage` seçili karakterin rengini taşır. Sinematik başlıkları `shotTitle`, bitiş replikleri `loseLines`.
- [x] Gündüz haritası: `World.setMap('day' | 'night')`, görünüm değerleri `looks` içinde. Karakterden sonraki `#map-screen` ekranında seçilir, kart görselleri `drawPreview` ile çizilir.

- [x] Skor: mesafe metre başına 0,5 puan; yakın geçiş ve güçle vurma kombo yapar (x8'e kadar), puanlar havuzda birikir, kombo kazasız biterse eklenir, çarpınca tamamı yanar (`landTrick`, `updateCombo`, `burnCombo`). Süre 5 sn'den x8'de 2,5 sn'ye iner; yoksa yoğun trafikte kombo hiç bitmez. Trafik yoğunluğu skora değil mesafeye bağlı. Sonuç ekranında S/A/B/C notu (`GRADES`). Kombo ekranın ortasında, çarpanla (`--heat`) büyüyen alevlerle durur (`.combo`). Yerel tablo anahtarı v2.

Küçük kusurlar giderildi: skor birimi hizası, çift font yüklemesi, depolama kapalıyken çökme.

Mobil iyileştirmeler şimdilik kapsam dışı (kullanıcı kararı, 2026-12-23). Mevcut dokunmatik kontroller duruyor.

## Faz 3 — Yayın

- [x] GitHub Pages (kullanıcı kararı, 2026-12-23): https://rhgod.github.io/ArcDrivers/ — `main`e her gönderimde `.github/workflows/pages.yml` yayınlar. Sürüm `0.9.0-beta`.
- [x] OG başlık/görsel (`public/og.jpg`), favicon.
- [ ] "Linki paylaş" düğmesi.
- [ ] Kabul: link iki farklı bilgisayarda açılıp koşu tamamlanır.

## Faz 4 — Ortak skor tablosu

- [x] `supabase/schema.sql`: `scores` tablosu ve oyuncu başına en iyi koşuyu veren `leaderboard` görünümü. Tarayıcı yalnız okur ve ekler; isim, sürücü ve skor aralığı kısıtlı. İstemci skoru yine de taklit edilebilir; arkadaş grubu için kabul edilebilir.
- [x] `LeaderboardService.ts` REST ile bağlanır (ek paket yok). `.env` boşsa veya ağ yoksa bu cihazın skorları gösterilir; kişisel rekor hep yereldir.
- [x] Supabase projesi açıldı; URL ve publishable anahtar `.env` içinde. İkisi de herkese açık değerlerdir; gizli anahtar asla yazılmaz.
- [ ] Canlıda doğrula. İsteğe bağlı: sürücü ve haftalık filtre.

## Faz 5 — Birlikte canlı yarış (karara bağlı)

Öneri: oda kodlu "hayalet" yarış. Herkes aynı yolda sürer, rakipler yarı saydam görünür, birbirine çarpmaz; en uzağa giden kazanır.

- [ ] Trafik, engel ve pickup için oda tohumlu rastgelelik; üretimi zamana değil mesafeye bağla, yoksa farklı hız ve sinematikler yolları ayırır.
- [ ] Supabase Realtime ile saniyede ~10 konum mesajı (mesafe, şerit, güç, can) ve ara değerleme.
- [ ] Lobi: oda linki, hazır durumu, geri sayım, sonuç ekranı.
- Tam fizikli, çarpışmalı çok oyunculu önerilmez: otoriter sunucu gerekir.

## Faz 6 — Oyuncu geri bildirimleri (2026-12-23)

- [x] Zorluk: can yok. İlk çarpma polisi peşine takar (`POLICE_CHASE_DURATION`), bu sürede ikinci çarpma koşuyu bitirir; süre dolarsa polis gider ve döngü baştan başlar (`takeHit`). Süre sinematikte akmaz.
- [x] Hızın üst sınırı yok, artış giderek yavaşlar (`SPEED_GAIN`). Trafik ve engeller zamana değil gidilen yola göre üretilir ve mesafeyle sıklaşır (`*_SPACING`).
- [x] Geçiş garantisi: `RoadPath.ts` / `canPlace`, her yeni araç ve engelden önce açık bir rota kaldığını denetler. Üretimi değiştirirken bu denetimi atlama.
- [x] Alper'in gücü "Canlı Yayın": yakın geçiş çarpanı 2 artırır (`nearMissLive`); bu puanı zaten ikiye katlar, taban puanı da artırmak Alper'i diğerlerinin çok önüne geçiriyordu. Güç boyunca ekran kamera arayüzüne döner (`.recorder`): REC süresi, kadraj, büyük izleyici sayacı; pil kalan güç süresidir. Bir kez araç üstünden atlama fikri şimdilik eklenmedi.
- [x] İki şeritte kalma: bir kenar şerit ~10 sn kullanılmazsa diğer iki şeridi kapatan, oklu yol çalışması çıkar (`updateRoadwork`). `canPlace` denetiminden geçer; tankta çıkmaz.
- [x] Yakın geçiş: geçilen her araç ayrı sayılır, bekleme süresi yok. Hız arttıkça ölçüt mesafeden süreye geçer (`NEAR_MISS_GAP`, `NEAR_MISS_SECONDS`), yoksa hızlı koşuda yakalanamaz.
- [x] Toplanabilen objeler: `src/models/PickupModels.ts` — büyük, beyaz konturlu modeller, ışık sütunu; isim etiketi yok. Sonraki obje, önceki obje ve gücü bittikten sonra rastgele bir bekleyişle gelir (`PICKUP_WAIT`). Dönmez, sallanır; araç ve engellerle çakışmaz (`RoadBlock.passable`).
- [x] İsim + PIN: ismi ilk alan sahibi olur (`supabase/season2.sql`). Tarayıcı tablolara dokunamaz, yalnız üç fonksiyonu çağırır; PIN özetlenir, 5 yanlışta isim 15 dk kilitlenir, cihazda rastgele anahtar saklanır.
- [x] Skor tablosu sayfası (`LeaderboardScreen.ts`): ilk 50, kendi sıran, dönem ve sürücü filtresi. Bitiş ve mola ekranında ana sayfa düğmesi.
- [ ] Yayın sırası: `season2.sql` çalıştırılır → `main`e gönderilir → canlı denenir → `season1-close.sql` çalıştırılır. Yerel tablo anahtarı v3.
- [x] Bitiş sahnesinde polis ve karakter diyalogları: karakter başına üç konuşma (`bustTalks`), sırayla üç replik, ~7 sn (`startPoliceFine`). "GEÇ" ile atlanır.

## Faz 7 — Test geri bildirimleri (2026-12-24)

- [x] Alper'in gücü artık hızlandırmaz ve kamera açısını genişletmez; tek teker, canlı yayın ve çift kombo kalır.
- [x] Hız eğrisi başta daha dik: 10. sn'de ~190, 1. dk'da ~300 km/h; ~36. sn'den sonra eskisinden yavaş ivmelenir (`SPEED_GAIN`, `SPEED_RAMP_SECONDS`).
- [x] Güç sinematiğinden sonra 1 sn koruma (`POWERUP_GRACE_SECONDS`), aracın altında halka. Temas sürerken bitmez, güç süresi korumadan sonra işler, yakın geçiş sayılmaz.
- [x] Performans: modellerin sabit parçaları `MergeStatic.ts` ile birleşir; çizim çağrısı medyanı 377 → 144, elle ilerletilen karede medyan süre 5,8 → 3,6 ms (Intel UHD, 1024×768). Yeni modelde ayrı hareket eden, gizlenen veya renk değiştiren parçaları `moving` listesine ekle.
- [x] İlk kez görünecek modeller, fonlar ve portreler yüklemede bir kez çizilir (`Game.warmUp`). Kareler sürekli 20 ms'yi aşarsa çözünürlük oranı 1'e kadar iner (`World.adaptResolution`).
- [ ] Oyuncuların bilgisayarında gerçek FPS'i doğrula.

## Sıra

2 (özellikler) → 3 (yayın) → 4 → 5. Yayın, özellikler bitmeden yapılmaz.

## Test notu

Dev sunucusunda konsoldan `const { Game } = await import('/src/game/Game.ts')` ile ikinci örnek kurulup `animate(t)` elle ilerletilebilir. Sızıntı ölçütü: `game.world.renderer.info.memory.geometries`.
