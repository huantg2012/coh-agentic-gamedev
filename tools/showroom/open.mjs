import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
const page = '/model-showroom.html';
let url;
for (const port of [3177, 3000, 3188]) {
  try {
    const candidate = 'http://127.0.0.1:' + port + page;
    const res = await fetch(candidate, { signal: AbortSignal.timeout(1200) });
    if (res.ok && (await res.text()).includes('coh-model-showroom')) {
      url = candidate;
      break;
    }
  } catch {
    /* Try the next project server. */
  }
}
if (!url) {
  const server = await createServer({ server: { port: 3188, host: '127.0.0.1', open: false } });
  await server.listen();
  url = server.resolvedUrls.local[0] + page.slice(1);
}
if (process.argv[2]) url += '?model=' + encodeURIComponent(process.argv.slice(2).join(' '));
console.log('模型陈列室  ' + url);
const windows = process.platform === 'win32';
const child = spawn(windows ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open', [url], {
  stdio: 'ignore',
  detached: true,
});
child.on('error', () => console.warn('浏览器无法自动打开，请访问上方地址。'));
child.unref();
