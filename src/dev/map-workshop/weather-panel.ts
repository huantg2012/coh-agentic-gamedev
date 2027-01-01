import { weatherAt, weatherName, weatherOptions } from '@/generation/world-study/rift-weather';
import { skies, type Field, type Weather } from './model';

type Slider = (label: string, key: string, value: number, min?: number, max?: number) => string;
const seconds = (n: number) => n.toFixed(1) + ' 秒';
const percent = (n: number) => Math.round(n) + '%';

function weatherRoll({ weather: w, world, grade }: Field) {
  const options = weatherOptions(world).filter(row => row[grade] > 0);
  const odds = options.map(row => row.name + ' ' + row[grade] + '%').join('　');
  return `
    <div class="row"><strong id="weather-kind">${weatherName(world, w) ?? skies[w.sky]}</strong>
      <button id="roll-weather">重抽天气</button></div>
    <details><summary>本地区当前污染档的天气概率</summary><p>${odds}</p></details>
    <p>正式出发前会随机生成天气。这里的调整只用于草案预览和试玩。</p>`;
}

export function weatherControls(f: Field, slider: Slider, view: boolean) {
  const w = f.weather;
  const c = w.cycle;
  const heading = c
    ? weatherRoll(f)
    : '<p>旧版底图只有静态预览。重新生成可使用当前版本的天气。</p>';
  const picker =
    '<label class="row">天气<select id="sky">' +
    Object.entries(skies)
      .map(
        ([id, label]) =>
          '<option value="' + id + '" ' + (id === w.sky ? 'selected' : '') + '>' + label + '</option>',
      )
      .join('') +
    '</select></label>';
  const animated = !!c && w.sky !== 'clear';
  const forecast =
    animated && view
      ? `
    <fieldset class="front" aria-label="天气预览" disabled>
      <div class="row"><b>开场后 <span id="front-time">0.0 秒</span></b><span id="front-label"></span></div>
      <svg viewBox="0 0 240 50" width="100%" aria-label="一轮天气强度">
        <path d="M0 4H240 M0 25H240 M0 46H240" stroke="#425856"/>
        <path id="storm-curve" stroke="#90d9c8" fill="#90d9c820" stroke-width="1.5"/>
        <path id="storm-mark" d="M0 1V49" stroke="#e8c897" stroke-width="2"/>
      </svg>
      <input id="front-clock" aria-label="预览行程秒数" type="range" min="0" step="0.1" max="${c.period}" value="0">
      <div class="row"><span>开场</span><span id="front-end">${c.period} 秒</span></div>
      <div class="front-tools"><button id="front-toggle">暂停</button><button data-front="0">最弱</button><button data-front="50">最强</button><button data-front="start">开场</button></div>
      <p id="front-now"></p><p>这里显示天气单独造成的变化，100% 指当前污染档的常规听距。屋内和桥下不受降水影响。视距、武器声和呼援不随天气缩短。</p>
      <button id="front-use">用此时刻开场</button>
    </fieldset>`
      : '';
  return (
    heading +
    picker +
    (c && view
      ? '<label class="row">观察位置<select id="front-location"><option value="">自由查看</option></select></label><p id="front-exposure" hidden></p>'
      : '') +
    forecast +
    (animated
      ? '<h4>一轮天气</h4>' +
        slider('周期（秒）', 'period', c.period, 12, 120) +
        slider('开场进度 %', 'phase', c.phase, 0, 99) +
        slider('强度起伏', 'swing', c.swing, 0, 50) +
        slider('听距缩减 %', 'mask', c.mask, 0, 25)
      : '') +
    (w.sky === 'clear'
      ? ''
      : slider(c ? '基准强度' : '强度', 'intensity', w.intensity) + slider('横风', 'wind', w.wind, -100)) +
    slider('光照', 'light', w.light) +
    slider('雾浓度', 'fog', w.fog) +
    '<button id="front-reset">恢复底图天气</button>'
  );
}

