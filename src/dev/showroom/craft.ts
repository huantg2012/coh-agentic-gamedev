import brief from '../../../docs/dev/model-brief.md?raw';
import type { Revision } from './workflow';
import './craft.css';

const sites = [
  ['鲸根分水闸', 'rift-sites-grove-shelter-review-v04'],
  ['回火环窑', 'rift-sites-kilns-shelter-review-v04'],
  ['裂舷捕鲸船', 'rift-sites-soundings-shelter-review-v04'],
] as const;

// Pin the studied releases, then follow the editions the artists actually used.
// The sluice body V4 is based on drawing V5, not drawing V4.
function findStudy(rows: Revision[], release: string, stage: string) {
  const seen = new Set<string>();
  let row = rows.find((r) => r.id === release);
  while (row) {
    if (row.stage === stage) return row;
    const parent = row.basedOn;
    if (!parent || seen.has(parent)) break;
    seen.add(parent);
    row = rows.find((r) => r.id === parent);
  }
}

const lessons = {
  concept: {
    name: '原画',
    title: '去掉颜色，还能认出它是做什么的吗？',
    method:
      '谁曾用它做什么？当地的异常改变了哪处结构？把同类设计并排，遮住配色和装饰，看玩家能否凭轮廓和空隙找到入口。',
    image: 'concept.png',
    extra: ['cut.jpg', '看实际通道'],
    cases: [
      '水文站原本靠测潮墩分水。鲸根只拱起左岸，远看就能分清一暗一明两条水道。',
      '窑工要绕着火膛轮流添料。装料口正对炉心，逆升的碎砖标出侧墙的塌口。',
      '搁浅后，船尾破开，断桅还牵着兜水的膜。宽豁口引人上船，高船首指向深处。',
    ],
    handoff:
      '旧稿先规定后墙、低窗和两端门洞，三地就只剩同一条直廊。下次先写玩家要做的判断，再决定开口、尺寸和生成方式。',
    placeholder: '谁使用它？当地环境改变了哪个部位？玩家从哪里看出用途？',
  },
  views: {
    name: '三视图',
    title: '三面要对得上，转弯还得留够空间',
    method:
      '在建模前用同一基线和标尺独立绘制正、侧、背面。把开口、支点和不对称构件逐一对齐。建筑再补眼高剖面，分别标出人能走、眼能看、雨能落的位置。',
    image: 'views.png',
    extra: ['dimensions.png', '看尺寸与剖面'],
    cases: [
      '沿着水尺检查分岔。暗渠从左侧出，泄洪道从后方出。把完整身体宽度带进弯道。',
      '正面拱口和右侧破口相隔四分之一圈。俯看两条弧，核对火膛是否挡住正门视线。',
      '正面船首在右，背面应在左。对照剖面，两道隔板从相反的舷边伸入中舱。',
    ],
    handoff: '分水闸第 4 稿的滤篮挤占转身空间。第 5 稿把滤篮收进墩尖，根脚贴回渠壁。遇到冲突，先改图再改模。',
    placeholder: '三面共用什么标尺？哪个支点、开口或关节改过位置？模型转面只留作成品对照。',
  },
  body: {
    name: '素模',
    title: '拆掉最抢眼的一层，结构还成立吗？',
    method:
      '按承重、遮挡、运动和接触关系拆件。先关掉材质，检查轮廓、厚度和支撑。建筑可拆顶试走，穿戴件要带着身体检查动作余量。',
    image: 'section.png',
    extra: ['inside.png', '看内部素模'],
    cases: [
      '移开根拱，检查分水墩、护岸和弯道能否独立成形。根脚应落在岸上，给身体留出余量。',
      '拆下窑肩，保留火膛、炉箅与环轨。轨道应在封闭炉心前分开，砖块不能堵住侧口。',
      '揭开筋膜，仍能看到两块水密隔板和三段舱底。用人的宽度检查拐角、手轮和断艉。',
    ],
    handoff:
      '分水闸素模第 4 版依据三视图第 5 版制作。记录产出时，按标题和说明选择实际采用的稿件，各阶段的版本号可以不同。',
    placeholder: '依据哪张图？去掉表面后哪些结构必须保留？实际通过、握持或转动时哪里容易干涉？',
  },
  surface: {
    name: '材质',
    title: '每一道磨损都该能找到原因',
    method:
      '先标出水流、热量、接触和受力方向。用侧光比较相邻材料的粗糙度与纹理走向，再退到游戏距离，检查这些痕迹能否帮助玩家认路。',
    image: 'detail.png',
    extra: ['room.png', '看室内用料'],
    cases: [
      '迎水面挂污，受冲刷的渠底露出石面，内弯沟槽被反复磨亮。根皮沿着受力方向延伸。',
      '炉边砖面经高温烧结，补过的耐火砖保留新旧差异。绞盘和箍带的锈集中在轴心与螺栓。',
      '浸水深浅决定水线、盐壳和露木的位置。近看时，压轮与测深锤帮人区分左右隔板。',
    ],
    handoff:
      '换成装备，先找手常握、衣物常蹭和雨水滞留的部位。转动侧光，确认磨亮的边、起毛的布和氧化层反光各有不同。',
    placeholder: '哪两种材料容易混淆？使用或环境在哪个部位留下了什么痕迹？',
  },
  review: {
    name: '实机',
    title: '回到玩家站的位置，再看最初的选择',
    method:
      '用游戏镜头重走接近、使用和离开的过程。对照实景、剖面和真实操作，找到第一次看错或走不通的地方，回到负责它的那一步修改。',
    image: 'trial.jpg',
    extra: ['cut.jpg', '对照通道剖视'],
    cases: [
      '站在水尺前，哪边能避雨？低岸能让人看见对岸，却不能直接跨过。分别核对视线与通行。',
      '从装料口进入，近弧通往破口，远弧绕到炉背。检查火膛能否遮住入口方向的视线。',
      '在断艉回头与穿舱深入之间做选择。绕过第一道隔板后，下一处缺口何时进入视野？',
    ],
    handoff: '留下一条可复查的观察，写清机位、看到的结果、修改原因和未决问题。试玩截图与制作人评审分别保留。',
    placeholder: '从哪里看、做了什么、观察到了什么？本稿改了哪里，下一稿仍需确认什么？',
  },
} as const;

