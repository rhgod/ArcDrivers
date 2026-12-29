// v6: season 5. Earlier scores were earned under other rules and cannot be compared
const STORAGE_KEY = 'arcdrivers.leaderboard.v6';
const SEASON = 5;
const SESSION_KEY = 'arcdrivers.session.v1';
const PENDING_KEY = 'arcdrivers.pending.v1';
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
export type TableQuery = { limit: number; character?: string | null; week?: boolean; today?: boolean };
export type EnterStatus = 'ok' | 'wrong_pin' | 'locked' | 'bad_name' | 'bad_pin';
type Session = { name: string; token: string };
/** A run the server has not confirmed yet. The id lets the server ignore a run it already has. */
type PendingRun = ScoreEntry & { id: string; season?: number }; // Runs saved by season 2 carry no season

class RequestError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Leaderboard request failed: ${status}`);
    this.status = status;
  }
}

/** `crypto.randomUUID` is missing when the dev server is opened over plain HTTP from another device. */
export const createRunId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** The first entry of every key, so a list sorted by score keeps each key's best. */
const firstPer = (entries: ScoreEntry[], key: (entry: ScoreEntry) => string): ScoreEntry[] => {
  const seen = new Set<string>();
  return entries.filter((entry) => !seen.has(key(entry)) && seen.add(key(entry)));
};

/**
 * Every player's best run with each driver is kept on this device, which also gives the personal best.
 * When Supabase is configured in `.env`, a name belongs to whoever claimed it with a PIN and runs are shared.
 * The PIN is never stored here: signing in returns a random token that stands for this browser.
 */
export class LeaderboardService {
  readonly isShared = Boolean(SUPABASE_URL && SUPABASE_KEY);
  session: Session | null = this.loadSession();
  /** Used when the browser blocks storage or it is full, so scores still last for this visit. */
  sessionScores: ScoreEntry[] | null = null;
  sessionPending: PendingRun[] | null = null;
  sending: Promise<unknown> = Promise.resolve(); // Sends wait for each other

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

  /** This device's runs in the shape of the shared table: one row per player, their best. */
  getLocalTable({ limit, character }: TableQuery, playerName: string): RankedEntry[] {
    const runs = this.getScores().filter((entry) => !character || entry.character === character);
    return firstPer(runs, (entry) => entry.player)
      .slice(0, limit)
      .map((entry, index) => ({ ...entry, rank: index + 1, is_me: entry.player === playerName }));
  }

  saveLocal(entry: ScoreEntry): void {
    const sorted = [entry, ...this.getScores()].sort((a, b) => b.score - a.score);
    const scores = firstPer(sorted, (run) => `${run.player}\n${run.character}`).slice(0, 50);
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
  async getShared({ limit, character = null, week = false, today = false }: TableQuery): Promise<RankedEntry[]> {
    return this.call('get_leaderboard', {
      p_limit: limit, p_character: character, p_week: week, p_token: this.session?.token ?? null,
      p_today: today,
    });
  }

  /** Stores this browser's share of the player's progress and returns their other browsers' shares. */
  async syncProgress(device: string, data: unknown): Promise<unknown[] | null> {
    if (!this.session) return null;
    const { token } = this.session;
    const { status, others } = await this.call('sync_progress', { p_token: token, p_device: device, p_data: data });
    // Another player may have signed in while this was on its way
    return status === 'ok' && this.session?.token === token ? others : null;
  }

  /** Keeps the run until the server confirms it. Returns false when this browser is no longer signed in. */
  async submitShared(entry: ScoreEntry): Promise<boolean> {
    if (!this.session) return false;
    // Filed under the signed-in name, so another player on this browser never sends it as theirs
    this.setPending([...this.getPending(), { ...entry, player: this.session.name, id: createRunId(), season: SEASON }]);
    return this.sendPending();
  }

  /** Sends this player's waiting runs. Throws when the server cannot be reached; the runs then keep waiting. */
  sendPending(): Promise<boolean> {
    const send = this.sending.catch(() => { /* Reported to its own caller */ }).then(() => this.sendWaitingRuns());
    this.sending = send;
    return send;
  }

  async sendWaitingRuns(): Promise<boolean> {
    let run: PendingRun | undefined;
    while ((run = this.nextPending())) {
      const { id } = run;
      const token = this.session!.token;
      try {
        const { status } = await this.call('submit_run', {
          p_token: token,
          p_character: run.character,
          p_score: run.score,
          p_distance: run.distance,
          p_combo: run.combo,
          p_run_id: id,
          p_season: run.season ?? 2,
        });
        if (status !== 'ok') {
          // The run waits for its player to sign in again, unless they already did meanwhile
          if (status === 'signed_out' && this.session?.token === token) this.setSession(null);
          return false;
        }
      } catch (error) {
        // 400: the server refuses this run's values, so sending it again cannot help
        if (error instanceof RequestError && error.status === 400) this.removePending(id);
        throw error;
      }
      this.removePending(id);
    }
    return Boolean(this.session);
  }

  /** The signed-in player's oldest waiting run. */
  nextPending(): PendingRun | undefined {
    return this.getPending().find((run) => run.player === this.session?.name);
  }

  getPending(): PendingRun[] {
    if (this.sessionPending) return this.sessionPending;
    try {
      const value = JSON.parse(localStorage.getItem(PENDING_KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  setPending(runs: PendingRun[]): void {
    if (this.sessionPending) {
      this.sessionPending = runs;
      return;
    }
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(runs));
    } catch {
      this.sessionPending = runs;
    }
  }

  removePending(id: string): void {
    this.setPending(this.getPending().filter((run) => run.id !== id));
  }

  async call(name: string, body: Record<string, unknown>) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new RequestError(response.status);
    return response.json();
  }
}
