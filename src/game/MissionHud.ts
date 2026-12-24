/** The wallet and the driver's missions at the edge of the screen while driving. */
import { amount } from './Catalog.ts';
import type { Mission } from './Progress.ts';

export class MissionHud {
  element = document.querySelector<HTMLElement>('#mission-hud')!;
  coins = document.querySelector<HTMLElement>('#coin-count')!;
  list = document.querySelector<HTMLUListElement>('#mission-hud ul')!;
  shown: string[] = []; // What each row reads, so only a row that moved pops

  draw(coins: number, missions: Mission[]): void {
    const text = amount(coins);
    if (this.coins.textContent !== text) this.coins.textContent = text;
    const rows = missions.map((mission) => (mission.paid ? `${mission.short} ✓` : `${mission.short} ${mission.progress}/${mission.target}`));
    if (rows.length === this.shown.length && rows.every((row, i) => row === this.shown[i])) return;
    while (this.list.children.length < rows.length) this.list.append(document.createElement('li'));
    while (this.list.children.length > rows.length) this.list.lastElementChild!.remove();
    rows.forEach((row, i) => {
      const item = this.list.children[i] as HTMLLIElement;
      if (row === this.shown[i]) return;
      item.textContent = row;
      item.style.setProperty('--share', String(missions[i].paid ? 1 : missions[i].progress / missions[i].target));
      // Distance ticks every frame, so it fills quietly
      if (this.shown[i] && missions[i].short !== 'METRE') item.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    });
    this.shown = rows;
  }
}
