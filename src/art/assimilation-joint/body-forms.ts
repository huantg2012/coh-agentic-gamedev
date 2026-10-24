import { Model, add, sub, mul, unit, cross, type V3 } from '../../../docs/art/demos/purification-last-light/model.ts';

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
  loft(m, [node(-.12, 1.39, -.07, .16, .15), node(-.01, 1.54, .00, .19, .15), node(.02, 1.61, -.02, .12, .10)], 6);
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
  const feet: V3[] = [[-.23, 0, -.04], [.31, 0, .08]];
  // Weight reaches broad ground-contact faces; the masses are the supports.
  loft(m, [node(-.23, 0, -.04, .23, .22), node(-.28, .15, -.06, .34, .29), node(-.25, .40, -.10, .36, .29), node(-.17, .67, -.08, .29, .24), node(-.11, .82, -.07, .13, .12)], 8, .3);
  loft(m, [node(.31, 0, .08, .20, .20), node(.35, .16, .09, .25, .24), node(.28, .38, .08, .26, .23), node(.16, .54, .06, .14, .16)], 7, .05);
  loft(m, [node(-.12, .50, -.06, .17, .17), node(.03, .75, -.11, .24, .23), node(.09, .98, -.10, .19, .17), node(.04, 1.11, -.12, .08, .10)], 7, .3);
  tube(m, [n(.15, .52, .08, .13), n(.31, .48, .24, .11), n(.39, .48, .36, .08)], 6);
  // A short rear compression lobe grows into, rather than hangs off, the core.
  loft(m, [node(-.40, .02, -.22, .14, .13), node(-.43, .15, -.24, .18, .17), node(-.33, .35, -.20, .17, .16)], 6);
  return { feet, lamp: [.06, .94, .11], grip: [.39, .48, .36], pack: [-.36, .56, -.25] };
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
  const feet = [foot(m, -.24, -.04, .25, .27), foot(m, .31, .05, .24, .28)];
  tube(m, [n(-.24, .14, -.04, .11), n(-.38, .57, -.02, .11), n(-.30, 1.22, .02, .11)]);
  tube(m, [n(.31, .14, .05, .11), n(.35, .46, .08, .13), n(.12, .70, .12, .11)]);
  // A wide returned pocket with a deep side bite. The lower fold carries
  // weight to the front knot; the upper lobe curls left instead of hanging.
  membrane(m, [
    [[-.25, .22, -.05], [.02, .24, -.15], [.34, .23, .10]],
    [[-.46, .55, .05], [-.08, .51, -.16], [.50, .51, .12]],
    [[-.40, .91, .04], [-.12, .83, -.18], [.05, .76, .10]],
    [[-.48, 1.26, -.01], [-.25, 1.30, -.12], [-.02, 1.13, .07]],
  ], .065);
  membrane(m, [
    [[-.20, .30, .15], [.08, .24, .27], [.35, .32, .17]],
    [[-.40, .62, .23], [-.06, .46, .35], [.49, .53, .17]],
    [[-.30, .90, .25], [-.18, .71, .34], [.06, .77, .14]],
    [[-.46, 1.25, .06], [-.22, 1.10, .27], [-.02, 1.12, .07]],
  ], .075);
  tube(m, [n(.35, .46, .10, .12), n(.40, .51, .36, .08)]);
  return { feet, lamp: [-.31, 1.14, .13], grip: [.40, .51, .36], pack: [-.37, .75, -.17] };
}

function gelFlow(m: Model): Omit<SocketSet, 'toolTip' | 'forward'> {
  const feet = [foot(m, -.28, -.06, .38, .35), foot(m, .38, .08, .26, .31)];
  // Low forward support and a backward swollen mass read across the frame,
  // not only in depth. The neck is a continuous load-bearing pour.
  loft(m, [node(-.28, .03, -.06, .20, .18), node(-.30, .16, -.08, .27, .26), node(-.31, .39, -.11, .30, .29), node(-.29, .67, -.12, .28, .28), node(-.20, .92, -.08, .24, .25), node(-.10, 1.08, -.02, .14, .18), node(-.06, 1.13, .00, .06, .08)], 12, .1);
  tube(m, [n(-.20, .85, -.05, .20, .19), n(.10, .73, .01, .18, .20), n(.34, .43, .06, .15, .17), n(.38, .16, .08, .13, .14)], 10);
  // Side bridge leaves a short open underside, with a descending asymmetrical arch.
  tube(m, [n(-.21, .58, .03, .10), n(.01, .56, .16, .10), n(.29, .42, .14, .10)], 9);
  tube(m, [n(.32, .47, .08, .13), n(.42, .48, .32, .09)], 9);
  return { feet, lamp: [-.15, .95, .15], grip: [.42, .48, .32], pack: [-.42, .62, -.22] };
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
