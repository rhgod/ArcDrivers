/**
 * The wallet, each driver's three missions and what has been bought. Kept on this device, and for a signed-in
 * player also on the server (`Game.syncProgress`): every browser stores its own share there and adds the others'.
 * A finished mission pays coins and opens the next, harder one in its place, which starts counting on the next
 * day: each of a driver's three pays at most once a day (Istanbul's), so that no mission can flood the wallet.
 */
import { ITEMS, REWARD_MISSIONS } from './Catalog.ts';
import type { Item } from './Catalog.ts';
import type { CharacterId } from './Characters.ts';
import { COSTUMES } from './Costumes.ts';
import { createRunId } from './LeaderboardService.ts';
import type { Goal } from './Costumes.ts';

const STORAGE_KEY = 'arcdrivers.progress.v2'; // Nobody signed in; a player's own is under `STORAGE_KEY:name`
const REWARDS = [120, 180, 250];
const WALLET_SEASON = 4; // Coins saved before this season's prices are dropped once; purchases and missions stay

export type Counter = 'nearMiss' | 'combo' | 'bank' | 'distance' | 'escape' | 'power' | 'coin' | 'live' | 'scare' | 'smash' | 'crush';
type Template = {
  counter: Counter;
  targets: [number, number, number];
  run?: boolean; // Has to happen within one run
  short: string; // The label while driving
  text: (target: string) => string;
};

const MISSIONS: Record<CharacterId, [Template, Template, Template]> = {
  alper: [
    { counter: 'live', targets: [4, 8, 12], short: 'CANLI YAYIN', text: (n) => `Canlı yayında ${n} yakın geçiş yap` },
    { counter: 'combo', targets: [4, 6, 8], run: true, short: 'KOMBO', text: (n) => `Komboyu x${n} yap` },
    { counter: 'coin', targets: [20, 40, 70], short: 'ALTIN TOPLA', text: (n) => `Yolda ${n} altın topla` },
  ],
  borta: [
    { counter: 'scare', targets: [5, 9, 14], short: 'PANİK', text: (n) => `${n} aracı panikle kaçır` },
    { counter: 'distance', targets: [1000, 1800, 2800], run: true, short: 'METRE', text: (n) => `Tek sürüşte ${n} metre git` },
    { counter: 'power', targets: [2, 4, 6], short: 'GÜÇ KUTUSU', text: (n) => `${n} güç kutusu topla` },
  ],
  burak: [
    { counter: 'smash', targets: [3, 6, 9], short: 'DRIFT VURUŞU', text: (n) => `Drift atarken ${n} aracı yoldan çıkar` },
    { counter: 'bank', targets: [250, 450, 750], run: true, short: 'KOMBO PUANI', text: (n) => `Tek komboda ${n} puan topla` },
    { counter: 'escape', targets: [1, 2, 3], short: 'POLİSTEN KAÇ', text: (n) => `Polisten ${n} kez kurtul` },
  ],
  umut: [
    { counter: 'crush', targets: [5, 9, 14], short: 'TANKLA EZ', text: (n) => `Tankla ${n} kez ezip geç` },
    { counter: 'nearMiss', targets: [8, 14, 22], run: true, short: 'YAKIN GEÇİŞ', text: (n) => `Tek sürüşte ${n} yakın geçiş yap` },
    { counter: 'coin', targets: [20, 40, 70], short: 'ALTIN TOPLA', text: (n) => `Yolda ${n} altın topla` },
  ],
};

/** `paid`: its slot has paid today, so it waits for tomorrow. */
export type Mission = { short: string; text: string; progress: number; target: number; reward: number; paid: boolean };
export type Slot = 'skin' | 'trail';
type Saved = {
  coins: number;
  wallet: number; // The WALLET_SEASON these coins belong to
  progress: Partial<Record<CharacterId, number[]>>;
  done: Partial<Record<CharacterId, number[]>>;
  owned: string[];
  equipped: Partial<Record<CharacterId, Partial<Record<Slot, string>>>>;
  days: number;
  lastDay: string;
  paid: Partial<Record<CharacterId, string[]>>; // The day each mission slot last paid
  totals: Partial<Record<CharacterId, number>>; // Towards each driver's skin, over all runs
  dressed: Partial<Record<CharacterId, boolean>>; // Wearing it
  wornAt: number; // When `equipped` or `dressed` last changed: the latest browser decides
};
/** What a player's browser keeps: everything added up, and how much of it came from their other browsers. */
type Account = { device: string; data: Saved; others: Saved };

