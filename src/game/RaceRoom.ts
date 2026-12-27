import { CHARACTERS } from './Characters.ts';
import type { CharacterId } from './Characters.ts';
import type { MapId } from './World.ts';
import { METERS_PER_UNIT, travelAt } from './Speed.ts';
import { SCORING } from './Scoring.ts';

// The same project as the leaderboard; without it the game offers no rooms
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
export const MAX_RACERS = 4;
const HEARTBEAT_MS = 15000;
// Cars are predicted from the shared speed curve, so a message is only needed when something changes, plus a slow pulse
const PULSE_MS = 2000;
const MIN_GAP_MS = 120;
const SCORE_JUMP = 50; // A banked combo or a pickup, which others cannot work out
/** Without a pulse for this long a racer is paused or gone. */
export const STALE_MS = 7000;
const RETRY_MS = [500, 1000, 2000, 4000];
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No look-alikes such as O and 0
const CODE_LENGTH = 8;

export type RacerState = {
  race: number; // Seed of the race it belongs to
  elapsed: number; // Driving time, which gives the place on the road
  lane: number;
  score: number;
  held: boolean; // Not moving: paused, or in a power-up cinematic
  over: boolean;
};
export type Racer = {
  id: string;
  name: string;
  character: CharacterId;
  creator: boolean;
  state: RacerState | null;
  stateAt: number; // When the state arrived, on this device's clock
  left: boolean; // Gone, but still listed in the race they drove
};
export type RoomStatus = 'connecting' | 'open' | 'lost' | 'full' | 'closed';
type RoomEvents = {
  onChange: () => void;
  onStart: (seed: number, map: MapId) => void;
};
type Message = { topic: string; event: string; payload: Record<string, unknown>; ref: string | null };
type Presences = Record<string, { metas?: Record<string, unknown>[] }>;

/** Points earned just by driving between two moments of a run. */
const driven = (from: number, to: number): number => (travelAt(to) - travelAt(from)) * METERS_PER_UNIT * SCORING.perMeter;

const randomBytes = (count: number): number[] => Array.from(crypto.getRandomValues(new Uint8Array(count)));

export const createRoomCode = (): string =>
  randomBytes(CODE_LENGTH).map((byte) => CODE_LETTERS[byte % CODE_LETTERS.length]).join('');

/** The room code in an invitation link, or null. */
export function readRoomCode(search: string): string | null {
  const code = (new URLSearchParams(search).get('room') ?? '').trim().toUpperCase();
  return code.length === CODE_LENGTH && Array.from(code).every((letter) => CODE_LETTERS.includes(letter)) ? code : null;
}

/** Anyone with the code can send anything, so nothing from the room is used unchecked. */
function readState(value: unknown): RacerState | null {
  if (typeof value !== 'object' || value === null) return null;
  const { race, elapsed, lane, score, held, over } = value as Record<string, unknown>;
  const inRange = (number: unknown, max: number): number is number => typeof number === 'number' && number >= 0 && number <= max;
  if (!inRange(race, 0xffffffff) || !inRange(elapsed, 86400) || !inRange(lane, 2) || !Number.isInteger(lane) || !inRange(score, 1e9)) return null;
  return { race, elapsed, lane, score: Math.floor(score), held: held === true, over: over === true };
}

const readCharacter = (value: unknown): CharacterId => CHARACTERS.find((char) => char.id === value)?.id ?? 'alper';

/**
 * A room on Supabase Realtime: who is in it, where they drive, and when a race starts. It speaks the Realtime
 * socket protocol directly, since the game needs only a sliver of the client library. Nothing is stored.
 */
export class RaceRoom {
  readonly code: string;
  readonly me: Racer;
  readonly racers = new Map<string, Racer>(); // Everyone else
  readonly presences = new Map<string, Set<string>>(); // Open connections per racer; reconnecting briefly has two
  readonly events: RoomEvents;
  readonly topic: string;
  status: RoomStatus = 'connecting';
  latency = 0.08; // Seconds a message takes to arrive, estimated from the heartbeat
  socket: WebSocket | null = null;
  joined = false;
  retries = 0;
  ref = 0;
  joinRef = '';
  heartbeatRef = '';
  heartbeatAt = 0;
  heartbeatTimer = 0;
  retryTimer = 0;
  sentAt = -Infinity;
  sent: RacerState | null = null;

  constructor(code: string, name: string, character: CharacterId, creator: boolean, events: RoomEvents) {
    this.code = code;
    this.topic = `realtime:race:${code}`;
    this.events = events;
    const id = randomBytes(8).map((byte) => byte.toString(16).padStart(2, '0')).join('');
    this.me = { id, name, character, creator, state: null, stateAt: 0, left: false };
    this.connect();
  }

