import type { SpeedSeries } from './speed-series';
import type { WeaponStudy } from './weapon-study';

type Take = WeaponStudy['takes'][number];
const speeds = [
  ['肩', '右肩关节', '#74bdff'],
  ['肘', '右肘关节', '#cb9eff'],
  ['手', '右手握点', '#6fe3bc'],
  ['锤头', '平锤面中心', '#ffb45e'],
] as const;
const angles = [
  ['右腕', '右前臂与掌轴的夹角', '#74bdff'],
  ['掌与柄', '右手掌轴与握柄的夹角', '#ffb45e'],
  ['左腕', '左前臂与掌轴的夹角', '#6fe3bc'],
  ['掌与提梁', '左手掌轴与提梁切线的夹角', '#cb9eff'],
] as const;
const left = 40, right = 20, top = 12, bottom = 23;

// Both samples at a handoff have the same time but refer to different
// ends of the hammer. Keep one on each arc, with no line joining them.
function sectionsFor(take: Take, series: SpeedSeries, showAngles: boolean) {
  const { points, peaks } = series;
  if (showAngles || take.version < 9) return [{ start: 0, claw: take.strikes[0]!.claw, points, peaks }];
  return take.strikes.map(({ start, at, claw }, i) => {
    const end = take.strikes[i + 1]?.start ?? Infinity;
    const arc = points.filter((p, j) =>
      (p.ms > start || (p.ms === start && points[j + 1]?.ms !== start)) &&
      (p.ms < end || (p.ms === end && points[j - 1]?.ms !== end)));
    // The return to guard can be faster than a shoulder's drive. Limit
    // the legend and its jump buttons to this stroke's run-up to contact.
    const drive = arc.filter(p => p.ms < at);
    const local = peaks.map((_, j) => drive.reduce((best, p) => p.values[j]! > best.values[j]! ? p : best));
    return { start, claw, points: arc, peaks: local };
  });
}

