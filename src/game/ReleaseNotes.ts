import { branch, commit } from 'virtual:build';
import { RELEASES } from './Releases.ts';

const LIVE_HOST = 'rhgod.github.io';
/** Anything but the published page. */
export const TEST_BUILD = import.meta.env.DEV || location.hostname !== LIVE_HOST;

/** The version tag on the home screen and the dialog it opens. */
export class ReleaseNotes {
  readonly dialog = document.querySelector<HTMLDialogElement>('#release-dialog')!;

  constructor() {
    const tag = document.querySelector<HTMLButtonElement>('#version-tag')!;
    const { version } = RELEASES[0];
    // A test build says which code it runs
    const test = TEST_BUILD;
    tag.textContent = test ? `TEST ${version} • ${commit}\n${branch}` : `SÜRÜM ${version}`;
    tag.classList.toggle('test', test);
    tag.addEventListener('click', () => this.dialog.showModal());
    document.querySelector('#release-close')!.addEventListener('click', () => this.dialog.close());
    document.querySelector('#release-list')!.replaceChildren(...RELEASES.flatMap((release) => {
      const heading = document.createElement('h3');
      heading.textContent = `${release.version} • ${release.title}`;
      const list = document.createElement('ul');
      list.append(...release.notes.map((note) => Object.assign(document.createElement('li'), { textContent: note })));
      return [heading, list];
    }));
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }
}
