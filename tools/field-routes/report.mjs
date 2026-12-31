/** Package and re-audit a local browser campaign. Never launches a browser
 * and never replaces the published evidence on partial input. */
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { validateResume } from './reload.mjs';
import { arms, comparisons } from './comparison.mjs';
import { baseline, worlds, grades, seeds, routes, jobs, conditions } from './jobs.mjs';
import { groupReport, tripKey, survived, coreOnly, loss } from './metrics.mjs';
import { catalog, affixes, mechanics, debts } from '../../src/systems/arsenal/catalog.ts';
import { experiments, outfits, specimen } from '../../src/systems/arsenal/cases.ts';
import { CATALOG_ITEMS, CATALOG_APPEARANCES } from '../../src/generated/contaminant-catalog-data.ts';
import { qualities } from '../../src/generated/arsenal-data.ts';
import { FIELD_PRESSURE, FIELD_ENCOUNTERS } from '../../src/generated/rift-field-pressure.ts';
import { createR100ProductionRecipe } from '../../src/generation/world-study/r100-package.ts';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';

const source = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const output = fileURLToPath(new URL('../../docs/qa/artifacts/keeper-field/index.html', import.meta.url));
const draft = process.argv.includes('--draft'),
  check = process.argv.includes('--check');
const campaign = jobs('sample');
const key = (j) => j.tag ?? [j.world, j.grade, j.seed, j.route].join('-');
const byKey = new Map(campaign.map((j) => [key(j), JSON.parse(JSON.stringify(j))]));
const readJSON = (file) => JSON.parse(readFileSync(file, 'utf8'));
const receipt = (r) => r?.version === 8 && Number.isInteger(r.rank);
const uniq = (row) => [row.world, row.grade, row.requested].join('/');
const names = (values) => Object.fromEntries(Object.values(values).map((v) => [v.id, v.name]));
const jobsByLayout = new Map();
const label = (s) => s.id + '/' + s.grade + '/' + s.seed;
const sum = (items) => items.reduce((a, b) => a + b, 0);
const currentRules = {
  pressure: FIELD_PRESSURE,
  encounters: FIELD_ENCOUNTERS,
  recipes: baseline.map((x) => checkpointChecksum(createR100ProductionRecipe(x.id, x.seed, x.grade))),
};
const data = {
  ...currentRules,
  arms,
  baseline,
  worlds,
  grades,
  seeds,
  routes,
  conditions,
  labels: {
    ...names(catalog),
    ...names(CATALOG_APPEARANCES),
    ...names(CATALOG_ITEMS),
    ...names(affixes),
    ...names(mechanics),
    ...names(debts),
  },
  qualities: qualities.map((q) => q.display_name),
  builds: experiments.map(({ id, name, branch, ask }) => ({ id, name, branch, ask })),
  outfits: outfits.map(({ id, name, text }) => ({ id, name, text })),
};
function load() {
  const folder = process.env.CAPTURE_DIR;
  assert(folder && process.env.LAYOUT, '请提供 CAPTURE_DIR 和 LAYOUT');
  const layouts = readFileSync(process.env.LAYOUT, 'utf8')
    .trim()
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
  const records = [],
    photos = {};
  for (const [name] of byKey) {
    const filename = join(folder, name + '.json');
    if (!existsSync(filename)) continue;
    const r = readJSON(filename);
    records.push(r);
    if (!r.options.capture) continue;
    // The stills are unmodified Playwright JPEGs. Include entry, a live
    // moment and the actual receipt; the full motion stays in the event log.
    const shotNames = r.shots?.map((s) => s[0]) ?? [];
    const chosen = r.options.natural
      ? ['entry', 'end']
      : ['strike', shotNames.includes('titan') ? 'titan' : 'cache', 'end'];
    photos[name] = chosen.flatMap((phase) => {
      const jpg = join(folder, name + (phase === 'end' ? '' : '-' + phase) + '.jpg');
      if (!existsSync(jpg)) return [];
      return [
        {
          phase,
          ms: phase === 'end' ? r.end.ms : r.shots.find((a) => a[0] === phase)?.[1],
          jpeg: readFileSync(jpg, 'base64'),
        },
      ];
    });
  }
  const resumes = jobs('reload')
    .map((job) => join(folder, job.tag + '.json'))
    .filter(existsSync)
    .map(readJSON);
  return { ...data, layouts, records, photos, resumes };
}
function validateRun(j, tag, layout, expected) {
  const { options: o, start: s, end: e, pace: p, totals: t } = j;
  const verify = (condition, issue) => assert(condition, tag + ' · ' + issue);
  verify(expected && isDeepStrictEqual(expected, o), '出发设置漂移');
  verify(j.grade === o.grade && j.gradeRules === 2, '污染档或遭遇版本错误');
  if (!o.natural) {
    verify(j.world === o.world && j.requested === o.seed && layout, '固定种子或世界不一致');
    verify(layout.actual === j.actual && layout.hash === j.hash, '命令行与实机关卡签名不同');
    verify(isDeepStrictEqual(jobsByLayout.get(uniq(j)) ?? j.places, j.places), '同种子资源位置不同');
    jobsByLayout.set(uniq(j), j.places);
  } else verify(worlds.includes(j.world), '自然出发未进入三世界');
  verify(
    s.assim === 0 && s.hp === 100 && s.load <= s.cap && s.poll >= 15 && s.poll < 16 && j.multiplier === 0.79,
    '初始状态漂移',
  );
  if (!o.kit && !o.tools) {
    const [w, roll] = j.kit[0];
    verify(
      j.kit.length === 1 &&
        w === 'crowbar' &&
        s.wear === 60 &&
        s.load === 30 &&
        s.cap === 160 &&
        receipt(roll) &&
        roll.rank === 0 &&
        roll.origin === 'relief',
      '基准行装不一致',
    );
  }
  if (o.weight !== undefined) verify(s.load === o.weight, '负重不一致');
  if (o.kit) {
    const required = o.kit.map((spec) => {
      const part = specimen(spec),
        gear = part.weapon ?? part.apparel;
      return [gear.definitionId, gear.roll];
    });
    const actual = j.kit.filter(([, roll]) => receipt(roll));
    const order = ([a], [b]) => a.localeCompare(b);
    verify(
      isDeepStrictEqual(actual.sort(order), JSON.parse(JSON.stringify(required)).sort(order)),
      '装备、品质或词缀与出发预设不同',
    );
  }
  if (/^(weapon|backstep|flank)-/.test(tag)) {
    const [w, roll] = j.kit[0];
    verify(
      j.kit.length === 1 &&
        w === o.kit[0] &&
        receipt(roll) &&
        roll.rank === 0 &&
        !roll.prefix &&
        !roll.suffix &&
        !roll.mechanism &&
        j.specimens.length > 0,
      '白装或遭遇采样错误',
    );
    if (o.flank)
      verify(
        j.specimens.every((f) => Array.isArray(f.cores)),
        '缺少环境核心的实测位置',
      );
  }
  if (o.tools) {
    const items = j.kit.filter(([, v]) => typeof v === 'string');
    verify(
      isDeepStrictEqual(
        items,
        o.tools.map(([id]) => [id, 'ordinary']),
      ),
      '未实际携带同品质的两件原物或工具',
    );
  }
  if (tag.startsWith('tools-') || tag.startsWith('recap-'))
    verify(
      s.charges.join(',') === '5,3' &&
        o.tools.length === 2 &&
        j.kit.length === 3 &&
        j.kit[0][0] === 'crowbar' &&
        receipt(j.kit[0][1]) &&
        j.kit[0][1].rank === 0,
      '基准武器、原物、用量或工具位不一致',
    );
  if (j.afterWait) verify(j.afterWait.poll >= o.waitPoll, '高污实测未等到目标值');
  if (j.atRecap) {
    verify(
      j.atCap.poll === 100 &&
        j.atCap.full >= 4999 &&
        j.atRecap.poll === 100 &&
        j.atRecap.full >= j.atCap.full &&
        j.afterTools.peak === 100 &&
        j.atCap.ms - j.atCap.full <= p.firstFullMs + 1,
      '满污、破封与再满污不连贯',
    );
    if (t.purged > 0)
      verify(
        j.afterTools.poll < 100 && j.atRecap.ms > j.afterTools.ms && j.atRecap.full - j.afterTools.full <= 51,
        '析污后时钟没有暂停',
      );
  }
  verify(
    Number.isFinite(e.ms) && e.ms >= s.ms && e.poll >= 0 && e.poll <= 100 && e.load <= e.cap,
    '行程终点不合法',
  );
  verify(Math.abs(sum(Object.values(j.paid)) - t.paid) < 1e-5, '来源实付之和不等于合计');
  verify(Math.abs(e.poll - 15 - t.paid + t.purged) < 0.011, '入场、实付、析污与末值不闭合');
  verify(
    p.leak <= (j.paid.natural ?? 0) + 1e-5 && p.hunger + p.sacrifice <= (j.paid['gear-hit'] ?? 0) + 1e-5,
    '装备额外污染超过实付',
  );
  verify(
    p.pursuitMs <= e.ms + 1 &&
      t.saturatedMs <= e.ms + 1 &&
      (p.firstFullMs === undefined
        ? t.saturatedMs === 0
        : p.firstFullMs >= 0 && p.firstFullMs + t.saturatedMs <= e.ms + 1),
    '满污或追击时钟超出实测时长',
  );
  // Display rounds to two decimals. A 99.996 reading is still below cap.
  verify(!(15 + t.paid - t.purged >= 100 && p.firstFullMs === undefined), '缺失首次满污');
  if (j.reason === 'extract') verify(survived(j) && j.settled === e.fuel, '撤离或归来未确认');
  else if (j.reason === 'player_died') verify(j.saved && j.returned && !j.settled, '失陷结算未确认');
  else verify(['timeout', 'stranded', 'missed-exit'].includes(j.reason), '不明行程结果');
  verify(
    new Set(j.choices.map((c) => c.g)).size === j.choices.length &&
      j.choices.every(
        (c, i) =>
          c.g >= 0 &&
          c.lead >= 400 &&
          c.range <= 165 &&
          c.distance <= 205 &&
          (!i || c.last - j.choices[i - 1].last >= 1250),
      ),
    '重复或来不及作决定的遭遇',
  );
  verify(
    j.fights.every((f) => f.hits > 0 && f.ms <= f.last) && sum(j.fights.map((f) => f.hits)) === t.hits,
    '记录的接触与实际命中不符',
  );
  verify(
    j.swings.filter((s) => s.hit?.length || coreOnly(s)).length === t.wear &&
      j.swings.length === t.swings &&
      sum(j.swings.map((s) => s.hit?.length ?? 0)) === t.hits,
    '身体接触、环境核心和耐久扣账不符',
  );
  verify(Math.abs(s.hp + t.healed - loss(j) - e.hp) < 0.011, '生命、治疗、地面伤害或敌方伤害不符');
  verify(
    j.events.every((event, i) => event[0] <= e.ms && (!i || event[0] >= j.events[i - 1][0])),
    '事件顺序错误',
  );
}
// The 313 archived trips predate the current first-person combos and field
// curves. Pin the original rules and labels when re-auditing that recording.
// In particular, re-project the recorded frames with the original weapons.
// New recordings must always match the live rules in full.
const previous = {
  qualities: checkpointChecksum(['普通', '优良', '精良', '卓越']),
  pressure: '05d0b921', recipes: '0a175d12', arms: '941ee781', builds: 'b78ecf57', outfits: '468f4ac1',
};
function examine(bundle) {
  assert.equal(byKey.size, campaign.length);
  assert.deepEqual(
    [seeds.length, worlds.length, grades.length, arms.length, outfits.length, experiments.length],
    [10, 3, 3, 30, 5, 17],
  );
  const { records, layouts, photos } = bundle;
  const archived = check && checkpointChecksum(bundle.recipes) === previous.recipes;
  if (archived) console.log('复核旧版 313 趟行程，采用当时的武器和地图参数。新视距对照见 grade-report.mjs。');
  for (const [k, v] of Object.entries(data)) {
    if (archived && Object.hasOwn(previous, k)) assert.equal(checkpointChecksum(bundle[k]), previous[k], k);
    else assert.deepEqual(bundle[k], JSON.parse(JSON.stringify(v)), '需要更新证据中的 ' + k);
  }
  const lookup = new Map(layouts.map((x) => [label(x), x]));
  assert.equal(lookup.size, layouts.length);
  if (!draft) {
    assert.equal(lookup.size, 90);
    for (const b of baseline) assert(lookup.has(label(b)));
    assert.deepEqual(
      bundle.resumes.map((x) => x.job),
      JSON.parse(JSON.stringify(jobs('reload'))),
    );
  }
  for (const item of bundle.resumes) {
    validateResume(item);
    const { world, grade, seed } = item.job;
    assert.equal(lookup.get([world, grade, seed].join('/'))?.hash, item.checkpoint.hash);
  }
  const ids = new Set();
  for (const j of records) {
    const tag = tripKey(j);
    assert(!ids.has(tag), tag);
    ids.add(tag);
    validateRun(j, tag, lookup.get(uniq(j)), byKey.get(tag));
    if (j.options.capture && !draft) {
      assert(
        photos[tag]?.some((s) => s.phase !== 'end'),
        tag + ' 缺正式入口画面',
      );
      if (j.saved)
        assert(
          photos[tag].some((s) => s.phase === 'end'),
          tag + ' 缺结算画面',
        );
      for (const photo of photos[tag]) assert(photo.jpeg.startsWith('/9j/') && photo.jpeg.length > 5000);
    }
  }
  console.log(
    records.length,
    '/',
    campaign.length,
    '趟 ·',
    records.filter(survived).length,
    '撤离 ·',
    records.filter((j) => j.reason === 'player_died').length,
    '失陷 ·',
    jobsByLayout.size,
    '组种子',
  );
  if (!draft)
    assert.deepEqual(
      [...byKey.keys()].filter((k) => !ids.has(k)),
      [],
      '遗漏样本',
    );
  const groups = grades.flatMap((g) => worlds.map((w) => groupReport(w, g, records)));
  const examples = comparisons(records, bundle.arms);
  for (const g of groups)
    if (g.n) {
      console.log(
        g.world,
        g.grade,
        g.n,
        '次',
        '机会',
        g.good,
        '决策',
        g.decide,
        '早撤',
        g.leave,
        '欠',
        g.short,
      );
    }
  if (!draft) {
    for (const g of groups) {
      assert.equal(g.n, 10);
      assert.equal(g.routes.avoid.n, 1);
      assert.equal(g.routes.return.n, g.grade === 'severe' ? 10 : 1);
      assert(g.good >= 8 && g.decide >= 8, g.world + ' ' + g.grade + ' 未达到八成机会或首战后决定门槛');
      if (g.routes.return.n === 10) assert(g.leave >= 8, g.world + ' 重污染早撤未达到八成');
      if (g.routes.linger.n) assert(g.firstFull.count, '缺久留实测');
    }
    for (const v of examples) {
      for (const example of [v.good, v.bad]) {
        const item = bundle.arms.find((w) => w.id === v.id);
        assert(example, v.world + ' ' + v.id + ' 需要补充遭遇对照');
        assert.equal(bundle.arms.find((w) => w.id === example.peers[0].id).type, item.type);
        assert.notEqual(bundle.arms.find((w) => w.id === example.peers[1].id).type, item.type);
        assert(ids.has(example.from));
      }
    }
  }
  if (check) {
    assert.deepEqual(bundle.groups, JSON.parse(JSON.stringify(groups)));
    assert.deepEqual(bundle.examples, JSON.parse(JSON.stringify(examples)));
  } else Object.assign(bundle, { groups, examples });
  return groups;
}
const assemble = (bundle) => {
  const packed = gzipSync(JSON.stringify(bundle), { level: 9 }).toString('base64');
  return source('reader.html')
    .replace('/* style */', () => source('reader.css'))
    .replace(
      '/* reader */',
      () => source('metrics.mjs').replaceAll('export ', '') + '\n' + source('reader.mjs'),
    )
    .replace('<!-- records -->', () => packed);
};
if (check) {
  const html = readFileSync(output, 'utf8');
  const zipped = html.match(/<script id="records" type="application\/octet-stream">([\w+/=]+)<\/script>/);
  assert(zipped, '缺内嵌记录');
  const stored = JSON.parse(gunzipSync(Buffer.from(zipped[1], 'base64')));
  examine(stored);
  assert.deepEqual(stored.resumes, readJSON(join(dirname(output), 'reload.json')));
  assert(assemble(stored) === html, '阅读器或嵌入数据已改变，请重新生成');
} else {
  const bundle = load();
  examine(bundle);
  const file = draft ? join(process.env.CAPTURE_DIR, 'draft.html') : output;
  mkdirSync(dirname(file), { recursive: true });
  if (!process.argv.includes('--audit')) {
    writeFileSync(file, assemble(bundle));
    if (!draft)
      writeFileSync(join(dirname(file), 'reload.json'), JSON.stringify(bundle.resumes, null, 2) + '\n');
  }
}
