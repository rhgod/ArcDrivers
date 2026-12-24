/** What the in-game currency buys. Looks only: nothing here may change speed, score, collisions or visibility. */
import type { CharacterId } from './Characters.ts';

export const CURRENCY = 'ALTIN'; // A placeholder name; the coin's look is in Coins.ts
/** Missions a driver has to finish for their reward skin, which money cannot buy. */
export const REWARD_MISSIONS = 5;
/**
 * The same ladder for every driver, 24.000 in all. A very good run pays about 600 (see Progress.ts), so buying
 * everything takes some 40 of them; the first trail is a couple of ordinary runs.
 */
const PRICES = { firstTrail: 500, firstSkin: 1000, secondTrail: 1500, secondSkin: 3000 };

/** Money as the player reads it: 24.000 */
export const amount = (coins: number): string => coins.toLocaleString('tr-TR');

export type Skin = { body: number; trim?: number }; // trim is a car's roof
export type Item = { id: string; kind: 'skin' | 'trail'; name: string; price: number | null } & Skin;

const skin = (id: string, name: string, price: number | null, body: number, trim?: number): Item => ({ id, kind: 'skin', name, price, body, trim });
const trail = (id: string, name: string, price: number, body: number): Item => ({ id, kind: 'trail', name, price, body });

export const ITEMS: Record<CharacterId, Item[]> = {
  alper: [
    skin('alper-ice', 'BUZ BEYAZI', PRICES.firstSkin, 0xeaf2f5),
    skin('alper-teal', 'TURKUAZ', PRICES.secondSkin, 0x12b5c9),
    skin('alper-gold', 'ALTIN DUKE', null, 0xd9a520),
    trail('alper-trail', 'TURUNCU İZ', PRICES.firstTrail, 0xff641f),
    trail('alper-neon', 'NEON İZ', PRICES.secondTrail, 0x39ff88),
  ],
  borta: [
    skin('borta-cherry', 'KİRAZ', PRICES.firstSkin, 0xc9342b, 0xf2f4f6),
    skin('borta-lemon', 'LİMON', PRICES.secondSkin, 0xe9d534, 0x14161a),
    skin('borta-violet', 'GECE MORU', null, 0x5b2a86, 0xf2c44c),
    trail('borta-smoke', 'DUMAN İZİ', PRICES.firstTrail, 0xf2f4f6),
    trail('borta-pink', 'PEMBE İZ', PRICES.secondTrail, 0xff4fa3),
  ],
  burak: [
    skin('burak-pearl', 'İNCİ', PRICES.firstSkin, 0xf2f4f6, 0x14161a),
    skin('burak-red', 'YARIŞ KIRMIZISI', PRICES.secondSkin, 0xd5202a, 0x14161a),
    skin('burak-gold', 'ALTIN POLO', null, 0xd9a520, 0x14161a),
    trail('burak-blue', 'MAVİ İZ', PRICES.firstTrail, 0x2e7bff),
    trail('burak-purple', 'MOR İZ', PRICES.secondTrail, 0x9b4dff),
  ],
  umut: [
    skin('umut-yellow', 'SARI', PRICES.firstSkin, 0xf2b51d, 0x14161a),
    skin('umut-forest', 'ORMAN', PRICES.secondSkin, 0x2f6b43, 0xe9e4d4),
    skin('umut-black', 'MAT SİYAH', null, 0x101216, 0xd5202a),
    trail('umut-green', 'YEŞİL İZ', PRICES.firstTrail, 0x6fce3b),
    trail('umut-fire', 'ALEV İZİ', PRICES.secondTrail, 0xff3b1f),
  ],
};
