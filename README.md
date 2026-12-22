# ArcDrivers

Üç şeritli, gece atmosferinde geçen Three.js trafik kaçış oyunu.

## Çalıştırma

```sh
npm install
npm run dev
```

Üretim derlemesi için `npm run build` kullanın.

## Kontroller

- `A` / `D` veya sol/sağ okları: şerit değiştir.
- Mobilde ekranı yatay kaydır veya alttaki yön düğmelerini kullan.
- Sesi üst sağdaki düğmeden açıp kapat.

## Modeller

Oyun, modeller bulunmadığında prosedürel araçlarla çalışır. İsteğe bağlı glTF binary dosyalarını `public/models/` içine koyun: `alper.glb`, `borta.glb`, `burak.glb`, `umut.glb`. `src/models/ModelLoader.js` dosyası bunları yükler; eksik veya hatalı dosyalarda prosedürel araçlara döner. GLB araçlarını orijini taban merkezde, ileri yönü +Z olacak şekilde dışa aktarın.

## Yapı

- `src/game/`: sahne, trafik, efekt, sinematik, skor ve konuşma balonları.
- `src/models/`: prosedürel araçlar ve GLB yükleyici.
- `src/audio/`: Web Audio motoru, efektler ve Animalese tarzı konuşma sentezi.
- `public/models/`: isteğe bağlı yerel GLB varlıkları.