const empty = (): Saved => ({ coins: 0, wallet: WALLET_SEASON, progress: {}, done: {}, owned: [], equipped: {}, days: 0, lastDay: '', paid: {}, totals: {}, dressed: {}, wornAt: 0 });

function read(value: unknown): Saved | null {
  const saved = value as Partial<Saved> | null;
  if (!saved || !Number.isFinite(saved.coins) || !Array.isArray(saved.owned)) return null;
  return { ...empty(), ...saved, ...(saved.wallet === WALLET_SEASON ? {} : { coins: 0, wallet: WALLET_SEASON }) };
}

const load = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null; // Anything unreadable starts over rather than breaking the game
  }
};

/** `a` with `b`'s amounts added, or taken out again with `sign` -1. The rest is joined: the newest or both. */
function combine(a: Saved, b: Saved, sign: 1 | -1 = 1): Saved {
  const sum = (x = 0, y = 0): number => x + sign * y;
  const result = structuredClone(a);
  if (b.wornAt > a.wornAt) Object.assign(result, structuredClone({ equipped: b.equipped, dressed: b.dressed, wornAt: b.wornAt }));
  else if (b.wornAt === a.wornAt) { // Saves from before the time was kept: each fills in what the other lacks
    result.equipped = { ...structuredClone(b.equipped), ...result.equipped };
    result.dressed = { ...b.dressed, ...result.dressed };
  }
  result.coins = sum(a.coins, b.coins);
  result.owned = [...new Set([...a.owned, ...b.owned])];
  result.days = Math.max(a.days, b.days);
  result.lastDay = a.lastDay > b.lastDay ? a.lastDay : b.lastDay;
  for (const driver of Object.keys(MISSIONS) as CharacterId[]) {
    result.totals[driver] = sum(a.totals[driver], b.totals[driver]);
    result.done[driver] = [0, 1, 2].map((i) => sum(a.done[driver]?.[i], b.done[driver]?.[i]));
    // What has to happen within one run stays with the browser it is driven in
    result.progress[driver] = MISSIONS[driver].map(({ run }, i) =>
      run ? a.progress[driver]?.[i] ?? 0 : sum(a.progress[driver]?.[i], b.progress[driver]?.[i]));
    result.paid[driver] = [0, 1, 2].map((i) => {
      const [x, y] = [a.paid[driver]?.[i] ?? '', b.paid[driver]?.[i] ?? ''];
      return x > y ? x : y;
    });
  }
  return result;
}

/** Two browsers can spend the same coins while offline; that is forgiven rather than shown as a debt. */
function settle(saved: Saved): Saved {
  saved.coins = Math.max(0, saved.coins);
  for (const list of Object.values(saved.progress)) list.forEach((value, i) => { list[i] = Math.max(0, value); });
  return saved;
}

// The dev server's `?skins` opens every skin for trying out; nothing of it reaches the published game
const allSkins = import.meta.env.DEV && new URLSearchParams(location.search).has('skins');
const istanbulDay = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());

export class Progress {
  data: Saved = empty();
  /** What the current run earned, for the result screen. */
  run = { picked: 0, finished: [] as Mission[] };
  today = istanbulDay(); // Held for a whole run, so that one crossing midnight cannot be paid twice

  player: string | null = null;
  device = '';
  others: Saved = empty(); // The part of `data` that came from the player's other browsers

  constructor(player: string | null) {
    this.open(player);
  }

  /** Switches to a player's own progress. What was earned here without signing in goes to the first who does. */
  open(player: string | null): void {
    const guest = read(load(STORAGE_KEY));
    this.player = player;
    this.others = empty();
    if (player === null) {
      this.data = guest ?? empty();
      return;
    }
    const account = load(`${STORAGE_KEY}:${player}`) as Partial<Account> | null;
    const data = read(account?.data);
    this.device = data && account?.device || createRunId();
    this.data = data ?? empty();
    if (data) this.others = read(account?.others) ?? empty();
    if (guest) this.data = combine(this.data, guest);
    // Taken over only once it is safely stored under the name
    if (this.save() && guest) localStorage.removeItem(STORAGE_KEY);
  }

  save(): boolean {
    try {
      if (this.player === null) localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      else {
        const account: Account = { device: this.device, data: this.data, others: this.others };
        localStorage.setItem(`${STORAGE_KEY}:${this.player}`, JSON.stringify(account));
      }
      return true;
    } catch {
      return false; // Progress then lasts for this visit
    }
  }

  /** What this browser itself added: the share it stores on the server. */
  share(): Saved {
    return combine(this.data, this.others, -1);
  }

