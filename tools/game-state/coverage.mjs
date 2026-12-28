// Daily atlas coverage. A review advances one feature's cursor, never another
// feature, an evidence revision, or the historical global snapshot.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { posix, resolve, sep } from 'node:path';
import { buildOwnership } from './ownership.mjs';
import { parseModule } from './maintenance.mjs';

const require = createRequire(import.meta.url);
const base = 'docs/game-state/coverage';
const unique = paths => [...new Set(paths)].sort();
const split = text => text.split('\0').filter(Boolean);
const internal = path => /^(docs|tools)\/game-state\//.test(path);
const isModule = path => /\.[cm]?[jt]sx?$/.test(path);
const validID = id => typeof id === 'string' && /^[\w-]+$/.test(id);
const validRevision = ref => typeof ref === 'string' && /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(ref);
const hash = value => createHash('sha256').update(Buffer.isBuffer(value) ? 'file:' : 'data:')
  .update(Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');

function project(root, stats) {
  const revisions = new Map(), current = new Map(), prior = new Map();
  function local(path) {
    if (typeof path !== 'string' || /[\\:\0]/.test(path) || path.split('/').some(p => !p || p === '..' || p === '.'))
      throw Error('需要项目内路径 ' + path);
    const file = resolve(root, path);
    let existing = file;
    while (!existsSync(existing)) existing = resolve(existing, '..');
    const real = realpathSync(existing);
    if (real !== root && !real.startsWith(root + sep)) throw Error('路径越出项目 ' + path);
    return file;
  }
  function git(...args) {
    stats.gitCalls++;
    return execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024,
    });
  }
  function revision(ref) {
    if (!ref || typeof ref !== 'string' || /^-|\0/.test(ref)) throw Error('无效比较版本');
    try { return git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim(); }
    catch { throw Error('无法读取 Git 版本 ' + ref + '，请核对版本或获取对应历史'); }
  }
  const head = revision('HEAD');
  const unstored = split(git('ls-files', '--others', '--exclude-standard', '-z'));
  const staged = split(git('diff', '--cached', '--name-only', '--no-renames', '-z', '--'));
  function diff(ref) {
    if (revisions.has(ref)) return revisions.get(ref);
    let names;
    try { names = split(git('diff', '--name-status', '--find-renames=100%', '-z', ref, '--')); }
    catch { throw Error('无法读取覆盖基准 ' + ref + ' 的 Git 差异，请核对本地历史'); }
    const paths = new Set([...unstored, ...staged]), moves = new Map();
    for (let i = 0; i < names.length;) {
      const status = names[i++], file = names[i++];
      paths.add(file);
      if (status === 'R100') {
        const destination = names[i++];
        moves.set(file, destination);
        moves.set(destination, file);
        paths.add(destination);
      }
    }
    const delta = { paths, moves };
    revisions.set(ref, delta);
    return delta;
  }
  function bytes(path) {
    if (!current.has(path)) {
      const file = local(path);
      current.set(path, existsSync(file) ? readFileSync(file) : null);
      stats.filesRead++;
    }
    return current.get(path);
  }
  function before(ref, path) {
    const key = ref + ':' + path;
    if (!prior.has(key)) preload([key]);
    return prior.get(key);
  }
  // Keep cold checks bounded by batches, not one subprocess per old file.
  function preload(keys) {
    for (const key of keys) if (key.includes('\n')) prior.set(key, null);
    const requests = unique(keys).filter(key => !prior.has(key));
    for (let i = 0; i < requests.length; i += 100) {
      const batch = requests.slice(i, i + 100);
      stats.gitCalls++;
      const data = execFileSync('git', ['-C', root, 'cat-file', '--batch', '-z'], {
        input:batch.join('\0') + '\0', maxBuffer:128 * 1024 * 1024, stdio:['pipe','pipe','ignore'],
      });
      let pos = 0;
      for (const key of batch) {
        const end = data.indexOf(10, pos);
        const header = data.toString('utf8', pos, end);
        pos = end + 1;
        if (header.endsWith(' missing')) { prior.set(key, null); continue; }
        const match = /^\w+ blob (\d+)$/.exec(header);
        if (!match || end < 0) throw Error('历史文件读取失败 ' + key);
        const size = Number(match[1]);
        prior.set(key, data.toString('utf8', pos, pos + size));
        pos += size + 1;
      }
    }
  }
  function moved(path, ref) {
    const other = diff(ref).moves.get(path);
    if (!other) return false;
    const old = existsSync(local(path)) ? other : path;
    const next = old === path ? other : path;
    if (!isModule(next) || posix.extname(next) !== posix.extname(old)) return false;
    const text = bytes(next)?.toString();
    if (!text || /import\.meta|__dirname|__filename/.test(text) ||
        (posix.dirname(old) !== posix.dirname(next) && /['"]\.\.?\//.test(text))) return false;
    // A pure move is automatic only with no old import or registry reference.
    // If grep cannot show that, keep it for review.
    const name = posix.basename(old, posix.extname(old));
    try {
      git('grep', '--untracked', '-l', '-F', '-e', name, '--', '*.ts', '*.tsx', '*.js', '*.mjs', '*.cjs', '*.json', '*.md', '*.html',
        ':(exclude)' + next, ':(exclude)docs/game-state/coverage/*', ':(exclude)docs/game-state/snapshot.json');
    } catch (error) { return error.status === 1; }
    return false;
  }
  const json = path => JSON.parse(readFileSync(local(path), 'utf8'));
  return { root, head, local, revision, bytes, before, diff, moved, json, preload, git };
}

// Use the parsed syntax tree so whitespace in a string and an automatic
// semicolon after a line break cannot be mistaken for cosmetic edits.
function syntax(path, text) {
  const ts = require('typescript');
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest);
  if (file.parseDiagnostics.length) return null;
  const directives = text.match(/(?:\/\/|\/\*)[^\n]*(?:@|#|<reference|eslint|vite)[^\n]*/g);
  return hash([directives, ts.createPrinter({ removeComments: true }).printFile(file)]);
}

// Share the knowledge checker's qualified declarations. On a multi-owner
// file only the exact registered bodies belong to its review. Signatures,
// imports, neighbouring methods and ambiguous declarations stay in scope.
function remainder(path, text, names) {
  if (!text || !names?.length) return null;
  const {symbols} = parseModule(path,text);
  const bodies = names.map(name => symbols.get(name)?.body ?? symbols.get(name)?.initializer?.body);
  if (bodies.some(body => !body?.statements)) return null;
  let limit = text.length;
  for (const body of bodies.sort((a,b)=>b.end-a.end)) {
    if (body.end > limit) return null;
    limit = body.getStart();
    text = text.slice(0,limit) + '{}' + text.slice(body.end);
  }
  const digest = syntax(path,text);
  return digest && hash([unique(names),digest]);
}

function numericTable(text) {
  const [header, ...rows] = text.trim().split(/\r?\n/);
  if (!rows.length || text.includes('"')) return null;
  const keys = header.split(',');
  const values = rows.map(line => line.split(','));
  if (keys.length < 2 || values.some(row => row.length !== keys.length)) return null;
  const shape = values.map(row => row.map((v, i) => i > 0 &&
    !/^(id|key|order|index|version|level|tier|grade|type|mode|enabled|flag|seed)$|_id$|Id$/i.test(keys[i]) &&
    /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(v) && Number.isFinite(Number(v)) ? null : v));
  return { shape: hash([header, shape]), values };
}

function projection(path, text) {
  if (text == null) return null;
  if (isModule(path)) return syntax(path, text);
  if (path.endsWith('.csv')) return numericTable(text)?.shape ?? null;
  if (path === 'package.json') {
    try {
      const pkg = JSON.parse(text);
      for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
        if (name.startsWith('state:')) delete pkg.scripts[name];
        else if (/^pre(start|dev|gym|build)$/.test(name)) pkg.scripts[name] = command.replace(
          / && node tools\/game-state\/state\.mjs (?:auto|guard --auto)$/, '');
      }
      return hash(pkg);
    } catch { return null; }
  }
  return null;
}

// Generated key/value mirrors can follow a tune. Any extra executable code,
// new key or mismatch with the CSV keeps the generated module under review.
function numericMirror(tree, path, ref, text, old) {
  if (!path.startsWith('src/generated/') || old == null) return false;
  const re = /^\/\/ Generated from (data\/[\w-]+\.csv)\. Do not edit\.\s+export const (\w+) = (\{[\s\S]*\}) as const;\s*$/;
  const a = re.exec(old), b = re.exec(text);
  if (!a || !b || a[1] !== b[1] || a[2] !== b[2]) return false;
  const before = numericTable(tree.before(ref, a[1]) ?? '');
  const after = numericTable(tree.bytes(b[1])?.toString() ?? '');
  if (!before || before.shape !== after?.shape) return false;
  const matches = (table, literal) => {
    const obj = JSON.parse(literal);
    return Object.keys(obj).length === table.values.length &&
      table.values.every(([key, value, extra]) => extra === undefined && obj[key] === Number(value));
  };
  try { return matches(before, a[3]) && matches(after, b[3]); } catch { return false; }
}

function classify(tree, row, ref, overlay, anchors) {
  const { path, match, role, status } = row;
  if (status === 'missing' && match === 'explicit') return ['error', 'missing-source'];
  if (!overlay && tree.moved(path, ref)) return ['automatic', 'verified-move'];
  if (status === 'missing') return ['required', 'removed'];
  if (role === 'doc' || role === 'test' || (['art','audio'].includes(role) && !isModule(path)))
    return ['automatic', 'material'];
  if (isModule(path) || path.endsWith('.csv') || path === 'package.json') {
    const text = tree.bytes(path).toString();
    const old = overlay ? null : tree.before(ref, path);
    const prior = overlay ? overlay.shape : projection(path, old);
    const current = projection(path, text);
    if (prior && prior === current)
      return ['automatic', path === 'package.json' ? 'maintenance' : isModule(path) ? 'format' : 'tuning'];
    if (prior && current && anchors?.length) {
      const rest = overlay ? overlay.remaining : remainder(path,old,anchors);
      if (rest && rest === remainder(path,text,anchors)) return ['advisory','knowledge'];
    }
    if (numericMirror(tree, path, ref, text, old)) return ['automatic', 'tuning'];
  }
  return ['required', role === 'spec' || role === 'decision' ? 'rule' : 'implementation'];
}

function knowledgeScope(knowledge) {
  const declarations = new Map(), active = new Map();
  for (const entry of knowledge) {
    const paths = new Set([entry.spec,entry.contractFile]);
    for (const step of entry.journey ?? []) {
      for (const ref of [...step.code,...step.tests,...step.proof]) paths.add(ref.split('#')[0]);
      for (const ref of step.code) {
        const [path,symbol] = ref.split('#');
        if (!symbol || !isModule(path)) continue;
        if (!declarations.has(path)) declarations.set(path,new Set());
        declarations.get(path).add(symbol);
      }
    }
    active.set(entry.id,paths);
  }
  return {active,anchors:new Map([...declarations].map(([path,names])=>[path,unique(names)]))};
}

// A generated companion table sometimes repeats the input version without
// changing any rule. Only a matching CSV tune and an otherwise identical
// module qualify. A change to the generated algorithm still needs attention.
function versionOnly(tree, path, ref, sources) {
  if (!path.startsWith('src/generated/') || !isModule(path)) return false;
  const old = tree.before(ref,path), now = tree.bytes(path)?.toString();
  const scrub = text => text.replace(/^  "version": "[a-f0-9]{64}",$/m,'');
  if (!old || !now || old === now || !now.startsWith('// Generated from ') || scrub(old) !== scrub(now)) return false;
  return [...sources].some(source => {
    if (!source?.endsWith('.csv') || !now.split('\n',1)[0].includes(posix.basename(source))) return false;
    const before = tree.before(ref,source), after = tree.bytes(source)?.toString();
    const shape = projection(source,before);
    return shape && before !== after && shape === projection(source,after);
  });
}

function loadReviews(tree, start, feature) {
  const reviews = new Map();
  if (!existsSync(tree.local(base))) return reviews;
  for (const name of readdirSync(tree.local(base))) {
    if (!/^[\w-]+\.json$/.test(name)) continue;
    const id = name.slice(0, -5);
    if (feature && id !== feature) continue;
    const review = tree.json(base + '/' + name);
    if (review.version !== 2 || review.start !== start || review.feature !== id ||
        !validRevision(review.revision) || !review.approved || typeof review.approved !== 'object' || Array.isArray(review.approved) ||
        Object.values(review.approved).some(x=>!/^[a-f0-9]{64}$/.test(x?.sha)))
      throw Error('功能复核记录无效 ' + id);
    reviews.set(id, review);
  }
  return reviews;
}

// Cache only committed, low-risk paths. Dirty inputs are always compared
// again. The cache is optional, never used by a full audit or approval, and
// cannot turn a previous approval into evidence of a new gameplay test.
function localCache(tree, dirty, reviews, feature, start) {
  const dir = 'node_modules/.cache/game-state';
  const name = dir + '/coverage-' + (feature ?? 'all') + '.json';
  try {
    if (!existsSync(tree.local('node_modules'))) return null;
    tree.git('check-ignore', '-q', '--', name);
    const metadata = unique(dirty).filter(p => /^docs\/game-state\/.+\.json$/.test(p));
    const key = hash([start, [...reviews], feature,
      hash(readFileSync(new URL('./coverage.mjs', import.meta.url))), hash(readFileSync(new URL('./ownership.mjs', import.meta.url))),
      hash(readFileSync(new URL('./maintenance.mjs', import.meta.url))),
      metadata.map(p => [p, hash(tree.bytes(p))])]);
    let paths = new Set(), advanced = false;
    try {
      const saved = tree.json(name);
      if (saved.key === key && validRevision(saved.head) && saved.digest === hash([saved.head,saved.paths])) {
        // Carry classifications over unrelated commits. A changed registry
        // can reassign even an unmodified path, so invalidate the whole set.
        advanced = saved.head !== tree.head;
        const delta = new Set(advanced ? split(tree.git('diff','--name-only','--no-renames','-z',saved.head,tree.head,'--')) : []);
        if (![...delta].some(p=>/^docs\/game-state\/.+\.json$/.test(p)))
          paths = new Set(saved.paths.filter(p=>!delta.has(p)));
      }
    } catch { /* Cold or interrupted cache. */ }
    const count = paths.size;
    function save() {
      if (!advanced && paths.size === count) return;
      const list = unique(paths);
      try {
        mkdirSync(tree.local(dir), {recursive:true});
        const file = tree.local(name), temp = file + '.' + process.pid + '.tmp';
        writeFileSync(temp, JSON.stringify({key, head:tree.head, paths:list, digest:hash([tree.head,list])}), {flag:'wx'});
        renameSync(temp, file);
      } catch { /* A read-only checkout can still be audited. */ }
    }
    return {paths, save};
  } catch { return null; }
}

function run({ root = process.cwd(), feature, since, paths, full = false } = {}) {
  const stats = { gitCalls: 0, filesRead: 0, candidates: 0, classified: 0, cacheHits: 0 };
  const report = { status: 'ok', exitCode: 0, start: null, changed: [], features: [], unowned: [], ambiguous: [], shared: [], materials: [], issues: [], stats };
  let tree, reviews, knowledge;
  try {
    if (feature !== undefined && !validID(feature)) throw Error('无效功能编号');
    if (paths !== undefined && (!Array.isArray(paths) || since)) throw Error('变更路径必须是数组，不能与版本同时指定');
    root = realpathSync(root);
    tree = project(root, stats);
    const { start } = tree.json(base + '.json');
    if (!validRevision(start)) throw Error('需要固定的覆盖起点提交');
    report.start = start;
    reviews = loadReviews(tree, start, feature);
    const dirty = tree.diff(tree.head).paths;
    const from = since ? tree.revision(since) : null;
    const comparison = new Set(paths ?? (from ? tree.diff(from).paths : []));
    report.changed = unique(since || paths ? comparison : dirty);
    const changes = tree.diff(start).paths;
    const candidates = new Set([...comparison, ...changes]);
    // A sparse ledger protects reverted approvals without a Git diff for each
    // historical review, even when every feature was accepted on a different day.
    for (const review of reviews.values()) for (const p of Object.keys(review.approved)) candidates.add(p);
    const cache = !full && (start !== tree.head || reviews.size) ? localCache(tree, dirty, reviews, feature, start) : null;
    const selected = unique(candidates).filter(p => {
      if (internal(p)) return false;
      if (dirty.has(p) || comparison.has(p) || !cache?.paths.has(p)) return true;
      stats.cacheHits++;
      return false;
    });
    for (const p of paths ?? []) tree.local(p);
    stats.candidates = selected.length;
    const model = buildOwnership({root, paths:selected});
    knowledge = knowledgeScope(model.knowledge);
    const managed = knowledge.active;
    // Specs are often referenced from many adjacent systems. Their active
    // excerpts (including what counts as a link-only edit) have one guard.
    const sharedSpecs = new Set(model.knowledge.map(k => k.spec));
    const features = new Map();
    for (const f of model.features) {
      if (feature && f.id !== feature) continue;
      features.set(f.id, {id:f.id,title:f.title,status:'ok',required:[],automatic:[],advisory:[],comparison:[]});
    }
    if (feature && !features.has(feature)) throw Error('未登记功能 ' + feature);
    const ownerFor = row => row.primary ?? unique(row.owners).find(id => !managed.has(id)) ?? row.owners[0];
    const uncovered = (row, owner) => managed.has(owner) && !managed.get(owner).has(row.path) &&
      ['data','code','spec','decision'].includes(row.role);
    const historical = [];
    const materials = new Map();
    for (const row of model.files) {
      const owner = ownerFor(row);
      if (!features.has(owner) || (managed.has(owner) && !uncovered(row,owner)) || row.status === 'missing' ||
          ['doc','test'].includes(row.role) || (!isModule(row.path) && !row.path.endsWith('.csv'))) continue;
      if (!reviews.get(owner)?.approved[row.path] && changes.has(row.path)) historical.push(start + ':' + row.path);
    }
    tree.preload(historical);
    for (const row of model.files) {
      const { path, owners, match } = row;
      if (internal(path) || sharedSpecs.has(path)) continue;
      const compared = comparison.has(path);
      if (match === 'unowned' || match === 'ambiguous' || !owners.length) {
        if (feature && !owners.includes(feature)) continue;
        if (row.shared) {
          if (dirty.has(path) || compared || full) report.shared.push(row);
          continue;
        }
        if (match === 'unowned' && row.scope === 'watch' && row.risk === 'low' && ['doc','art','audio'].includes(row.role)) {
          if (!dirty.has(path)) cache?.paths.add(path);
          if (!full && !compared && !dirty.has(path)) continue;
          const key = row.group + ':' + row.role;
          if (!materials.has(key)) materials.set(key, {group:row.group,role:row.role,count:0,paths:[]});
          const item = materials.get(key);
          item.paths.push(path);
          item.count++;
          continue;
        }
        if (row.status === 'missing' && tree.moved(path, start)) continue;
        const key = match === 'ambiguous' ? 'ambiguous' : 'unowned';
        report[key].push({...row,reason:row.reason ?? key});
        continue;
      }
      // Without an explicit primary, one stable atlas owner handles the shared
      // file. Other consumers receive impact information, not duplicate gates.
      const owner = ownerFor(row);
      for (const id of owners) {
        const group = features.get(id);
        if (!group) continue;
        if (compared) group.comparison.push({...row, owner, reason:'comparison'});
        const approved = reviews.get(id)?.approved[path];
        if (!approved && !changes.has(path)) continue;
        const delegated = managed.has(id) && !uncovered(row,id);
        if (delegated || owner !== id) {
          if ((full || dirty.has(path)) && (!delegated || full || feature))
            group.advisory.push({...row, owner, reason:delegated ? 'knowledge' : 'shared'});
          continue;
        }
        if (approved && approved.sha === hash(tree.bytes(path))) {
          if (!dirty.has(path)) cache?.paths.add(path);
          continue;
        }
        stats.classified++;
        let [bucket, reason] = classify(tree,row,start,approved,knowledge.anchors.get(path));
        if (bucket === 'required' && uncovered(row,id)) {
          [bucket, reason] = versionOnly(tree,path,start,managed.get(id))
            ? ['automatic','tuning'] : ['advisory','outside-knowledge'];
        }
        const detail = {...row, owner, reason};
        if (bucket === 'error') {
          group.status = 'error';
          report.issues.push({severity:'error',code:reason,feature:id,path,message:'登记来源已不存在 ' + path});
        } else if (bucket !== 'automatic' || full || dirty.has(path)) group[bucket].push(detail);
        if (bucket === 'automatic' && !dirty.has(path) && reason !== 'verified-move' &&
            !(reason === 'tuning' && isModule(path))) cache?.paths.add(path);
      }
    }
    report.materials = [...materials.values()];
    cache?.save();
    for (const group of features.values()) {
      const paths = unique(group.required.map(row => row.path));
      if (group.status !== 'error' && paths.length) group.status = 'review';
      if (!full && !feature && group.status === 'ok' && !group.automatic.length && !group.advisory.length && !group.comparison.length) continue;
      const fingerprint = group.status === 'review' ? hash([start, group.id, reviews.get(group.id),
        group.required.map(row => [row, hash(tree.bytes(row.path))])]) : null;
      group.review = {paths,fingerprint};
      report.features.push(group);
    }
    if (report.features.some(f => f.status === 'review')) report.status = 'review';
  } catch (e) {
    report.issues.push({severity:'error',code:'invalid-coverage',message:e.message});
  }
  if (report.issues.some(i => i.severity === 'error')) report.status = 'error';
  report.exitCode = {ok:0,review:2,error:1}[report.status];
  return {report, tree, reviews, knowledge};
}

export async function checkCoverage(options) {
  return run(options).report;
}

export async function reviewCoverage({root,feature,reviewed,paths,fingerprint} = {}) {
  if (!validID(feature) || reviewed !== true || !Array.isArray(paths) || !paths.length || !fingerprint)
    throw Error('需要明确复核一个功能，提供待核路径和指纹');
  const {report,tree,reviews,knowledge} = run({root,feature,full:true});
  if (report.status === 'error') throw Error(report.issues[0].message);
  const confirmation = report.features[0]?.review;
  if (!confirmation?.fingerprint || confirmation.fingerprint !== fingerprint ||
      JSON.stringify(unique(paths)) !== JSON.stringify(confirmation.paths)) throw Error('复核路径或指纹已变化，请重新核对');
  // Only an explicit decision can supersede an earlier path. Advancing to a
  // commit wholesale could accept a change hidden by a temporary local revert.
  const approved = {...reviews.get(feature)?.approved};
  for (const path of confirmation.paths) {
    const bytes = tree.bytes(path);
    approved[path] = {sha:hash(bytes),shape:projection(path,bytes?.toString())};
    const remaining = remainder(path,bytes?.toString(),knowledge.anchors.get(path));
    if (remaining) approved[path].remaining = remaining;
  }
  const record = {version:2,feature,start:report.start,revision:tree.head,reviewed:confirmation.paths,approved};
  mkdirSync(tree.local(base), {recursive:true});
  const target = tree.local(base + '/' + feature + '.json');
  const tmp = target + '.' + process.pid + '.tmp';
  writeFileSync(tmp, JSON.stringify(record,null,2) + '\n', {flag:'wx'});
  renameSync(tmp, target);
  return record;
}
