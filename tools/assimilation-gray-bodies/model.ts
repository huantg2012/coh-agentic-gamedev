import { Model, add, sub, mul, unit, cross, type V3 } from '../../docs/art/demos/purification-last-light/model.ts';

/** B0-art.1: authored, editable, closed volumes. No runtime actor is replaced. */
export const GRAY_FAMILIES = ['folded-slab', 'fibre-knot', 'broken-shell', 'granular-ridge', 'membrane-rim', 'gel-flow'] as const;
export type GrayFamily = typeof GRAY_FAMILIES[number];
type SocketSet = { feet: V3[]; lamp: V3; grip: V3; toolTip: V3; pack: V3; forward: V3 };
type RingNode = { p: V3; rx: number; rz: number };
type TubeNode = { p: V3; r: number; depth?: number };
type Design = { label: string; shape: string; negativeSpace: string };

const origin: V3 = [0, 0, 0];
const BODY = 81;

/** Consistently oriented closed loft; its sections are horizontal. */
function loft(m: Model, nodes: RingNode[], sides = 10, phase = .16): void {
  const rings = nodes.map((n, j) => Array.from({ length: sides }, (_, i): V3 => {
    const a = i / sides * Math.PI * 2 + phase;
    // Broad facets, not independently noisy vertices or surface texture.
    const f = 1 + .035 * Math.sin(i * 2.6 + j * .7);
    return [n.p[0] + Math.cos(a) * n.rx * f, n.p[1], n.p[2] - Math.sin(a) * n.rz * f];
  }));
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    m.quad(rings[k]![i]!, rings[k]![j]!, rings[k + 1]![j]!, rings[k + 1]![i]!, 'cloth');
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    m.triangle(nodes[0]!.p, rings[0]![j]!, rings[0]![i]!, 'cloth');
    m.triangle(nodes[nodes.length - 1]!.p, rings[rings.length - 1]![i]!, rings[rings.length - 1]![j]!, 'cloth');
  }
}

/** Joined nonuniform tube. End caps and actual side walls remain in every view. */
function tube(m: Model, nodes: TubeNode[], sides = 7): void {
  const rings = nodes.map((n, k) => {
    const tangent = unit(sub(nodes[Math.min(k + 1, nodes.length - 1)]!.p, nodes[Math.max(0, k - 1)]!.p));
    const u = unit(cross(tangent, Math.abs(tangent[1]) > .92 ? [1, 0, 0] : [0, 1, 0]));
    const v = unit(cross(tangent, u));
    return Array.from({ length: sides }, (_, i): V3 => {
      const a = i / sides * Math.PI * 2;
      return add(n.p, add(mul(u, Math.cos(a) * n.r), mul(v, Math.sin(a) * (n.depth ?? n.r))));
    });
  });
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    m.quad(rings[k]![i]!, rings[k]![j]!, rings[k + 1]![j]!, rings[k + 1]![i]!, 'cloth');
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    m.triangle(nodes[0]!.p, rings[0]![j]!, rings[0]![i]!, 'cloth');
    m.triangle(nodes[nodes.length - 1]!.p, rings[rings.length - 1]![i]!, rings[rings.length - 1]![j]!, 'cloth');
  }
}

function node(x: number, y: number, z: number, rx: number, rz = rx): RingNode { return { p: [x, y, z], rx, rz }; }
function n(x: number, y: number, z: number, r: number, depth = r): TubeNode { return { p: [x, y, z], r, depth }; }
function foot(m: Model, x: number, z: number, width = .22, depth = .25): V3 {
  // Flat supported bottom; no negative-y geometry masquerading as contact.
  loft(m, [node(x, 0, z, width / 2, depth / 2), node(x, .07, z, width * .58, depth * .52), node(x, .2, z, width * .4, depth * .34)], 7);
  return [x, 0, z];
}

function foldedSlab(m: Model): Omit<SocketSet, 'toolTip' | 'forward'> {
  const feet = [foot(m, -.15, -.07), foot(m, .19, .18, .19, .24)];
  tube(m, [n(-.15, .14, -.07, .10), n(-.11, .48, -.07, .13), n(.04, .81, -.03, .11)]);
  tube(m, [n(.19, .14, .18, .09), n(.13, .44, .13, .08), n(.04, .65, .04, .10)]);
  // Unequal offset masses. Deep seams have supports instead of floating plates.
  loft(m, [node(-.04, .34, .01, .13, .18), node(-.12, .48, -.02, .29, .23), node(-.07, .62, .03, .25, .26)], 6, .2);
  loft(m, [node(.03, .72, .06, .20, .22), node(.14, .86, .16, .36, .29), node(.17, 1.00, .20, .32, .31)], 6, .12);
  tube(m, [n(-.10, .54, -.08, .10), n(-.05, 1.28, -.14, .12)], 6);
  loft(m, [node(-.07, 1.10, -.04, .24, .24), node(-.17, 1.28, -.07, .34, .27), node(-.12, 1.42, -.06, .28, .22)], 6, .05);
  loft(m, [node(-.12, 1.43, -.07, .16, .15), node(-.01, 1.54, .00, .19, .15), node(.02, 1.61, -.02, .12, .10)], 6);
  tube(m, [n(.22, .91, .24, .1), n(.23, .84, .39, .075)]);
  return { feet, lamp: [-.21, 1.27, .19], grip: [.23, .84, .39], pack: [-.1, .9, -.26] };
}

