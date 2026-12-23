# ArcDrivers — Yol planı

Hedef: pürüzsüz oynanış ve arkadaşların tek linkle tarayıcıdan oynaması.
Durum işaretleri: `[ ]` yapılacak, `[x]` bitti. Her faz ayrı commit; faz sonunda `bun run build`.

## Mevcut durum (2026-12-23)

- `bun run build` geçiyor; JS 590 kB (gzip 155 kB). Konsol hatası görülmedi.
- 3 dk'lık simülasyon (60 FPS adım, çarpışma kapalı, Alper): aşılamaz 3 şerit duvarı 0, iç içe geçen trafik 0. Trafik üretimine dokunma.
- JS + çizim komutu maliyeti masaüstünde ~1,2 ms/kare. GPU ve gerçek telefon ölçülmedi.
- TS geçişi henüz commit edilmemiş (`.js` silinmiş, `.ts` takip dışı).

## Faz 0 — Güvenli zemin

- [ ] TS geçişini tek commit olarak kaydet.
- [ ] `package-lock.json` sil, yalnız `bun.lock` kalsın.
- [ ] `three` (0.180) ile `@types/three` (0.188) sürümlerini eşitle.
- [ ] Kullanılmayan `src/models/ModelLoader.ts`: GLB model gelmeyecekse sil.

## Faz 1 — Hatalar ve pürüzler

- [ ] **GPU bellek sızıntısı (ölçüldü):** geometri sayısı 30. sn'de 92, 180. sn'de 681. Araç, engel, pickup ve sürücü her üretimde yeni geometri açıyor, `scene.remove` bunları bırakmıyor. Çözüm: `ProceduralVehicles`, `DriverModels`, `Obstacles`, `createPickupMesh` içindeki geometrileri modül düzeyinde paylaş. Kabul: aynı testte sayı sabitlenir.
- [ ] **Hız sınırsız:** `Game.ts` `20 + elapsed * 0.55`; 3. dk'da 635 km/h. Yumuşak tavan koy (öneri: ~330 km/h'e yaklaşan eğri), zorluk trafik sıklığından gelsin.
- [ ] **3. canda engel çarpması:** `Obstacles.update` döngüsü içinde `onHit → end() → clear()` listeyi boşaltıyor; döngü sürerse `item` undefined olup hata verir. `onHit` sonrası `return`.
- [ ] **FPS'e bağlı hareket:** `rotation.z = lateralVelocity * 3.5` kare başı yer değiştirme kullanıyor, `*= 0.86` gibi sönümler de dt'siz. dt'ye bölünmüş hız + `exp(-k*dt)` kullan; yatmayı yumuşat (şu an 0,28 sınırına anında vuruyor).
- [ ] **Duraklatma yok:** `P`/`Esc` ve ekran düğmesi ekle. Sekme gizlenince otomatik duraklat ve `AudioContext.suspend()`; şu an sekme gizliyken oyun durur ama ses için bir durdurma yok.
- [ ] **Güç sinematiği akışı kesiyor:** her pickup'ta 2,1 sn ağır çekim. Koşudaki ilk seferde tam, sonrakilerde kısa olsun. AGENTS.md kuralı: replik bitmeden güç başlamaz, balon kadrajda kalır.
- [ ] Bitiş sinematiği (5 sn) atlanabilsin; hızlı "tekrar dene" için önemli.
- [ ] `Enter` düğme odaktayken hem `click` hem `keydown` ile `start()` çağırabiliyor; tek girişe indir.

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