type Topic = keyof typeof lessons;
const topics = [...(Object.keys(lessons) as Topic[]), 'brief'] as const;
type Page = (typeof topics)[number];

// Stage keys and the workshop's own sequence stay intact for rigs, equipment and whole levels.
function topic(stage: string): Topic {
  if (Object.prototype.hasOwnProperty.call(lessons, stage)) return stage as Topic;
  if (['layout', 'routes'].includes(stage)) return 'views';
  if (['districts', 'exterior'].includes(stage)) return 'concept';
  if (stage === 'animation') return 'review';
  return 'body';
}

function studyLink(row: Revision, file: string, label: string) {
  const item = row.files.findIndex((f) => f.file === file);
  if (item < 0) return;
  const link = document.createElement('a');
  link.href =
    '?' +
    new URLSearchParams({
      study: 'workshop',
      model: row.model,
      stage: row.stage,
      revision: row.id,
      item: String(item),
    });
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = label + ' ↗';
  return link;
}

function examples(rows: Revision[], key: Topic) {
  const lesson = lessons[key];
  return sites.map(([name, release], i) => {
    const card = document.createElement('article');
    const row = findStudy(rows, release, key);
    const main = row && studyLink(row, lesson.image, name);
    if (main && row) {
      const img = new Image();
      img.alt = name + ' · ' + lesson.name;
      img.src = './docs/art/workshop/' + row.id + '/' + lesson.image;
      img.onerror = () => img.remove();
      main.prepend(img);
      card.append(main);
    } else {
      card.append(name);
    }
    const note = document.createElement('p');
    note.textContent = lesson.cases[i]!;
    card.append(note);
    const [file, label] = lesson.extra;
    const other = key === 'concept' ? findStudy(rows, release, 'review') : row;
    const link = other && studyLink(other, file, label);
    if (link) card.append(link);
    return card;
  });
}

export function craftDesk(rows: Revision[], bookmark: () => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#craft')!;
  const picker = dialog.querySelector('nav')!;
  const content = dialog.querySelector<HTMLElement>('#craft-lesson')!;
  // The project guide and the clipboard use this same editable Markdown outline.
  const template = dialog.querySelector<HTMLElement>('#craft-brief')!;
  for (const block of brief.trim().split(/\r?\n\r?\n/)) {
    if (block.startsWith('- ')) {
      const list = document.createElement('ul');
      for (const line of block.split(/\r?\n/)) {
        const item = document.createElement('li');
        item.textContent = line.replace(/^- /, '');
        list.append(item);
      }
      template.append(list);
    } else {
      const text = document.createElement(block.startsWith('#') ? 'h3' : 'p');
      text.textContent = block.replace(/^#+ /, '');
      template.append(text);
    }
  }
  let selected: Page = 'concept';

  function page(next: Page) {
    selected = next;
    dialog.querySelector('#craft-status')!.textContent = '';
    template.hidden = next !== 'brief';
    content.hidden = next === 'brief';
    for (const button of picker.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.value === next));
    }
    if (next !== 'brief') {
      const lesson = lessons[next];
      content.querySelector('h3')!.textContent = lesson.title;
      content.querySelector('p')!.textContent = lesson.method;
      content.querySelector('#craft-examples')!.replaceChildren(...examples(rows, next));
      const tip = content.querySelector('#craft-tip')!;
      tip.textContent = lesson.handoff;
      if (next === 'views') {
        const old = rows.find((r) => r.id === 'rift-sites-grove-shelter-views-v04');
        const link = old && studyLink(old, 'dimensions.png', '比较第 4 稿');
        if (link) tip.append('　', link);
      }
    }
    dialog.scrollTop = 0;
    template.scrollTop = 0;
    if (dialog.open) bookmark();
  }

  for (const key of topics) {
    const button = document.createElement('button');
    button.value = key;
    button.textContent = key === 'brief' ? '开工提纲' : lessons[key].name;
    button.onclick = () => page(key);
    picker.append(button);
  }
  dialog.onkeydown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const next = topics.indexOf(selected) + (e.key === 'ArrowRight' ? 1 : -1);
    if (topics[next]) {
      page(topics[next]);
      picker.querySelector<HTMLButtonElement>('[aria-pressed=true]')!.focus();
    }
  };
  dialog.querySelector<HTMLButtonElement>('#copy-brief')!.onclick = async () => {
    const status = dialog.querySelector('#craft-status')!;
    try {
      await navigator.clipboard.writeText(brief.trim());
      status.textContent = '已复制完整提纲';
    } catch {
      page('brief');
      const range = document.createRange();
      range.selectNodeContents(template);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      status.textContent = '已选中，请手动复制';
    }
  };
  dialog.querySelector<HTMLButtonElement>('#craft-close')!.onclick = () => dialog.close();
  dialog.onclose = bookmark;
  return {
    dialog,
    get page() {
      return selected;
    },
    open(stage: string) {
      page(stage === 'brief' ? stage : topic(stage));
      dialog.showModal();
      bookmark();
    },
    placeholder(stage: string) {
      return lessons[stage as Topic]?.placeholder ?? '';
    },
  };
}