  /** Everyone still in the room, in an order all of them agree on. The first one starts the races. */
  get members(): Racer[] {
    return [this.me, ...this.racers.values()]
      .filter((racer) => !racer.left)
      .sort((a, b) => Number(b.creator) - Number(a.creator) || (a.id < b.id ? -1 : 1));
  }

  get isHost(): boolean {
    return this.status === 'open' && this.members[0] === this.me;
  }

  /** Is someone else still on the road? */
  get isBusy(): boolean {
    return this.members.some((racer) => racer !== this.me && racer.state && !racer.state.over && !this.isStale(racer));
  }

  isStale(racer: Racer): boolean {
    return performance.now() - racer.stateAt > STALE_MS;
  }

  /** A racer's score right now: the last one they sent, plus what they have driven since. */
  liveScore(racer: Racer): number {
    const { state } = racer;
    if (!state) return 0;
    if (racer === this.me || racer.left || state.held || state.over) return state.score;
    const since = Math.min(STALE_MS, performance.now() - racer.stateAt) / 1000 + this.latency;
    return state.score + Math.floor(driven(state.elapsed, state.elapsed + since));
  }

  /** Everyone who took part in this race, best score first. */
  getStandings(race: number): Racer[] {
    return [this.me, ...this.racers.values()]
      .filter((racer) => racer.state?.race === race)
      .sort((a, b) => this.liveScore(b) - this.liveScore(a) || (a.id < b.id ? -1 : 1));
  }

  connect(): void {
    const socket = new WebSocket(`${SUPABASE_URL.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_KEY)}&vsn=1.0.0`);
    this.socket = socket;
    this.joined = false;
    socket.onopen = () => {
      this.joinRef = this.send('phx_join', {
        config: { broadcast: { ack: false, self: false }, presence: { enabled: true, key: this.me.id }, private: false },
      });
      this.beat();
    };
    socket.onmessage = ({ data }) => {
      if (socket !== this.socket) return;
      try {
        this.receive(JSON.parse(data) as Message);
      } catch (error) {
        console.warn('Unreadable room message:', error);
      }
    };
    socket.onclose = () => {
      if (socket === this.socket) this.retry();
    };
  }

  retry(): void {
    this.disconnect();
    this.setStatus('lost');
    this.retryTimer = window.setTimeout(() => this.connect(), RETRY_MS[Math.min(this.retries++, RETRY_MS.length - 1)]);
  }

  disconnect(): void {
    clearTimeout(this.heartbeatTimer);
    clearTimeout(this.retryTimer);
    const { socket } = this;
    this.socket = null;
    this.joined = false;
    this.heartbeatRef = '';
    socket?.close();
  }

  leave(status: 'closed' | 'full' = 'closed'): void {
    if (this.joined) this.send('phx_leave', {});
    this.disconnect();
    this.setStatus(status);
  }

  setStatus(status: RoomStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.events.onChange();
  }

  send(event: string, payload: Record<string, unknown>, topic = this.topic): string {
    const ref = String(++this.ref);
    if (this.socket?.readyState === WebSocket.OPEN) {
      const joinRef = event === 'phx_join' ? ref : this.joinRef;
      this.socket.send(JSON.stringify({ topic, event, payload, ref, join_ref: topic === this.topic ? joinRef : null }));
    }
    return ref;
  }

  broadcast(event: string, payload: Record<string, unknown>): void {
    if (this.joined) this.send('broadcast', { type: 'broadcast', event, payload: { ...payload, from: this.me.id } });
  }

  /** Keeps the socket open, notices a dead one and measures the delay. */
  beat(): void {
    if (this.heartbeatRef) { // The last one was never answered
      this.heartbeatRef = '';
      this.retry();
      return;
    }
    this.heartbeatAt = performance.now();
    this.heartbeatRef = this.send('heartbeat', {}, 'phoenix');
    this.heartbeatTimer = window.setTimeout(() => this.beat(), HEARTBEAT_MS);
  }

  receive({ topic, event, payload, ref }: Message): void {
    if (topic === 'phoenix') {
      if (ref !== this.heartbeatRef) return;
      this.heartbeatRef = '';
      // There and back once is about the way from one player to the server and on to another
      this.latency = Math.min(0.5, (performance.now() - this.heartbeatAt) / 1000);
      return;
    }
    if (topic !== this.topic) return;
    if (event === 'phx_reply' && ref === this.joinRef) {
      if (payload.status !== 'ok') return this.retry();
      this.joined = true;
      this.presences.clear();
      const { name, character, creator } = this.me;
      this.send('presence', { type: 'presence', event: 'track', payload: { name, character, creator } });
    } else if (event === 'phx_error' || event === 'phx_close') {
      this.retry();
    } else if (event === 'presence_state') {
      this.syncPresence(payload as Presences);
    } else if (event === 'presence_diff') {
      const { joins = {}, leaves = {} } = payload as { joins?: Presences; leaves?: Presences };
      if (this.addPresences(joins)) this.announce(); // A newcomer has not heard anything yet
      this.removePresences(leaves);
      this.events.onChange();
    } else if (event === 'broadcast') {
      this.receiveBroadcast(payload.event, (payload.payload ?? {}) as Record<string, unknown>);
    }
  }