function fibreKnot(m: Model): Omit<SocketSet, 'toolTip' | 'forward'> {
  const feet = [foot(m, -.23, -.12, .2, .28), foot(m, .20, .15, .2, .27)];
  // Three traceable load paths surround one large oblique wedge, not a torso.
  tube(m, [n(-.23, .14, -.12, .11), n(-.29, .48, -.11, .12), n(-.24, .88, -.09, .12), n(-.10, 1.37, -.02, .16), n(.01, 1.55, .04, .13)]);
  tube(m, [n(.20, .13, .15, .11), n(.32, .43, .13, .1), n(.30, .79, .12, .11), n(.15, 1.06, .10, .09), n(-.10, 1.37, -.02, .11)]);
  tube(m, [n(-.21, .42, -.07, .09), n(.01, .57, -.09, .12), n(.25, .82, .12, .085)]);
  // The smaller counter-pulled strand is structural, joined at both ends.
  tube(m, [n(-.25, .69, -.09, .065), n(-.13, 1.13, -.19, .09), n(.13, 1.24, -.02, .10), n(.27, .94, .12, .075)], 6);
  tube(m, [n(.28, .84, .12, .085), n(.31, .77, .35, .09), n(.26, .78, .42, .065)], 6);
  return { feet, lamp: [-.06, 1.40, .16], grip: [.26, .78, .42], pack: [-.2, 1.12, -.23] };
}

/** An open cup, with an outer wall, smaller inner wall and closed lip. */
function shellCup(m: Model, center: V3, rx: number, ry: number, rz: number, thickness: number): void {
  const sides = 14, rows = 7, open = .86, end = Math.PI - .13;
  const pt = (i: number, k: number, inner: boolean): V3 => {
    const a = i / sides * Math.PI * 2;
    const p = open + (end - open) * k / rows;
    const shrink = inner ? thickness : 0;
    const lean = .08 * Math.sin(a) * Math.sin(p);
    return [center[0] + Math.cos(a) * Math.sin(p) * (rx - shrink) + lean,
      center[1] + Math.sin(a) * Math.sin(p) * (ry - shrink),
      center[2] + Math.cos(p) * (rz - shrink) + .055 * Math.cos(a * 2)];
  };
  for (let k = 0; k < rows; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    m.quad(pt(i, k + 1, false), pt(j, k + 1, false), pt(j, k, false), pt(i, k, false), 'cloth');
    m.quad(pt(i, k, true), pt(j, k, true), pt(j, k + 1, true), pt(i, k + 1, true), 'cloth');
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    m.quad(pt(i, 0, false), pt(j, 0, false), pt(j, 0, true), pt(i, 0, true), 'cloth');
  }
  // Close the small back polar hole with the same wall thickness.
  const back: V3 = [center[0], center[1], center[2] - rz];
  const inBack: V3 = [center[0], center[1], center[2] - rz + thickness];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    m.triangle(back, pt(j, rows, false), pt(i, rows, false), 'cloth');
    m.triangle(inBack, pt(i, rows, true), pt(j, rows, true), 'cloth');
  }
}

function brokenShell(m: Model): Omit<SocketSet, 'toolTip' | 'forward'> {
  const feet = [foot(m, -.24, -.04, .26, .29), foot(m, .20, .20, .23, .27)];
  tube(m, [n(-.24, .14, -.04, .12), n(-.29, .48, -.1, .15), n(-.25, .73, -.13, .12)]);
  tube(m, [n(.20, .14, .20, .1), n(.18, .41, .19, .12), n(.09, .63, .13, .12)]);
  shellCup(m, [-.07, .98, -.06], .43, .67, .35, .105);
  // Forward lower valve partly crosses the opening: asymmetrical, not a helmet.
  loft(m, [node(.11, .32, .13, .12, .10), node(.24, .56, .24, .22, .13), node(.28, .85, .25, .20, .12), node(.23, 1.12, .20, .11, .09)], 7, .25);
  tube(m, [n(.21, .64, .23, .1), n(.25, .65, .41, .075)]);
  return { feet, lamp: [-.26, 1.28, .15], grip: [.25, .65, .41], pack: [-.22, .91, -.42] };
}

