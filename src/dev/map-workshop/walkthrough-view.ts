import { footstepReading } from './footstep-reading';
import { routeRecognition } from './rehearsal';
import { metresText } from '@/config/rift-distance';
import { skies, type Field } from './model';
import { contactsPanel, contactColour } from './contact-view';
import type { Walkthrough } from './walkthrough';
import { drawReference, offsetText } from './route-guide';
import type { Vector2 } from '@/types/game-types';

const time = (ms: number) => (ms / 1000).toFixed(1);
const marker = { injury: '#ff9470', search: '#74efce', other: '#d6c1ff', trail: '#ffcd79' };
export function visitPanel(w: Walkthrough, model: boolean, field: Field) {
  if (model) return '<p>试走记录在平面图上显示。</p><button id="edit">回到平面图</button>';
  const first = w.frames[0]!,
    last = w.frames[w.frames.length - 1]!;
  return (
    '<h4>上次试走 · ' +
    metresText(w.length) +
    '　' +
    time(last.ms - first.ms) +
    ' 秒</h4>' +
    (w.weatherStart ? '<p id="walk-weather-start"></p>' : '') +
    (w.guide
      ? '<p class="path-key" id="planned-route"><b>━ ' +
        w.guide.label +
        '</b>　计划 ' +
        metresText(w.guide.length) +
        (w.guide.destination === 'station'
          ? '<br>白圈是翻找站位。青线是同层参照，灰线在另一层。走到站位不代表完成翻找。</p>'
          : '<br>青线为同层参照，灰线在另一层。距离按最近线段估算，不能判断是否按顺序完成搜取。</p>')
      : '') +
    '<small>桥面 ' +
    time(w.upstairs) +
    ' 秒　桥下 ' +
    time(w.underneath) +
    ' 秒　屋内 ' +
    time(w.sheltered) +
    ' 秒</small>' +
    '<div class="ticker"><button id="walk-prev">上一处</button><output id="walk-time"></output><button id="walk-next">下一处</button></div>' +
    '<input type="range" min="0" id="walk-clock" step="1" max="' +
    (w.frames.length - 1) +
    '" value="' +
    w.index +
    '" aria-label="试走时间">' +
    '<div class="result" id="walk-reading"></div>' +
    '<div class="tools"><button id="walk-centre">定位此处</button><button id="fit-route">查看全图</button></div>' +
    '<p class="path-key"><span style="color:' +
    marker.trail +
    '">━ 试走轨迹</span>　<span style="color:' +
    marker.injury +
    '">● 受伤</span>　<span style="color:' +
    marker.search +
    '">● 翻找</span><br>' +
    '紫点表示换区或接敌，时间按试玩时钟计算。' +
    (first.climate
      ? '脚步听距按行走时未警戒的守卫估算，计入污染和天气。隔墙、同化和战斗状态会改变实际听距。'
      : '') +
    (w.cropped ? '仅保留最近一段。' : '') +
    '约每 0.15 秒取样，遇见巡逻时另记关键帧。距离和停留时间为估算值。记录跟随本页的这份草案，不写入导出文件。</p>' +
    contactsPanel(w, field)
  );
}

