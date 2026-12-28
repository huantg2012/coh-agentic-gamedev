// Resolve ownership without starting Git, hashing assets, running game code or
// replaying reviews. Only the caller knows which Git range needs attention.
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, posix, sep } from 'node:path';

const roles = ['data','code','spec','decision','test','art','audio','doc'];
const risks = ['high','medium','low'];
const unique = values => [...new Set(values)].sort();
const hasWildcard = name => /[*?]/.test(name);

function relative(value) {
  if (typeof value !== 'string' || !value || /[\\\0]/.test(value) || /^[A-Za-z]:/.test(value) ||
      value.split('/').some(part => !part || part === '..' || part === '.')) {
    throw Error(`无效的项目相对路径 ${JSON.stringify(value)}`);
  }
  return value;
}

// Match the atlas vocabulary: * and ? are component-local, **/ may also
// stand for zero directories. Never pass a path through a shell.
function glob(pattern) {
  const tokens = pattern.match(/\*\*\/|\*\*|\*|\?|./gu);
  return new RegExp('^' + tokens.map(t => {
    if (t === '**/') return '(?:.*/)?';
    if (t === '**') return '.*';
    if (t === '*') return '[^/]*';
    if (t === '?') return '[^/]';
    return /[.+\\^${}()|[\]]/.test(t) ? '\\' + t : t;
  }).join('') + '$', 'u');
}

function matcher(patterns) {
  if (!Array.isArray(patterns)) throw Error('路径规则必须为数组');
  const fixed = new Set(), wildcards = [];
  for (const pattern of patterns) {
    relative(pattern);
    if (hasWildcard(pattern)) wildcards.push(glob(pattern));
    else fixed.add(pattern);
  }
  return path => fixed.has(path) || wildcards.some(re => re.test(path));
}

function compile(rule) {
  if (!rule.include?.length) throw Error(`${rule.id} 缺少 include`);
  const includes = matcher(rule.include), excludes = matcher(rule.exclude ?? []);
  return {...rule, matches: path => includes(path) && !excludes(path)};
}

function ownershipRules(config, features) {
  if (config.version !== 1) throw Error('ownership.json 仅支持 version 1');
  const ids = new Set(), known = new Set(features.map(f => f.id));
  return config.rules.map(rule => {
    const {id, primary, related = [], reason, risk, role} = rule;
    if (!id || ids.has(id)) throw Error(`归属规则缺少或重复 ID ${id}`);
    ids.add(id);
    if (!reason?.trim()) throw Error(`${id} 缺少归属理由`);
    if (risk && !risks.includes(risk)) throw Error(`${id} 风险等级无效`);
    if (role && !roles.includes(role)) throw Error(`${id} 来源角色无效`);
    const owners = unique([primary,...related]);
    for (const owner of owners) if (!known.has(owner)) throw Error(`${id} 引用了未知功能 ${owner}`);
    // A new domain must stay visible. Wide discovery patterns belong to watch
    // or inventory, never to a blanket owner for all gameplay or all data.
    for (const pattern of rule.include) {
      const family = posix.basename(pattern).split('.')[0];
      if (hasWildcard(pattern.split('/')[0]) ||
          (/^(src|data|tools|docs|src\/systems|src\/ui\/dom)\/[*?]/.test(pattern) && !/[a-z0-9]/i.test(family)))
        throw Error(`${id} 归属范围过宽，请按实际模块拆分 ${pattern}`);
    }
    return compile({...rule, owners});
  });
}

function contexts(root) {
  const dir = join(root,'docs/game-state');
  const read = name => JSON.parse(readFileSync(join(dir,relative(name)),'utf8'));
  const atlas = read('atlas.json');
  const features = atlas.featureFiles.flatMap(read);
  const knowledge = existsSync(join(dir,'knowledge')) ?
    readdirSync(join(dir,'knowledge')).filter(p => /^[\w-]+\.json$/.test(p)).sort().map(p => {
      const item = read('knowledge/' + p);
      return {...item, id:item.feature ?? item.id};
    }) : [];
  const config = existsSync(join(dir,'ownership.json')) ? read('ownership.json') : {version:1,rules:[]};
  const rules = ownershipRules(config,features);
  const inventory = (atlas.inventory ?? []).map(x => ({...compile(x), files:[], unowned:[]}));
  const watch = (config.watch ?? []).map(compile);
  if (watch.some(w => w.id === 'shared' && w.include.some(hasWildcard)))
    throw Error('共享基础设施必须逐项列出，不能匹配尚未检查的新文件');
  return {atlas, features, knowledge, inventory, rules, watch, read};
}