function granularRidge(m: Model): Omit<SocketSet, 'toolTip' | 'forward'> {
  const feet = [foot(m, -.20, -.13, .36, .35), foot(m, .23, .23, .29, .32)];
  // Unequal compacted masses intersect along narrow compression valleys.
  loft(m, [node(-.12, .08, -.03, .29, .26), node(-.21, .28, -.08, .38, .31), node(-.17, .61, -.09, .37, .30), node(-.11, .86, -.08, .26, .22), node(-.05, 1.01, -.07, .12, .12)], 9, .3);
  loft(m, [node(.24, .07, .23, .12, .15), node(.30, .23, .27, .24, .24), node(.27, .46, .23, .23, .21), node(.20, .67, .16, .14, .15)], 7, .05);
  loft(m, [node(-.10, .70, -.07, .14, .14), node(.07, .91, -.11, .24, .22), node(.12, 1.14, -.10, .20, .16), node(.09, 1.29, -.11, .09, .10)], 7, .3);
  tube(m, [n(.12, .65, .12, .13), n(.20, .67, .33, .11), n(.28, .61, .44, .08)], 6);
  // Short dragged back mass remains attached; no particle cloud supplies shape.
  loft(m, [node(-.28, .07, -.29, .13, .12), node(-.31, .20, -.32, .19, .17), node(-.26, .41, -.25, .14, .14)], 6);
  return { feet, lamp: [.10, 1.12, .09], grip: [.28, .61, .44], pack: [-.33, .72, -.25] };
}

/** A folded thick surface with its reverse and all boundary returns. */
function membrane(m: Model, rows: V3[][], thickness: number): void {
  const back = rows.map(row => row.map((p): V3 => [p[0], p[1], p[2] - thickness]));
  const h = rows.length, w = rows[0]!.length;
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    m.quad(rows[y]![x]!, rows[y]![x + 1]!, rows[y + 1]![x + 1]!, rows[y + 1]![x]!, 'cloth');
    m.quad(back[y + 1]![x]!, back[y + 1]![x + 1]!, back[y]![x + 1]!, back[y]![x]!, 'cloth');
  }
  for (let x = 0; x < w - 1; x++) {
    m.quad(back[0]![x]!, back[0]![x + 1]!, rows[0]![x + 1]!, rows[0]![x]!, 'cloth');
    m.quad(rows[h - 1]![x]!, rows[h - 1]![x + 1]!, back[h - 1]![x + 1]!, back[h - 1]![x]!, 'cloth');
  }
  for (let y = 0; y < h - 1; y++) {
    m.quad(rows[y]![0]!, rows[y + 1]![0]!, back[y + 1]![0]!, back[y]![0]!, 'cloth');
    m.quad(back[y]![w - 1]!, back[y + 1]![w - 1]!, rows[y + 1]![w - 1]!, rows[y]![w - 1]!, 'cloth');
  }
}

function membraneRim(m: Model): Omit<SocketSet, 'toolTip' | 'forward'> {
  const feet = [foot(m, -.23, -.1, .22, .26), foot(m, .19, .17, .23, .27)];
  tube(m, [n(-.23, .14, -.1, .10), n(-.30, .63, -.08, .12), n(-.15, 1.3, -.04, .10)]);
  tube(m, [n(.19, .14, .17, .1), n(.28, .59, .22, .11), n(.22, 1.04, .15, .09)]);
  // Broad, thick returned folds; endpoints enter support knots.
  membrane(m, [
    [[-.25, .25, -.08], [-.07, .34, -.20], [.20, .22, .12]],
    [[-.39, .69, .05], [-.12, .66, -.18], [.28, .59, .22]],
    [[-.33, 1.13, .08], [-.08, 1.05, -.17], [.14, .97, .11]],
    [[-.15, 1.46, -.01], [.03, 1.32, -.16], [.08, 1.13, .06]],
  ], .065);
  membrane(m, [
    [[-.10, .45, .17], [.10, .38, .29], [.26, .58, .24]],
    [[-.19, .79, .25], [-.01, .63, .34], [.31, .85, .19]],
    [[-.10, 1.10, .26], [.02, .85, .36], [.23, 1.15, .15]],
    [[-.16, 1.38, .09], [-.04, 1.27, .24], [.11, 1.44, .02]],
  ], .075);
  tube(m, [n(.26, .60, .24, .11), n(.24, .66, .43, .075)]);
  return { feet, lamp: [-.17, 1.28, .16], grip: [.24, .66, .43], pack: [-.30, .83, -.17] };
}

