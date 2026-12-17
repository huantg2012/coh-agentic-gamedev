import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import { stages, verdicts, maxBytes, type Revision, type Review } from '../../src/dev/showroom/workflow';
import { approvalBlocked, robotWorkflow } from '../../src/dev/showroom/robot-workflow';
import { readInspection } from '../robot/check';

const archive = 'docs/art/workshop';
const manifest = 'showroom-workshop.json';
const safeId = /^[a-z0-9_-]+$/i;
const media = /^[a-z0-9_-]+\.(png|jpe?g|webp|glb)$/i;

function records(root: string): Revision[] {
  if (!fs.existsSync(root)) return [];
  const inspections = new Map<string, ReturnType<typeof readInspection>>();
  return fs
    .readdirSync(root, { withFileTypes: true })
    .flatMap((dir) => {
      const base = path.join(root, dir.name);
      const read = (name: string) => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
      if (!dir.isDirectory() || !safeId.test(dir.name) || !fs.existsSync(path.join(base, 'record.json')))
        return [];
      const row: Revision = read('record.json');
      const allowed = row.pipeline
        ? robotWorkflow(row.model, row.pipeline)?.sequence
        : robotWorkflow(row.model) ? undefined : stages;
      if (
        (!allowed?.some((s) => s[0] === row.stage) &&
          !(allowed && row.pipeline === 'robot-v2' && ['analysis', 'camera'].includes(row.stage))) ||
        !row.files.length ||
        row.files.some((f) => !media.test(f.file) || !fs.lstatSync(path.join(base, f.file)).isFile())
      )
        throw Error('工坊记录无效 ' + dir.name);
      const reviews: Review[] = fs
        .readdirSync(base)
        .filter((f) => /^review-[a-f0-9-]+\.json$/.test(f))
        .map(read);
      return [
        {
          ...row,
          id: dir.name,
          ...readInspection(base, row, inspections),
          reviews: [...row.reviews, ...reviews].sort((a, b) => a.date.localeCompare(b.date)),
        },
      ];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

async function readForm(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes + 65536) throw Error('文件过大');
    chunks.push(chunk);
  }
  return new Response(Buffer.concat(chunks), {
    headers: { 'Content-Type': req.headers['content-type']! },
  }).formData();
}
function extension(bytes: Buffer) {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (
    bytes.toString('ascii', 0, 4) === 'glTF' &&
    bytes.readUInt32LE(4) === 2 &&
    bytes.readUInt32LE(8) === bytes.length
  ) {
    const meta = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    if (
      !meta.meshes?.length ||
      [...(meta.images ?? []), ...(meta.buffers ?? [])].some(
        (entry) => entry.uri && !entry.uri.startsWith('data:'),
      )
    )
      throw Error('请使用内嵌资源的 GLB');
    return 'glb';
  }
  throw Error('文件格式无效');
}

async function append(root: string, form: FormData) {
  function field(name: string, limit: number) {
    const value = form.get(name);
    if (typeof value !== 'string' || !value.trim() || value.length > limit) throw Error('字段无效');
    return value.trim();
  }
  const date = new Date().toISOString();
  const note = field('note', 2000);
  const write = (file: string, data: unknown) =>
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
  if (form.has('revision')) {
    const id = field('revision', 100);
    const status = verdicts.find((s) => s === form.get('status'));
    const row = records(root).find((r) => r.id === id);
    if (!status || !row) throw Error('版本或结论无效');
    if (status === '已通过' && approvalBlocked(row))
      throw Error('本阶段核对尚未完成');
    write(path.join(root, id, 'review-' + randomUUID() + '.json'), { date, note, status });
    return id;
  }
  const model = field('model', 512),
    stage = field('stage', 24),
    title = field('title', 80);
  const files = form.getAll('file');
  // Require an explicit version so an older tab cannot file a shared stage under a new pipeline.
  const pipeline = form.has('pipeline') ? robotWorkflow(model, field('pipeline', 40)) : undefined;
  if (!pipeline && (robotWorkflow(model) || form.has('pipeline'))) throw Error('流程版本无效');
  const allowed = pipeline?.sequence ?? stages;
  if (!allowed.some((s) => s[0] === stage) || !files.length || files.length > 12)
    throw Error('阶段或文件数无效');
  const assets = await Promise.all(
    files.map(async (file, i) => {
      if (typeof file === 'string') throw Error('缺少文件');
      const bytes = Buffer.from(await file.arrayBuffer());
      return { file: i + 1 + '.' + extension(bytes), name: file.name.slice(0, 180), bytes };
    }),
  );
  if (assets.reduce((n, a) => n + a.bytes.length, 0) > maxBytes) throw Error('文件过大');
  const id = randomUUID(),
    base = path.join(root, id);
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(base);
  try {
    for (const a of assets) fs.writeFileSync(path.join(base, a.file), a.bytes, { flag: 'wx' });
    write(path.join(base, 'record.json'), {
      date,
      note,
      model,
      pipeline: pipeline?.id,
      stage,
      title,
      files: assets.map(({ name, file }) => ({ name, file })),
      reviews: [],
    });
    return id;
  } catch (err) {
    fs.rmSync(base, { recursive: true, force: true });
    throw err;
  }
}

export function workshop(): Plugin {
  let root: string;
  let projectRoot: string;
  return {
    name: 'coh-workshop',
    configResolved(config) {
      projectRoot = config.root;
      root = path.resolve(config.root, archive);
    },
    configureServer(server) {
      server.middlewares.use('/' + manifest, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json');
        try {
          if (req.method === 'GET') return res.end(JSON.stringify(records(root)));
          // Only the local, same-origin workshop can append. Paths never come from a filename.
          const host = req.headers.host ?? '';
          if (
            req.method !== 'POST' ||
            !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
            !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host) ||
            req.headers.origin !== 'http://' + host ||
            req.headers['x-coh-workshop'] !== 'append' ||
            !req.headers['content-type']?.startsWith('multipart/form-data;')
          ) {
            res.statusCode = 403;
            return res.end(JSON.stringify({ error: '请使用本机开发服务记录产出' }));
          }
          const id = await append(root, await readForm(req));
          res.end(JSON.stringify({ id }));
        } catch (error) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: '工坊无法读写记录。请检查文件格式、大小和归档目录。' }));
          server.config.logger.error(String(error));
        }
      });
    },
    generateBundle() {
      const rows = records(root);
      this.emitFile({ type: 'asset', fileName: manifest, source: JSON.stringify(rows) });
      // Keep the offline folio's relative links to the same workshop assets.
      for (const fileName of ['docs/art/outfit/index.html', 'docs/qa/artifacts/outfit/showcase.mp4']) {
        this.emitFile({ type: 'asset', fileName, source: fs.readFileSync(path.join(projectRoot, fileName)) });
      }
      for (const row of rows)
        for (const { file } of row.files)
          this.emitFile({
            type: 'asset',
            fileName: archive + '/' + row.id + '/' + file,
            source: fs.readFileSync(path.join(root, row.id, file)),
          });
    },
  };
}
