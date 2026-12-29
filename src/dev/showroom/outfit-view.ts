import * as T from 'three';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { armorSlot, catalog, isWeapon } from '@/systems/arsenal/catalog';
import { describe, trial } from '@/systems/arsenal/describe';
import { poseAt } from '@/systems/arsenal/choreography';
import { APPAREL_DATA } from '@/generated/outfit-data';
import { CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { ATTACK_SPEED_BY_WEAPON } from '@/generated/survival-data';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { Hands, keeperEyeHeight } from '@/systems/crystal/equipment';
import type { ModelBank } from '@/systems/crystal/models';
import { outfitBaseId, outfitModels, type OutfitModel } from '@/systems/outfit/catalog';
import type { GearRank } from '@/types/inventory-types';
import type { WornModels } from '@/systems/outfit/dressing';
import { FieldPowers } from '@/systems/outfit/field-powers';
import { FieldLens } from '@/systems/outfit/field-lens';
import { createToolPresentationFrame } from '@/systems/tool-presentation';
import { OutfitStage } from '@/ui/dom/outfit-stage';
import { sampleOutfitSwing } from './cast-takes';

function costume(id: string) {
  const gear = APPAREL_DATA[id], bar = WEAPON_DATA[id];
  const relic = CATALOG_ITEMS[id];
  const old = CONTAMINANT_DATA[id as keyof typeof CONTAMINANT_DATA];
  const passive = (relic?.slot ?? old?.toolType) === 'passive';
  const base = catalog[outfitBaseId(id)],
    rank = ((outfitModels.get(id)?.qualityRank ?? 1) - 1) as GearRank,
    gearDetail = base ? describe(trial(base, rank)) : undefined;
  const slot = base
    ? isWeapon(base)
      ? 'weapon'
      : armorSlot(base)
    : (gear?.slot ?? (bar ? 'weapon' : relic?.class === 'inert' ? 'charm' : passive ? '2' : '0'));
  const worn: WornModels = { coat: null, mask: null, weapon: 'crowbar_plain', tools: [null, null, null], charm: null };
  if (slot === '2' || slot === '0') worn.tools[Number(slot)] = id;
  else worn[slot] = id;
  const summary = gearDetail ? [gearDetail.a?gearDetail.rows[1]![1]:gearDetail.fixed.join('　'),gearDetail.costs.label].join('　') : gear?.detail ?? (bar ? '耐久 ' + bar.maxUses + '　攻速 ×' + ATTACK_SPEED_BY_WEAPON[id] :
    slot === 'charm' ? '供奉揭晓后，系在守灯人的提灯上。' : relic?.description ?? old?.summaryTool ?? '');
  return { id, worn, slot, summary, plan: gearDetail?.a ?? undefined };
}

/** Studio-only presentation frames. No inventory, simulation or damage callbacks. */
function nearView(host: HTMLElement, bank: ModelBank, sample: ReturnType<typeof costume>) {
  const { id, worn, slot } = sample;
  const scene = new T.Scene();
  // Give additive particles an opaque surface, so a transparent canvas never
  // flips to black when the lens pass starts drawing.
  const ground = document.createElement('canvas');
  ground.width = 720; ground.height = 480;
  const ctx = ground.getContext('2d')!;
  const fog = ctx.createRadialGradient(362, 250, 20, 362, 210, 435);
  fog.addColorStop(0, '#314852');
  fog.addColorStop(.54, '#1d3039');
  fog.addColorStop(1, '#0e1a22');
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, ground.width, ground.height);
  ctx.strokeStyle = '#b5d4d51a';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(360, 299, 49 + 42 * i, 13 + 13 * i, 0, 0, 2 * Math.PI);
    ctx.stroke();
  }
  const background = new T.CanvasTexture(ground);
  background.colorSpace = T.SRGBColorSpace;
  scene.background = background;
  const camera = new T.PerspectiveCamera(69, 1.5, .3, 300);
  camera.position.set(0, keeperEyeHeight, 0);
  camera.lookAt(0, 12, -65);
  scene.add(new T.HemisphereLight(0xffe3c2, 0x95b3ad, 2.2));
  const sun = new T.DirectionalLight(0xffeaba, 2.3);
  sun.position.set(-20,25,36);
  scene.add(sun);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.autoClear = false;
  renderer.setSize(1080, 720, false);
  renderer.domElement.setAttribute('aria-label', '第一人称表现');
  host.append(renderer.domElement);
  const hands = new Hands(bank, worn);
  const lens = new FieldLens(hands.scene, worn);
  const powers = new FieldPowers(scene, () => 1, worn);
  const tools = createToolPresentationFrame();
  const frame = createPresentationFrame();
  frame.tools = tools;
  frame.player.weaponDefinitionId = worn.weapon && outfitBaseId(worn.weapon);
  frame.player.facing = -Math.PI / 2;
  const swing = sampleOutfitSwing();
  if (slot === 'coat') frame.events.push({
    kind: 'player-hit', sequence: 1, elapsedMs: 1130, id: 'player', source: 'preview',
    amount: 1, position: { x: 0, y: 0 }, direction: { x: 1, y: 0 },
  });
  const relic = CATALOG_ITEMS[id];
  if (slot === '0') tools.uses.push({ model: id, slot: 0, timeMs: 300 });
  if (relic?.familyId && slot === '0') {
    const family = relic.familyId;
    // Sample a short excerpt with a fixed target in front of the camera.
    const durationMs = family === 'dash' ? 200 : Math.min(3100, relic.durationMs || 3100);
    tools.powers.push({
      id: 'sample', family, model: id, point: { x: 0, y: -58 },
      radius: family === 'sound_lure' ? 96 : family === 'slow_zone' ? 64 : relic.rangePx,
      line: family === 'tripwire' ? { pointA: { x: -32, y: -53 }, pointB: { x: 32, y: -53 } } : null,
      durationMs, remainingMs: durationMs, pulseMs: 0,
    });
  }
  return {
    draw(ms: number) {
      frame.elapsedMs = tools.elapsedMs = ms;
      if (sample.plan)
        frame.player.attack = poseAt(
          sample.plan,
          ms % sample.plan.interval,
          ms < sample.plan.interval,
          ms < sample.plan.interval ? 1 : 2,
        );
      else if (slot === 'weapon') swing(frame.player.attack, ms, ATTACK_SPEED_BY_WEAPON[id] ?? 1);
      const effect = tools.powers[0];
      if (effect) {
        const age = Math.max(0, ms - 300);
        effect.remainingMs = Math.max(0, effect.durationMs - age);
        effect.pulseMs = age % 1000;
      }
      powers.update(frame);
      lens.update(frame, 42, false);
      hands.sample(frame, ms * .0054, slot === 'charm' ? .7 : .17);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.clearDepth();
      renderer.render(hands.scene, hands.eye);
    },
    dispose() {
      powers.dispose();
      lens.dispose();
      hands.disposeKit();
      hands.scene.traverse(o => {
        if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
      });
      hands.scene.environment?.dispose();
      background.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

export function showOutfit(assets: ModelBank, model: OutfitModel) {
  if (document.querySelector('dialog.outfit-view')) return;
  const sample = costume(model.id);
  const dialog = document.createElement('dialog');
  dialog.className = 'outfit-view';
  dialog.setAttribute('aria-label', model.name + ' · 试装');
  dialog.innerHTML = `
    <div class="outfit-head"><b></b><span></span><button data-close>关闭　Esc</button></div>
    <div class="outfit-stands">
      <section><div class="outfit-actor"></div>
        <footer>守灯人 · 拖动转身<button data-turn>转身</button><button data-zoom>近看</button></footer>
      </section>
      <section><div class="outfit-near"></div>
        <footer>第一人称 · 片段<button data-play>暂停</button>
        <input type="range" min="0" max="3700" step="10" aria-label="片段进度"><output></output></footer>
      </section>
    </div>`;
  const get = <T extends HTMLElement = HTMLElement>(q: string) => dialog.querySelector<T>(q)!;
  get('b').textContent = model.name;
  get('span').textContent = sample.summary;
  get('[data-close]').onclick = () => dialog.close();
  document.body.append(dialog);
  dialog.showModal();
  const actor = new OutfitStage(get('.outfit-actor'));
  actor.set(sample.worn, sample.plan);
  actor.slot(sample.slot);
  get('[data-turn]').onclick = () => actor.turn();
  const zoom = get('[data-zoom]');
  zoom.onclick = () => { zoom.textContent = actor.zoom() ? '全身' : '近看'; };
  const view = nearView(get('.outfit-near'), assets, sample);
  const slider = get<HTMLInputElement>('input');
  if (sample.plan) slider.max = String(Math.round(sample.plan.interval * 2));
  const play = get('button[data-play]');
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ms = 610, request = 0, last = 0;
  function setPlaying(state: boolean) {
    playing = state;
    play.textContent = state ? '暂停' : '播放';
  }
  setPlaying(playing);
  play.onclick = () => setPlaying(!playing);
  slider.oninput = () => {
    setPlaying(false);
    ms = slider.valueAsNumber;
  };
  const draw = (time: number) => {
    request = requestAnimationFrame(draw);
    if (document.hidden || time - last < 31) return;
    if (playing) ms = (ms + Math.min(70, time - last)) % Number(slider.max);
    last = time;
    slider.valueAsNumber = ms;
    get('output').textContent = (ms / 1000).toFixed(2) + 's';
    if (sample.plan) actor.scrub(ms);
    view.draw(ms);
  };
  request = requestAnimationFrame(draw);
  dialog.onclose = () => {
    cancelAnimationFrame(request);
    actor.dispose();
    view.dispose();
    dialog.remove();
  };
}
