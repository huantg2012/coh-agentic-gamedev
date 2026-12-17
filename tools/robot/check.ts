import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { robotMethods, armorLevels, evidenceOnly, observations, acceptanceCriteria, inspectionStatus, isAcceptance, stageRequirements, checkDecisions, robotCheckPlan, structureGrades, type RobotCheck, type StructureList } from '../../src/dev/showroom/robot-workflow';
import type { Revision } from '../../src/dev/showroom/workflow';
const filled = (v: unknown) => typeof v === 'string' && !!v.trim();
const grade = (v: unknown) => typeof v === 'string' && Object.prototype.hasOwnProperty.call(structureGrades, v);
const read = (file: string | number) => JSON.parse(fs.readFileSync(file, 'utf8'));
const initialFile = (reviewer: string) => 'first-' + createHash('sha256').update(reviewer.trim()).digest('hex') + '.json';
function classified(stage: string, item: Pick<RobotCheck['omissions'][number], 'grade' | 'observation'>) {
  return evidenceOnly(stage)
    ? item?.grade === undefined && !!item?.observation && observations.includes(item.observation)
    : item?.observation === undefined && grade(item?.grade);
}
function validateFeatures(stage: string, items: RobotCheck['omissions']) {
  if (items.some((i) => !classified(stage, i) || (i.reference !== undefined && !filled(i.reference)) || ![i.id, i.location, i.basis].every(filled) || i.id !== i.id.trim()) ||
      new Set(items.map((i) => i.id)).size !== items.length)
    throw Error('每项需要唯一编号、位置、依据及' + (evidenceOnly(stage) ? '观察记录 observation，原画不定级。' : '模型特征等级 grade。'));
}

function validateList(stage: string, list: StructureList) {
  if (!filled(list?.maker) || !filled(list.scope) || !filled(list.origin) ||
      !Array.isArray(list.items) || !list.items.length ||
      list.items.some((i) => !filled(i?.baseline) || !filled(i.tolerance)) ||
      !Array.isArray(list.upstream) || list.upstream.some((id) => !filled(id) || !/^[a-z0-9_-]+$/i.test(id)) ||
      !Array.isArray(list.changes) || list.changes.some((c) => !filled(c?.id) || !filled(c.reason)))
    throw Error('清单需要制作人、范围、原始来源、上游稿件、变更说明和逐项基准与容差。');
  validateFeatures(stage, list.items);
  if ((stage === 'multiview' || list.prompts !== undefined) && (!Array.isArray(list.prompts) || !list.prompts.length ||
      list.prompts.some((p) => ![p?.views, p?.inputs, p?.prompt].every(filled))))
    throw Error('请按生成顺序记录每次的视图、输入顺序与提示词。');
  if ((stage === 'proportions' || list.dimensions !== undefined) && (!Array.isArray(list.dimensions) || !list.dimensions.length ||
      list.dimensions.some((d) => ![d?.name, d?.value, d?.unit, d?.basis, d?.drives].every(filled))))
    throw Error('请登记参数化尺寸表，包含参数名、数值或区间、单位、依据与驱动对象。');
  return list;
}

// Compare only the declared inputs. A local study can branch from an earlier assembly.
function checkContinuity(base: string, row: Revision, list: StructureList) {
  if (!list.upstream.length && row.stage !== 'analysis' && row.stage !== 'survey') throw Error('请指明本次实际采用的 v2 基准稿。');
  const current = new Map(list.items.map((i) => [i.id, i]));
  const changes = new Set(list.changes.map((c) => c.id));
  const upstream = new Map<string, Revision>();
  for (const id of list.upstream) {
    const dir = path.join(path.dirname(base), id);
    const prior: Revision = read(path.join(dir, 'record.json'));
    if (dir === base || prior.model !== row.model || prior.pipeline !== row.pipeline)
      throw Error('上游必须是同一机器人和流程的另一稿。');
    upstream.set(id, prior);
    const previous = validateList(prior.stage, read(path.join(dir, 'structures.json')));
    for (const old of previous.items) {
      const item = current.get(old.id);
      const revised = old.grade && (item?.grade !== old.grade || item.reference !== old.reference);
      if ((!item || revised || item.baseline !== old.baseline || item.tolerance !== old.tolerance) &&
          !changes.has(old.id))
        throw Error('请说明结构缺失、改级、基准或容差变化 ' + id + ' / ' + old.id);
    }
  }
  return upstream;
}

