/** "ÖZELLEŞTİR": a driver's missions and the looks on sale for them. */
import { amount, CURRENCY, ITEMS, REWARD_MISSIONS } from './Catalog.ts';
import type { Item } from './Catalog.ts';
import { CHARACTERS } from './Characters.ts';
import type { CharacterId } from './Characters.ts';
import type { Progress } from './Progress.ts';

const query = <T extends HTMLElement = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export class GarageScreen {
  progress: Progress;
  driver: CharacterId = 'alper';
  selected: Item | null = null; // Tried on, not necessarily owned
  /** A driver was picked, or an item tried on, bought or put on. */
  onChange: () => void;
  onDriver: (driver: CharacterId) => void;

  constructor(progress: Progress, { onDriver, onChange }: { onDriver: (driver: CharacterId) => void; onChange: () => void }) {
    this.progress = progress;
    this.onDriver = onDriver;
    this.onChange = onChange;
    for (const char of CHARACTERS) {
      const button = node('button', '', char.name);
      button.type = 'button';
      button.dataset.char = char.id;
      button.style.setProperty('--chip', char.stageColor);
      button.addEventListener('click', () => this.onDriver(char.id));
      query('#garage-drivers').append(button);
    }
  }

  draw(driver: CharacterId): void {
    if (driver !== this.driver) this.selected = null;
    this.driver = driver;
    const { progress } = this;
    for (const button of document.querySelectorAll<HTMLElement>('#garage-drivers button')) {
      button.setAttribute('aria-pressed', String(button.dataset.char === driver));
    }
    query('#garage-coins').textContent = `${amount(progress.data.coins)} ${CURRENCY}`;
    query('#garage-days').textContent = progress.data.days ? `OYNADIĞIN GÜN: ${progress.data.days}` : '';
    query('#garage-missions').replaceChildren(...progress.missions(driver).map((mission) => {
      const row = node('li', '');
      row.style.setProperty('--share', String(mission.progress / mission.target));
      row.append(node('span', '', mission.text), node('small', '', mission.paid ? 'BUGÜN ✓' : `${mission.progress}/${mission.target}`), node('strong', '', `+${mission.reward} ${CURRENCY}`));
      return row;
    }));
    query('#garage-items').replaceChildren(...ITEMS[driver].map((item) => this.card(item)));
  }

  card(item: Item): HTMLElement {
    const { progress, driver } = this;
    const owned = progress.owns(driver, item);
    const worn = progress.equipped(driver, item.kind)?.id === item.id;
    const card = node('div', `item-card${this.selected?.id === item.id ? ' tried' : ''}${worn ? ' worn' : ''}`);
    const look = node('button', 'item-look');
    look.type = 'button';
    const swatch = node('i', `swatch ${item.kind}`);
    swatch.style.setProperty('--body', css(item.body));
    swatch.style.setProperty('--trim', css(item.trim ?? item.body));
    look.append(swatch, node('span', '', item.name), node('small', '', item.kind === 'skin' ? 'KAPLAMA' : 'İZ'));
    look.addEventListener('click', () => {
      this.selected = item;
      this.onChange();
    });

    const action = node('button', 'item-action');
    action.type = 'button';
    if (owned) {
      action.textContent = worn ? 'ÇIKAR' : 'KULLAN';
      action.addEventListener('click', () => {
        progress.toggle(driver, item);
        this.selected = null;
        this.onChange();
      });
    } else if (item.price === null) {
      action.textContent = `GÖREV ÖDÜLÜ ${Math.min(progress.finishedCount(driver), REWARD_MISSIONS)}/${REWARD_MISSIONS}`;
      action.disabled = true;
    } else {
      const short = item.price - progress.data.coins;
      action.textContent = short > 0 ? (short < item.price ? `${amount(item.price)} • ${amount(short)} EKSİK` : `${amount(item.price)} ALTIN`) : `AL • ${amount(item.price)}`;
      action.disabled = short > 0;
      action.addEventListener('click', () => {
        if (!progress.buy(item)) return;
        progress.toggle(driver, item); // A new purchase goes straight on
        this.selected = null;
        this.onChange();
      });
    }
    card.append(look, action);
    return card;
  }
}
