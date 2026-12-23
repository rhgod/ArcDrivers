// v3: season 2. Earlier scores come from an easier game and cannot be compared
const STORAGE_KEY = 'arcdrivers.leaderboard.v3';
const SESSION_KEY = 'arcdrivers.session.v1';
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
const REQUEST_TIMEOUT_MS = 6000;

export type ScoreEntry = {
  player: string;
  character: string;
  score: number;
  distance: number;
  combo: number;
};
export type RankedEntry = ScoreEntry & { rank: number; is_me: boolean };
export type TableQuery = { limit: number; character?: string | null; week?: boolean };
export type EnterStatus = 'ok' | 'wrong_pin' | 'locked' | 'bad_name' | 'bad_pin';
type Session = { name: string; token: string };

/**
 * Every run is kept on this device, which also gives the personal best.
 * When Supabase is configured in `.env`, a name belongs to whoever claimed it with a PIN and runs are shared.
 * The PIN is never stored here: signing in returns a random token that stands for this browser.
 */
export class LeaderboardService {
  readonly isShared = Boolean(SUPABASE_URL && SUPABASE_KEY);
  session: Session | null = this.loadSession();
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

  /** This device's runs in the shape of the shared table. */
  getLocalTable({ limit, character }: TableQuery, playerName: string): RankedEntry[] {
    return this.getScores()
      .filter((entry) => !character || entry.character === character)
      .slice(0, limit)
      .map((entry, index) => ({ ...entry, rank: index + 1, is_me: entry.player === playerName }));
  }

  saveLocal(entry: ScoreEntry): void {
    const scores = [entry, ...this.getScores()].sort((a, b) => b.score - a.score).slice(0, 50);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
    } catch {
      this.sessionScores = scores;
    }
  }

  loadSession(): Session | null {
    try {
      const value = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return typeof value?.name === 'string' && typeof value?.token === 'string' ? value : null;
    } catch {
      return null;
    }
  }

  setSession(session: Session | null): void {
    this.session = session;
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch { /* The session still lasts for this visit */ }
  }

  /** Claims a free name or signs in to an existing one. Throws when the server cannot be reached. */
  async enter(name: string, pin: string): Promise<{ status: EnterStatus; created: boolean }> {
    const result = await this.call('enter_player', { p_name: name, p_pin: pin });
    if (result.status === 'ok') this.setSession({ name: result.name, token: result.token });
    return { status: result.status, created: Boolean(result.created) };
  }

  /** Best run per player, and the signed-in player's own row even when it is below the limit. */
  async getShared({ limit, character = null, week = false }: TableQuery): Promise<RankedEntry[]> {
    return this.call('get_leaderboard', {
      p_limit: limit, p_character: character, p_week: week, p_token: this.session?.token ?? null,
    });
  }

  /** Returns false when this browser is no longer signed in. */
  async submitShared(entry: ScoreEntry): Promise<boolean> {
    if (!this.session) return false;
    const { status } = await this.call('submit_run', {
      p_token: this.session.token,
      p_character: entry.character,
      p_score: entry.score,
      p_distance: entry.distance,
      p_combo: entry.combo,
    });
    if (status === 'signed_out') this.setSession(null);
    return status === 'ok';
  }

  async call(name: string, body: Record<string, unknown>) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Leaderboard request failed: ${response.status}`);
    return response.json();
  }
}
