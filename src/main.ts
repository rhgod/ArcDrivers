import './style.css';
import { Game } from './game/Game.ts';

try {
  new Game();
} catch (error) {
  console.error('ArcDrivers could not initialize:', error);
  const loading = document.querySelector<HTMLElement>('#loading-screen');
  if (loading) loading.innerHTML = '<span class="loading-mark">!</span><span>3D GRAFİKLER BAŞLATILAMADI</span>';
}