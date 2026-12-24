/**
 * Missions and driver mastery. Three missions are always open; finishing one gives the driver a star and opens the
 * next. Stars only unlock looks, never anything that changes speed, score or collisions.
 */
import { getCharacter } from './Characters.ts';
import type { CharacterId } from './Characters.ts';

const STORAGE_KEY = 'arcdrivers.progress.v1';

export type Counter = 'nearMiss' | 'combo' | 'bank' | 'distance' | 'escape' | 'power' | 'live' | 'scare' | 'smash' | 'crush';
/** `easy` adds up over runs, `skill` has to happen within one run, `driver` counts only with its driver. */
type Slot = 'easy' | 'skill' | 'driver';
export type Mission = { slot: Slot; counter: Counter; target: number; progress: number; driver?: CharacterId };

type Template = { counter: Counter; targets: [number, number, number]; text: (target: string) => string };

const EASY: Template[] = [
  { counter: 'nearMiss', targets: [15, 30, 50], text: (n) => `Toplam ${n} yakın geçiş yap` },
  { counter: 'power', targets: [2, 3, 5], text: (n) => `${n} güç kutusu topla` },
  { counter: 'distance', targets: [2000, 4000, 7000], text: (n) => `Toplam ${n} metre sür` },
  { counter: 'escape', targets: [1, 2, 3], text: (n) => `Polisten ${n} kez kurtul` },
];
const SKILL: Template[] = [
  { counter: 'combo', targets: [4, 6, 8], text: (n) => `Komboyu x${n} yap` },
  { counter: 'nearMiss', targets: [10, 16, 24], text: (n) => `Tek sürüşte ${n} yakın geçiş yap` },
  { counter: 'bank', targets: [1500, 3000, 5000], text: (n) => `Tek komboda ${n} puan topla` },
  { counter: 'distance', targets: [1000, 1800, 2800], text: (n) => `Tek sürüşte ${n} metre git` },
];
const DRIVER: Record<CharacterId, Template> = {
  alper: { counter: 'live', targets: [4, 8, 12], text: (n) => `Canlı yayında ${n} yakın geçiş yap` },
  borta: { counter: 'scare', targets: [5, 9, 14], text: (n) => `${n} aracı panikle kaçır` },
  burak: { counter: 'smash', targets: [3, 6, 9], text: (n) => `Drift atarken ${n} aracı yoldan çıkar` },
  umut: { counter: 'crush', targets: [5, 9, 14], text: (n) => `Tankla ${n} kez ezip geç` },
};

/** Stars needed for each rank and what it unlocks. */
export const RANKS = [
  { stars: 0, title: 'ÇAYLAK', unlocks: '' },
  { stars: 3, title: 'KALFA', unlocks: 'iz efekti' },
  { stars: 8, title: 'USTA', unlocks: 'ikinci araç rengi' },
  { stars: 15, title: 'EFSANE', unlocks: 'altın iz' },
];

export type Look = { trail: boolean; paint: boolean }; // Whether an unlocked look is switched on
type Saved = {
  missions: Mission[];
  done: Record<Slot, number>;
  stars: Partial<Record<CharacterId, number>>;
  looks: Partial<Record<CharacterId, Look>>;
  days: number;
  lastDay: string;
};

export function missionText({ slot, counter, target, driver }: Mission): string {
  const list = slot === 'easy' ? EASY : slot === 'skill' ? SKILL : [DRIVER[driver!]];
  const text = list.find((template) => template.counter === counter)!.text(target.toLocaleString('tr-TR'));
  return driver ? `${getCharacter(driver).name}: ${text}` : text;
}

function createMission(slot: Slot, done: number, driver: CharacterId): Mission {
  const template = slot === 'driver' ? DRIVER[driver] : (slot === 'easy' ? EASY : SKILL)[done % 4];
  const target = template.targets[Math.min(2, Math.floor(done / 4))];
  return { slot, counter: template.counter, target, progress: 0, ...(slot === 'driver' && { driver }) };
}

export class Progress {
  data: Saved;
  /** Finished during the current run, for the result screen. */
  finished: Mission[] = [];

  constructor(driver: CharacterId) {
    this.data = this.load(driver);
  }

  load(driver: CharacterId): Saved {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Saved | null;
      // Anything unreadable starts over rather than breaking the game
      if (value?.missions?.length === 3 && value.missions.every((mission) => missionText(mission))) return value;
    } catch { /* ignore */ }
    const done = { easy: 0, skill: 0, driver: 0 };
    return {
      missions: (['easy', 'skill', 'driver'] as const).map((slot) => createMission(slot, 0, driver)),
      done, stars: {}, looks: {}, days: 0, lastDay: '',
    };
  }

  save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch { /* Progress then lasts for this visit */ }
  }

  /** `today` is the Istanbul date. The day count never resets. */
  startRun(today: string): void {
    this.finished = [];
    for (const mission of this.data.missions) if (mission.slot === 'skill') mission.progress = 0;
    if (this.data.lastDay !== today) {
      this.data.lastDay = today;
      this.data.days++;
    }
    this.save();
  }

  /** Counts something that happened to `driver` and returns the missions it finished. */
  count(counter: Counter, driver: CharacterId, amount = 1): Mission[] {
    // A combo's height and a banked pool are records to reach; everything else adds up
    const peak = counter === 'combo' || counter === 'bank';
    const finished: Mission[] = [];
    this.data.missions.forEach((mission, index) => {
      if (mission.counter !== counter || (mission.driver && mission.driver !== driver)) return;
      mission.progress = peak ? Math.max(mission.progress, amount) : mission.progress + amount;
      if (mission.progress < mission.target) return;
      mission.progress = mission.target;
      finished.push(mission);
      const done = ++this.data.done[mission.slot];
      this.data.stars[driver] = this.stars(driver) + 1;
      this.data.missions[index] = createMission(mission.slot, done, driver);
    });
    if (finished.length) {
      this.finished.push(...finished);
      this.save();
    }
    return finished;
  }

  /** A driver mission that has not moved yet follows the driver the player picks. */
  pickDriver(driver: CharacterId): void {
    const index = this.data.missions.findIndex((mission) => mission.slot === 'driver');
    const mission = this.data.missions[index];
    if (mission.driver === driver || mission.progress) return;
    this.data.missions[index] = createMission('driver', this.data.done.driver, driver);
    this.save();
  }

  stars(driver: CharacterId): number {
    return this.data.stars[driver] ?? 0;
  }

  rank(driver: CharacterId): number {
    return RANKS.filter((rank) => this.stars(driver) >= rank.stars).length - 1;
  }

  look(driver: CharacterId): Look {
    const chosen = this.data.looks[driver] ?? { trail: true, paint: true };
    const rank = this.rank(driver);
    return { trail: rank >= 1 && chosen.trail, paint: rank >= 2 && chosen.paint };
  }

  toggleLook(driver: CharacterId, part: keyof Look): void {
    const chosen = this.data.looks[driver] ?? { trail: true, paint: true };
    this.data.looks[driver] = { ...chosen, [part]: !chosen[part] };
    this.save();
  }
}
