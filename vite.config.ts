import { execFileSync } from 'node:child_process';
import { watchFile } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** `virtual:build`: the branch and commit, read again when a commit or checkout happens under the dev server. */
function buildInfo(): Plugin {
  const id = '\0virtual:build';
  const git = (...args: string[]): string => {
    try { return execFileSync('git', args, { encoding: 'utf8' }).trim(); } catch { return '?'; }
  };
  return {
    name: 'build-info',
    resolveId: (source) => (source === 'virtual:build' ? id : undefined),
    load: (loaded) => (loaded === id
      ? `export const branch = ${JSON.stringify(git('rev-parse', '--abbrev-ref', 'HEAD'))};\nexport const commit = ${JSON.stringify(git('rev-parse', '--short', 'HEAD'))};`
      : undefined),
    configureServer(server) {
      watchFile(git('rev-parse', '--git-path', 'logs/HEAD'), { interval: 1000 }, () => {
        const module = server.moduleGraph.getModuleById(id);
        if (module) server.moduleGraph.invalidateModule(module);
        server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

export default defineConfig({
  base: './', // Works both at a domain root and under /ArcDrivers/ on GitHub Pages
  plugins: [buildInfo()],
  server: { host: '0.0.0.0' },
  build: { target: 'es2022' },
});