function gelFlow(m: Model): Omit<SocketSet, 'toolTip' | 'forward'> {
  const feet = [foot(m, -.19, -.13, .33, .33), foot(m, .22, .24, .23, .30)];
  // The main volume leans backward and then pours forward through a thick neck.
  loft(m, [node(-.19, .03, -.12, .17, .17), node(-.19, .16, -.13, .27, .26), node(-.20, .40, -.17, .32, .28), node(-.24, .75, -.19, .29, .28), node(-.17, 1.07, -.12, .28, .28), node(-.04, 1.27, -.04, .19, .23), node(.02, 1.36, .00, .08, .11)], 12, .1);
  tube(m, [n(-.11, .98, -.06, .22, .20), n(.17, .90, .04, .20, .19), n(.30, .62, .17, .16, .17), n(.22, .18, .24, .12, .14)], 10);
  // The short bridge is continuous with both masses. Its underside is open.
  tube(m, [n(-.22, .64, -.05, .11), n(-.07, .53, .13, .11), n(.21, .57, .22, .10)], 9);
  tube(m, [n(.25, .74, .17, .13), n(.25, .71, .43, .09)], 9);
  return { feet, lamp: [-.06, 1.17, .19], grip: [.25, .71, .43], pack: [-.35, .80, -.32] };
}

const designs: Record<GrayFamily, Design> = {
  'folded-slab': { label: '层片｜错位的叠身', shape: '三层主片的重心前后错开，由短撑和背侧承压柱托住。', negativeSpace: '两道短深错层缝；薄厚、伸出量和倾向均不同，不是整齐百叶。' },
  'fibre-knot': { label: '纤维｜被牵起的束架', shape: '三条相连承力束围出偏斜空架，前后两束实际接地。', negativeSpace: '一处大楔孔与上侧小回拉孔；空缺就是躯干，不依赖纹理。' },
  'broken-shell': { label: '壳体｜抱住空腔的偏壳', shape: '厚背壳包住偏侧凹腔，较小前瓣向内扣合。', negativeSpace: '开口有内壁、深底和厚壳唇；前瓣遮住部分腔体。' },
  'granular-ridge': { label: '颗粒｜沉坠的压结', shape: '低重核、偏上压团和前撑团咬合，后侧短团链落地。', negativeSpace: '大小不均的受压裂谷；没有松散颗粒替代真实承重。' },
  'membrane-rim': { label: '膜体｜折回自身的囊褶', shape: '宽膜从前后结点折回自身，底部由短实心结承担重量。', negativeSpace: '两层膜之间有深折口；厚缘和回面保持真实体积。' },
  'gel-flow': { label: '凝胶｜携着旧物的流身', shape: '倾斜连续厚体从后核流入前撑，短黏连桥在腰侧连接。', negativeSpace: '前撑与后核之间的低通口，不用脸、圆眼或透明度辨认主体。' },
};

export function buildGrayBody(family: GrayFamily): { model: Model; anchors: SocketSet; design: Design } {
  const model = new Model();
  const builders = { 'folded-slab': foldedSlab, 'fibre-knot': fibreKnot, 'broken-shell': brokenShell, 'granular-ridge': granularRidge, 'membrane-rim': membraneRim, 'gel-flow': gelFlow };
  let sockets!: Omit<SocketSet, 'toolTip' | 'forward'>;
  model.at(origin, 0, BODY, () => { sockets = builders[family](model); });
  const toolTip: V3 = [sockets.grip[0] - .055, sockets.grip[1] - .16, sockets.grip[2] + .39];
  model.at(origin, 0, 82, () => {
    const knee = add(sockets.grip, [.025, -.12, .31]);
    model.beam(add(sockets.grip, [-.02, .055, -.08]), knee, .029, .035, 'iron');
    model.beam(knee, toolTip, .038, .026, 'iron');
  });
  model.at(origin, 0, 83, () => {
    model.box(sockets.lamp, [.115, .13, .11], 'iron', .018);
    model.box(add(sockets.lamp, [0, 0, .06]), [.083, .085, .025], 'iron', .008);
  });
  model.at(origin, 0, 84, () => {
    model.box(sockets.pack, [.22, .27, .14], 'cloth', .035);
    model.beam(add(sockets.pack, [-.10, .12, .045]), add(sockets.pack, [.10, -.1, .045]), .035, .022, 'iron');
  });
  return { model, anchors: { ...sockets, toolTip, forward: [0, 0, 1] }, design: designs[family] };
}