// Only traverse required earlier stages. Extra references (including prior drafts
// of this stage) are used for continuity, never as a replacement for an input.
type Sources = Record<string, string[]>;
type Inspection = Pick<Revision, 'structures' | 'checks' | 'inspectionIssues'> & { sources?: Sources };

// Inspect the GLB JSON chunk without loading vertex buffers. Empty nodes locate unresolved regions.
function modelIssues(file: string, list: StructureList) {
  const fd = fs.openSync(file, 'r');
  try {
    const header = Buffer.alloc(20);
    fs.readSync(fd, header);
    const size = header.readUInt32LE(12);
    if (header.toString('ascii', 0, 4) !== 'glTF' || header.toString('ascii', 16, 20) !== 'JSON' ||
        size > fs.fstatSync(fd).size - 20) return ['缺少 GLB 节点清单'];
    const json = Buffer.alloc(size);
    fs.readSync(fd, json);
    const glb = JSON.parse(json.toString());
    const known = new Map(list.items.map((i) => [i.id, i.grade]));
    const found = new Set<string>();
    const issues: string[] = [];
    const seen = new Set<number>();
    const visit = (index: number) => {
      if (seen.has(index)) return;
      seen.add(index);
      const node = glb.nodes[index];
      const id = node.extras?.featureId;
      if (id !== undefined || node.mesh !== undefined) {
        const level = known.get(id);
        if (!level) issues.push('模型节点缺少有效特征编号 ' + (node.name ?? index));
        else if ((level === 'U' || level === 'X') !== (node.mesh === undefined))
          issues.push(id + ' 仅 U、X 使用空节点，其余特征须关联实体');
        else found.add(id);
      }
      for (const child of node.children ?? []) visit(child);
    };
    for (const root of glb.scenes[glb.scene ?? 0].nodes) visit(root);
    for (const id of known.keys()) if (!found.has(id)) issues.push('模型缺少特征 ' + id);
    return issues;
  } catch {
    return ['无法读取 GLB 特征映射 ' + path.basename(file)];
  } finally {
    fs.closeSync(fd);
  }
}