export function speedPlot(seek: (seconds: number) => void) {
  const panel = document.getElementById('velocity-panel')!;
  const keys = document.getElementById('velocity-keys')!;
  const units = keys.querySelector('div')!;
  const speedTitle = units.title;
  const plot = document.querySelector<SVGSVGElement>('#velocity-plot')!;
  const description = plot.getAttribute('aria-label')!;
  const timecode = document.getElementById('timecode')!;
  const scrub = document.getElementById('scrub')!;
  const transport = document.querySelector('#motion .tools')!;
  let series: SpeedSeries | undefined;
  let strikes: Take['strikes'] = [];
  let sections: ReturnType<typeof sectionsFor> = [], active = -1;
  let ms = 0, width = 0, height = 0, ceiling = 1;
  let cursor: SVGGElement | null = null;
  let channels: typeof speeds | typeof angles = speeds;
  const labels = speeds.map((_, j) => {
    const key = document.createElement('button');
    key.innerHTML = '<span></span><b></b><small></small>';
    key.onclick = () => { if (sections[active]) seek(sections[active]!.peaks[j]!.ms / 1000); };
    keys.append(key);
    return { key, name: key.querySelector('span')!, current: key.querySelector('b')!, peak: key.querySelector('small')! };
  });

  const x = (t: number) => left + t * width / series!.duration;
  const y = (v: number) => top + (1 - v / ceiling) * height;

  function legend(index: number) {
    active = index;
    const part = sections[index]!;
    const showAngles = channels === angles;
    const claw = !showAngles && part.claw;
    const combo = sections.length > 1;
    const pointName = claw ? '分叉羊角接触点' : speeds[3][1];
    const prefix = combo ? '第 ' + (index + 1) + ' 击' : '';
    units.title = showAngles ? '腕角为前臂与手掌的夹角，手腕伸直时为零。掌轴取掌骨局部纵轴。点击跳到峰值。'
      : combo ? '图例显示当前一击从起手到接触前的峰值。点击各列可跳转。' : speedTitle.replace(speeds[3][1], pointName);
    plot.setAttribute('aria-label', showAngles ? '双手腕角和掌轴与握柄、提梁切线的夹角，横轴为毫秒，纵轴为度。拖动曲线可逐帧查看。'
      : prefix + description.replace(speeds[3][1], pointName));
    channels.forEach(([name, point, color], i) => {
      const label = labels[i]!;
      label.key.style.setProperty('--line', color);
      label.name.textContent = i === 3 && !showAngles ? (claw ? '羊角' : combo ? '锤面' : name) : name;
      label.key.title = '跳到' + prefix + (claw && i === 3 ? pointName : point) + (showAngles ? '的峰值' : '的速度峰值');
      const p = part.peaks[i]!, v = p.values[i]!;
      const peak = showAngles ? v.toFixed(1) + '°' : v.toFixed(2);
      label.peak.textContent = `峰 ${peak} · ${Number(p.ms.toFixed(1))} ms`;
    });
  }

  function update(time: number) {
    ms = time;
    if (!series || !cursor) return;
    let i = 0;
    while (i + 1 < sections.length && time >= sections[i + 1]!.start - 1e-6) i++;
    if (active !== i) legend(i);
    const values = series.at(time);
    cursor.setAttribute('transform', `translate(${x(time)} 0)`);
    values.forEach((v, j) => {
      labels[j]!.current.textContent = channels === angles ? v.toFixed(1) + '°' : v.toFixed(2);
      cursor!.children[j + 1]!.setAttribute('cy', String(y(v)));
    });
  }

  // Only the cursor and readouts move during playback. Keep the scales
  // shared by all four paths, including in a narrow workshop panel.
  function draw() {
    if (!series || panel.hidden) return;
    width = plot.clientWidth - left - right;
    height = plot.clientHeight - top - bottom;
    if (width <= 0 || height <= 0) return;
    const { peaks, points, duration } = series;
    const maximum = Math.max(...peaks.map((p, j) => p.values[j]!));
    ceiling = channels === angles ? Math.ceil(maximum / 20) * 20 : Math.max(4, Math.ceil(maximum / 4) * 4);
    const lines: string[] = [];
    for (let i = 0; i <= 4; i++) {
      const value = ceiling * i / 4;
      lines.push(`<path d="M${left} ${y(value)}h${width}"/><text x="${left - 9}" y="${y(value) + 4}" text-anchor="end">${value}</text>`);
    }
    const step = [50, 100, 200, 250, 500, 1000].find(n => n * width / duration > 54) ?? 1000;
    for (let t = 0; t < duration; t += step) {
      if (x(duration) - x(t) < 72) break;
      lines.push(`<path d="M${x(t)} ${top}v${height}" opacity=".6"/><text x="${x(t)}" y="${y(0) + 16}" text-anchor="middle">${t}</text>`);
    }
    lines.push(`<text x="${x(duration)}" y="${y(0) + 16}" text-anchor="end">${Math.round(duration)} ms</text>`);
    for (const s of strikes) {
      const start = x(s.at), span = x(s.at + s.hold) - start;
      if (s.hold) lines.push(`<rect x="${start}" y="${top}" width="${span}" height="${height}" fill="#ffb45e1a" stroke="none"/>`);
      lines.push(`<path d="M${start} ${top}v${height}" stroke="#edb875" stroke-dasharray="3 4"/>`);
    }
    for (const [i, part] of sections.entries()) {
      if (sections.length > 1) {
        const u = x(part.start);
        if (i) lines.push(`<path d="M${u} ${top}v${height}" stroke="#8aa19f" stroke-dasharray="2 3"/>`);
        const compact = x(sections[i + 1]?.start ?? duration) - u < 58;
        const name = part.claw ? '羊角' : '锤面';
        lines.push(`<text x="${u + 5}" y="${top - 1}">${i + 1}${compact ? ' ' : ' · '}${name}</text>`);
      }
    }
    for (const [j, [,, color]] of channels.entries()) {
      for (const path of j === 3 ? sections.map(s => s.points) : [points]) {
        const coords = path.map(p => x(p.ms).toFixed(2) + ',' + y(p.values[j]!).toFixed(2)).join(' ');
        lines.push(`<polyline stroke="${color}" points="${coords}"/>`);
      }
    }
    for (const part of sections) for (const [j, p] of part.peaks.entries()) {
      const v = p.values[j]!, color = channels[j]![2];
      lines.push(`<circle cx="${x(p.ms)}" cy="${y(v)}" r="3.5" fill="${color}" stroke="#11181b"/>`);
    }
    const dots = channels.map(([,, color]) => `<circle r="4" stroke="${color}" stroke-width="2" fill="#101619"/>`).join('');
    plot.innerHTML = lines.join('') + `<g><path d="M0 ${top - 4}v${height + 5}" stroke="#ecfff8"/>${dots}</g>`;
    cursor = plot.querySelector('g');
    update(ms);
  }
  new ResizeObserver(draw).observe(plot);

  function scrubAt(event: PointerEvent) {
    if (!series || width <= 0) return;
    const ratio = (event.clientX - plot.getBoundingClientRect().left - left) / width;
    seek(Math.max(0, Math.min(1, ratio)) * series.duration / 1000);
  }
  plot.onpointerdown = e => {
    if (e.button || !e.isPrimary) return;
    plot.setPointerCapture(e.pointerId);
    scrubAt(e);
  };
  plot.onpointermove = e => { if (plot.hasPointerCapture(e.pointerId)) scrubAt(e); };

  function show(take?: Take, time = 0, showAngles = false) {
    const next = showAngles ? take?.anglesAt(time) : take?.velocity(time);
    if (next === series) return;
    channels = showAngles ? angles : speeds;
    units.innerHTML = showAngles ? '夹角<small>度 °</small>' : '线速度<small>m/s</small>';
    series = next;
    strikes = take?.strikes ?? [];
    sections = take && series ? sectionsFor(take, series, showAngles) : [];
    active = -1;
    panel.hidden = !series;
    (series ? transport : scrub).append(timecode);
    ms = time * 1000;
    if (series) draw();
    else {
      cursor = null;
      plot.replaceChildren();
    }
  }
  return { update, show };
}