  /** The full list, sent once after joining. */
  syncPresence(presences: Presences): void {
    const others = Object.keys(presences).filter((id) => id !== this.me.id);
    if (this.status === 'connecting' && others.length >= MAX_RACERS) return this.leave('full');
    this.addPresences(presences);
    for (const id of this.racers.keys()) if (!this.presences.has(id)) this.removeRacer(id);
    this.retries = 0;
    this.status = 'open';
    this.announce();
    this.events.onChange();
  }

  /** Returns true when somebody else has a new connection. */
  addPresences(presences: Presences): boolean {
    let added = false;
    for (const [id, { metas = [] }] of Object.entries(presences)) {
      if (id === this.me.id || !metas.length) continue;
      const refs = this.presences.get(id) ?? new Set<string>();
      for (const meta of metas) refs.add(String(meta.phx_ref));
      this.presences.set(id, refs);
      added = true;
      const { name, character, creator } = metas[metas.length - 1];
      const known = this.racers.get(id);
      if (known) known.left = false;
      else this.racers.set(id, {
        id,
        name: (typeof name === 'string' && name.trim().slice(0, 18)) || 'Sürücü',
        character: readCharacter(character),
        creator: creator === true,
        state: null,
        stateAt: 0,
        left: false,
      });
    }
    return added;
  }

  removePresences(presences: Presences): void {
    for (const [id, { metas = [] }] of Object.entries(presences)) {
      const refs = this.presences.get(id);
      if (!refs) continue;
      for (const meta of metas) refs.delete(String(meta.phx_ref));
      if (refs.size) continue;
      this.presences.delete(id);
      this.removeRacer(id);
    }
  }

  removeRacer(id: string): void {
    const racer = this.racers.get(id);
    if (!racer) return;
    if (racer.state && racer.state.race === this.me.state?.race) racer.left = true;
    else this.racers.delete(id);
  }

  receiveBroadcast(event: unknown, payload: Record<string, unknown>): void {
    const racer = this.racers.get(String(payload.from));
    if (!racer) return;
    if (event === 'state') {
      const state = readState(payload);
      if (!state) return;
      racer.state = state;
      racer.stateAt = performance.now();
      this.events.onChange();
    } else if (event === 'driver') {
      racer.character = readCharacter(payload.character);
      this.events.onChange();
    } else if (event === 'start' && racer === this.members[0]) {
      const { seed, map } = payload;
      if (Number.isInteger(seed)) this.events.onStart((seed as number) >>> 0, map === 'day' ? 'day' : 'night');
    }
  }

  /** Tells the room which driver this is and, after or during a race, how it stands. */
  announce(): void {
    this.broadcast('driver', { character: this.me.character });
    if (this.me.state) this.broadcast('state', this.me.state);
  }

  setCharacter(character: CharacterId): void {
    if (this.me.character === character) return;
    this.me.character = character;
    this.broadcast('driver', { character });
  }

  /** Starts a race for everyone. The host waits as long as the message travels, so all countdowns match. */
  start(map: MapId): void {
    const seed = new DataView(crypto.getRandomValues(new Uint8Array(4)).buffer).getUint32(0);
    this.broadcast('start', { seed, map });
    window.setTimeout(() => this.events.onStart(seed, map), this.latency * 1000);
  }

  /** Forgets the last race before the next one. */
  beginRace(state: RacerState): void {
    for (const [id, racer] of this.racers) {
      if (racer.left) this.racers.delete(id);
      else if (racer.state?.race !== state.race) racer.state = null;
    }
    this.sent = null;
    this.update(state);
  }

  /** Called every frame; sends only what the others cannot work out themselves. */
  update(state: RacerState): void {
    const now = performance.now();
    this.me.state = state;
    this.me.stateAt = now;
    const last = this.sent;
    const changed = !last || last.lane !== state.lane || last.held !== state.held || last.over !== state.over
      || state.score - last.score - driven(last.elapsed, state.elapsed) > SCORE_JUMP;
    // Stopping goes out at once: the page may be about to sleep
    const urgent = !last || (state.held && !last.held) || (state.over && !last.over);
    if (!urgent && now - this.sentAt < (changed ? MIN_GAP_MS : PULSE_MS)) return;
    this.sentAt = now;
    this.sent = state;
    this.broadcast('state', state);
  }
}
