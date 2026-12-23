const STORAGE_KEY = 'arcdrivers.leaderboard.v1';

/**
 * Storage adapter kept deliberately clean so Supabase can be plugged in from this single file.
 * To connect Supabase later:
 *   1. Install `@supabase/supabase-js` and create a client with VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
 *   2. Replace `getScores()` and `submit()` below with queries to a `scores` table.
 */
export class LeaderboardService {
  storage: Storage;

  constructor(storage: Storage = globalThis.localStorage) {
    this.storage = storage;
  }

  getScores() {
    try {
      const value = JSON.parse(this.storage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  getBest() {
    return this.getScores()[0]?.score ?? 0;
  }

  async submit(score: number, player = 'Sürücü', character = 'ALPER') {
    const entry = {
      id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      player,
      character,
      score: Math.max(0, Math.floor(score)),
      date: new Date().toISOString(),
    };
    const scores = [entry, ...this.getScores()].sort((a, b) => b.score - a.score).slice(0, 10);
    this.storage.setItem(STORAGE_KEY, JSON.stringify(scores));
    return entry;
  }
}
