import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
const [option] = process.argv.slice(2);
const game = option === '--game';
const launcher = option === '--launcher';
const [label, page, marker] = launcher
  ? ['那天之后 · 启动页', '/launcher.html', 'coh-launcher']
  : game
    ? ['正式游戏', '/', '<title>那天之后 · After That Day</title>']
    : ['模型陈列室', '/model-showroom.html', 'coh-model-showroom'];
const ports = [3177, 3000, 3188];
let url;
let availablePort;
for (const port of ports) {
  try {
    const candidate = 'http://127.0.0.1:' + port + page;
    const res = await fetch(candidate, { signal: AbortSignal.timeout(1200), redirect: 'error' });
    if (res.ok && (await res.text()).includes(marker)) {
      url = candidate;
      break;
    }
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') availablePort ??= port;
  }
}
if (!url) {
  const server = await createServer({
    server: { port: availablePort ?? ports[0], host: '127.0.0.1', open: false },
  });
  await server.listen();
  url = server.resolvedUrls.local[0] + page.slice(1);
  console.log('本窗口正在运行本地服务。请保持窗口打开，按 Control+C 停止服务。');
}
if (!game && !launcher && option) url += '?model=' + encodeURIComponent(process.argv.slice(2).join(' '));
console.log(label + '  ' + url);
const windows = process.platform === 'win32';
const child = spawn(windows ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open', [url], {
  stdio: 'ignore',
  detached: true,
});
child.on('error', () => console.warn('浏览器无法自动打开，请访问上方地址。'));
child.unref();