  /** Puts the current shares of the player's other browsers in place of the ones known so far. */
  receive(shares: unknown[]): void {
    const own = this.share();
    this.others = shares.map(read).reduce<Saved>((all, share) => share ? combine(all, share) : all, empty());
    this.data = settle(combine(own, this.others));
    this.save();
  }

  /** The day count never resets. */
  startRun(driver: CharacterId): void {
    const today = this.today = istanbulDay();
    this.run = { picked: 0, finished: [] };
    const progress = this.data.progress[driver] ??= [0, 0, 0];
    MISSIONS[driver].forEach((mission, i) => { if (mission.run) progress[i] = 0; });
    if (this.data.lastDay !== today) {
      this.data.lastDay = today;
      this.data.days++;
    }
    this.save();
  }

  missions(driver: CharacterId): Mission[] {
    return MISSIONS[driver].map((template, i) => {
      const tier = Math.min(2, this.data.done[driver]?.[i] ?? 0);
      const target = template.targets[tier];
      return {
        short: template.short,
        text: template.text(target.toLocaleString('tr-TR')),
        progress: Math.min(target, Math.floor(this.data.progress[driver]?.[i] ?? 0)),
        target,
        reward: REWARDS[tier],
        paid: this.data.paid[driver]?.[i] === this.today,
      };
    });
  }

  pickUpCoin(): void {
    this.data.coins++;
    this.run.picked++;
  }

  costumeTotal(driver: CharacterId): number {
    return Math.min(COSTUMES[driver].goal.target, Math.floor(this.data.totals[driver] ?? 0));
  }

  costumeOpen(driver: CharacterId): boolean {
    return allSkins || this.costumeTotal(driver) >= COSTUMES[driver].goal.target;
  }

  wearsCostume(driver: CharacterId): boolean {
    return Boolean(this.data.dressed[driver]) && this.costumeOpen(driver);
  }

  toggleCostume(driver: CharacterId): void {
    if (!this.costumeOpen(driver)) return;
    this.data.dressed[driver] = !this.data.dressed[driver];
    this.data.wornAt = Date.now();
    this.save();
  }

  /** Adds towards the driver's skin; true when this is what opened it. Saved with the run. */
  earn(driver: CharacterId, counter: Goal['counter'], amount = 1): boolean {
    const { goal } = COSTUMES[driver];
    if (goal.counter !== counter) return false;
    const before = this.data.totals[driver] ?? 0;
    this.data.totals[driver] = before + amount;
    return before < goal.target && before + amount >= goal.target;
  }

  /** Counts something that happened to `driver` and returns the missions it finished. */
  count(driver: CharacterId, counter: Counter, amount = 1): Mission[] {
    const finished: Mission[] = [];
    // A combo's height and a banked pool are records to reach; everything else adds up
    const peak = counter === 'combo' || counter === 'bank';
    MISSIONS[driver].forEach((template, i) => {
      if (template.counter !== counter || this.data.paid[driver]?.[i] === this.today) return;
      const progress = this.data.progress[driver] ??= [0, 0, 0];
      progress[i] = peak ? Math.max(progress[i], amount) : progress[i] + amount;
      const mission = this.missions(driver)[i];
      if (progress[i] < mission.target) return;
      finished.push({ ...mission, progress: mission.target });
      const done = this.data.done[driver] ??= [0, 0, 0];
      done[i]++;
      (this.data.paid[driver] ??= [])[i] = this.today;
      progress[i] = 0;
      this.data.coins += mission.reward;
    });
    if (finished.length) {
      this.run.finished.push(...finished);
      this.save();
    }
    return finished;
  }

  finishedCount(driver: CharacterId): number {
    return (this.data.done[driver] ?? []).reduce((sum, n) => sum + n, 0);
  }

  owns(driver: CharacterId, item: Item): boolean {
    return item.price === null ? this.finishedCount(driver) >= REWARD_MISSIONS : this.data.owned.includes(item.id);
  }

  buy(item: Item): boolean {
    if (item.price === null || this.data.owned.includes(item.id) || this.data.coins < item.price) return false;
    this.data.coins -= item.price;
    this.data.owned.push(item.id);
    this.save();
    return true;
  }

  equipped(driver: CharacterId, slot: Slot): Item | undefined {
    const id = this.data.equipped[driver]?.[slot];
    return ITEMS[driver].find((item) => item.id === id && this.owns(driver, item));
  }

  /** Puts an owned item on, or takes it off if it already is. */
  toggle(driver: CharacterId, item: Item): void {
    if (!this.owns(driver, item)) return;
    const worn = this.data.equipped[driver] ??= {};
    worn[item.kind] = worn[item.kind] === item.id ? undefined : item.id;
    this.data.wornAt = Date.now();
    this.save();
  }
}