export function mountVisit(w: Walkthrough, field: Field, draw: () => void, centre: (p: Vector2) => void) {
  const recognition = routeRecognition(field);
  const start = document.getElementById('walk-weather-start');
  if (start && w.weatherStart)
    start.textContent = '定点试玩 · ' + w.weatherStart.name + ' · 天气开场进度 ' + w.weatherStart.phase + '%';
  const clock = document.querySelector<HTMLInputElement>('#walk-clock')!;
  const prev = document.querySelector<HTMLButtonElement>('#walk-prev')!;
  const next = document.querySelector<HTMLButtonElement>('#walk-next')!;
  const last = w.frames.length - 1;
  const back = document.querySelector<HTMLButtonElement>('#walk-inspect')!;
  function show(i: number, ordinal?: number) {
    const p = w.frames[i]!;
    w.index = i;
    w.selected = ordinal;
    const contact = ordinal === undefined ? undefined : p.contacts?.[ordinal];
    back.hidden = !contact;
    if (contact) {
      const what = { read: '看清', pursuit: '追击', near: '靠近' }[contact.kind];
      back.textContent =
        (p.ms / 1000).toFixed(2) +
        ' 秒 · 第 ' +
        (contact.group + 1) +
        ' 组 ' +
        (contact.seat + 1) +
        ' 号 · ' +
        what +
        '　↩ 记录';
      back.style.color = contactColour[contact.kind];
    }
    clock.value = String(i);
    document.querySelectorAll<HTMLButtonElement>('[data-walk-moment]').forEach((b) => {
      b.setAttribute(
        'aria-pressed',
        String(Number(b.dataset.walkMoment) === i && Number(b.dataset.walkContact) === ordinal),
      );
    });
    prev.disabled = i === 0;
    next.disabled = i === last;
    document.getElementById('walk-time')!.textContent = time(p.ms) + ' / ' + time(w.frames[last]!.ms) + ' 秒';
    document.getElementById('walk-reading')!.textContent = [
      p.area + '　海拔 ' + metresText(p.height) + '　已走 ' + metresText(p.length),
      p.climate
        ? skies[p.climate.sky] +
          ' ' +
          p.climate.intensity +
          ' · ' +
          (p.climate.overhead ? '有遮蔽' : '露天') +
          ' · ' +
          footstepReading(recognition, p.climate.stepRange)
        : '',
      '生命 ' + p.hp + '　污染 ' + p.pollution.toFixed(1) + '　薪柴 ' + p.fuel,
      '近身接敌 ' + p.engaged + ' 人　翻找 ' + (w.frames[0]!.remaining - p.remaining) + ' 处',
      w.guide ? offsetText(w.guide, p) : '',
      p.tags.join(' · '),
    ]
      .filter(Boolean)
      .join('\n');
  }
  const jump = (i: number) => {
    show(i);
    draw();
  };
  clock.oninput = (e) => {
    e.stopPropagation();
    jump(clock.valueAsNumber);
  };
  clock.onchange = (e) => e.stopPropagation();
  prev.onclick = () => jump([...w.events].reverse().find((i) => i < w.index) ?? 0);
  next.onclick = () => jump(w.events.find((i) => i > w.index) ?? last);
  document.getElementById('walk-centre')!.onclick = () => centre(w.frames[w.index]!);
  document.querySelectorAll<HTMLButtonElement>('[data-walk-moment]').forEach((b) => {
    b.onclick = () => {
      const index = Number(b.dataset.walkMoment);
      const ordinal = Number(b.dataset.walkContact);
      show(index, ordinal);
      const p = w.frames[index]!,
        subject = p.contacts![ordinal]!;
      centre({ x: (p.x + subject.x) / 2, y: (p.y + subject.y) / 2 });
      if (matchMedia('(max-width: 920px), (max-height: 550px)').matches) {
        back.focus({ preventScroll: true });
        document.getElementById('viewport')!.scrollIntoView({ block: 'center' });
      }
    };
  });
  back.onclick = () => {
    const active = document.querySelector<HTMLButtonElement>('[data-walk-moment][aria-pressed="true"]');
    active?.focus({ preventScroll: true });
    active?.scrollIntoView({ block: 'center' });
  };
  show(w.index, w.selected);
}

export function drawVisit(g: CanvasRenderingContext2D, w: Walkthrough, scale: number, x: number, y: number) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (w.guide) drawReference(g, w.guide, w.frames[w.index]!, scale);
  g.beginPath();
  for (let i = 0; i <= w.index; i++) {
    const p = w.frames[i]!;
    g.lineTo(p.x * scale, p.y * scale);
  }
  g.lineWidth = 5;
  g.strokeStyle = '#0c1819';
  g.stroke();
  g.lineWidth = 2.8;
  g.strokeStyle = marker.trail;
  g.stroke();
  function dot(p: Vector2, size: number, colour: string) {
    g.beginPath();
    g.arc(p.x * scale, p.y * scale, size, 0, Math.PI * 2);
    g.strokeStyle = '#0c1819';
    g.lineWidth = 2.4;
    g.stroke();
    g.fillStyle = colour;
    g.fill();
  }
  for (const i of w.events) {
    if (i > w.index) break;
    const p = w.frames[i]!;
    dot(
      p,
      p.hurt || p.searched ? 5 : 3.5,
      p.hurt ? marker.injury : p.searched ? marker.search : marker.other,
    );
  }
  const at = w.frames[w.index]!;
  for (const [ordinal, c] of (at.contacts ?? []).entries()) {
    if (w.selected !== undefined && ordinal !== w.selected) continue;
    g.save();
    g.strokeStyle = contactColour[c.kind];
    g.lineWidth = 2;
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(at.x * scale, at.y * scale);
    g.lineTo(c.x * scale, c.y * scale);
    g.stroke();
    g.setLineDash([]);
    g.translate(c.x * scale, c.y * scale);
    g.fillStyle = contactColour[c.kind];
    g.rotate(Math.PI / 4);
    g.fillRect(-5, -5, 10, 10);
    g.strokeStyle = '#0c1819';
    g.strokeRect(-5, -5, 10, 10);
    g.restore();
  }
  dot(at, 8, '#162628');
  dot(at, 5, at.hurt ? marker.injury : at.searched ? marker.search : marker.trail);
  g.restore();
}
