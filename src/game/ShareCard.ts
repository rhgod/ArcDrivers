/** The finished run as a poster: a picture to send along with a link to the game. */
export type ShareRun = {
  face: HTMLCanvasElement; // The driver's eyes
  player: string;
  score: number;
  color: string;
  url: string;
  message?: string; // Replaces the usual line, for a mode with its own scores
};

const SIZE = 1080;
const INK = '#0a0a0c';
const PAPER = '#f6f4ee';

/** A slightly crooked strip of paper with centred lettering on it. */
function strip(ctx: CanvasRenderingContext2D, text: string, y: number, size: number, tilt: number, back: string, front: string): void {
  ctx.save();
  ctx.translate(SIZE / 2, y);
  ctx.rotate(tilt * Math.PI / 180);
  ctx.font = `900 ${size}px 'Barlow Condensed', sans-serif`;
  const width = Math.min(SIZE - 80, ctx.measureText(text).width + size * 0.7);
  ctx.fillStyle = back;
  ctx.fillRect(-width / 2, -size * 0.6, width, size * 1.2);
  ctx.fillStyle = front;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, size * 0.04, width - size * 0.4);
  ctx.restore();
}

async function drawCard({ face, player, score, color }: ShareRun): Promise<Blob> {
  await document.fonts.load("900 100px 'Barlow Condensed'");
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = 'rgba(10, 10, 12, .16)';
  for (let ray = 0; ray < 18; ray += 2) {
    ctx.beginPath();
    ctx.moveTo(SIZE / 2, SIZE / 2);
    ctx.arc(SIZE / 2, SIZE / 2, SIZE, ray * Math.PI / 9, (ray + 1) * Math.PI / 9);
    ctx.fill();
  }
  strip(ctx, 'ARC DRIVERS', 112, 110, -4, INK, PAPER);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 214, SIZE, 361);
  ctx.drawImage(face, 0, 221, SIZE, SIZE * face.height / face.width);
  strip(ctx, player.toLocaleUpperCase('tr-TR'), 586, 66, -3, PAPER, INK);
  strip(ctx, `${score.toLocaleString('tr-TR')} PUAN`, 730, 170, -3, INK, PAPER);
  strip(ctx, 'BENİ GEÇEBİLİR MİSİN?', 892, 76, 2, PAPER, INK);
  strip(ctx, 'SEN DE KENDİNİ DENE!', 996, 66, -2, INK, PAPER);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png'));
}

/** The dialog that shows the poster and offers the ways to send it. */
export class ShareCard {
  readonly dialog = document.querySelector<HTMLDialogElement>('#share-dialog')!;
  readonly imageEl = document.querySelector<HTMLImageElement>('#share-image')!;
  readonly downloadEl = document.querySelector<HTMLAnchorElement>('#share-download')!;
  readonly sendEl = document.querySelector<HTMLButtonElement>('#share-send-button')!;
  readonly copyImageEl = document.querySelector<HTMLButtonElement>('#share-copy-image')!;
  file: File | null = null;
  text = '';
  url = '';

  readonly copyLinkEl = document.querySelector<HTMLButtonElement>('#share-copy-link')!;

  constructor() {
    document.querySelector('#share-close')!.addEventListener('click', () => this.dialog.close());
    this.copyLinkEl.addEventListener('click', () => void this.copyLink());
    this.sendEl.addEventListener('click', () => void this.send());
    this.copyImageEl.addEventListener('click', () => void this.copyImage());
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  async open(run: ShareRun): Promise<void> {
    if (this.isOpen) return;
    const blob = await drawCard(run);
    this.file = new File([blob], 'arcdrivers-skor.png', { type: 'image/png' });
    this.url = run.url;
    this.text = run.message ?? `ArcDrivers'ta ${run.score.toLocaleString('tr-TR')} puan yaptım. Sen de kendini dene!`;
    URL.revokeObjectURL(this.downloadEl.href);
    this.imageEl.src = this.downloadEl.href = URL.createObjectURL(blob);
    this.sendEl.hidden = !navigator.canShare?.({ files: [this.file] });
    this.copyImageEl.hidden = typeof ClipboardItem === 'undefined';
    this.copyImageEl.textContent = 'GÖRSELİ KOPYALA';
    this.copyLinkEl.textContent = 'LİNKİ KOPYALA';
    this.dialog.showModal();
  }

  async send(): Promise<void> {
    if (!this.file) return;
    try {
      // Some apps drop `url` when a file is attached, so the link travels in the text
      await navigator.share({ files: [this.file], text: `${this.text} ${this.url}` });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) console.warn('Sharing failed:', error);
    }
  }

  /** Feedback goes on the button: a toast would sit behind the dialog. */
  async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${this.text} ${this.url}`);
      this.copyLinkEl.textContent = 'KOPYALANDI!';
    } catch {
      window.prompt('Linki buradan kopyala:', this.url);
    }
  }

  async copyImage(): Promise<void> {
    if (!this.file) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': this.file })]);
      this.copyImageEl.textContent = 'KOPYALANDI!';
    } catch {
      this.copyImageEl.textContent = 'KOPYALANAMADI, İNDİR';
    }
  }
}