// A screenshot may substantiate several features. An evidence link on its
// own does not assert that those features own the tested gameplay module.
function sourceIndex({atlas,features,read}) {
  const sources = new Map(), linked = new Map(), evidenceOwners = new Map();
  function add(index, source, id, origin) {
    const path = relative(source.path);
    if (!index.has(path)) index.set(path,{owners:new Set(), roles:new Set(), origin});
    const item = index.get(path);
    item.owners.add(id);
    if (source.role) item.roles.add(source.role);
  }
  for (const feature of features) {
    for (const source of feature.sources ?? []) add(sources,source,feature.id,'feature');
    for (const id of feature.evidence ?? []) {
      if (!evidenceOwners.has(id)) evidenceOwners.set(id,[]);
      evidenceOwners.get(id).push(feature.id);
    }
  }
  for (const rule of atlas.constraints ?? []) {
    if (rule.source) for (const id of rule.featureIds ?? []) add(linked,{role:'decision',...rule.source},id,'decision');
  }
  for (const evidence of atlas.evidenceFile ? read(atlas.evidenceFile) : []) {
    for (const source of evidence.sources ?? []) {
      if (!/^(docs|tools)\//.test(source.path)) continue;
      for (const id of evidenceOwners.get(evidence.id) ?? []) add(linked,source,id,'evidence');
    }
  }
  return {sources, linked};
}

// Enumerate only configured roots, once. Never traverse watch-only paths
// such as the tens of thousands of images under docs/qa for a map refresh.
function discover(root, declarations, sources, linked) {
  const paths = new Set([...sources.keys(),...linked.keys()]), roots = new Set();
  for (const rule of declarations) {
    for (const pattern of rule.include) {
      if (!hasWildcard(pattern)) {
        if (existsSync(join(root,pattern))) paths.add(pattern);
        continue;
      }
      const parts = pattern.split('/');
      const fixed = parts.slice(0,parts.findIndex(hasWildcard)).join('/');
      if (!fixed) throw Error(`扫描需要具体目录 ${pattern}`);
      roots.add(fixed);
    }
  }
  function walk(dir) {
    const full = join(root,dir);
    if (!lstatSync(full,{throwIfNoEntry:false})?.isDirectory()) return;
    for (const entry of readdirSync(full,{withFileTypes:true})) {
      if (entry.name === '.git' || entry.name === 'node_modules' || entry.isSymbolicLink()) continue;
      const path = dir + '/' + entry.name;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && declarations.some(d => d.matches(path))) paths.add(path);
    }
  }
  for (const dir of roots) {
    let parent = posix.dirname(dir);
    while (parent !== '.' && !roots.has(parent)) parent = posix.dirname(parent);
    if (parent === '.') walk(dir);
  }
  return paths;
}

function inferredRole(path) {
  if (/\.(png|webp|jpe?g|svg|gif|glb|gltf|webm|mp4)$/i.test(path)) return 'art';
  if (/\.(wav|mp3|ogg|m4a|flac)$/i.test(path)) return 'audio';
  if (path.startsWith('docs/specs/')) return 'spec';
  if (path.startsWith('docs/')) return 'doc';
  if (path.startsWith('tools/qa/') || /\.(test|spec)\.[cm]?[jt]s$/.test(path)) return 'test';
  if (path.endsWith('.csv')) return 'data';
  return 'code';
}

