import './style.css';
import { Game } from './game/Game.js';

try {
  new Game();
} catch (error) {
  console.error('ArcDrivers could not initialize:', error);
  const loading = document.querySelector('#loading-screen');
  loading.innerHTML = '<span class="loading-mark">!</span><span>3D GRAFİKLER BAŞLATILAMADI</span>';
}