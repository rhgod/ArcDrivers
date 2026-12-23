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
