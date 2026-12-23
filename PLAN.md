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

## Faz 2 — Mobil

- [ ] Yön düğmeleri menülerde de görünüyor; yalnız sürüşte göster.
- [ ] Yatay telefonda (812x375) düğmeler menü içeriğinin üstüne biniyor; mevcut `max-height` kuralı yalnız 821px üstünde çalışıyor.
- [ ] Dikeyde takma ad kutusu çok ince, skor "M" birimi alt satıra düşüyor.
- [ ] Şerit değişimi `click`/`touchend` yerine `pointerdown` ve eşik aşılınca `touchmove` ile tetiklensin (gecikme azalır). `touch-action: none`, `100dvh`, safe-area ekle.
- [ ] Çizim çağrısı en çok 412/kare. Gerçek telefonda FPS düşükse: araç parçalarını malzemeye göre birleştir, düşük FPS'te piksel oranını düşür.
- [ ] Fontlar hem `index.html` hem `style.css` içinden yükleniyor; `@import` satırını sil.

## Faz 3 — Yayın

- [ ] Statik barındırma. Öneri: Vercel veya Netlify, GitHub deposuna bağlı otomatik yayın. GitHub Pages seçilirse `vite.config.ts` içine `base: '/ArcDrivers/'` gerekir.
- [ ] OG başlık/görsel (WhatsApp/Discord önizlemesi), favicon, "Linki paylaş" düğmesi.
- [ ] Kabul: link bir bilgisayarda ve iki farklı telefonda açılıp koşu tamamlanır.

## Faz 4 — Ortak skor tablosu

Skorlar şu an `localStorage`'da; herkes yalnız kendi skorunu görür.

- [ ] Supabase `scores` tablosu; değişiklik `LeaderboardService.ts` içinde kalsın. `getScores`/`getBest` async olacak, `Game.ts` çağrıları uyarlanacak.
- [ ] RLS: herkese okuma ve ekleme, güncelleme/silme yok; isim uzunluğu ve skor aralığı kısıtı. İstemci skoru yine de taklit edilebilir; arkadaş grubu için kabul edilebilir.
- [ ] Ağ yoksa yerel tabloya dön. Karakter ve haftalık filtre ekle.
- Kullanıcının yapacağı: Supabase projesi açıp URL ve anon anahtarı `.env.local` ile barındırma ayarlarına girmek.

## Faz 5 — Birlikte canlı yarış (karara bağlı)

Öneri: oda kodlu "hayalet" yarış. Herkes aynı yolda sürer, rakipler yarı saydam görünür, birbirine çarpmaz; en uzağa giden kazanır.

- [ ] Trafik, engel ve pickup için oda tohumlu rastgelelik; üretimi zamana değil mesafeye bağla, yoksa farklı hız ve sinematikler yolları ayırır.
- [ ] Supabase Realtime ile saniyede ~10 konum mesajı (mesafe, şerit, güç, can) ve ara değerleme.
- [ ] Lobi: oda linki, hazır durumu, geri sayım, sonuç ekranı.
- Tam fizikli, çarpışmalı çok oyunculu önerilmez: otoriter sunucu gerekir.

## Sıra

0 → 1 → 2 → 3 → 4 → 5. Faz 3, Faz 1'den hemen sonra öne alınabilir; arkadaşlardan erken geri bildirim gelir.

## Test notu

Dev sunucusunda konsoldan `const { Game } = await import('/src/game/Game.ts')` ile ikinci örnek kurulup `animate(t)` elle ilerletilebilir. Sızıntı ölçütü: `game.world.renderer.info.memory.geometries`.
