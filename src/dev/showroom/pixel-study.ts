import * as T from 'three';
import { PixelFilm, pixelHeights } from '@/systems/render/pixel-film';
import { diorama } from './pixel-scene';
import { collect } from './catalog';
import './pixel-study.css';

export async function study() {
  const params = new URLSearchParams(location.search);
  document.title = '灯与晶 · 像素小样';
  document.body.className = 'study';
  document.body.innerHTML = `<header>
 <a href="./model-showroom.html">‹　模型陈列室</a>
 <div class="spacer"></div>
 <div class="choices" id="shots"><button>净化点　守灯人</button><button>裂隙　负晶行者</button></div>
 <div class="spacer"></div><button id="reset">复位　F</button><button id="pause">暂停</button>
 </header>
 <div id="frame">
   <div id="caption"><small>COH  /  PIXEL STUDY　01</small><strong>灯与晶</strong></div>
   <div id="loading">正在布光…</div>
   <div id="handle" hidden><span>原图</span><span>像素</span><b>‹　›</b></div>
 </div>
 <footer>
   <div class="choices" id="modesStudy"><button>原图</button><button>对比</button><button>像素</button></div>
   <div id="help">拖动旋转　·　滚轮推近　·　空格对比</div>
   <div id="meter">
     <label for="compensation">曝光</label>
     <input type="range" id="compensation" min="-1.5" max="1.5" step="0.1" value="0">
     <button id="zero" title="恢复默认曝光" aria-label="恢复默认曝光"></button>
   </div>
   <div class="choices" id="sizes">${pixelHeights.map((h) => '<button>' + h + 'p</button>').join('')}</div>
   <button id="dither">抖色</button><output id="size"></output>
 </footer>`;
  const el = (id: string) => document.getElementById(id)!;
  const frame = el('frame'),
    handle = el('handle');
  const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const exposure = el('compensation') as HTMLInputElement;
  function expose() {
    const ev = exposure.valueAsNumber;
    renderer.toneMappingExposure = 1.13 * 2 ** ev;
    el('zero').textContent = (ev > 0 ? '+' : '') + ev.toFixed(1) + ' EV';
  }
  exposure.oninput = expose;
  el('zero').onclick = () => {
    exposure.value = '0';
    expose();
  };
  expose();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  frame.prepend(renderer.domElement);
  const { entries } = await collect();
  const set = diorama(entries, renderer.domElement);
  const film = new PixelFilm();
  let divider = 0.5,
    view = 2,
    paused = false;
  function resize() {
    const w = frame.clientWidth,
      h = frame.clientHeight;
    if (!w || !h) return;
    // A short window still needs a full source row for every pixel row in the study.
    const ratio = Math.min(
      4096 / w,
      Math.max(film.height / h, Math.min(window.devicePixelRatio, 1800 / w, 1280 / h)),
    );
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
    film.resize(renderer.domElement.width, renderer.domElement.height);
    set.camera.aspect = w / h;
    set.camera.updateProjectionMatrix();
    el('size').textContent = Math.round((film.height * w) / h) + ' × ' + film.height;
  }
  new ResizeObserver(resize).observe(frame);
  function choose(id: string, values: string[], key: string, initial: number, onChange: (i: number) => void) {
    const buttons = Array.from(el(id).querySelectorAll('button'));
    buttons.forEach(
      (button, i) =>
        (button.onclick = () => {
          buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
          onChange(i);
          params.set(key, values[i]!);
          history.replaceState(null, '', '?' + params);
        }),
    );
    const index = values.indexOf(params.get(key) ?? '');
    buttons[index < 0 ? initial : index]!.click();
    return buttons;
  }
  choose('shots', ['keeper', 'Bearer'], 'model', 0, (i) => set.shot(i === 1));
  choose('sizes', pixelHeights.map(String), 'lines', 0, (i) => {
    film.height = pixelHeights[i]!;
    resize();
  });
  const modes = choose('modesStudy', ['original', 'split', 'pixel'], 'view', 2, (i) => {
    view = i;
    film.split = i === 0 ? 1 : i === 1 ? divider : 0;
    handle.hidden = i !== 1;
    (el('dither') as HTMLButtonElement).disabled = i === 0;
    for (const btn of el('sizes').querySelectorAll('button')) btn.disabled = i === 0;
  });
  el('reset').onclick = set.reset;
  el('pause').onclick = () => {
    paused = !paused;
    el('pause').textContent = paused ? '继续' : '暂停';
  };
  el('dither').setAttribute('aria-pressed', 'true');
  el('dither').onclick = () => {
    film.dither = !film.dither;
    el('dither').setAttribute('aria-pressed', String(film.dither));
  };
  handle.onpointerdown = (e) => handle.setPointerCapture(e.pointerId);
  handle.onpointermove = (e) => {
    if (!handle.hasPointerCapture(e.pointerId)) return;
    divider = T.MathUtils.clamp(
      (e.clientX - frame.getBoundingClientRect().left) / frame.clientWidth,
      0.09,
      0.91,
    );
    film.split = divider;
    handle.style.left = divider * 100 + '%';
  };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'Space') {
      e.preventDefault();
      modes[view === 1 ? 2 : 1]!.click();
    }
    if (e.code === 'KeyF') set.reset();
  });
  let last = performance.now(),
    time = 1.8;
  function draw(now: number) {
    const dt = paused ? 0 : Math.min(0.05, (now - last) / 1000);
    time += dt;
    last = now;
    set.update(time, dt);
    film.render(renderer, set.scene, set.camera);
    requestAnimationFrame(draw);
  }
  draw(last);
  el('loading').remove();
}
