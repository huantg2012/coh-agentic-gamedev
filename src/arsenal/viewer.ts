import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ModelSlot, rigidCopy } from '@/systems/outfit/assets';
import { keeperMotionSource, prepareKeeper } from '@/systems/haven/keeper-model';
import type { ModelBank, ForestModel } from '@/systems/crystal/models';
import { Hands } from '@/systems/crystal/equipment';
import { FieldLens } from '@/systems/outfit/field-lens';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import type { UseGesture } from '@/systems/arsenal/reading';
import { alignWeapon, poseAt } from '@/systems/arsenal/choreography';
import { strikeTiming, type StrokePlan } from '@/systems/arsenal/melee';
import type { AttackPlan } from '@/systems/arsenal/projection';
import { poseKeeper } from '@/systems/arsenal/display';
import { deployment } from '@/systems/arsenal/motion';
import { catalog, isWeapon } from '@/systems/arsenal/catalog';
import { mark } from './ornament';
import { outline } from './framing';
import { sweep } from './sweep';
import { panels, windowFor } from './panels';
import { basicSpec, isArm, neighbours, studies, type Framing } from './inspection';
import { handPreview, type Showcase } from './presentation';
import { seconds } from '@/systems/arsenal/wording';
import { describe, trial } from '@/systems/arsenal/describe';

let handsBank: Promise<ModelBank> | undefined;

// The gallery has no combat system or victim. Reuse field timing for
// a continuous three-stroke take ending in guard, or the chain's two arcs.
function previewSequence(first: AttackPlan | undefined, connected: boolean) {
  if (!first) return [];
  if (!first.combo) return [first, first];
  const link = connected ? 'hit' : 'miss';
  const { rate } = first.combo;
  return ([0, 1, 2] as const).map(index => {
    const combo: StrokePlan = { index, rate, from: index ? link : 'rest', to: index === 2 ? 'rest' : link };
    const { contact, interval } = strikeTiming(first.base, combo);
    return { ...first, combo, contact, interval };
  });
}

async function loadHands() {
  const loader = new GLTFLoader(),
    bank = new Map<string, ForestModel>();
  await Promise.all(
    ['crystal/arms.glb', 'crystal/lantern.glb'].map(async (path) => {
      const { scene, animations } = await loader.loadAsync(import.meta.env.BASE_URL + path);
      bank.set(path, { root: scene, clips: animations });
    }),
  );
  return bank;
}