function inspectStage(base: string, row: Revision, list: StructureList, cache = new Map<string, Inspection>()) {
  const upstream = checkContinuity(base, row, list);
  const required = stageRequirements(row.stage);
  // Existing two-part surveys keep their original files and independent reviews.
  const splitSurvey = row.stage === 'multiview' && ![...upstream.values()].some((r) => r.stage === 'survey');
  const inputs: string[] = splitSurvey ? ['analysis', 'camera'] : required.inputs;
  const outputs = [...required.outputs];
  if (isAcceptance(row)) {
    for (const key of ['section', 'exploded', 'dimensions']) if (list.proofs?.[key]) outputs.push(key);
  }
  const issues: string[] = [];
  const sources: Sources = {};
  const missing = new Set<string>(inputs);
  for (const [id, prior] of upstream) {
    const dir = path.join(path.dirname(base), id);
    // Ordinary reference plates can be cited too, but cannot replace a required proof.
    for (const { file } of prior.files) {
      const asset = path.join(dir, file);
      if (path.basename(file) === file && fs.existsSync(asset) && fs.lstatSync(asset).isFile())
        (sources.upstream ??= []).push(id + '/' + file);
    }
    if (!inputs.some((stage) => stage === prior.stage)) continue;
    missing.delete(prior.stage);
    const inspection = readInspection(dir, prior, cache);
    if (inspectionStatus({ ...prior, ...inspection }) !== '可继续') issues.push(id + ' 未通过独立核对');
    if (!prior.files.some((f) => fs.existsSync(path.join(dir, f.file)))) issues.push(id + ' 缺少上游产物');
    for (const [key, refs] of Object.entries(inspection.sources ?? {})) {
      if (key !== 'upstream') (sources[key] ??= []).push(...refs);
    }
  }
  if (row.stage === 'assembly' && new Set(sources.massModel).size > 1)
    issues.push('内骨骼与外装甲未使用同一版参数化主模型，请先统一基准并复核受影响的接口');
  for (const stage of missing) issues.push('缺少上游稿件 ' + stage);
  for (const key of outputs) {
    const format = key === 'model' || key.endsWith('Model') ? /^[\w-]+\.glb$/i : /^[\w-]+\.(png|webp|jpe?g)$/i;
    const candidates = row.files.filter((f) => format.test(f.file));
    const name = list.proofs?.[key] ?? (candidates.length === 1 ? candidates[0]!.file : undefined);
    if (!name || !candidates.some((f) => f.file === name) || !fs.existsSync(path.join(base, name)) ||
        !fs.lstatSync(path.join(base, name)).isFile()) {
      issues.push('缺少或未指定本稿证据 ' + key);
    } else sources[key] = [path.basename(base) + '/' + name];
  }
  if ((row.stage === 'analysis' || row.stage === 'survey') && list.proofs?.original !== row.files[0]?.file)
    issues.push('第一张须为干净原件，指定 proofs.original 和 proofs.annotated');
  if ((row.stage === 'analysis' || row.stage === 'survey') && sources.original?.[0] === sources.annotated?.[0])
    issues.push('原件和标注层必须分开归档');
  if (row.stage === 'survey' && sources.original?.[0] === sources.cameraMatch?.[0])
    issues.push('原件不能充当相机试配图');
  if (row.stage === 'proportions' && sources.axes?.[0] === sources.overlay?.[0])
    issues.push('轴线图和原画机位叠图必须分开归档');
  if (!evidenceOnly(row.stage)) {
    // A derived view or model projection cannot be promoted to a primary source.
    for (const item of list.items) {
      if (item.grade === 'D' && !sources.original?.includes(item.reference ?? ''))
        issues.push(item.id + ' 直接还原需引用已核对的 01 原件路径');
    }
    for (const { file } of row.files) {
      if (/^[\w-]+\.glb$/i.test(file) && fs.existsSync(path.join(base, file)))
        issues.push(...modelIssues(path.join(base, file), list));
    }
  }
  for (const key of Object.keys(sources)) sources[key] = [...new Set(sources[key])];
  return { sources, inspectionIssues: issues };
}

function printRequirements(stage: string) {
  const { inputs, outputs } = stageRequirements(stage);
  if (inputs.length) console.log('引用阶段', inputs.join('、'));
  if (outputs.length) console.log('本稿证据', outputs.join('、'));
  if (stage === 'multiview') console.log('清单 prompts 记录 views、inputs、prompt。已有分开核对的 analysis、camera 稿件可共同作为 01。');
  if (stage === 'shell') console.log('外观核对者逐级提交 acceptance.layers 的 primary、secondary、tertiary 结论及对应图证。');
  if (stage === 'fidelity') console.log('整机核对在 audit 中分别记录', acceptanceCriteria.map(([id]) => id).join('、'));
  if (stage === 'proportions') console.log('尺寸表 dimensions 记录 name、value、unit、basis、drives。GLB 节点通过 extras.featureId 关联清单。');
  if (isAcceptance({ pipeline: 'robot-v2', stage })) {
    for (const [id, title, track, criterion, proofs] of acceptanceCriteria)
      console.log(track, id, title, criterion, proofs.join(' / '));
  }
}

