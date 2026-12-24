/**
 * The road of the day and challenge links. A road is named by its Istanbul date; the name seeds `RoadPlan`, so everyone
 * meets the same traffic in the same places. These runs stay out of the score tables: a road that can be learnt would
 * not compare fairly with a fresh one. The best per road is kept on this device.
 */
import type { MapId } from './World.ts';
import type { Milestone } from './Goals.ts';

const BEST_KEY = 'arcdrivers.road.v1';
const MAX_NAME = 18;

export type Challenge = { road: string; target: number; by: string; map: MapId };

const number = (value: number): string => value.toLocaleString('tr-TR');

/** Today's date in Istanbul, as 2026-12-24. */
export const istanbulDay = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
export const todayRoad = (): string => istanbulDay().replaceAll('-', '');

/** Anyone can write a link, so nothing from it is used unchecked. */
export function readChallenge(search: string): Challenge | null {
  const params = new URLSearchParams(search);
  const road = params.get('road') ?? '';
  const target = Number(params.get('target'));
  if (!/^\d{8}$/.test(road) || !Number.isInteger(target) || target <= 0 || target > 1e8) return null;
  const by = (params.get('by') ?? '').trim().slice(0, MAX_NAME) || 'Sürücü';
  return { road, target, by: by.toLocaleUpperCase('tr-TR'), map: params.get('map') === 'day' ? 'day' : 'night' };
}

export function challengeUrl(game: string, { road, target, by, map }: Challenge): string {
  const url = new URL(game);
  url.search = new URLSearchParams({ road, target: String(target), by, map }).toString();
  return url.href;
}

export function roadBest(road: string): number {
  try {
    const value = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') as Record<string, unknown>;
    return Number(value[road]) || 0;
  } catch {
    return 0;
  }
}

export function saveRoadBest(road: string, score: number): void {
  if (score <= roadBest(road)) return;
  try {
    const value = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') as Record<string, number>;
    const kept = Object.entries({ ...value, [road]: score }).slice(-14); // Old roads drop off
    localStorage.setItem(BEST_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch { /* The score still shows on the result screen */ }
}

export function roadNote(score: number, best: number, challenge: Challenge | null): string {
  if (challenge) {
    return score > challenge.target
      ? `${challenge.by} GEÇİLDİ! +${number(score - challenge.target)}`
      : `${challenge.by} İÇİN ${number(challenge.target - score + 1)} PUAN KALDI`;
  }
  return score > best ? 'BU YOLDAKİ EN İYİ TURUN' : `YOLDAKİ EN İYİNE ${number(best - score + 1)} PUAN KALDI`;
}

export function roadMilestones(best: number, challenge: Challenge | null): Milestone[] {
  const passed: Milestone[] = [];
  if (challenge) passed.push({ score: challenge.target, message: `${challenge.by} GEÇİLDİ!` });
  if (best) passed.push({ score: best, message: 'YOLDAKİ REKORUN!' });
  return passed.sort((a, b) => a.score - b.score);
}