export function gallery(host: HTMLElement, dialog: HTMLDialogElement, readCurrent: () => Showcase) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  const canvas = renderer.domElement;
  host.replaceChildren(canvas);
  const scene = new T.Scene(),
    table = new T.Group(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 25);
  const gen = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  const env = gen.fromScene(room, 0.05);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.46;
  gen.dispose();
  room.dispose();
  scene.add(table);
  for (const [color, power, x, y, z] of [
    [0xffe0bd, 2.24, -3, 4, 4],
    [0x7ed2ff, 2.23, 3, 2, -3],
    [0xffdb97, 1.66, -2, 2, -3],
    [0xb2dced, 0.73, 3, 1, 3],
  ] as const) {
    const light = new T.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let model: T.Group | undefined;
  const socket = new T.Vector3();
  let fit: ReturnType<typeof outline> | undefined;
  let arcFit: ReturnType<typeof sweep>;
  const slot = new ModelSlot((source, id) => {
    const prop = rigidCopy(source, 1);
    // The palm is defined in the equipped pose. Undo the actual mount
    // (side-handle baton, inverted cane) before normalising the study.
    const mount = alignWeapon(new T.Group(), id);
    mount.updateMatrix();
    const bound = new T.Box3().setFromObject(source);
    socket
      .set(-0.08, 0, 0)
      .applyMatrix4(mount.matrix.clone().invert())
      .sub(bound.getCenter(new T.Vector3()))
      .multiplyScalar(prop.scale.x);
    fit = outline(prop);
    model = prop;
    table.add(prop);
    return () => {
      prop.removeFromParent();
      model = undefined;
      fit = undefined;
    };
  });
  let spec: Showcase = { id: '', name: '' },
    mode = 'object',
    actor: ReturnType<typeof poseKeeper> | undefined;
  let hands: Hands | undefined, lens: FieldLens | undefined;
  let sequence: AttackPlan[] = [];
  let rev = 0,
    ready = false,
    request = 0,
    dirty = true;
  const frame = createPresentationFrame();
  frame.player.facing = -Math.PI / 2;
  let time = 0,
    last = 0,
    playing = false,
    loop = false,
    connect = true,
    speed = 0.5,
    auto = false;
  let yaw = 0,
    tilt = 0,
    zoom = 1,
    offX = 0,
    offY = 0,
    handMoved = false;
  const find = <A extends HTMLElement = HTMLElement>(q: string) => dialog.querySelector<A>(q)!;
  let framing: Framing = 'whole',
    lastHash = '';
  function frameObject(value: Framing) {
    framing = value;
    if (mode !== 'object' || !dialog.open) return;
    const b = catalog[spec.id];
    if (!b || !isWeapon(b)) return;
    if (value === 'head') {
      const [, , , power, angle] = studies[b.id];
      zoom = power;
      yaw = angle;
      tilt = 0.072;
    }
    if (value === 'grip') {
      zoom = 3.13;
      tilt = 0.068;
      yaw = -0.446;
    }
  }
  function reset() {
    const b = catalog[spec.id];
    yaw =
      mode === 'actor' || mode === 'pair'
        ? spec.plan
          ? 1.013
          : spec.slot === 'charm'
            ? -0.377
            : -0.266
        : spec.id === 'crowbar'
          ? 0.27
          : spec.id === 'waist_tools'
            ? 0.57
            : b && isWeapon(b)
              ? -0.28
              : spec.id.startsWith('foot_')
                ? -0.894
                : -0.519;
    tilt = mode === 'actor' || mode === 'pair' ? 0.03 : b && isWeapon(b) ? 0.027 : 0.211;
    zoom = 1;
    offX = offY = 0;
    handMoved = false;
    frameObject(framing);
  }
  function markDirty() {
    dirty = true;
    if (!request && !document.hidden && ready) request = requestAnimationFrame(render);
  }
  new ResizeObserver(markDirty).observe(canvas);
  document.addEventListener('visibilitychange', markDirty);
  canvas.addEventListener('webglcontextrestored', markDirty);
  const at = new T.Vector3();
  function render(now: number) {
    request = 0;
    if (!ready || document.hidden || !canvas.isConnected) return;
    const large = dialog.open,
      animated = auto || playing || (!large && !reduced.matches && !handMoved);
    if (animated) request = requestAnimationFrame(render);
    if (!dirty && now - last < (large ? 1000 / 60 - 1 : 1000 / 26)) return;
    const elapsed = Math.min(now - last, 66);
    last = now;
    dirty = false;
    const h = canvas.clientHeight,
      w = canvas.clientWidth;
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio, (large ? 1650 : 590) / Math.max(w, h));
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr))
      renderer.setSize(w * dpr, h * dpr, false);
    const id = spec.id,
      b = catalog[id],
      weapon = !!b && isWeapon(b);
    const use = spec.use;
    const duration = use ? (connect ? 1 : 0.72) * use.ms + 686 :
      loop && sequence.length ? sequence.reduce((ms, p) => ms + p.interval, 0) : (spec.plan?.interval ?? 3800);
    if (large && playing) time = (time + elapsed * speed) % duration;
    if (auto) yaw += elapsed * 0.00053;
    let a = loop ? sequence[0] : spec.plan;
    let local = time, seq = 1;
    while (loop && a && local >= a.interval && seq < sequence.length) {
      local -= a.interval;
      a = sequence[seq++];
    }
    const p = a ? poseAt(a, local, connect, seq) : undefined;
    const stop = use ? (connect ? 1 : 0.72) * use.ms : 0;
    const gesture: UseGesture | undefined = use
      ? {
          model: id,
          kind: use.kind,
          slot: 0,
          duration: use.ms,
          elapsed: Math.min(time, stop),
          progress: Math.min(time, stop) / use.ms,
          release: Math.max(0, Math.min(1, (time - stop) / 360)),
          outcome: time < stop ? 'holding' : connect ? 'opened' : 'cancelled',
          detail: use.name,
        }
      : undefined;
    if (large) {
      const progress = find<HTMLInputElement>('input');
      progress.max = String(duration);
      progress.valueAsNumber = time;
      const label = use
        ? time < stop
          ? '发动'
          : connect
            ? '已破封'
            : '中断'
        : p && a
          ? p.elapsedMs < a.contact
            ? '起手'
            : p.elapsedMs < a.contact + Math.min(90, a.interval * 0.235)
              ? connect
                ? '命中'
                : '挥空'
              : '收招'
          : '';
      find('output').textContent = (loop && a ? seq + ' · ' : '') + label + ' ' + (time / 1000).toFixed(2) + ' 秒';
    }
    const duo = mode === 'pair' && hands ? panels(canvas.width, canvas.height, hands.eye.aspect) : undefined;
    if ((mode === 'near' || duo) && hands) {
      frame.player.weaponDefinitionId = a?.base ?? spec.wear?.weapon ?? null;
      frame.player.melee = !!a?.combo;
      frame.player.attack = p ?? createPresentationFrame().player.attack;
      frame.elapsedMs = time;
      frame.equipment = gesture ? { use: gesture, trace: [], traceMs: 0, reserved: false } : undefined;
      hands.sample(frame, 0, 0);
      lens?.update(frame, 37, reduced.matches);
      renderer.toneMapping = T.NoToneMapping;
      renderer.toneMappingExposure = 1;
      if (duo) {
        renderer.clear();
        windowFor(renderer, duo.hands);
      }
      renderer.render(hands.scene, hands.eye);
      if (!duo) return;
      windowFor(renderer, duo.actor);
    }
    if (model) model.visible = mode === 'object';
    const turn = yaw + (!large && !handMoved && !reduced.matches ? 0.215 * Math.sin(now * 0.00052) : 0);
    let dist = 1.15;
    at.set(0, 0, 0);
    const aspect = duo ? duo.actor[2] / duo.actor[3] : w / h;
    if (actor) {
      actor.model.visible = mode === 'actor' || !!duo;
      if (actor.model.visible) {
        actor.sample(time, p, gesture);
        const flight = p ? deployment(p) : 0;
        at.set(0.55 * flight, 0.907 + flight * 0.081, 0);
        dist = p ? 2.49 + 1.059 * flight : 2.071;
        table.rotation.set(0, turn, 0, 'ZXY');
        if (arcFit) dist = arcFit(at, table.quaternion, tilt, aspect, !duo && w > 757 && h > 390);
      }
    }
    if (mode === 'object') {
      const roll = weapon
        ? large && framing === 'whole'
          ? w > h
            ? -0.866
            : -0.357
          : -0.63
        : id.startsWith('hand_')
          ? -0.512
          : id.startsWith('wrist_')
            ? id === 'wrist_spool'
              ? 0.79
              : id === 'wrist_dial'
                ? 0.44
                : -0.792
            : 0;
      table.rotation.set(0, turn, roll, 'ZXY');
      if (weapon) dist = large ? 1.042 : 0.947;
      if (id === 'long_spear' || id === 'long_sickle') dist *= 1.066;
      if (large && fit && (!weapon || framing === 'whole')) {
        dist = fit(at, table.quaternion, tilt, w / h, w >= 755 && h > 380);
      }
      if (large && b && isWeapon(b) && framing !== 'whole') {
        dist *= w < h ? 1.18 : 1.081;
        const [, x, y] = studies[b.id];
        if (framing === 'head') at.set(x, y, 0);
        else at.copy(socket);
        at.applyQuaternion(table.quaternion);
      }
    }
    const half = (dist * 0.5) / zoom / Math.min(1, aspect);
    at.x -= offX * half * 2;
    at.y += offY * half * 2;
    camera.left = -half * aspect;
    camera.right = -camera.left;
    camera.top = half;
    camera.bottom = -half;
    camera.position.copy(at).add(new T.Vector3(0, Math.sin(tilt) * 6, Math.cos(tilt) * 6));
    camera.lookAt(at);
    camera.updateProjectionMatrix();
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.105;
    renderer.render(scene, camera);
    if (duo) windowFor(renderer);
  }
  let start: { x: number; y: number; yaw: number; tilt: number; pan: boolean; dx: number; dy: number } | undefined;
  canvas.onpointerdown = (e) => {
    if (mode === 'near') return;
    canvas.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, yaw, tilt, pan: e.shiftKey || e.button !== 0, dx: offX, dy: offY };
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointermove = (e) => {
    if (!start) return;
    const x = e.clientX - start.x,
      y = e.clientY - start.y,
      px = Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight));
    if (Math.abs(x) + Math.abs(y) < 4) return;
    handMoved = true;
    if (start.pan && dialog.open) {
      offX = start.dx + x / px;
      offY = start.dy + y / px;
    } else {
      yaw = start.yaw + (5 * x) / px;
      tilt = T.MathUtils.clamp(start.tilt + (y * 2.9) / px, -1.51, 1.51);
    }
    auto = false;
    markDirty();
  };
  canvas.onpointerup = (e) => {
    if (start && !dialog.open && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5)
      open(readCurrent(), 'object');
    start = undefined;
  };
  canvas.onlostpointercapture = () => {
    start = undefined;
  };
  canvas.onwheel = (e) => {
    if (dialog.open && mode !== 'near') {
      e.preventDefault();
      zoom = T.MathUtils.clamp(zoom * (e.deltaY > 0 ? 0.889 : 1.13), 0.64, 4);
      markDirty();
    }
  };
  const release = () => {
    actor?.dispose();
    actor = undefined;
    arcFit = undefined;
    lens?.dispose();
    lens = undefined;
    if (hands) {
      hands.disposeKit();
      hands.scene.environment?.dispose();
      const skeletons = new Set<T.Skeleton>();
      hands.scene.traverse((n) => {
        if (n instanceof T.SkinnedMesh) skeletons.add(n.skeleton);
      });
      skeletons.forEach((k) => k.dispose());
      hands = undefined;
    }
  };

  let lastCard: Showcase;
  function preview(next: Showcase) {
    const serial = ++rev;
    lastCard = spec = next;
    mode = 'object';
    auto = playing = loop = false;
    ready = false;
    release();
    reset();
    host.replaceChildren(canvas);
    canvas.setAttribute('aria-label', spec.name + '，拖动可旋转，点击可放大');
    canvas.hidden = true;
    void slot.set(next.id).then(() => {
      if (serial !== rev || !next.id) return;
      if (!model) {
        const image = new Image();
        image.src = import.meta.env.BASE_URL + 'outfit/icons/' + next.id + '.webp';
        image.alt = next.name;
        host.append(image);
        return;
      }
      canvas.hidden = false;
      ready = true;
      markDirty();
    });
  }
  async function switchMode(target: string) {
    const serial = ++rev;
    ready = false;
    const continuePlaying = playing;
    const keepPose = dialog.querySelector('.stage')?.getAttribute('data-mode');
    mode = target;
    auto = false;
    reset();
    const stage = find('.stage'),
      hint = find('.hint'),
      message = find('.status');
    stage.dataset.mode = mode;
    stage.dataset.ready = 'false';
    stage.replaceChildren(canvas);
    canvas.hidden = true;
    if (mode === 'pair')
      stage.insertAdjacentHTML(
        'beforeend',
        '<div class="joint-guides" aria-hidden="true"><b>角色</b><b>第一人称</b><i></i></div>',
      );
    for (const v of dialog.querySelectorAll<HTMLElement>('[data-mode-btn]'))
      v.setAttribute('aria-pressed', String(v.dataset.modeBtn === target));
    const animate = mode !== 'object';
    find('.timeline').hidden = !animate;
    find('.spin').hidden = mode === 'near';
    find('.focus-controls').hidden = mode !== 'object' || !isArm(spec);
    const rail = dialog.querySelector<HTMLElement>('.sample-set');
    if (rail) rail.hidden = mode === 'near' || mode === 'pair';
    message.textContent = '正在载入工坊成品…';
    hint.textContent =
      mode === 'pair'
        ? '拖动可旋转角色 · 按 , 或 . 微调 0.01 秒'
        : mode === 'near'
          ? handPreview(spec)
            ? '随撬棍出手检查穿戴效果'
            : '第一人称使用实战视角'
          : '拖动旋转 · 滚轮缩放 · 按住 Shift 拖动平移';
    try {
      const look = spec.wear;
      if (mode === 'object') {
        await slot.set(spec.id);
        if (!model) throw Error('实物文件不可用');
      }
      if ((mode === 'actor' || mode === 'pair') && look && !actor) {
        await prepareKeeper();
        if (serial !== rev) return;
        const source = keeperMotionSource();
        if (!source) throw Error('守灯人骨架未能载入');
        const body = clone(source.scene);
        body.traverse((o) => {
          if (o instanceof T.Mesh) o.frustumCulled = false;
        });
        table.add(body);
        actor = poseKeeper(body, source.animations);
        await actor.appearance.set(look);
        if (serial !== rev) return;
        if (spec.plan && look.weapon) {
          table.rotation.set(0, 0, 0);
          arcFit = sweep(actor, spec.plan, look.weapon);
        }
      }
      if (serial !== rev) return;
      if ((mode === 'near' || mode === 'pair') && look && !hands) {
        const bank = await (handsBank ??= loadHands().catch((e) => {
          handsBank = undefined;
          throw e;
        }));
        if (serial !== rev) return;
        hands = new Hands(bank, look);
        lens = new FieldLens(hands.scene, look);
        await hands.ready;
      }
      if (serial !== rev) return;
      canvas.hidden = false;
      stage.dataset.ready = 'true';
      ready = true;
      canvas.setAttribute(
        'aria-label',
        spec.name +
          (mode === 'pair' ? '双视角回放' : mode === 'near' ? '第一人称' : mode === 'actor' ? '整身试装' : '实物放大'),
      );
      message.textContent = '';
      playing = animate && (keepPose && keepPose !== 'object' ? continuePlaying : !reduced.matches);
      controls();
      markDirty();
    } catch (error) {
      if (serial !== rev) return;
      console.warn('预览载入失败', error);
      message.textContent = '未能载入，切换视角可重试。';
    }
  }
  function controls() {
    for (const button of dialog.querySelectorAll<HTMLElement>('[data-focal]')) {
      button.setAttribute('aria-pressed', String(button.dataset.focal === framing));
    }
    const el = find('[data-cmd="play"]');
    el.innerHTML = mark(playing ? 'pause' : 'play') + (playing ? '暂停' : '播放');
    for (const option of dialog.querySelectorAll<HTMLElement>('[data-cmd]')) {
      const k = option.dataset.cmd;
      if (k === 'hit' || k === 'miss' || k === 'loop' || k === 'spin')
        option.setAttribute(
          'aria-pressed',
          String(k === 'hit' ? connect : k === 'miss' ? !connect : k === 'spin' ? auto : loop),
        );
    }
  }
  function open(next: Showcase, target: string) {
    if (dialog.open || !next.id) return;
    // Selectors update the preview without reloading or rotating the model.
    // Keep that exact roll when the user switches away and back in the viewer.
    lastCard = next;
    lastHash = location.hash;
    framing = 'whole';
    present(next, target);
  }
  function present(next: Showcase, target: string) {
    spec =
      handPreview(next) && next.wear
        ? { ...next, plan: describe(trial(catalog.crowbar!, 0)).a!, wear: { ...next.wear, weapon: 'crowbar' } }
        : next;
    const a = spec.plan;
    const use = spec.use;
    sequence = previewSequence(a, true);
    time = 0;
    connect = true;
    loop = false;
    speed = a || use ? 0.5 : 1;
    const buttons = [
      ['object', '实物'],
      ...(spec.wear
        ? [['actor', handPreview(spec) ? '持握试穿' : a ? '角色出手' : use ? '角色破封' : '角色试穿']]
        : []),
      ...(a || use
        ? [
            ['near', '第一人称'],
            ['pair', '双视角'],
          ]
        : []),
    ];
    const desc = a ? catalog[a.base] : undefined;
    const choices = neighbours(spec.id),
      b = catalog[spec.id];
    const focal = b && isWeapon(b) ? studies[b.id][0] : '';
    if (!buttons.some(([k]) => k === target)) target = 'actor';
    const change = (id: string) => {
      const b = catalog[id];
      if (!b || spec.id === id) return;
      ++rev;
      ready = false;
      release();
      slot.clear();
      const next = id === lastCard.id ? lastCard : basicSpec(b);
      present(next, mode);
    };
    dialog.innerHTML = `<div class="modal-head"><div class="viewer-title"><h2>${spec.name}</h2>${choices?.stepper ?? ''}</div><div class="tabs">${buttons.map(([k, label]) => `<button data-mode-btn="${k}">${label}</button>`).join('')}</div>
      <button class="close" aria-label="关闭预览" data-cmd="close">${mark('close')}</button></div>
      <div class="stage"></div>${choices?.strip ?? ''}<div class="status" role="status"></div>
      <div class="spin"><div class="focus-controls" hidden>
        <button data-focal="whole">全貌</button><button data-focal="head">${focal}</button><button data-focal="grip">握柄</button>
        </div><button data-cmd="spin">自动旋转</button><button data-cmd="zoom-out" aria-label="缩小">−</button><button data-cmd="zoom-in" aria-label="放大">＋</button><button data-cmd="fit">复位</button></div>
      <div class="timeline">
        <div><button data-cmd="play"></button><input type="range" min="0" step="0.1" max="${a?.interval ?? 3800}" value="0" aria-label="回放时间"><output></output>
        <select aria-label="播放速度"><option value="0.25">¼ 倍</option><option value="0.5">½ 倍</option><option value="1">原速</option></select></div>
        ${
          a
            ? `<div><button data-cmd="hit">命中</button><button data-cmd="miss">挥空</button><button data-cmd="loop">连击</button>
          <button data-cmd="start">起手</button><button data-cmd="contact">命中 · ${seconds(a.contact)}</button><button data-cmd="return">收招</button></div>`
            : use
              ? `<div><button data-cmd="hit">成功</button><button data-cmd="miss">中断</button><button data-cmd="start">取物</button><button data-cmd="contact">${use.name} · ${seconds(use.ms)}</button><button data-cmd="return">收回</button></div>`
              : ''
        }
      </div>
      <div class="modal-foot"><span class="hint"></span><span>${desc && isWeapon(desc) ? desc.attack : ''}</span></div>`;
    const slider = find<HTMLInputElement>('input'),
      pace = find<HTMLSelectElement>('select');
    pace.value = String(speed);
    slider.oninput = () => {
      playing = false;
      time = slider.valueAsNumber;
      controls();
      markDirty();
    };
    pace.onchange = () => {
      speed = Number(pace.value);
      markDirty();
    };
    dialog.onclick = (e) => {
      if (
        e.target === dialog &&
        !(
          e.clientX >= dialog.getBoundingClientRect().left &&
          e.clientX <= dialog.getBoundingClientRect().right &&
          e.clientY >= dialog.getBoundingClientRect().top &&
          e.clientY <= dialog.getBoundingClientRect().bottom
        )
      )
        dialog.close();
      const v = (e.target as Element).closest('button');
      if (!v) return;
      const { cmd, modeBtn, jump, focal } = v.dataset;
      if (jump) {
        change(jump);
        return;
      }
      if (focal) {
        framing = focal as Framing;
        auto = false;
        reset();
        controls();
        markDirty();
        return;
      }
      if (modeBtn) {
        void switchMode(modeBtn);
        return;
      }
      switch (cmd) {
        case 'close':
          dialog.close();
          return;
        case 'spin':
          auto = !auto;
          break;
        case 'zoom-out':
          zoom = Math.max(0.64, zoom * 0.789);
          break;
        case 'zoom-in':
          zoom = Math.min(4, zoom * 1.28);
          break;
        case 'fit':
          auto = false;
          framing = 'whole';
          reset();
          break;
        case 'play':
          playing = !playing;
          break;
        case 'loop':
          loop = !loop;
          time = 0;
          break;
        case 'hit':
        case 'miss':
          connect = cmd === 'hit';
          sequence = previewSequence(a, connect);
          if (use) time = use.ms * (connect ? 1 : 0.72) + (playing ? -185 : 68);
          if (!playing && a) time = a.contact + (a.interval - a.contact) * 0.246;
          break;
        case 'start':
        case 'contact':
        case 'return':
          if (use) {
            playing = false;
            time =
              cmd === 'start'
                ? use.ms * 0.36
                : cmd === 'contact'
                  ? use.ms * (connect ? 0.94 : 0.71)
                  : use.ms * (connect ? 1 : 0.72) + 167;
            break;
          }
          if (!a) return;
          playing = false;
          time =
            cmd === 'start'
              ? a.contact * 0.65
              : cmd === 'contact'
                ? a.contact
                : a.contact + (a.interval - a.contact) * 0.37;
      }
      controls();
      markDirty();
    };
    dialog.onkeydown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      if (mode !== 'object' && (e.key === ',' || e.key === '.' || e.key === '，' || e.key === '。')) {
        e.preventDefault();
        playing = false;
        time = T.MathUtils.clamp(time + (e.key === ',' || e.key === '，' ? -10 : 10), 0, Number(slider.max));
        controls();
        markDirty();
        return;
      }
      if (!choices) return;
      if (e.key === '[' || e.key === ']') {
        e.preventDefault();
        change(e.key === '[' ? choices.previous.id : choices.next.id);
      }
    };
    if (!dialog.open) dialog.showModal();
    else find<HTMLElement>('[data-mode-btn="' + target + '"]').focus({ preventScroll: true });
    void switchMode(target);
  }
  dialog.addEventListener('close', () => {
    const id = spec.id;
    dialog.onclick = dialog.onkeydown = null;
    if (id !== lastCard.id && catalog[id] && location.hash === lastHash) {
      release();
      ready = false;
      ++rev;
      slot.clear();
      host.replaceChildren(canvas);
      canvas.hidden = true;
      location.hash = encodeURIComponent('base:' + id);
    } else preview(lastCard);
    dialog.replaceChildren();
  });
  return { open, preview };
}
