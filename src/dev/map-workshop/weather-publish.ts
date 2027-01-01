import { R100_NATIVE_WORLDS } from '@/generated/r100-native-worlds';
import {
  climateError,
  editClimate,
  sameClimate,
  sampleClimate,
  type RiftClimate,
} from '@/generation/world-study/rift-climate';
import { acceptClimateWrite, currentClimate } from '@/generation/world-study/rift-weather';
import { skies, type Field, type Weather } from './model';

// All undo states of one loaded map share the same original surface. Applying
// a row is independent of draft undo and never marks unexported edits saved.
const published = new WeakMap<NonNullable<Field['surface']>, RiftClimate>();
const conflicts = new WeakSet<NonNullable<Field['surface']>>();
let writing = false;
function comparison(f: Field) {
  const { world, grade, seed, weather, surface } = f;
  if (!surface?.weather?.cycle || !weather.cycle) return;
  const title =
    R100_NATIVE_WORLDS.find((w) => w.id === world)!.label +
    ' · ' +
    { low: '低', medium: '中', severe: '重' }[grade] +
    '污染';
  const known = published.get(surface) ?? editClimate(world, grade, seed, surface.weather);
  const after = editClimate(world, grade, seed, weather);
  return { title, seed, known, after, saved: published.has(surface), stale: conflicts.has(surface) };
}

type Comparison = NonNullable<ReturnType<typeof comparison>>;
function summary({ title, seed, known, after }: Comparison) {
  // Only an unchanged draft may offer to restore the live row. Local edits
  // still compare against their original row and must pass the server's CAS.
  const before = sameClimate(known, after) ? currentClimate(known.worldId, known.grade) : known;
  const restore = !sameClimate(known, before);
  // Display the sampled values in this map's coordinate system. The row
  // itself carries the difference to be applied to all seeds.
  const values = (w: Weather) => [
    skies[w.sky],
    w.light,
    w.fog,
    w.intensity,
    w.wind,
    w.cycle!.period,
    w.cycle!.phase,
    w.cycle!.swing,
    w.cycle!.mask,
  ];
  const labels = [
    '天气',
    '光照',
    '雾浓度',
    '基准强度',
    '横风',
    '周期（秒）',
    '开场进度 %',
    '强度起伏',
    '听距缩减 %',
  ];
  const old = values(sampleClimate(before, seed)),
    next = values(sampleClimate(after, seed));
  const changes = labels.flatMap((name, i) =>
    old[i] === next[i] ? [] : [name + '　' + old[i] + ' → ' + next[i]],
  );
  return { title, before, after, changes, error: climateError(after), restore };
}

// Keep just the two small rows, never a previous map. Only replace the write
// controls after HMR, leaving the preview clock, sliders and undo stack alone.
let displayed: Comparison | undefined;
if (import.meta.hot) {
  import.meta.hot.on('vite:afterUpdate', () => {
    if (!displayed || writing || !sameClimate(displayed.known, displayed.after)) return;
    const panel = document.querySelector('.publish-weather');
    if (panel) panel.outerHTML = render(displayed);
  });
}

export function publishPanel(f: Field) {
  displayed = comparison(f);
  return displayed ? render(displayed) : '';
}

function render(value: Comparison) {
  const { title, error, changes, restore } = summary(value);
  const { saved, stale } = value;
  const status =
    error ||
    changes.join('\n') ||
    (stale
      ? '当前草案已与最新表格一致，本次未写入。'
      : saved
        ? '已写入。重新生成即可查看新底图。'
        : '天气与底图相同。');
  return `<section class="publish-weather">
    <h4>新行程 · ${title}</h4>
    <p>只写入这一档天气。其他种子沿用各自的风向和开场差异，已出发的行程不变。</p>
    ${restore ? '<p>当前表格与本页天气不同。箭头左侧是表中现值，右侧是确认后将写入的天气。</p>' : ''}
    ${!restore && stale && changes.length ? '<p class="error">另一处已改过天气，本次未写入。下方对照的是上次冲突时的表格，确认写入时会再次核对。</p>' : ''}
    <div class="result ${error ? 'error' : ''}" id="weather-changes">${status}</div>
    <button id="publish-weather" class="near" ${error || !changes.length || writing ? 'disabled' : ''}>${writing ? '写入中…' : '写入新行程天气'}</button>
    <p>写入后，撤销只影响草案。若要改回原值，恢复底图天气后再次写入。</p>
  </section>`;
}

export async function publishWeather(f: Field, refresh: () => void, notice: (text: string) => void) {
  const value = comparison(f);
  const surface = f.surface;
  if (!value || !surface || writing) return;
  const { title, before, after, changes, error, restore } = summary(value);
  if (error || !changes.length) return;
  if (
    !confirm(
      (restore ? '当前表格与本页天气不同。\n' : '') +
        '要将以下天气写入「' +
        title +
        '」的所有新行程吗？\n\n' +
        changes.join('\n') +
        '\n\n将更新本地 data/rift-weather.csv 和生成文件。当前草案、其他档位和已出发行程保持不变。',
    )
  )
    return;
  const previous = currentClimate(f.world, f.grade);
  writing = true;
  refresh();
  try {
    const result = await fetch('/__map-workshop/weather', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-COH-Workshop': 'weather' },
      body: JSON.stringify({ before, after }),
    });
    const reply = await result.json();
    if (
      result.status === 409 &&
      !climateError(reply.current) &&
      reply.current.worldId === f.world &&
      reply.current.grade === f.grade
    ) {
      acceptClimateWrite(previous, reply.current);
      published.set(surface, reply.current);
      conflicts.add(surface);
    }
    if (!result.ok || !reply.saved) return notice(reply.error || '未能写入。请检查天气表。');
    acceptClimateWrite(previous, after);
    conflicts.delete(surface);
    published.set(surface, after);
    notice(title + '的天气已写入。重新生成可核对新底图，其他编辑仍需导出草案。');
  } catch {
    notice('未收到写入确认。请核对本地天气表，当前草案已保留。');
  } finally {
    writing = false;
    refresh();
  }
}
