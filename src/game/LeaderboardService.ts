// v2: scores before combos were mostly distance and cannot be compared
const STORAGE_KEY = 'arcdrivers.leaderboard.v2';

/**
 * Storage adapter kept deliberately clean so Supabase can be plugged in from this single file.
 * To connect Supabase later:
 *   1. Install `@supabase/supabase-js` and create a client with VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
 *   2. Replace `getScores()` and `submit()` below with queries to a `scores` table.
 */
export type ScoreEntry = {
  id: string;
  player: string;
  character: string;
  score: number;
  date: string;
};

export class LeaderboardService {
  /** Used when the browser blocks storage or it is full, so scores still last for this visit. */
  sessionScores: ScoreEntry[] | null = null;

  getScores(): ScoreEntry[] {
    if (this.sessionScores) return this.sessionScores;
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  getBest() {
    return this.getScores()[0]?.score ?? 0;
  }

  async submit(score: number, player = 'Sürücü', character = 'ALPER') {
    const entry: ScoreEntry = {
      id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      player,
      character,
      score: Math.max(0, Math.floor(score)),
      date: new Date().toISOString(),
    };
    const scores = [entry, ...this.getScores()].sort((a, b) => b.score - a.score).slice(0, 10);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
    } catch {
      this.sessionScores = scores;
    }
    return entry;
  }
}
