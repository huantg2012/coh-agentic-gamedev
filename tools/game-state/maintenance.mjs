/** A knowledge entry owns its active references. The atlas remains the identity
 * and evidence registry, not a request to read every historical source. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { posix, resolve, sep } from 'node:path';

const require = createRequire(import.meta.url);
const base = 'docs/game-state', directory = base + '/knowledge';
const sorted = values => [...new Set(values)].sort();
const hash = value => createHash('sha256').update(Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
const moduleFile = path => /\.[cm]?[jt]sx?$/.test(path);
const statusOf = issues => issues.some(i => i.severity === 'error') ? 'error' : issues.length ? 'review' : 'ok';
const list = value => Array.isArray(value) ? value : [];
const fileOf = ref => ref.split('#')[0];
const names = bytes => bytes.split('\0').filter(Boolean);
const groups = ['index', 'rules', 'implementation', 'tests', 'proof', 'dependencies', 'parameters'];

function workspace(root, stats, headChanges) {
  root = realpathSync(root);
  const files = new Map(), jsonFiles = new Map(), revisions = new Map(), diffs = new Map();
  function local(path) {
    if (typeof path !== 'string' || !path || /[\\:\0]/.test(path) || path.startsWith('/') ||
      path.split('/').some(p => !p || p === '.' || p === '..')) throw Error('非法项目路径 ' + path);
    const target = resolve(root, path);
    let existing = target;
    while (!existsSync(existing)) existing = resolve(existing, '..');
    const real = realpathSync(existing);
    if (real !== root && !real.startsWith(root + sep)) throw Error('符号链接越出项目 ' + path);
    return target;
  }
  function read(path) {
    if (!files.has(path)) {
      files.set(path, readFileSync(local(path)));
      stats.filesRead++;
    }
    return files.get(path);
  }
  function json(path) {
    if (!jsonFiles.has(path)) jsonFiles.set(path, JSON.parse(read(path).toString()));
    return jsonFiles.get(path);
  }
  function git(...args) {
    try {
      return execFileSync('git', ['-C', root, ...args], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024,
      });
    } catch { return null; }
  }
  function revision(ref) {
    if (!ref || typeof ref !== 'string' || /^-|\0/.test(ref)) return null;
    if (!revisions.has(ref)) revisions.set(ref, git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}')?.trim() ?? null);
    return revisions.get(ref);
  }
  const head = revision('HEAD');
  const untracked = headChanges ? '' : head && git('ls-files', '-z', '--others', '--exclude-standard');
  const staged = headChanges ? '' : head && git('diff', '--cached', '--no-renames', '--name-only', '-z', '--');
  if (headChanges) diffs.set(head, headChanges);
  function diff(ref) {
    const id = revision(ref);
    if (!id || untracked === null || staged === null) return null;
    if (!diffs.has(id)) {
      // A combined atlas check has already collected the working tree, index
      // and untracked inputs. Only the committed range still needs comparing.
      const delta = git('diff', '--no-renames', '--name-only', '-z', id, ...(headChanges ? [head] : []), '--');
      diffs.set(id, delta === null ? null : sorted([...names(delta + staged + untracked), ...headChanges ?? []]));
    }
    return diffs.get(id);
  }
  const historical = (ref, path) => revision(ref) && git('show', revision(ref) + ':' + path);
  return { local, read, json, head, diff, historical, stats };
}

// Parse declared code, never match a comment, call, string or a different
// owner with an equally named method. Only direct uses of a selected declaration
// can pull another implementation into the review.
export function parseModule(path, text) {
  const ts = require('typescript');
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const declarations = new Map(), contracts = [], imports = new Map();
  function visit(node, owner = '') {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      if (!clause || clause.isTypeOnly) return;
      const from = node.moduleSpecifier.text;
      if (clause.name) imports.set(clause.name.text, { from, name: 'default' });
      const bindings = clause.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) imports.set(bindings.name.text, { from, name: '*' });
      else if (bindings) for (const e of bindings.elements) {
        if (!e.isTypeOnly) imports.set(e.name.text, { from, name: (e.propertyName ?? e.name).text });
      }
      return;
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'contract' &&
        node.arguments.length >= 2 && ts.isStringLiteralLike(node.arguments[0])) contracts.push(node.arguments[0].text);
    if (node.name && (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isVariableDeclaration(node) ||
        ts.isMethodDeclaration(node) || ts.isPropertyDeclaration(node) || ts.isPropertyAssignment(node) ||
        ts.isGetAccessor(node) || ts.isSetAccessor(node) || ts.isTypeAliasDeclaration(node) ||
        ts.isInterfaceDeclaration(node) || ts.isEnumDeclaration(node))) {
      owner = (owner ? owner + '.' : '') + node.name.getText(file);
      declarations.set(owner, node);
    }
    ts.forEachChild(node, child => visit(child, owner));
  }
  visit(file);
  const resolveName = name => declarations.has(name) ? name : name.split('.')[0];
  function uses(name) {
    const links = new Map();
    const start = declarations.get(resolveName(name));
    if (!start) return [];
    function find(node) {
      if (ts.isTypeNode(node)) return;
      if (ts.isIdentifier(node) || node.kind === ts.SyntaxKind.ThisKeyword) {
        const p = node.parent;
        if (p.name === node) return;
        const prop = ts.isPropertyAccessExpression(p) && p.expression === node ? p.name.text : null;
        const id = node.kind === ts.SyntaxKind.ThisKeyword ? name.split('.')[0] : node.text;
        const imp = imports.get(id);
        const local = imp?.name ?? id;
        const symbol = prop ? local === '*' ? prop : local + '.' + prop : local;
        if (imp || (prop || node.kind !== ts.SyntaxKind.ThisKeyword) && declarations.has(symbol)) {
          links.set(symbol + '@' + (imp?.from ?? ''), { from: imp?.from, symbol });
        }
      }
      ts.forEachChild(node, find);
    }
    find(start);
    return [...links.values()];
  }
  const body = name => declarations.get(resolveName(name))?.getText(file) ?? null;
  return { symbols: declarations, body, contracts, uses };
}

function resolveImport(ws, parent, name) {
  const prefix = name.startsWith('@/') ? 'src/' + name.slice(2) : name.startsWith('/src/') ? name.slice(1)
    : name.startsWith('.') ? posix.join(posix.dirname(parent), name) : null;
  if (!prefix || (posix.extname(prefix) && !moduleFile(prefix))) return null;
  const stem = prefix.replace(/\.js$/, '');
  const options = [prefix, stem + '.ts', stem + '.tsx', stem + '.js', stem + '/index.ts', stem + '/index.tsx', stem + '/index.js'];
  return options.find(path => statSync(ws.local(path), { throwIfNoEntry: false })?.isFile());
}

// Static links are bounded by the selected symbols. A two-hop match is a hint
// for a detailed audit only, never a reason to block a different subsystem.
function production(ws, entry, paths, issue, detailed) {
  const roots = sorted(entry.journey.flatMap(s => s.code)).filter(ref => paths.includes(fileOf(ref)));
  const whole = new Set(roots.filter(ref => !ref.includes('#')));
  const modules = new Map(), dependencies = new Map(), second = new Map();
  function parsed(path) {
    if (!modules.has(path)) {
      modules.set(path, parseModule(path, ws.read(path).toString()));
      ws.stats.parsedFiles++;
    }
    return modules.get(path);
  }
  function follow(ref, links, origin) {
    const [parent, name] = ref.split('#');
    for (const use of parsed(parent).uses(name)) {
      const path = use.from ? resolveImport(ws, parent, use.from) : parent;
      if (path === undefined && links === dependencies)
        issue('error', 'missing-import', '声明引用的本地模块不存在 ' + use.from, parent, { symbol: name });
      if (!path || whole.has(path)) continue;
      const key = path + '#' + use.symbol;
      if (!links.has(key)) links.set(key, new Set());
      links.get(key).add(origin);
    }
  }
  for (const ref of roots) {
    const [path, name] = ref.split('#');
    if (name && moduleFile(path)) {
      if (!parsed(path).symbols.has(name))
        issue('error', 'missing-symbol', '引用的声明不存在 ' + name, path, { symbol: name });
      else follow(ref, dependencies, ref);
    }
  }
  const refs = sorted(dependencies.keys());
  const indirect = sorted(refs.map(fileOf).filter(p => !paths.includes(p)));
  ws.stats.dependencyFiles += indirect.length;
  if (detailed) for (const ref of refs) for (const origin of dependencies.get(ref)) follow(ref, second, origin);
  const masks = tuning(ws, paths, issue);
  const params = [...masks.keys()];
  const content = ref => {
    const [path, name] = ref.split('#');
    return name ? parsed(path).body(name) : hash(masks.get(path) ?? ws.read(path));
  };
  const hashes = {
    implementation: hash(roots.map(ref => [ref, content(ref)])),
    dependencies: hash(refs.map(ref => [ref, content(ref)])),
    parameters: hash(params.map(path => [path, hash(ws.read(path))])),
  };
  const comparisons = new Map();
  function changes(ref, candidates) {
    return [...paths, ...indirect].filter(path => candidates.includes(path)).filter(path => {
      const key = ref + ':' + path;
      if (!comparisons.has(key)) {
        const old = ws.historical(ref, path);
        let changed = old !== ws.read(path).toString();
        if (changed && old !== null && !whole.has(path)) {
          const prior = parseModule(path, old);
          changed = [...roots, ...refs].filter(r => fileOf(r) === path)
            .some(r => prior.body(r.split('#')[1]) !== content(r));
        }
        comparisons.set(key, changed);
      }
      return comparisons.get(key);
    });
  }
  const affected = paths => [...dependencies].filter(([ref]) => paths.includes(fileOf(ref))).flatMap(([,origins]) => [...origins]);
  const advisory = paths => sorted([...second.keys()].map(fileOf).filter(path =>
    paths.includes(path) && !indirect.includes(path) && !roots.some(ref => fileOf(ref) === path)));
  return { hashes, indirect, params, changes, affected, advisory };
}

function references(entry) {
  const steps = entry.journey;
  const refs = {
    rules: [entry.spec],
    implementation: sorted(steps.flatMap(s => s.code)),
    tests: sorted([entry.contractFile, ...steps.flatMap(s => s.tests)]),
    proof: sorted(steps.flatMap(s => s.proof)),
  };
  return Object.fromEntries(Object.entries(refs).map(([role, refs]) => [role, sorted(refs.map(fileOf))]));
}

export function activeSpec(text) {
  const clean = s => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|`/g, '').trim();
  const prose = text.split('<details')[0].replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
  const sections = new Map([...prose.matchAll(/^#{1,2} (.+)\n([\s\S]*?)(?=^#{1,2} |$(?![\s\S]))/gm)]
    .map(([, title, part]) => [title.trim(), part.replace(/^<a .*$/gm, '').trim()]));
  const principles = [...prose.matchAll(/^- \*\*([\w-]+)\*\* (.+)$/gm)].map(([, id, line]) => [id, clean(line)]);
  const excerpt = (title, lead) => {
    const body = sections.get(title) ?? '';
    return [title, clean(lead ? body.split('\n\n')[0] : body)];
  };
  // Keep the explanatory rules offline. Cross-reading links do not change a rule.
  const detail = title => clean((sections.get(title) ?? '').split(/\n\n+/).slice(1)
    .filter(p => !/^(?:参见|另见|参考)\s*\[|^\[[^\]]+\]\([^)]+\)\s*$/.test(p.trim())).join('\n\n'));
  return { sections, principles, excerpt, detail };
}

function specDigest(entry, { principles, excerpt, detail }) {
  const leads = [entry.purpose, ...entry.journey.map(s => s.section)];
  const decisions = [...entry.tradeoffs, ...entry.unknowns];
  return hash([principles, leads.map(title => excerpt(title, true)), decisions.map(title => excerpt(title, false)),
    entry.journey.map(step => detail(step.section))]);
}

function verifyLinks(ws, entry, role, paths, issue) {
  const refs = entry.journey.flatMap(s => list(s[role]));
  const leads = [entry.purpose, ...entry.journey.map(s => s.section)];
  const decisions = [...entry.tradeoffs, ...entry.unknowns];
  if (role === 'rules') for (const title of [...leads, ...decisions]) refs.push(entry.spec + '#' + title);
  const contents = paths.map(path => {
    const anchors = sorted(refs.filter(r => r.startsWith(path + '#')).map(r => r.slice(path.length + 1)));
    let digest = hash(ws.read(path));
    if (!anchors.length && path !== entry.spec && path !== entry.contractFile) return [path, digest];
    const text = ws.read(path).toString();
    let symbols, ids;
    if (moduleFile(path)) {
      const parsed = parseModule(path, text);
      ws.stats.parsedFiles++;
      symbols = parsed.symbols;
      if (path === entry.contractFile) ids = parsed.contracts;
    } else if (path === entry.spec) {
      const active = activeSpec(text);
      symbols = active.sections;
      ids = active.principles.map(([id]) => id);
      digest = specDigest(entry, active);
    } else {
      const prose = text.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
      symbols = new Set([...prose.matchAll(/^#{1,6}\s+(.+?)\s*$/gm)].map(m => m[1]));
    }
    for (const symbol of anchors) if (!symbols.has(symbol))
      issue('error', 'missing-symbol', '引用的声明或标题不存在 ' + symbol, path, { symbol });
    if (ids) for (const rule of sorted([...entry.contracts, ...ids])) {
      if (!entry.contracts.includes(rule) || ids.filter(id => id === rule).length !== 1)
        issue('error', 'contract-mismatch', '规则与断言必须一一对应 ' + rule, path, { rule });
    }
    return [path, digest];
  });
  return hash(contents);
}

// Recognise a generated numeric table by its provenance and shape, never by
// feature ID. A changed key, wrapper, formula or stale generated value is not a tune.
function tuning(ws, paths, issue) {
  const masks = new Map();
  for (const path of paths.filter(p => p.endsWith('.ts'))) {
    const source = ws.read(path).toString();
    const match = /^\/\/ Generated from (.+\.csv)\. Do not edit\.\s+export const \w+ = (\{[\s\S]*\}) as const;\s*$/.exec(source);
    if (!match || !paths.includes(match[1])) continue;
    const [head, ...rows] = ws.read(match[1]).toString().trim().split(/\r?\n/);
    if (head !== 'key,value') continue;
    const entries = rows.map(row => row.split(','));
    let obj;
    try { obj = JSON.parse(match[2]); } catch { continue; }
    if (Object.keys(obj).length !== rows.length || !entries.every(([key, value, extra]) =>
      !extra && value?.trim() && Number.isFinite(Number(value)) && obj[key] === Number(value))) {
      issue('error', 'stale-data', '数值表与生成模块不一致，请先检查生成结果', path);
      continue;
    }
    masks.set(match[1], entries.map(([key]) => key));
    masks.set(path, source.replace(match[2], JSON.stringify(Object.keys(obj))));
  }
  return masks;
}

function registry(ws, entry) {
  const atlas = ws.json(base + '/atlas.json');
  const features = atlas.featureFiles.map(f => base + '/' + f);
  const location = features.find(path => ws.json(path).some(f => f.id === entry.feature));
  const feature = location && ws.json(location).find(f => f.id === entry.feature);
  if (!feature) throw Error('atlas 未登记功能 ' + entry.feature);
  const evidencePath = base + '/' + atlas.evidenceFile;
  const evidence = entry.evidence.map(id => {
    const record = ws.json(evidencePath).find(e => e.id === id);
    if (!record || !feature.evidence.includes(id)) throw Error('功能未关联所选证据 ' + id);
    return record;
  });
  const { id, title, delivery, work, dependsOn } = feature;
  return { paths: [base + '/atlas.json', location, evidencePath], evidence,
    fingerprint: hash([entry, location, { id, title, delivery, work, dependsOn }, evidence]) };
}

// A comparison range describes impact, independent of the last review.
// A shared atlas edit matters only if it changed the selected records.
function comparisonScope(ws, entry, graph, since, reported, indexPaths, fingerprint) {
  if (!since) return list(reported);
  const scope = new Set(graph.changes(since, reported));
  const index = indexPaths[0];
  if (reported.some(path => indexPaths.includes(path))) {
    function json(path) {
      if (!reported.includes(path)) return ws.json(path);
      const text = ws.historical(since, path);
      if (text == null) throw Error('比较版本未登记此项');
      return JSON.parse(text);
    }
    try {
      if (registry({ json }, json(index)).fingerprint !== fingerprint) scope.add(index);
    } catch { scope.add(index); }
  }
  if (reported.includes(entry.spec)) {
    const prior = ws.historical(since, entry.spec);
    if (prior === null || !existsSync(ws.local(entry.spec)) ||
        specDigest(entry, activeSpec(prior)) !== specDigest(entry, activeSpec(ws.read(entry.spec).toString())))
      scope.add(entry.spec);
  }
  const { tests, proof } = references(entry);
  for (const path of [...tests, ...proof]) if (reported.includes(path)) scope.add(path);
  return [...scope];
}

function inspect(ws, entry, options, issues) {
  const id = entry.feature;
  const index = directory + '/' + id + '.json', checkpoint = directory + '/' + id + '.review.json';
  const issue = (severity, code, message, path, extra = {}) => issues.push({ feature: id, severity, code, path, message, ...extra });
  const previous = existsSync(ws.local(checkpoint)) ? ws.json(checkpoint) : null;
  if (previous && (previous.version !== 1 || previous.feature !== id || !Array.isArray(previous.indirect) ||
      !Array.isArray(previous.pending) || !groups.every(k => /^[a-f0-9]{64}$/.test(previous.groups?.[k]))))
    throw Error('复核基准无效 ' + checkpoint);
  if (!entry.journey?.length || !entry.evidence?.length ||
      entry.journey.some(s => !s.section || ['code', 'tests', 'proof', 'contracts'].some(k => !list(s[k]).length)))
    throw Error('每个流程步骤都需要规则、实现、测试和证据引用');
  const { paths: registryPaths, evidence, fingerprint } = registry(ws, entry);
  const roles = references(entry);
  const direct = sorted(Object.values(roles).flat());
  const indexPaths = [index, ...registryPaths];
  const baselineDiff = previous ? ws.diff(previous.revision) : null;
  const reported = options.paths ?? (options.since ? ws.diff(options.since) : null);
  const pendingDigest = paths => hash(paths.map(path => [path, existsSync(ws.local(path)) &&
    (path === entry.spec ? specDigest(entry, activeSpec(ws.read(path).toString())) : hash(ws.read(path)))]));
  const pending = list(previous?.pending);
  const candidates = new Set([...(baselineDiff ?? []), ...pending]);
  if (pending.length && previous.pendingHash === pendingDigest(pending)) for (const path of pending) candidates.delete(path);
  const inspectPaths = new Set([...candidates, ...list(reported)]);
  const changed = new Set(), affected = new Set();
  const hashes = { ...previous?.groups, index: fingerprint };
  const full = !!options.full || !baselineDiff;
  const isNew = !previous;
  const indexChanged = previous?.groups.index !== fingerprint;
  if (indexChanged) {
    changed.add(index);
    for (const path of registryPaths) if (candidates.has(path)) changed.add(path);
  }
  const rules = new Set(entry.journey.flatMap(s => s.contracts));
  if (entry.contracts.length !== new Set(entry.contracts).size || !rules.size ||
      [...rules].some(rule => !entry.contracts.includes(rule)) || entry.contracts.some(rule => !rules.has(rule)))
    issue('error', 'contract-coverage', '规则编号必须唯一，并且至少关联一个流程步骤', index);
  const archives = evidence.map(item => ({ item, delta: /^[a-f0-9]{7,40}$/.test(item.revision) ? ws.diff(item.revision) : null }));
  let indirect = list(previous?.indirect), graph;
  const productionPaths = [...roles.implementation, ...indirect];
  // An approved production change can leave older playtests stale indefinitely.
  // Cache only the resulting paths, so routine edits need not replay that comparison.
  const savedChanges = previous?.evidenceChanges ?? {};
  const checkCode = !!options.since || archives.some(({item, delta}) =>
    !Array.isArray(savedChanges[item.id]) && delta?.some(path => productionPaths.includes(path)));
  for (const [role, files] of Object.entries(roles)) {
    const code = role === 'implementation';
    if (!full && !indexChanged && !(code && checkCode) &&
        !(code ? productionPaths : files).some(path => inspectPaths.has(path))) continue;
    const paths = files.filter(path => {
      try { ws.read(path); return true; }
      catch (e) { issue('error', 'missing-file', '无法读取来源 ' + path + ' ' + e.message, path); changed.add(path); return false; }
    });
    if (code) {
      graph = production(ws, entry, paths, issue, options.full || options.since);
      indirect = graph.indirect;
      Object.assign(hashes, graph.hashes);
      if (isNew || ['implementation', 'dependencies'].some(k => hashes[k] !== previous.groups[k])) {
        const touched = baselineDiff ? graph.changes(previous.revision, [...candidates]) : [];
        const dirty = pending.filter(path => candidates.has(path) && productionPaths.includes(path));
        for (const path of touched.length || dirty.length ? [...touched, ...dirty] : [...files, ...indirect]) changed.add(path);
      }
      if (hashes.parameters !== previous?.groups.parameters) for (const path of graph.params) changed.add(path);
    } else {
      hashes[role] = verifyLinks(ws, entry, role, paths, issue);
      if (previous?.groups[role] !== hashes[role]) {
        const touched = paths.filter(path => candidates.has(path));
        for (const path of !isNew && touched.length ? touched : files) changed.add(path);
      }
    }
  }
  const drift = groups.filter(key => previous?.groups[key] !== hashes[key]);
  const tuningOnly = drift.length === 1 && drift[0] === 'parameters';
  if (isNew) issue('review', 'missing-review', '尚无此功能的复核基准', checkpoint);
  else if (drift.length && !tuningOnly)
    issue('review', 'drift', '复核后已有变化 ' + drift.join(', '), sorted(changed)[0], { groups: drift });
  const scope = comparisonScope(ws, entry, graph, options.since, reported, indexPaths, fingerprint);
  const specific = new Set([...changed, ...scope.filter(path => direct.includes(path) || indirect.includes(path) || indexPaths.includes(path))]);
  if (graph) for (const ref of graph.affected([...specific])) affected.add(fileOf(ref));
  const all = indexPaths.some(path => specific.has(path)) || specific.has(entry.spec) || specific.has(entry.contractFile);
  const steps = entry.journey.filter(step => all || [...step.code, ...step.tests, ...step.proof].some(ref =>
    specific.has(fileOf(ref)) || affected.has(fileOf(ref))));
  const evidenceChanges = {};
  const evidenceState = archives.map(({ item, delta }) => {
    const changed = !delta ? [] : graph ? graph.changes(item.revision, delta) : list(savedChanges[item.id]);
    if (delta?.some(path => roles.implementation.includes(path) || indirect.includes(path))) evidenceChanges[item.id] = changed;
    const archive = new Set([...roles.proof, ...list(item.sources).filter(s => s.role !== 'spec').map(s => s.path)]);
    const archiveChanged = list(delta).filter(path => archive.has(path) && !productionPaths.includes(path));
    return { id: item.id, revision: item.revision, state: delta === null ? 'unknown' : changed.length ? 'changed' : 'unchanged',
      changed, archiveChanged };
  });
  const advisories = graph?.advisory(reported ?? [...candidates]) ?? [];
  const dirty = new Set(ws.diff(ws.head) ?? []);
  const overlay = [...direct, ...indirect].filter(path => dirty.has(path));
  const status = statusOf(issues);
  const reviewPaths = sorted(changed);
  return { id, status, inputDigest: hash(hashes), risk: status === 'ok' ? tuningOnly ? 'tuning' : 'none' : status, issues,
    affectedRules: sorted(steps.flatMap(step => step.contracts)), implementation: sorted(steps.flatMap(step => step.code)),
    tests: steps.length ? sorted([entry.contractFile, ...steps.flatMap(step => step.tests)]) : [],
    proof: sorted(steps.flatMap(step => step.proof)), evidence: steps.length ? entry.evidence : [], evidenceState, advisories,
    review: { paths: reviewPaths, fingerprint: full && status !== 'error' ? hash([id, hashes, reviewPaths]) : null },
    candidate: { version: 1, feature: id, revision: ws.head, groups: hashes, indirect, pending: overlay, pendingHash: pendingDigest(overlay),
      ...(Object.keys(evidenceChanges).length && { evidenceChanges }) } };
}

async function examine({ root = process.cwd(), feature, since, paths, knowledge, full = false, headChanges } = {}) {
  const stats = { filesRead: 0, parsedFiles: 0, dependencyFiles: 0 };
  const issues = [], features = [], candidates = new Map();
  let changed = [];
  try {
    const ws = workspace(root, stats, headChanges);
    if (paths && (!Array.isArray(paths) || paths.some(p => typeof p !== 'string'))) throw Error('变更路径需要字符串数组');
    if (paths && since) throw Error('指定路径与指定比较版本只能选一种');
    const delta = paths ?? ws.diff(since ?? 'HEAD');
    if (since && !delta) throw Error('无法读取指定的 Git 差异 ' + since);
    changed = sorted(delta ?? []);
    const ids = knowledge ? [knowledge.feature] : feature ? [feature] :
      readdirSync(ws.local(directory)).filter(name => /^[\w-]+\.json$/.test(name)).map(name => name.slice(0, -5)).sort();
    if (!ids.length) throw Error('未登记任何功能知识索引');
    for (const id of ids) {
      const current = [];
      try {
        if (!/^[\w-]+$/.test(id)) throw Error('无效功能编号 ' + id);
        const entry = knowledge ?? ws.json(directory + '/' + id + '.json');
        if (entry.feature !== id || (feature && feature !== id)) throw Error('功能编号与索引不符 ' + id);
        const { candidate, ...result } = inspect(ws, entry, { since, paths, full }, current);
        candidates.set(id, candidate);
        features.push(result);
        if (!since && !paths) changed = sorted([...changed, ...result.review.paths]);
      } catch (e) {
        current.push({ feature: id, severity: 'error', code: 'invalid-entry', message: e.message });
        features.push({ id, status: 'error', risk: 'error', affectedRules: [], implementation: [], tests: [], proof: [],
          evidence: [], evidenceState: [], advisories: [], issues: current, review: { paths: [], fingerprint: null } });
      }
      issues.push(...current);
    }
  } catch (e) { issues.push({ severity: 'error', code: 'invalid-input', message: e.message }); }
  const status = statusOf(issues);
  return { report: { status, exitCode: { ok: 0, review: 2, error: 1 }[status], changed, features, issues, stats }, candidates };
}

export async function checkMaintenance(options) {
  return (await examine(options)).report;
}

export async function reviewMaintenance({ root, feature, reviewed, paths, fingerprint } = {}) {
  if (!feature || reviewed !== true || !Array.isArray(paths) || !fingerprint) throw Error('需要功能编号、复核路径、指纹和明确复核确认');
  const { report, candidates } = await examine({ root, feature, full: true });
  const current = report.features[0]?.review;
  if (report.status === 'error' || !current?.fingerprint) throw Error('必须先修复引用 ' + report.issues[0]?.message);
  if (fingerprint !== current.fingerprint || JSON.stringify(sorted(paths)) !== JSON.stringify(current.paths))
    throw Error('复核路径或指纹已变化，请重新检查');
  const baseline = candidates.get(feature);
  const target = resolve(root ?? process.cwd(), directory, feature + '.review.json');
  const staging = target + '.' + process.pid + '.tmp';
  writeFileSync(staging, JSON.stringify(baseline, null, 2) + '\n', { flag: 'wx' });
  renameSync(staging, target);
  return baseline;
}
