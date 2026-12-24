import { CHARACTERS } from './Characters.ts';
import type { LeaderboardService, RankedEntry } from './LeaderboardService.ts';

const BOARD_ROWS = 50;
const number = (value: number): string => Number(value).toLocaleString('tr-TR');

function cell(tag: 'td' | 'th', text: string, className = ''): HTMLTableCellElement {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

/** The full table: everyone's best run, by period and by driver. */
export class LeaderboardScreen {
  service: LeaderboardService;
  body = document.querySelector<HTMLElement>('#board-rows')!;
  note = document.querySelector<HTMLElement>('#board-note')!;
  scroller = document.querySelector<HTMLElement>('#board-scroll')!;
  period = 'all'; // 'all', 'week' or 'today'
  character: string | null = null;
  playerName = '';
  request = 0; // Only the latest request may draw

  constructor(service: LeaderboardService) {
    this.service = service;
    const drivers = document.querySelector<HTMLElement>('#board-drivers')!;
    for (const char of [null, ...CHARACTERS]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = char?.name ?? 'TÜM SÜRÜCÜLER';
      button.setAttribute('aria-pressed', String(char === null));
      if (char) button.style.setProperty('--chip', char.stageColor);
      button.addEventListener('click', () => {
        this.character = char?.name ?? null;
        this.press(drivers, button);
      });
      drivers.append(button);
    }
    const periods = document.querySelector<HTMLElement>('#board-periods')!;
    periods.hidden = !service.isShared; // Runs on this device carry no date
    periods.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
      button.addEventListener('click', () => {
        this.period = button.dataset.period ?? 'all';
        this.press(periods, button);
      });
    });
  }

  press(group: HTMLElement, pressed: HTMLButtonElement): void {
    group.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button === pressed)));
    void this.load();
  }

  open(playerName: string): void {
    this.playerName = playerName;
    void this.load();
  }

  async load(): Promise<void> {
    const query = { limit: BOARD_ROWS, character: this.character, week: this.period === 'week', today: this.period === 'today' };
    const request = ++this.request;
    if (!this.service.isShared) {
      this.draw(this.service.getLocalTable(query, this.playerName), 'BU CİHAZIN SKORLARI');
      return;
    }
    this.note.textContent = 'YÜKLENİYOR…';
    try {
      const rows = await this.service.getShared(query);
      if (request === this.request) this.draw(rows, 'HER OYUNCUNUN EN İYİ KOŞUSU');
    } catch (error) {
      console.warn('Shared leaderboard unavailable, showing this device:', error);
      if (request === this.request) this.draw(this.service.getLocalTable(query, this.playerName), 'BAĞLANTI YOK • BU CİHAZIN SKORLARI');
    }
  }

  draw(rows: RankedEntry[], note: string): void {
    const mine = rows.find((entry) => entry.is_me);
    this.note.textContent = mine ? `SENİN SIRAN: ${mine.rank} • ${note}` : note;
    this.scroller.scrollTop = 0;
    this.body.replaceChildren(...rows.map((entry) => {
      const row = document.createElement('tr');
      if (entry.is_me) row.className = 'lb-me';
      const driver = cell('td', entry.character, 'board-driver');
      const color = CHARACTERS.find((char) => char.name === entry.character)?.stageColor;
      if (color) driver.style.setProperty('--chip', color);
      row.append(
        cell('td', String(entry.rank), 'lb-rank'),
        cell('th', entry.player, 'board-name'),
        driver,
        cell('td', number(entry.score), 'board-score'),
        cell('td', `${number(entry.distance)} M`, 'board-extra'),
        cell('td', entry.combo ? `x${entry.combo}` : '—', 'board-extra'),
      );
      return row;
    }));
    if (rows.length) return;
    const row = document.createElement('tr');
    const empty = cell('td', 'Burada henüz kayıt yok. İlk rekoru sen kır!', 'board-empty');
    empty.colSpan = 6;
    row.append(empty);
    this.body.append(row);
  }
}
