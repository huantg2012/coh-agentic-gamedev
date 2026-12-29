import assert from 'node:assert/strict';
import { metresText } from '../../src/config/rift-distance';
import { routes } from '../../src/generated/arsenal-data';
import { CATALOG_ABILITIES, CATALOG_ITEMS, CATALOG_SOURCE_AFFINITIES } from '../../src/generated/contaminant-catalog-data';
import { ACTIVE_CONTAMINANT_DATA } from '../../src/generated/contaminant-data';
import { BASIN_FAUNA } from '../../src/generated/basin-fauna';
import { CINDER_FAUNA } from '../../src/generated/cinder-fauna';
import { CRYSTAL_FAUNA } from '../../src/generated/crystal-fauna';
import { describeExposure } from '../../src/systems/crystal/exposure';
import { sourceHint } from '../../src/generation/contaminant-source-regions';
import { bases, catalog, affixes, debts, makeGear, mechanics } from '../../src/systems/arsenal/catalog';
import { specimen } from '../../src/systems/arsenal/cases';
import { affixText, describe, offeringSummary, price, trial } from '../../src/systems/arsenal/describe';
import { seconds } from '../../src/systems/arsenal/wording';
import { FieldEffects } from '../../src/systems/arsenal/events';
import type { FieldArsenal } from '../../src/systems/arsenal/field';
import { validPlan, type AttackPlan } from '../../src/systems/arsenal/projection';
import { instruments } from '../../src/systems/arsenal/reading';
import { EquipmentSignals } from '../../src/systems/arsenal/signals';
import { upgradeStrike } from '../../src/systems/arsenal/upgrade-strike';
import { InventoryStore } from '../../src/systems/inventory-store';
import type { RiftCheckpoint } from '../../src/types/rift-checkpoint';
import { comparison } from '../../src/ui/arsenal-items';
import { battleHitLabel } from '../../src/ui/dom/battle-hud';
import { matchesItem } from '../../src/ui/dom/gear-find';
import { kitList, recap } from '../../src/ui/dom/gear-receipt';
import type { InventoryPanelItem } from '../../src/ui/dom/inventory-panel';

const check = (s: string) =>
  assert.doesNotMatch(s, /声半径|占空|占漆|多见会改变声音的残留|毫秒|像素|\d\s*(?:格|(?:ms|px)\b)|undefined|NaN/i);

function checkDistances() {
  for (const item of Object.values(CATALOG_ITEMS)) {
    const family = item.familyId;
    if (!family) continue;
    const { targetContract, stackContract } = CATALOG_ABILITIES[family];
    check([item.description, targetContract, stackContract].join(' '));
    if (family === 'dash' || family === 'survey')
      assert(item.description.includes(metresText(item.rangePx)), item.name);
    if (family === 'tripwire' || family === 'slow_zone')
      assert(targetContract.includes(metresText(item.rangePx)), item.name);
    if (family === 'sound_lure')
      assert(stackContract.includes(metresText(item.rangePx)), item.name);
  }
  assert(CATALOG_ABILITIES.tripwire.targetContract.includes(metresText(64)));
  for (const item of ACTIVE_CONTAMINANT_DATA) {
    check(item.descriptionTool);
    for (const range of [item.toolRangePx, item.toolPlacementDistancePx])
      if (range > 0) assert(item.descriptionTool.includes(metresText(range)), item.id);
  }
  assert(mechanics.nick!.text.includes(metresText(96)));
  assert(mechanics.harvest!.text.includes(metresText(64)));
  assert(mechanics.spread!.text.includes(metresText(mechanics.spread!.b / 2)));
  assert(routes.find(row => row.id === 'kit1')!.text.includes(metresText(96)));
}