export function changeWeather(w: Weather, id: string, value: string | number): Weather {
  if (id === 'sky') {
    if (typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(skies, value)) return w;
    const sky = value as Weather['sky'];
    // A dry roll has no precipitation to bring back when the designer
    // explicitly enables it. Keep any existing authored values otherwise.
    if (w.cycle && w.sky === 'clear' && sky !== 'clear' && !w.intensity && !w.cycle.swing)
      return { ...w, sky, intensity: 35, cycle: { ...w.cycle, swing: 20 } };
    return { ...w, sky };
  }
  if (w.cycle && ['period', 'phase', 'swing', 'mask'].includes(id))
    return { ...w, cycle: { ...w.cycle, [id]: Number(value) } };
  if (['light', 'fog', 'intensity', 'wind'].includes(id)) return { ...w, [id]: Number(value) };
  return w;
}

export function phaseTime(w: Weather, phase: string) {
  return !w.cycle || phase === 'start'
    ? 0
    : ((Number(phase) - w.cycle.phase + 100) % 100) * w.cycle.period * 10;
}

export function startAt(w: Weather, ms: number) {
  if (!w.cycle) return w;
  return changeWeather(w, 'phase', (w.cycle.phase + Math.round(ms / (w.cycle.period * 10))) % 100);
}

/** The scrubber is an inspection tool. It edits the opening phase only when
 * the user asks. Painting or exporting must not sample a moving clock. */
export function updateForecast(w: Weather, clock: number, playing: boolean) {
  const c = w.cycle,
    slider = document.querySelector<HTMLInputElement>('#front-clock');
  if (!c) return;
  // Paused scrubbing can select either end of the same cycle. Only the
  // readout wraps during playback, preserving the continuous weather clock.
  const periodMs = c.period * 1000;
  const ms = !playing && clock === periodMs ? periodMs : clock % periodMs;
  const test = document.querySelector<HTMLButtonElement>('#trial-weather');
  if (test?.disabled) test.disabled = false;
  if (!slider) {
    const base = document.getElementById('front-base');
    if (base) {
      const frame = weatherAt(w, clock);
      const summary = skies[w.sky] + ' · 周期内 ' + seconds(ms / 1000) + ' · 强度 ' +
        Math.round(frame.intensity) + ' · 室外脚步听距 ' + percent(frame.footstep * 100);
      if (base.textContent !== summary) base.textContent = summary;
    }
    return;
  }
  // Don't accept time controls until the first WebGL frame can respond.
  const controls = slider.closest('fieldset');
  if (controls?.disabled) controls.disabled = false;
  const frame = weatherAt(w, clock);
  slider.max = String(c.period);
  slider.value = String(ms / 1000);
  const set = (id: string, txt: string) => {
    const el = document.getElementById(id)!;
    if (el.textContent !== txt) el.textContent = txt;
  };
  set('front-toggle', playing ? '暂停' : '播放');
  set('front-time', seconds(ms / 1000));
  set('front-end', c.period + ' 秒');
  set('front-label', '强度 ' + Math.round(frame.intensity));
  set(
    'front-now',
    '室外脚步听距 ' +
      percent(frame.footstep * 100) +
      '　' +
      (frame.wind < 0 ? '←' : '→') +
      ' 风速 ' +
      Math.abs(frame.wind).toFixed(1) +
      ' 单位/秒',
  );
  const curve = document.getElementById('storm-curve')!;
  const key = [c.phase, c.swing, w.intensity].join('/');
  if (curve.getAttribute('data-curve') !== key) {
    const path = Array.from(
      { length: 81 },
      (_, i) => 3 * i + ' ' + (46 - 0.42 * weatherAt(w, i * c.period * 12.5).intensity).toFixed(2),
    );
    curve.setAttribute('d', 'M0 46L' + path.join('L') + 'L240 46Z');
    curve.setAttribute('data-curve', key);
  }
  document
    .getElementById('storm-mark')!
    .setAttribute('transform', 'translate(' + (240 * ms) / (c.period * 1000) + ' 0)');
}