function validateAcceptance(check: RobotCheck, sources: Sources, stage: string) {
  const report = check.acceptance;
  if (!report || !['visual', 'mechanical'].includes(report.track) || !Array.isArray(report.criteria))
    throw Error('分总成独立核对需要独立核对方向和分项结论。');
  if (stage === 'shell' && report.track === 'visual') {
    for (const key of Object.keys(armorLevels) as (keyof typeof armorLevels)[]) {
      if (!filled(report.layers?.[key]) || !sources[key]?.every((file) => check.evidence.includes(file)))
        throw Error(armorLevels[key] + '须单独记录判断并引用本稿对应图件');
    }
  }
  const required = acceptanceCriteria.filter(([, , track]) => track === report.track);
  if (report.criteria.length !== required.length) throw Error('每位核对者应分别提交本方向的两项验收。');
  for (const [id, title, , , proofs] of required) {
    const result = report.criteria.find((item) => item?.id === id);
    if (!result || !filled(result.finding) || !['符合', '偏差', '缺证'].includes(result.outcome) ||
        !Array.isArray(result.evidence) || !result.evidence.length ||
        !result.evidence.every((file) => check.evidence.includes(file)))
      throw Error(title + '需要单独的判定、说明与证据。');
    if (result.outcome === '符合' && !proofs.every((key) =>
      sources[key]?.length && sources[key]!.every((ref) => result.evidence.includes(ref))))
      throw Error(title + '缺少指定证据 ' + proofs.join(' / '));
    if (result.outcome !== '符合' && check.status === '可继续')
      throw Error(title + '尚未符合标准，不能记为可继续。');
    if (result.outcome === '偏差' && check.status !== '需修正') throw Error(title + '存在偏差，应记为需修正。');
  }
}

function reviewSources(base: string, sources: Sources): Sources {
  const prefix = path.basename(base) + '/';
  return Object.fromEntries(Object.entries(sources).map(([key, names]) =>
    [key, names.map((name) => name.startsWith(prefix) ? name.slice(prefix.length) : name)]));
}

function validate(check: RobotCheck, row: Revision, list: StructureList | undefined, sources: Sources) {
  if (!list || !filled(check?.reviewer) || check.reviewer.trim() === list.maker.trim())
    throw Error('须先登记结构清单，并由未参与制作的独立 Agent 核对。');
  if (!checkDecisions.includes(check.status) || !Number.isFinite(Date.parse(check.date)) ||
      ![check.reference, check.conflicts, check.finding, check.action, check.continuity].every(filled))
    throw Error('需要结论、日期、独立依据、冲突审查、初判和处理意见。');
  if (!Array.isArray(check.evidence) || !check.evidence.length ||
      !check.evidence.every((file) => row.files.some((asset) => asset.file === file) || Object.values(sources).some((refs) => refs.includes(file))))
    throw Error('请指定本稿文件名或已引用的上游证据路径。');
  const expected = new Map(list.items.map((i) => [i.id, i.grade ?? i.observation]));
  if (!Array.isArray(check.results) || check.results.length !== expected.size ||
      check.results.some((r) => !classified(row.stage, r) || !expected.has(r.id) || !filled(r.comparison) || !filled(r.delta) ||
        !['符合', '偏差', '缺证'].includes(r.outcome)) ||
      new Set(check.results.map((r) => r.id)).size !== expected.size)
    throw Error('须逐项核对结构编号，写明独立观察或定级、测量对照和判断。');
  if (!Array.isArray(check.omissions)) throw Error('请列明清单外遗漏，确认无遗漏时填空数组。');
  validateFeatures(row.stage, [...list.items, ...check.omissions]);
  if (check.status === '可继续' && (check.omissions.length || check.results.some((r) =>
      r.outcome !== '符合' || (r.grade ?? r.observation) !== expected.get(r.id) || r.grade === 'X')))
    throw Error('存在漏项、偏差、缺证、分级不一致或未决冲突，不能记为可继续。');
  if (row.stage === 'fidelity' && !acceptanceCriteria.every(([id]) => filled(check.audit?.[id])))
    throw Error('整机验收须分别记录原画还原度、机械合理性、硬表面质量和证据可信度。');
  if (check.status === '可继续' && !isAcceptance(row) && !['analysis', 'camera'].includes(row.stage)) {
    const proofs = [...stageRequirements(row.stage).outputs];
    if (['multiview', 'proportions', 'fidelity'].includes(row.stage)) proofs.push('original');
    if (row.stage === 'fidelity') proofs.push('assembledModel', 'fit');
    for (const key of proofs) {
      const refs = sources[key] ?? [];
      if (!refs.length || !refs.every((ref) => check.evidence.includes(ref)))
        throw Error('独立核对须引用对应证据 ' + key);
    }
  }
  if (isAcceptance(row)) validateAcceptance(check, sources, row.stage);
  return check;
}

