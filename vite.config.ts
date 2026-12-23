import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // Works both at a domain root and under /ArcDrivers/ on GitHub Pages
  server: { host: '0.0.0.0' },
  build: { target: 'es2022' },
});