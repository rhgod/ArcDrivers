/** Shared metadata for the 4 playable characters. */
export type CharacterId = 'alper' | 'borta' | 'burak' | 'umut';
export type Character = {
  id: CharacterId;
  name: string;
  displayName: string;
  vehicleName: string;
  vehicleType: string;
  item: string;
  itemKey: string;
  line: string;
  voice: string;
  accent: string;
  colorHex: number;
  bodyLabel: string;
  stageColor: string; // Backdrop of the selection screen
  power: string;
  selectLines: string[];
  startLine: string;
  loseLine: string;
  shotTitle: string; // Shouted across the power-up cut-in
  ambientLines: string[];
};

export const CHARACTERS: Character[] = [
  {
    id: 'alper',
    name: 'ALPER',
    displayName: 'Alper',
    vehicleName: 'KTM Duke 390',
    vehicleType: 'bike',
    item: 'GoPro Kamera',
    itemKey: 'GoPro',
    line: 'Kameram kayıtta kardeşim!',
    voice: 'alper',
    accent: '#ff6b2c',
    colorHex: 0xff641f,
    bodyLabel: 'Normal • Kısa siyah saç',
    stageColor: '#ff4a12',
    power: 'Tek tekerde 1,5 kat hız',
    selectLines: [
      'Tek teker mi? Hep tek teker!',
      'Beni seç, videoda sen de çıkarsın.',
      'Abone olmadan binmek yok!',
    ],
    startLine: 'Kayıt başladı, gidiyoruz!',
    loseLine: 'Bu kısmı videodan keseriz...',
    shotTitle: 'TEK TEKER!',
    ambientLines: [
      'Tek tekerde şehir bir başka!',
      'Kameram kayıtta, devam!',
      'Bu viraj benim işim.',
      'Rüzgârı hissediyor musun?',
    ],
  },
  {
    id: 'borta',
    name: 'BÖRTA',
    displayName: 'Börta',
    vehicleName: 'Citroen C3',
    vehicleType: 'compact',
    item: 'IQOS',
    itemKey: 'IQOS',
    line: 'Tüttürme zamanı!',
    voice: 'borta',
    accent: '#c48cb3',
    colorHex: 0x8a9299,
    bodyLabel: 'Kadın • Uzun koyu kahve saç',
    stageColor: '#e23d94',
    power: 'Trafiğin yarısına yakını kaçar',
    selectLines: [
      'Acele yok, önce camı aralayalım.',
      'Ben gelince yol açılıyor. Tesadüf mü?',
      'Direksiyon bende, rahat ol.',
    ],
    startLine: 'Hadi, şehir bizi bekliyor.',
    loseLine: 'Ehliyeti de aldılar, iyi mi?',
    shotTitle: 'PANİK!',
    ambientLines: [
      'Camı biraz aralayalım.',
      'Bu gece müzik de harika.',
      'Rahat ol, kontrol bende.',
      'Şehir ışıkları çok güzel görünüyor.',
    ],
  },
  {
    id: 'burak',
    name: 'BURAK',
    displayName: 'Burak',
    vehicleName: '2016 VW Polo',
    vehicleType: 'polo',
    item: 'Dumbell',
    itemKey: 'Dumbell',
    line: 'O hareket öyle yapılmaz kardeşim!',
    voice: 'burak',
    accent: '#4a90e2',
    colorHex: 0x0f2d52,
    bodyLabel: 'Kaslı • Dalgalı siyah saç',
    stageColor: '#1f66ff',
    power: 'Driftte yandan vurduğunu uçurur',
    selectLines: [
      'Önce ısınma, sonra drift.',
      'Polo küçük, kaslar büyük.',
      'Bir set daha, sonra çıkarız.',
    ],
    startLine: 'Kemerini bağla kardeşim!',
    loseLine: 'Demek o hareket öyle yapılmazmış...',
    shotTitle: 'DRİFT!',
    ambientLines: [
      'Cam tavan açık, keyif tam!',
      'O şeride öyle girilmez kardeşim!',
      'Bugün göğüs-omuz günüydü.',
      'Polo asfaltı seviyor.',
    ],
  },
  {
    id: 'umut',
    name: 'UMUT',
    displayName: 'Umut',
    vehicleName: 'Ford Fiesta',
    vehicleType: 'fiesta',
    item: 'Para',
    itemKey: 'Para',
    line: 'Askere gitmeyen kalmasın!',
    voice: 'umut',
    accent: '#8dc66c',
    colorHex: 0x7b848a,
    bodyLabel: 'İnce yapılı • Kısa siyah saç',
    stageColor: '#43a81f',
    power: 'Tanka dönüşür, araçları ezer',
    selectLines: [
      'Askerlik mi? Tankımla gelirim!',
      'Para bende, benzin senden.',
      'Fiesta deyip geçme, içinde tank var.',
    ],
    startLine: 'Bas gaza, askerler geliyor!',
    loseLine: 'Cezayı kim ödeyecek şimdi?',
    shotTitle: 'TANK!',
    ambientLines: [
      'Hazır ol, tank modu yakın!',
      'Bu akşam bereketli geçecek.',
      'Fiesta küçük ama iş görür.',
      'Askere gitmeyen kalmasın!',
    ],
  },
];

export function getCharacter(id: CharacterId): Character {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}
