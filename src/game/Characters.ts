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
  mapLines: Record<'night' | 'day', string>;
  startLines: string[];
  loseLines: string[];
  bustTalks: [officer: string, driver: string, officer: string][]; // Roadside exchange after getting caught
  shotTitle: string; // Shouted across the power-up cut-in
  shotHint: string; // What the power does, for first-time players
  ambientLines: string[];
  hitLines: string[]; // Right after losing a life
  nearMissLines: string[];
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
    power: 'Canlı yayın: tek teker, yakın geçişe fazla puan',
    selectLines: [
      'Tek teker mi? Hep tek teker!',
      'Beni seç, videoda sen de çıkarsın.',
      'Abone olmadan binmek yok!',
      'Kask tamam, kamera tamam, akıl yok.',
      'Ön teker süs, bana arka yeter.',
      'Bugün trend oluyoruz!',
    ],
    mapLines: { night: 'Gece çekimi, efsane olur!', day: 'Işık tam, tek teker çekelim!' },
    startLines: [
      'Kayıt başladı, gidiyoruz!',
      'Üç, iki, bir... Aksiyon!',
      'Beğen, abone ol, tutun!',
    ],
    loseLines: [
      'Bu kısmı videodan keseriz...',
      'Kamera hâlâ kayıtta mı?',
      'Başlık hazır: Polise yakalandım!',
    ],
    bustTalks: [
      ['Ön teker nerede kaldı?', 'Havada memur bey, havalıydı ama!', 'Ceza da havalı, buyur.'],
      ['Kapat o kamerayı!', 'Canlı yayındayız, el sallayın!', 'Cezayı da canlı yazıyorum.'],
      ['Bu hız ne böyle?', 'İzlenme için memur bey!', 'Tek izleyen bendim.'],
    ],
    shotTitle: 'TEK TEKER!',
    shotHint: 'Araçların dibinden geç, daha çok puan al!',
    ambientLines: [
      'Tek tekerde şehir bir başka!',
      'Kameram kayıtta, devam!',
      'Bu viraj benim işim.',
      'Rüzgârı hissediyor musun?',
      'Yorumlara yazın, sağ mı sol mu?',
      'Ön teker nerede? Yukarıda!',
      'Kanka bunu ağır çekimde izle.',
      'Duke bugün çok istekli.',
      'Şarj yüzde on, gaz yüzde yüz!',
    ],
    hitLines: [
      'Bunu da çektim ha!',
      'Tamam, bu montajda çıkar.',
      'Boya gitti ama görüntü efsane!',
    ],
    nearMissLines: [
      'Milim vardı, milim!',
      'Gördünüz mü onu?',
      'İşte kapak fotoğrafı!',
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
    line: 'Kusura bakmayın, osuruk kokusu Terea’dan geliyor!',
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
      'Makyaj tamam, gaz da tamam.',
      'Beni bekletme, yol bekler.',
      'Kornaya basmam, bakışım yeter.',
    ],
    mapLines: { night: 'Gece benim saatim.', day: 'Güneş gözlüğüm hazır.' },
    startLines: [
      'Hadi, şehir bizi bekliyor.',
      'Emniyet kemeri, müzik, gaz!',
      'Geç kaldık, ama şık geç kaldık.',
    ],
    loseLines: [
      'Ehliyeti de aldılar, iyi mi?',
      'Memur bey, bir dinleseniz...',
      'Zaten mola verecektim.',
    ],
    bustTalks: [
      ['Hanımefendi, bu ne hız?', 'Yol boştu, ben açtım.', 'Cüzdanı da açalım o zaman.'],
      ['Sireni duymadınız mı?', 'Müziğin parçası sandım!', 'Bu da şarkının cezası.'],
      ['Sinyal vermediniz.', 'Nereye gittiğim kimseyi ilgilendirmez.', 'Beni ilgilendiriyor, buyurun.'],
    ],
    shotTitle: 'PANİK!',
    shotHint: 'Araçların bir kısmı kaçar, engeller sana zarar vermez!',
    ambientLines: [
      'Camı biraz aralayalım.',
      'Bu gece müzik de harika.',
      'Rahat ol, kontrol bende.',
      'Şehir ışıkları çok güzel görünüyor.',
      'Aynada saçım güzel duruyor.',
      'Bugün sinyal vermeye gerek yok.',
      'Bu şarkının sesini açın!',
      'Şu yol bitince bir mola.',
      'Acelem yok ama önümden çekilin.',
    ],
    hitLines: [
      'Ay! O nereden çıktı?',
      'Saçım bozuldu ya!',
      'Park sensörü çalışmıyor herhâlde.',
    ],
    nearMissLines: [
      'Kıl payı, ama şık!',
      'Ojem bile bozulmadı.',
      'Sakin, hesapladım.',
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
      'Protein içildi, depo dolduruldu.',
      'Bacak günü mü? Gaz günü!',
      'Formun bozuk, direksiyonu ver.',
    ],
    mapLines: { night: 'Gece antrenmanı en iyisi.', day: 'Sabah koşusu, ama arabayla!' },
    startLines: [
      'Kemerini bağla kardeşim!',
      'Isınma bitti, sete giriyoruz!',
      'Üç set drift, ara yok!',
    ],
    loseLines: [
      'Demek o hareket öyle yapılmazmış...',
      'Bugünlük set bitti kardeşim.',
      'Memur bey, siz kaç basıyorsunuz?',
    ],
    bustTalks: [
      ['Yolda drift mi olur?', 'O drift değil, ısınmaydı!', 'Şimdi de soğuma, in aşağı.'],
      ['Ehliyet, ruhsat!', 'Spor salonu kartım var, olur mu?', 'Olmaz. Ceza iki set.'],
      ['Kaç kilometreydi hızın?', 'Son tekrarı sayma hocam!', 'Hepsini saydım, buyur.'],
    ],
    shotTitle: 'DRİFT!',
    shotHint: 'Araçlara yandan çarp, uçur! Önden çarpma!',
    ambientLines: [
      'Cam tavan açık, keyif tam!',
      'O şeride öyle girilmez kardeşim!',
      'Bugün göğüs-omuz günüydü.',
      'Polo asfaltı seviyor.',
      'Direksiyon da bir ağırlık sonuçta.',
      'Son tekrar, bırakma!',
      'Nefes al, vites ver.',
      'Şu viraj tam omuz çalıştırıyor.',
      'Dinlenme günü diye bir şey yok!',
    ],
    hitLines: [
      'Acı yoksa gelişim yok!',
      'Kaporta da kas yapıyor.',
      'Form bozuldu, toparlıyorum!',
    ],
    nearMissLines: [
      'Temiz tekrar!',
      'İşte form bu kardeşim!',
      'Karın içeri, geçtik!',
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
      'Bedelli mi? Tank daha ucuz.',
      'Hesabı böleriz, tankı bölmem.',
      'Celp geldi, ben çoktan gittim.',
    ],
    mapLines: { night: 'Karanlıkta beni bulamazlar.', day: 'Gündüz gözüyle mi? Riskli!' },
    startLines: [
      'Bas gaza, askerler geliyor!',
      'Beni görmediniz, tamam mı?',
      'Fiesta hazır, cüzdan hazır!',
    ],
    loseLines: [
      'Cezayı kim ödeyecek şimdi?',
      'Taksit yapıyor musunuz memur bey?',
      'Şubeye değil, eve gidelim!',
    ],
    bustTalks: [
      ['O tank nereye gitti?', 'Ne tankı? Fiesta bu memur bey!', 'Ezilen arabalar öyle demiyor.'],
      ['Askerler seni arıyor.', 'Beni görmediniz desek?', 'Gördüm, cezanı da yazdım.'],
      ['Ceza yazıyorum.', 'Peşin ödesem indirim olur mu?', 'Pazarlık yok, imzala.'],
    ],
    shotTitle: 'TANK!',
    shotHint: 'Araçları ve engelleri ez! Askerlerden kaç!',
    ambientLines: [
      'Hazır ol, tank modu yakın!',
      'Bu akşam bereketli geçecek.',
      'Fiesta küçük ama iş görür.',
      'Askere gitmeyen kalmasın!',
      'Benzine zam gelmeden bas!',
      'Adresimi soran olursa taşındım.',
      'Şu askerler beni mi arıyor?',
      'Bozuk param var, bozuk yolum yok.',
      'Tankın muayenesi var mı acaba?',
    ],
    hitLines: [
      'Sigorta bunu öder mi?',
      'Gitti bizim depozito!',
      'Bunu hesaba yazın!',
    ],
    nearMissLines: [
      'Bir boya parası kurtardık!',
      'Kasko dua etsin!',
      'Ucuz atlattık, severim ucuzu!',
    ],
  },
];

export function getCharacter(id: CharacterId): Character {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}
