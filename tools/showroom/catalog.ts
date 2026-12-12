import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const format = /\.(glb|gltf|obj|fbx|ply|stl)$/i;
const manifest = 'showroom-models.json';

export function showroomCatalog(): Plugin {
  let base = '';
  function files() {
    return fs
      .readdirSync(base, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && format.test(entry.name))
      .map((entry) => {
        const file = path.join(entry.parentPath, entry.name);
        return {
          path: path.relative(base, file).split(path.sep).join('/'),
          version: fs.statSync(file).mtimeMs,
        };
      })
      .sort((a, b) => a.path.localeCompare(b.path));
  }
  return {
    name: 'coh-models',
    configResolved(config) {
      base = config.publicDir;
    },
    configureServer(server) {
      server.middlewares.use('/' + manifest, (_req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(files()));
      });
      // Vite's public file reloads don't always include removals.
      server.watcher.on('all', (event, file) => {
        if (
          ['add', 'unlink', 'change'].includes(event) &&
          file.startsWith(base + path.sep) &&
          format.test(file)
        )
          server.ws.send({ type: 'full-reload', path: '/model-showroom.html' });
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: manifest, source: JSON.stringify(files()) });
      // Catch entirely new production geometry modules that have no showroom provider.
      const modules = [...this.getModuleIds()];
      const reached = new Set<string>();
      const visit = (id: string) => {
        if (reached.has(id)) return;
        reached.add(id);
        const info = this.getModuleInfo(id);
        if (info) [...info.importedIds, ...info.dynamicallyImportedIds].forEach(visit);
      };
      modules.filter((id) => id.endsWith('.models.ts')).forEach(visit);
      for (const id of modules) {
        if (
          !id.includes('/src/') ||
          id.includes('/dev/') ||
          id.includes('/node_modules/') ||
          !id.endsWith('.ts') ||
          reached.has(id)
        )
          continue;
        const code = this.getModuleInfo(id)?.code || '';
        // These passes only draw screen-space quads, never model assets.
        if (
          /new (?:\w+\.)?(?:Mesh|InstancedMesh|SkinnedMesh)\(/.test(code) &&
          !/\/systems\/(?:crystal\/haze|haven\/optics|render\/pixel-film)\.ts$/.test(id)
        )
          this.error('模型陈列室未覆盖 ' + id + '，请在 *.models.ts 中接入生成器。');
      }
    },
  };
}
