# ArcDrivers — Yol planı

Hedef: pürüzsüz oynanış ve arkadaşların tek linkle tarayıcıdan oynaması.
Durum işaretleri: `[ ]` yapılacak, `[x]` bitti. Her faz ayrı commit; faz sonunda `bun run build`.

## Mevcut durum (2026-12-23)

- `bun run build` geçiyor; JS 590 kB (gzip 155 kB). Konsol hatası görülmedi.
- 3 dk'lık simülasyon (60 FPS adım, çarpışma kapalı, Alper): aşılamaz 3 şerit duvarı 0, iç içe geçen trafik 0. Trafik üretimine dokunma.
- JS + çizim komutu maliyeti masaüstünde ~1,2 ms/kare. GPU ve gerçek telefon ölçülmedi.
- Çalışma dalı: `pruzsuz-oynanis`.

## Faz 0 — Güvenli zemin (bitti)

- [x] TS geçişi commit edildi, `package-lock.json` silindi, three tip sürümü 0.180'e eşitlendi.
- [ ] `src/models/ModelLoader.ts` kullanılmıyor ama AGENTS.md isteğe bağlı GLB desteğinden söz ettiği için duruyor. GLB gelmeyecekse sil.

## Faz 1 — Hatalar ve pürüzler (bitti)

- [x] Bellek sızıntısı: geometriler `src/models/SharedGeometry.ts` önbelleğinden. Yeni model eklerken `shared*` yardımcılarını kullan.
- [x] Hız ~330 km/h'e yumuşakça yaklaşır (`TOP_SPEED`, `SPEED_RAMP_SECONDS`); 3. dk ~311 km/h.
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
- [x] İlk 60 sn'de engeller ~9/dk (`EARLY_GAME_SECONDS`); sonrası seyrek, zorluk trafikten gelir.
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

## Sıra

2 (özellikler) → 3 (yayın) → 4 → 5. Yayın, özellikler bitmeden yapılmaz.

## Test notu

Dev sunucusunda konsoldan `const { Game } = await import('/src/game/Game.ts')` ile ikinci örnek kurulup `animate(t)` elle ilerletilebilir. Sızıntı ölçütü: `game.world.renderer.info.memory.geometries`.
