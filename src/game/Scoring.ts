import type { CharacterId } from './Characters.ts';

/**
 * Every number that decides a score. A run is worth its metres plus its style: style should be about half of a good
 * driver's score, and drivers of equal skill should end up about equal. Measure all four with the balance bot after
 * changing anything here.
 */
export const SCORING = {
  perMeter: 1,
  pickup: 100,
  /** A near miss face pays this divided by its chance, so the rarer the face the more it is worth. */
  moodRarity: 3,
  /** Banked combo points after which about two thirds of the extra speed is reached. */
  momentumPoints: 5000,
};

/** A trick pays its points times the combo's multiplier. The tank pays no near misses, so its crushes pay more. */
export const TRICKS = {
  nearMiss: { label: 'YAKIN GEÇİŞ', points: 15, steps: 1 },
  nearMissLive: { label: 'CANLI YAYINDA!', points: 17, steps: 1 }, // Alper's power protects him from nothing, so it pays more, without racing up the multiplier
  scare: { label: 'PANİKLE KAÇTI', points: 11, steps: 1 }, // Börta's fleeing cars can't be brushed, so they count by themselves
  smash: { label: 'YOLDAN ÇIKTI', points: 10, steps: 1 },
  crush: { label: 'EZİLDİ', points: 36, steps: 1 },
  crushObstacle: { label: 'ENGEL EZİLDİ', points: 28, steps: 1 },
};

/**
 * What a metre is worth while each power runs, against 1 without one. It is what a driver gets from the power without
 * taking a risk: Alper's audience pays for the ride itself, and Burak's drift scores like a drift.
 */
export const POWER_METER: Record<CharacterId, number> = { alper: 2, borta: 1.3, burak: 1.7, umut: 1 };

/** How long each driver's power lasts, in seconds. */
export const POWER_SECONDS: Record<CharacterId, number> = { alper: 6.2, borta: 6.2, burak: 7, umut: 4.6 };