// Scope caching to a single archive read so a later correction is immediately visible.
export function readInspection(base: string, row: Revision, cache = new Map<string, Inspection>()): Inspection {
  const cached = cache.get(base);
  if (cached) return cached;
  const result = inspectRevision(base, row, cache);
  cache.set(base, result);
  return result;
}

function inspectRevision(base: string, row: Revision, cache: Map<string, Inspection>): Inspection {
  if (!robotCheckPlan(row.pipeline, row.stage)) return {};
  const file = path.join(base, 'structures.json');
  const structures = fs.existsSync(file) ? validateList(row.stage, read(file)) : undefined;
  const { sources, inspectionIssues } = structures ? inspectStage(base, row, structures, cache) :
    { sources: {}, inspectionIssues: [] };
  const refs = reviewSources(base, sources);
  const checks = fs.readdirSync(base)
    .filter((name) => /^check-[a-f0-9-]+\.json$/.test(name))
    .map((name) => validate(read(path.join(base, name)), row, structures, refs))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!isAcceptance(row)) return { structures, checks, inspectionIssues, sources };
  if (new Set(checks.map((c) => c.reviewer.trim())).size !== checks.length)
    inspectionIssues.push('核对者重复，须独立核对');
  for (const check of checks) {
    const file = path.join(base, initialFile(check.reviewer));
    const first = fs.existsSync(file) ? read(file) : undefined;
    if (!first || first.track !== check.acceptance?.track || first.finding !== check.finding)
      inspectionIssues.push('初判缺失或不一致 ' + check.reviewer);
  }
  return { structures, checks, inspectionIssues, sources };
}

