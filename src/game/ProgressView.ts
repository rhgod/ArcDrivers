/** Draws the three missions wherever they are listed, and the picked driver's mastery. */
import type { CharacterId } from './Characters.ts';
import { missionText, RANKS } from './Progress.ts';
import type { Look, Mission, Progress } from './Progress.ts';

function item(mission: Mission, done: boolean): HTMLLIElement {
  const row = document.createElement('li');
  if (done) row.className = 'done';
  const text = document.createElement('span');
  text.textContent = missionText(mission);
  const count = document.createElement('strong');
  count.textContent = done ? '✓' : `${Math.floor(mission.progress)}/${mission.target}`;
  row.append(text, count);
  row.style.setProperty('--share', String(mission.progress / mission.target));
  return row;
}

export function drawMissions(progress: Progress): void {
  for (const list of document.querySelectorAll('.mission-list')) {
    // The result screen has little room: what this run finished, or else the mission closest to done
    if (list.closest('#game-over-screen')) {
      const [first, ...rest] = progress.finished;
      const closest = progress.data.missions.reduce((a, b) => (b.progress / b.target > a.progress / a.target ? b : a));
      const row = item(first ?? closest, Boolean(first));
      if (rest.length) row.querySelector('strong')!.textContent = `✓ +${rest.length} GÖREV DAHA`;
      list.replaceChildren(row);
    } else {
      list.replaceChildren(...progress.data.missions.map((mission) => item(mission, false)));
    }
  }
  for (const days of document.querySelectorAll('.mission-days')) {
    days.textContent = progress.data.days ? `OYNADIĞIN GÜN: ${progress.data.days}` : '';
  }
}

export function drawMastery(progress: Progress, driver: CharacterId, toggle: (part: keyof Look) => void): void {
  const element = document.querySelector('#mastery');
  if (!element) return;
  const stars = progress.stars(driver);
  const rank = progress.rank(driver);
  const next = RANKS[rank + 1];
  const title = document.createElement('p');
  title.textContent = next
    ? `★ ${stars} • ${RANKS[rank].title} • ${next.stars - stars} yıldız sonra ${next.unlocks}`
    : `★ ${stars} • ${RANKS[rank].title}`;
  element.replaceChildren(title);
  const look = progress.look(driver);
  for (const [part, label, needed] of [['trail', 'İZ', 1], ['paint', 'USTA RENGİ', 2]] as const) {
    if (rank < needed) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${label}: ${look[part] ? 'AÇIK' : 'KAPALI'}`;
    button.setAttribute('aria-pressed', String(look[part]));
    button.addEventListener('click', () => toggle(part));
    element.append(button);
  }
}