function checkComparisonSight() {
  const store = new InventoryStore(), state = store.getState();
  const weapon = specimen('crowbar');
  state.items.push(weapon);
  state.equipment.weaponId = weapon.id;
  for (const id of ['head_lamp', 'head_felt', 'head_steel'])
    state.items.push({ ...specimen(id), location: { kind: 'stash' } });
  assert(store.loadState(state));
  const compare = (id: string) => {
    const item = store.getItem(id);
    assert(item?.kind === 'apparel');
    const before = store.getState(), text = comparison(store, item, 1);
    assert.deepEqual(store.getState(), before);
    check(text);
    return text;
  };
  const example = /中污染裂隙.*个人污染为 15.*尚未同化/;
  const lamp = compare('sample-head_lamp');
  assert.match(lamp, example);
  assert.match(lamp, /视距示例\s+11\.2 米 → 12\.5 米/);
  assert.match(compare('sample-head_felt'), /视距示例\s+11\.2 米 → 10\.5 米/);
  assert.doesNotMatch(compare('sample-head_steel'), /视距示例|中污染裂隙/);
  store.configure({ capacity: 36 });
  const blocked = compare('sample-head_lamp');
  assert.match(blocked, /已超重/);
  assert.doesNotMatch(blocked, /视距示例|中污染裂隙/);

  store.configure({ capacity: 160 });
  assert(store.beginRun('sight-preview', { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1,
    combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2 }).ok);
  const drop = makeGear(catalog.mask_watch!, 'watch', { version: 8, rank: 0, origin: 'drop' });
  assert(store.revealBatch('loot', [drop], { x: 32, y: 32 }).ok);
  const bag = compare(drop.id);
  assert.match(bag, /供奉后试装/);
  assert.match(bag, example);
  assert.match(bag, /视距示例\s+11\.2 米 → 12\.7 米/);
}

function checkBattleCopy() {
  const seen: string[] = [];
  const field = new class extends FieldEffects {
    protected override flash(_code: string, line: string) { seen.push(line); }
  }();
  assert.equal(field.hurt({}, 'test', 10, 10, 40), 10);
  assert.equal(field.hurt({}, 'test', 10, 0, 30), 0);
  field.hazard(1.5, 1.5, 30, false);
  field.hazard(1, 0, 30, true);
  assert.deepEqual(seen, ['生命 −10', '共挡下 10　未受伤', '环境伤害 · 生命 −1.5', '危险地面 · 挡下 1 · 未受伤']);
  assert.doesNotMatch(recap(field.report, ''), /生命 −0(?:[^.]|$)|挡下 0|抵挡 0/);
  const hit = { kind: 'hit', source: 'weapon', base: 'long_spear', enemyId: 'target', position: { x: 0, y: 0 },
    damage: 10, bonus: 0, killed: false, core: false, wound: false, mark: false, held: false, sacrificed: false, thrust: false } as const;
  assert.equal(battleHitLabel({ ...hit, mark: true }), '刺击 · 造成裂伤');
  assert.equal(battleHitLabel({ ...hit, wound: true }), '刺击 · 撕开裂伤');
  assert.equal(battleHitLabel({ ...hit, held: true }), '刺击 · 行动受限');
  assert.equal(battleHitLabel({ ...hit, killed: true }), '刺击 · 击杀');
  assert.equal(battleHitLabel({ ...hit, killed: true, wound: true }), '撕开裂伤 · 击杀');

  const cases = [
    ['命中 3 人 · 6 留伤 / 9.5 破伤 / 5 受限 · 污染 +1（截去 0.5） · 耗火 · 饥渴 +3 基础污染 · 耐久 −1',
      '命中 3 人 · 6 留下裂伤 / 9.5 撕开裂伤 / 5 行动受限 · 污染 +1（已达上限，未增加 0.5） · 余火 −1 · 饥渴另计 +3 基础污染 · 耐久 −1'],
    ['来击 15 · 挡下 7（代伤 3） · 护身 · 失血 8', '敌人攻击 15 · 挡下 7（代伤 3） · 护身 · 生命 −8'],
    ['环境来击 · 挡下 0 · 失血 1.5', '环境伤害 · 生命 −1.5'],
    ['危险地面 · 挡下 1 · 失血 0', '危险地面 · 挡下 1 · 未受伤'],
    ['敌人攻击 10 · 挡下 0 · 生命 −10', '敌人攻击 10 · 生命 −10'],
    ['代伤到期 · 3 点作废', '代伤失效，剩余 3 点未用'],
    ['翻找中断 · 退还预留的余火', '翻找中断 · 未消耗余火'],
    ['翻找 1200 毫秒 · 声半径 96 → 120 · 未达拾火条件', '翻找用时 1.2 秒 · 声音传出 6.2 米（含低语增加的 1.2 米） · 声音太响，未能拾火'],
    ['翻找用时 1.2 秒 · 声音传出 3.75 格（含低语增加的 0.75 格） · 声音太响，未能拾火', '翻找用时 1.2 秒 · 声音传出 6.2 米（含低语增加的 1.2 米） · 声音太响，未能拾火'],
    ['翻找用时 1 秒 · 声音传出 3.34 格', '翻找用时 1 秒 · 声音传出 5.5 米'],
    ['翻找 800 毫秒 · 声半径 0', '翻找用时 0.8 秒 · 无声'],
    ['余 3 → 2 · 原能力 · 啼鸣 · 声半径 128', '剩余次数 3 → 2 · 使用原能力 · 啼鸣 · 声音传出 6.6 米'],
    ['剩余次数 3 → 2 · 使用原能力 · 啼鸣 · 声音传出 4 格', '剩余次数 3 → 2 · 使用原能力 · 啼鸣 · 声音传出 6.6 米'],
    ['余 2 次全耗 · 缝肉 9.5点生命 · 包扎 2 · 浪费 0.5 · 缝线、啼鸣', '用完剩余 2 次 · 缝肉 · 恢复 9.5 点生命 · 包扎 · 代伤 +2 · 多余 0.5 点未生效 · 缝线、啼鸣'],
    ['析污 16点污染 · 尖啸', '析污 · 清除 16 点污染 · 尖啸'],
    ['代伤 10点抵伤 · 针刺', '代伤 · 抵挡最多 10 点伤害 · 针刺'],
    ['脱缚 2秒保护 · 啼鸣', '脱缚 · 免受地面减速 2 秒 · 啼鸣'],
    ['回迹 10秒足迹 · 针刺', '回迹 · 回看过去 10 秒的足迹 · 针刺'],
    ['余 1 次全耗 · 抢收 450毫秒缩时 · 尖啸 · 声半径 192', '用完剩余 1 次 · 抢收 · 基础翻找时间缩短 0.45 秒 · 尖啸 · 声音传出 9.9 米'],
    ['破封中断，物件保留', '破封中断，物品没有消耗'],
    ['未能记下破封，物件保留', '破封未能保存，物品没有消耗'],
  ] as const;
  const report = new FieldEffects().report;
  const name = '破伤 · 耗火 · 留伤';
  const manifest = kitList([{ id: 'named', name, state: 'kept' }]);
  report.actions = cases.map(([line], serial) => ({ line, serial, at: 0, source: name }));
  const saved = structuredClone(report);
  const html = recap(report, manifest);
  check(html);
  assert.deepEqual(report, saved);
  for (const [, expected] of cases) assert.ok(html.includes('<span>' + expected + '</span>'), expected);
  assert.equal(html.split(name).length - 1, cases.length + 1);
  report.actions.forEach((action, i) => { action.line = cases[i]![1]; });
  assert.equal(recap(report, manifest), html, '旧记录与新记录的显示应相同');
}