function run([target, flag, who]: string[]) {
  if (!target || !/^[a-z0-9_-]+$/i.test(target) || (flag && !['--list', '--blind', '--first', '--reveal', '--save'].includes(flag)))
    throw Error('用法：node --import tsx tools/robot/check.ts <阶段标识或稿件目录名> [--list|--blind|--first|--reveal 核对者|--save]');
  const plan = robotCheckPlan('robot-v2', target);
  if (plan && !flag) {
    console.log('先读 docs/dev/robot-v2.md。每稿交给全新上下文的独立 Agent。', evidenceOnly(target) ? observations : structureGrades);
    console.log(plan.join('\n'));
    printRequirements(target);
    for (const { method, checks } of robotMethods(target)) console.log([...method, ...checks].join('\n'));
    return;
  }
  const base = path.resolve('docs/art/workshop', target);
  const row: Revision = read(path.join(base, 'record.json'));
  const rules = robotCheckPlan(row.pipeline, row.stage);
  if (!row.model.startsWith('robot/') || !rules) throw Error('仅支持机器人 v2 稿件。');
  if (flag === '--blind') {
    // Deliberately omit notes, the maker's classifications and previous findings.
    const manual = fs.readFileSync(new URL('../../docs/dev/robot-v2.md', import.meta.url), 'utf8');
    const end = manual.indexOf('\n## 机器人 01 的专项检查');
    if (end < 0) throw Error('请先确认手册通用章节的范围。');
    console.log(manual.slice(0, end));
    console.log(row.model, row.stage, rules[0], rules[2]);
    printRequirements(row.stage);
    for (const { method, checks } of robotMethods(row.stage)) console.log(method[0], checks[0], checks[2]);
    if (isAcceptance(row)) {
      console.log('分总成独立核对 初判还需指定 track。两位核对者都保存初判后，用 --reveal 核对者标识 查看清单。');
    }
    console.log('只打开调度者指定的原件与无标注产物。用 --first 保存 reviewer 和 finding 后再查结构清单。');
    return;
  }
  const { structures, checks, inspectionIssues, sources: paths = {} } = readInspection(base, row);
  const sources = reviewSources(base, paths);
  const acceptance = isAcceptance(row);
  const firsts = acceptance ? fs.readdirSync(base).filter((n) => /^first-[a-f0-9]+\.json$/.test(n))
    .map((n) => read(path.join(base, n))) : [];
  const both = ['visual', 'mechanical'].every((t) => firsts.some((f) => f.track === t));
  if (flag === '--reveal') {
    if (!acceptance || !both || !firsts.some((f) => f.reviewer === who))
      throw Error('仅在双初判齐备后向本稿核对者开放清单。');
    console.log(JSON.stringify({ structures, sources }, null, 2));
    return;
  }
  if (!flag) {
    if (acceptance && (!both || (checks?.length ?? 0) < 2)) {
      console.log('分总成独立核对', structures ? both ? '等待两份终判，核对者用 --reveal 查看清单' : '等待双初判' : '待标注');
      return;
    }
    console.log(row.model, row.stage, row.title, rules.join('\n'));
    console.log(row.files.map((f) => f.file), structures ?? '待标注', sources, inspectionIssues);
    if (isAcceptance(row)) {
      console.log('分总成独立核对 汇总', inspectionStatus({ ...row, structures, checks, inspectionIssues }) ?? '待标注', inspectionIssues);
      console.dir(checks, { depth: null });
    } else console.log(checks?.[0] ?? '待核对');
    return;
  }
  const input = read(0);
  const write = (name: string, data: unknown) => {
    const out = path.join(base, name);
    fs.writeFileSync(out, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
    console.log(out);
  };
  if (flag === '--list') {
    const { inspectionIssues } = inspectStage(base, row, validateList(row.stage, input));
    if (inspectionIssues.length) throw Error(inspectionIssues.join('\n'));
    return write('structures.json', input);
  }
  const { status, reference, evidence, action, reviewer, conflicts, results, omissions, continuity } = input;
  if (!structures || !filled(reviewer) || reviewer.trim() === structures.maker.trim())
    throw Error('请先登记清单，再由独立核对者提交初判。');
  const first = initialFile(reviewer);
  if (flag === '--first') {
    if (!filled(input.finding)) throw Error('初判不得为空。');
    const track = isAcceptance(row) ? input.track : undefined;
    if (isAcceptance(row) && !['visual', 'mechanical'].includes(track)) throw Error('分总成初判须标明核对方向。');
    if (acceptance && firsts.some((f) => f.track === track)) throw Error('本方向初判已锁定，修订后请另存新稿。');
    return write(first, { reviewer, track, finding: input.finding, date: new Date().toISOString() });
  }
  if (!fs.existsSync(path.join(base, first))) throw Error('该核对者尚未提交独立初判。');
  const { finding, track } = read(path.join(base, first));
  if (isAcceptance(row)) {
    if (input.acceptance?.track !== track) throw Error('核对方向必须与初判一致。');
    if (!both) throw Error('等待另一个方向的独立初判。');
  }
  if (status === '可继续' && inspectionIssues?.length) throw Error(inspectionIssues.join('\n'));
  const check = validate({ date: new Date().toISOString(), status, reference, evidence, finding, action,
    reviewer, conflicts, results, omissions, continuity, audit: row.stage === 'fidelity' ? input.audit : undefined, acceptance: isAcceptance(row) ? input.acceptance : undefined }, row, structures, sources);
  if (checks?.some((c) => c.reviewer.trim() === reviewer.trim())) throw Error('复核请使用新的独立 Agent。');
  for (const name of check.evidence) {
    if (Object.values(sources).some((refs) => refs.includes(name))) continue;
    if (path.basename(name) !== name || !fs.lstatSync(path.join(base, name)).isFile())
      throw Error('找不到核对证据 ' + name);
  }
  write('check-' + randomUUID() + '.json', check);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run(process.argv.slice(2));