function riskFor(path, role) {
  if (/^docs\/(art|qa)\//.test(path) || ['art','audio','doc'].includes(role)) return 'low';
  if (/^(tools\/qa|src\/(dev|gym|arsenal))\//.test(path) || role === 'test' || /(-styles\.ts|\.css)$/.test(path)) return 'medium';
  return 'high';
}

function groupFor(path) {
  const parts = path.split('/');
  if (path.startsWith('docs/art/')) return parts.slice(0,3).join('/');
  if (path.startsWith('docs/qa/artifacts/')) return parts.slice(0,4).join('/');
  if (path.startsWith('docs/qa/')) return 'docs/qa';
  if (path.startsWith('tools/qa/')) return 'tools/qa';
  if (path.startsWith('data/arsenal-')) return '策划表 · 武器、护具与工具';
  if (path.startsWith('data/')) return '策划表 · 其他';
  if (path.startsWith('src/ui/dom/')) return '界面组件';
  if (path.startsWith('src/dev/') || path.startsWith('src/gym/')) return '开发和试验入口';
  if (path.startsWith('src/generated/')) return '派生代码';
  if (path.startsWith('src/generation/legacy-')) return '旧版地图恢复';
  return parts.slice(0,Math.min(parts.length-1,3)).join('/') || '入口';
}

/**
 * With no paths, list the indexed sources and the selected discovery sets.
 * With paths, include renamed/deleted inputs, but never enumerate the tree.
 * A missing file keeps its previous match and owners for change attribution.
 */
export function buildOwnership({root = process.cwd(), paths} = {}) {
  const context = contexts(root);
  const {atlas,features,knowledge,inventory,rules,watch} = context;
  const shared = watch.find(w => w.id === 'shared');
  const files = [];
  const requested = paths == null ? null : unique(paths);
  if (!requested || requested.length) {
    const {sources,linked} = sourceIndex(context);
    const all = requested ?? unique(discover(root,
      [...inventory,...rules.filter(r=>r.scan !== false),...watch.filter(w=>w.scan)],sources,linked));
    for (const path of all) {
      relative(path);
      const explicit = sources.get(path), reference = linked.get(path);
      const entries = inventory.filter(entry => entry.matches(path));
      const matched = rules.filter(rule => rule.matches(path));
      const scope = explicit ? 'source' : entries.length ? 'inventory' : reference ? 'source' : matched.length ? 'rule' : 'watch';
      if (scope === 'watch' && !watch.some(w => w.matches(path))) continue;
      const rule = matched.length === 1 ? matched[0] : undefined;
      const source = explicit ?? (entries.length ? undefined : reference);
      const match = source ? 'explicit' : rule ? 'rule' : matched.length ? 'ambiguous' : 'unowned';
      const owners = unique(source?.owners ?? matched.flatMap(r => r.owners));
      const primary = match === 'ambiguous' ? null : owners.length === 1 ? owners[0] :
        owners.includes(rule?.primary) ? rule.primary : null;
      const role = roles.find(r => source?.roles.has(r)) ?? rule?.role ?? inferredRole(path);
      const risk = !source && rule?.risk || riskFor(path,role);
      const file = join(root,path), info = lstatSync(file,{throwIfNoEntry:false});
      // Only named, in-repository aliases (such as compatibility launchers)
      // can resolve to a file. Discovery never follows directory symlinks.
      const alias = explicit && info?.isSymbolicLink() && existsSync(file) &&
        realpathSync(file).startsWith(realpathSync(root)+sep) && statSync(file).isFile();
      const status = info?.isFile() || alias ? match : 'missing';
      const row = {path, scope, status, match, owners, primary, role, risk, group:rule?.group ?? groupFor(path)};
      if (scope === 'watch' && shared?.matches(path)) {
        Object.assign(row,{shared:true, group:'共享基础设施', reason:shared.reason});
      }
      if (source) row.origin = source.origin;
      if (rule && !source) Object.assign(row,{rule:rule.id,reason:rule.reason});
      if (match === 'ambiguous') row.rules = matched.map(r => r.id).sort();
      files.push(row);
      if (status !== 'missing') for (const entry of entries) {
        entry.files.push(path);
        if (match === 'unowned' || match === 'ambiguous') entry.unowned.push(path);
      }
    }
  }
  return {version:1,atlas,features,knowledge,files,inventory:inventory.map(({matches,...record}) => record)};
}