export function checkPlayerCopy() {
  checkDistances();
  checkComparisonSight();
  const contacts = [...BASIN_FAUNA, ...CINDER_FAUNA, ...CRYSTAL_FAUNA]
    .filter(row => row.kind === 'paint' || row.kind === 'volume');
  assert.equal(contacts.length, 18);
  for (const row of contacts) {
    const { title, rate } = describeExposure(row);
    check(title + rate);
    assert(title.includes(row.name) && title.includes(row.affliction) && title.includes('离开'));
    assert(rate.includes(`每秒 ${row.damage} 点伤害、${row.pollution} 点污染`));
  }
  checkBattleCopy();
  const tags = Object.entries(CATALOG_SOURCE_AFFINITIES);
  for (const [tag, rows] of tags) {
    check(sourceHint(tag));
    for (const row of rows) assert.equal(sourceHint(tag), row.publicHint);
  }
  assert.match(sourceHint('acoustic'), /更容易找到能消声或诱敌的污染物/);
  assert.equal(sourceHint('unknown'), sourceHint('unbiased'));
  for (const base of bases) {
    const gear = trial(base, 0);
    const piece = describe(gear);
    const summary = offeringSummary(gear);
    check(JSON.stringify([piece.rows, piece.fixed, piece.costs, summary]));
    if (piece.a) {
      const row = (label: string) => piece.rows.find(([key]) => key === label)?.[1];
      const { reach, width, mode, swing, hit, kill } = piece.a;
      assert.equal(row('攻击距离'), metresText(reach));
      if (mode === 'fan') assert.equal(row('横扫角度'), width + '°');
      else assert.equal(row('攻击宽度'), metresText(width));
      for (const [label, radius] of [['挥动', swing], ['命中', hit], ['击倒', kill]] as const)
        assert.equal(row(label + '声传出'), radius ? metresText(radius) : '无声');
      const title = piece.a.combo ? '三击伤害' : '伤害';
      const damage = row(title);
      assert(damage && /^\d/.test(damage) && summary.includes(title + ' ' + damage));
      assert.equal(row('单击用时'), seconds(piece.a.interval));
      if (piece.a.combo) {
        assert.equal(row('出手到命中'), undefined);
        const contacts = row('出手后第几秒命中')?.split(' / ');
        assert.equal(contacts?.length, 3);
        assert.equal(contacts?.[0] + ' 秒', seconds(piece.a.contact));
      } else {
        assert.equal(row('出手到命中'), seconds(piece.a.contact));
        assert.equal(row('出手后第几秒命中'), undefined);
      }
      assert.match(summary, /耐久上限 \d+/);
    }
  }
  for (const affix of Object.values(affixes))
    for (const tier of [1, 2, 3] as const) check(affixText(affix, tier));
  for (const effect of Object.values(mechanics)) check(effect.text);
  for (const cost of Object.values(debts)) check(price(cost.id));

  const crowbar = describe(trial(catalog.crowbar!, 1, '', 'feed'));
  assert.match(crowbar.costs.label, /武器声更响.*敌人.*1\.2 米/);
  assert.equal(crowbar.rows.find(([label]) => label === '攻击距离')?.[1], '2.1 米');
  const noise = new EquipmentSignals();
  noise.noise(0, { x: 0, y: 0 }, 96, 'suspicious', '翻找');
  assert.equal(noise.read(1).sound?.label, '翻找　声音最远传出 5.0 米');
  noise.noise(100, { x: 0, y: 0 }, 192, 'alert', '抢收');
  assert.equal(noise.read(101).sound?.label, '抢收　巨响最远传出 9.9 米');
  assert.equal(noise.read(1500).sound, undefined);
  const search = new FieldEffects();
  const { kit, z } = crowbar;
  const f = Object.assign(search, {
    store: { getAssembly: () => kit, getCarryWeight: () => 0, getCapacity: () => 160 },
    total: () => z,
    live: { silenced: () => false, chasing: () => false },
    signals: new EquipmentSignals(),
    gesture: () => undefined,
  }) as unknown as FieldArsenal;
  const prompt = () => instruments(f, true).search!;
  assert.match(prompt(), /翻找需 1\.2 秒.*可能惊动附近的敌人/);
  check(prompt());
  const start = search.lock('pile', z, 0, 160, false);
  assert.equal(start.sound, 96);
  search.finishSearch(z.effects, true);
  search.use(z.effects, ['burst'], true, 'rush', 450, 0, { sound: 192 });
  assert.match(recap(search.report, ''), /声音传出 5\.0 米/);
  check(recap(search.report, ''));
  search.report.actions[0]!.line = '抢收 450毫秒缩时 · 尖啸 · 声半径 192';
  search.report.actions[1]!.line = '翻找 1200 毫秒 · 声半径 96 → 120';
  const legacy = recap(search.report, '');
  check(legacy);
  assert.match(legacy, /0\.45 秒.*声音传出 9\.9 米/);
  assert.match(legacy, /翻找用时 1\.2 秒 · 声音传出 6\.2 米/);
  assert.match(search.report.actions[1]!.line, /1200 毫秒/);
  f.live.silenced = () => true;
  assert.match(prompt(), /不会发出声响/);
  z.penalties.mutter = 24;
  assert.match(prompt(), /近处的敌人仍能听见/);
  const item = { kind: 'contaminant', usesRemaining: 3, location: 'stash' } as InventoryPanelItem;
  for (const term of ['余次', '剩余次数']) {
    assert(matchesItem(item, term + '≤3'));
    assert(!matchesItem(item, term + '<3'));
  }

  // A saved swing includes the old description. Only the string may change on resume.
  const plan = structuredClone(crowbar.a!);
  assert(validPlan(plan));
  const current = { ...plan.effects.source!, text: '旧版本的装备提示' };
  plan.effects.source = current;
  const checkpoint = { state: { phase: 'active', combat: { plan } } } as unknown as RiftCheckpoint;
  const restored = () => (upgradeStrike(checkpoint, 2).state as { combat: { plan: AttackPlan } }).combat.plan;
  assert(!validPlan(plan));
  assert(validPlan(restored()));
  assert.equal(current.text, '旧版本的装备提示');
  current.a += 1;
  assert(!validPlan(restored()));
  console.log(`文案检查通过 · ${tags.length} 类区域、${contacts.length} 种环境伤害、${bases.length} 件装备、${Object.keys(affixes).length} 条数值词缀、${Object.keys(mechanics).length} 个特殊效果、翻找、旧记录和中途读档`);
}
