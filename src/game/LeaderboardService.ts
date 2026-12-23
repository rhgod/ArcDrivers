// v2: scores before combos were mostly distance and cannot be compared
const STORAGE_KEY = 'arcdrivers.leaderboard.v2';
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
const REQUEST_TIMEOUT_MS = 6000;

export type ScoreEntry = {
  player: string;
  character: string;
  score: number;
};

/**
 * Every run is kept on this device, which also gives the personal best.
 * When Supabase is configured in `.env`, runs are shared and `getShared()` returns everyone's best.
 */
export class LeaderboardService {
  readonly isShared = Boolean(SUPABASE_URL && SUPABASE_KEY);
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

  saveLocal(entry: ScoreEntry): void {
    const scores = [entry, ...this.getScores()].sort((a, b) => b.score - a.score).slice(0, 10);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
    } catch {
      this.sessionScores = scores;
    }
  }

  /** Everyone's best run, one row per player. Throws when the server cannot be reached. */
  async getShared(limit: number): Promise<ScoreEntry[]> {
    const response = await this.request(`leaderboard?select=player,character,score&order=score.desc,created_at.asc&limit=${limit}`);
    return response.json();
  }

  async submitShared(entry: ScoreEntry): Promise<void> {
    await this.request('scores', { method: 'POST', body: JSON.stringify(entry) });
  }

  async request(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Leaderboard request failed: ${response.status}`);
    return response;
  }
}
