import { CHARACTERS, getCharacter } from './Characters.ts';
import type { CharacterId } from './Characters.ts';
import { MAX_RACERS } from './RaceRoom.ts';
import type { Racer, RaceRoom } from './RaceRoom.ts';

const STATUS_NOTES = {
  connecting: 'ODAYA BAĞLANILIYOR…',
  lost: 'BAĞLANTI KOPTU • YENİDEN DENENİYOR…',
  full: `ODA DOLU • EN FAZLA ${MAX_RACERS} KİŞİ`,
  closed: 'ODADAN ÇIKTIN',
};

function createCell(className: string, text: string): HTMLSpanElement {
  const cell = document.createElement('span');
  cell.className = className;
  cell.textContent = text;
  return cell;
}

/** What a racer is doing, shown beside their name. */
function describe(racer: Racer, room: RaceRoom): string {
  if (racer.left) return 'AYRILDI';
  if (racer.state?.over) return 'YAKALANDI';
  return racer !== room.me && room.isStale(racer) ? 'MOLADA' : 'YOLDA';
}

/** Draws the waiting room, the standings beside the road and the countdown. */
export class RaceScreen {
  readonly codeEl = document.querySelector<HTMLElement>('#room-code')!;
  readonly listEl = document.querySelector<HTMLElement>('#room-list')!;
  readonly driversEl = document.querySelector<HTMLElement>('#room-drivers')!;
  readonly noteEl = document.querySelector<HTMLElement>('#room-note')!;
  readonly startEl = document.querySelector<HTMLButtonElement>('#room-start-button')!;
  readonly hudEl = document.querySelector<HTMLElement>('#race-hud')!;
  readonly countdownEl = document.querySelector<HTMLElement>('#race-countdown')!;
  hudKey = '';

  constructor(onDriver: (id: CharacterId) => void) {
    for (const char of CHARACTERS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.driver = char.id;
      button.textContent = char.name;
      button.style.setProperty('--chip', char.stageColor);
      button.addEventListener('click', () => onDriver(char.id));
      this.driversEl.append(button);
    }
  }

  drawRoom(room: RaceRoom, starting: boolean): void {
    const { members, status } = room;
    this.codeEl.textContent = room.code;
    this.listEl.replaceChildren(...members.map((racer, index) => {
      const row = document.createElement('li');
      if (racer === room.me) row.className = 'lb-me';
      const char = getCharacter(racer.character);
      row.style.setProperty('--chip', char.stageColor);
      const driving = racer !== room.me && racer.state && !racer.state.over && !room.isStale(racer);
      row.append(
        createCell('room-chip', ''),
        createCell('lb-name', racer.name),
        createCell('room-role', driving ? 'YARIŞTA' : index === 0 && status === 'open' ? `${char.name} • ODA SAHİBİ` : char.name),
      );
      return row;
    }));
    for (const button of this.driversEl.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.driver === room.me.character));
      button.disabled = starting;
    }
    this.startEl.hidden = !room.isHost;
    this.startEl.disabled = starting || room.isBusy || members.length < 2;
    if (status !== 'open') this.noteEl.textContent = STATUS_NOTES[status];
    else if (starting) this.noteEl.textContent = 'HAZIR OL!';
    else if (room.isBusy) this.noteEl.textContent = 'YARIŞ SÜRÜYOR • BİTİNCE YENİSİ BAŞLAR';
    else if (members.length < 2) this.noteEl.textContent = 'LİNKİ GÖNDER, ARKADAŞIN GELİNCE BAŞLAT';
    else this.noteEl.textContent = room.isHost ? 'HERKES HAZIRSA BAŞLAT' : `${members[0].name} BAŞLATINCA YARIŞ BAŞLAR`;
  }

  /** Who is where, and how many points each racer is ahead of (+) or behind (−) this player. */
  drawHud(room: RaceRoom, race: number): void {
    const standings = room.getStandings(race);
    const mine = room.liveScore(room.me);
    const place = `SIRAN ${standings.indexOf(room.me) + 1}/${standings.length}`;
    const rows = standings.map((racer) => {
      const gap = room.liveScore(racer) - mine;
      const points = racer === room.me ? mine.toLocaleString('tr-TR') : `${gap < 0 ? '−' : '+'}${Math.abs(gap).toLocaleString('tr-TR')}`;
      return { racer, points, status: describe(racer, room) };
    });
    // Checked every frame, drawn only when a line changed
    const key = place + rows.map(({ racer, points, status }) => `${racer.id}:${points}:${status}`).join('|');
    if (key === this.hudKey) return;
    this.hudKey = key;
    const title = document.createElement('li');
    title.className = 'race-place';
    title.textContent = place;
    this.hudEl.replaceChildren(title, ...rows.map(({ racer, points, status }, index) => {
      const row = document.createElement('li');
      row.classList.toggle('lb-me', racer === room.me);
      row.classList.toggle('race-out', status !== 'YOLDA');
      row.style.setProperty('--chip', getCharacter(racer.character).stageColor);
      row.append(
        createCell('race-rank', String(index + 1)),
        createCell('room-chip', ''),
        createCell('lb-name', racer.name),
        createCell('race-score', status === 'YOLDA' ? points : `${status} ${points}`),
      );
      return row;
    }));
  }

  showCountdown(text: string | null): void {
    this.countdownEl.hidden = text === null;
    if (text === null) return;
    this.countdownEl.textContent = text;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.countdownEl.animate(
      [{ opacity: 0, transform: 'rotate(-14deg) scale(2)' }, { opacity: 1, transform: 'rotate(-5deg)' }],
      { duration: 260, easing: 'cubic-bezier(.2, 1.6, .4, 1)' },
    );
  }

  /** The result table in the shape the leaderboard list draws. */
  getResults(room: RaceRoom, race: number) {
    return room.getStandings(race).map((racer, index) => {
      const status = describe(racer, room);
      return {
        rank: index + 1,
        player: status === 'YAKALANDI' ? racer.name : `${racer.name} • ${status}`,
        character: getCharacter(racer.character).name,
        score: room.liveScore(racer),
        distance: 0,
        combo: 0,
        is_me: racer === room.me,
      };
    });
  }
}
