import type { Plugin } from 'vite';
import { join } from 'node:path';
import { ChangedClimate, replaceClimate, sourcePath } from '../field-pressure/climate-table';

/** Only a same-origin loopback dev workshop can update one validated table
 * row. No request carries paths, code, a target directory or a whole file. */
export function weatherPublish(): Plugin {
  return {
    name: 'coh-weather-table',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__map-workshop/weather', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        const host = req.headers.host ?? '';
        const fail = (status: number, error: string, current?: unknown) => {
          res.statusCode = status;
          res.end(JSON.stringify({ error, current }));
        };
        if (
          req.method !== 'POST' ||
          !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
          !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host) ||
          req.headers.origin !== 'http://' + host ||
          req.headers['x-coh-workshop'] !== 'weather' ||
          req.headers['content-type'] !== 'application/json'
        )
          return fail(403, '请在本机开发服务打开地图工坊。');
        try {
          let size = 0;
          const chunks: Buffer[] = [];
          for await (const data of req) {
            size += data.length;
            if (size > 2048) return fail(413, '天气变更一次只能写一档。');
            chunks.push(data);
          }
          const { before, after } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          replaceClimate(server.config.root, before, after);
          // The file watcher's change notification can arrive after an
          // immediate reload. Invalidate the cached module before responding.
          server.moduleGraph.onFileChange(join(server.config.root, sourcePath));
          res.end(JSON.stringify({ saved: true }));
        } catch (error) {
          if (error instanceof ChangedClimate) return fail(409, error.message, error.current);
          fail(400, '写入失败。请检查这档参数与本地天气表。');
        }
      });
    },
  };
}
