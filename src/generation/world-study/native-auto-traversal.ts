/** Exact translated obstacle masks and a reusable spawn-connected body graph.
 * Every edge is a swept square measured by the live collision implementation. */
import {createNativeBodyPrimitiveProbe} from './native-body-collision';
import {NATIVE_SPATIAL_BODY_HALF,NATIVE_SPATIAL_CELL,NATIVE_SPATIAL_DIRECTIONS,nativePrimitiveDistance,type NativeSpatialPrimitive,type NativeSpatialBvh} from './native-spatial-geometry';
import type {NativeAutoGroundField} from './native-auto-shape';
interface Point {readonly x:number;readonly y:number}
interface ChangedArea { left: number; top: number; right: number; bottom: number }
export interface NativeAutoTraversalTemplate {
  supported(x:number,y:number):boolean;
  links(x:number,y:number):number;
  place(site: Point, lookup: Int32Array, cols: number, available: Uint8Array, links: Uint8Array): ChangedArea;
}
export type NativeAutoSweepMode='whole'|'per-primitive';
function corners(p:NativeSpatialPrimitive):Point[] {
  const points:Point[]=[];
  for(let i=0;i<p.points.length;i+=2)points.push({x:p.points[i]!,y:p.points[i+1]!});
  return points;
}
export function createNativeAutoTraversalTemplate(primitives:readonly NativeSpatialPrimitive[],mode:NativeAutoSweepMode='whole'):NativeAutoTraversalTemplate {
  const left=Math.floor((Math.min(...primitives.map(p=>p.minX))-24)/8),top=Math.floor((Math.min(...primitives.map(p=>p.minY))-24)/8);
  const right=Math.ceil((Math.max(...primitives.map(p=>p.maxX))+24)/8),bottom=Math.ceil((Math.max(...primitives.map(p=>p.maxY))+24)/8);
  const cols=right-left+1,rows=bottom-top+1,supported=new Uint8Array(cols*rows).fill(1),edges=new Uint8Array(cols*rows).fill(255);
  // Support and each of the eight links must survive every polygon. Intersect
  // the masks using the same swept-square probe and fraction as the whole set.
  function intersect(probe:ReturnType<typeof createNativeBodyPrimitiveProbe>,x0:number,y0:number,x1:number,y1:number) {
    for(let gy=y0;gy<=y1;gy++)for(let gx=x0;gx<=x1;gx++){
      const cell=(gy-top)*cols+gx-left;
      if(!supported[cell])continue;
      const point={x:gx*8+4,y:gy*8+4};
      if(!probe.supports(point)){supported[cell]=0;edges[cell]=0;continue;}
      let mask=edges[cell]!;
      for(let direction=0;direction<8;direction++){
        const bit=1<<direction;
        if(!(mask&bit))continue;
        const [dx,dy]=NATIVE_SPATIAL_DIRECTIONS[direction]!;
        if(probe.displacementFraction(point,dx*8,dy*8)<1-1e-9)mask&=~bit;
      }
      edges[cell]=mask;
    }
  }
  if(mode==='per-primitive'){
    // A centre at (grid + 0.5) * cell can reach at most one step plus
    // the body half width on either axis, including a diagonal sweep.
    const step=NATIVE_SPATIAL_CELL,reach=NATIVE_SPATIAL_BODY_HALF+step;
    const first=(v:number)=>Math.ceil((v-reach-step/2)/step);
    const last=(v:number)=>Math.floor((v+reach-step/2)/step);
    for(const p of primitives)intersect(createNativeBodyPrimitiveProbe([corners(p)]),
      first(p.minX),first(p.minY),last(p.maxX),last(p.maxY));
  }else intersect(createNativeBodyPrimitiveProbe(primitives.map(corners)),left,top,right,bottom);
  const index=(x:number,y:number)=>{const gx=Math.round((x-4)/8)-left,gy=Math.round((y-4)/8)-top;return gx<0||gy<0||gx>=cols||gy>=rows?-1:gy*cols+gx;};
  return {
    supported(x,y) { const cell=index(x,y);return cell<0||supported[cell]===1; },
    links(x,y) { const cell=index(x,y);return cell<0?255:edges[cell]!; },
    place(site, lookup, stride, available, links) {
      // Invert the exact rounding used by index(). Outside this window the
      // template always reports supported and all eight edges enabled.
      const dx = -Math.round(-site.x / 8), dy = -Math.round(-site.y / 8);
      const area = { left: left + dx, right: right + dx, top: top + dy, bottom: bottom + dy };
      const x0 = Math.max(0, area.left), x1 = Math.min(stride - 1, area.right);
      const y0 = Math.max(0, area.top), y1 = Math.min(lookup.length / stride - 1, area.bottom);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = lookup[y * stride + x]!;
        if (i < 0 || !available[i]) continue;
        const offset = (y - area.top) * cols + x - area.left;
        if (!supported[offset]) available[i] = 0;
        else links[i] = links[i]! & edges[offset]!;
      }
      return area;
    },
  };
}
/** Point indices are fixed throughout assignment. Only the availability
 * and swept edge masks change between proposals. Use one row-major lookup
 * and one neighbour table for connectivity, cover and route measurement. */
export function createNativeAutoGrid(points: readonly { readonly gx: number; readonly gy: number }[]) {
  let cols = 0, rows = 0;
  for (const p of points) { cols = Math.max(cols, p.gx + 1); rows = Math.max(rows, p.gy + 1); }
  const lookup = new Int32Array(cols * rows).fill(-1);
  points.forEach((p, i) => { lookup[p.gy * cols + p.gx] = i; });
  const neighbors = new Int32Array(points.length * 8).fill(-1);
  for (let index = 0; index < points.length; index++) {
    const point = points[index]!;
    for (let direction = 0; direction < 8; direction++) {
      const [dx, dy] = NATIVE_SPATIAL_DIRECTIONS[direction]!;
      const x = point.gx + dx, y = point.gy + dy;
      if (x >= 0 && y >= 0 && x < cols && y < rows) neighbors[index * 8 + direction] = lookup[y * cols + x]!;
    }
  }
  return { cols, rows, lookup, neighbors };
}
export function createNativeAutoConnectivity(points:readonly {readonly gx:number;readonly gy:number}[],spawn:Point,spacing=8,
  grid = createNativeAutoGrid(points)){
  const { cols, rows, lookup, neighbors } = grid;
  const start=lookup[Math.floor(spawn.y/spacing)*cols+Math.floor(spawn.x/spacing)]??-1;
  const seen=new Uint32Array(points.length),queue=new Int32Array(points.length);let epoch=0;
  const region = new Uint32Array(points.length);
  const reverse = NATIVE_SPATIAL_DIRECTIONS.map(([x,y]) =>
    1 << NATIVE_SPATIAL_DIRECTIONS.findIndex(([dx,dy]) => dx === -x && dy === -y));
  function nextEpoch() {
    if (++epoch === 0xffffffff) { seen.fill(0); region.fill(0); epoch = 1; }
  }
  // The parent graph was connected. Any former path crossing the changed
  // cells enters and leaves through their unchanged one-cell rim. If every
  // remaining vertex inside this window can reach every other via reciprocal
  // edges, every such segment has a replacement. A split window proves
  // nothing about paths going round the outside, so run the full search.
  function locallyConnected(available: Uint8Array, links: Uint8Array, area: ChangedArea) {
    nextEpoch();
    const x0 = Math.max(0, area.left - 1), x1 = Math.min(cols - 1, area.right + 1);
    const y0 = Math.max(0, area.top - 1), y1 = Math.min(rows - 1, area.bottom + 1);
    let count = 0, anchor = -1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = lookup[y * cols + x]!;
      if (i < 0 || !available[i]) continue;
      region[i] = epoch;
      anchor = i;
      count++;
    }
    if (anchor < 0) return false;
    let head = 0, tail = 1;
    queue[0] = anchor;
    seen[anchor] = epoch;
    while (head < tail) {
      const i = queue[head++]!;
      for (let d = 0; d < 8; d++) {
        const neighbor = neighbors[i * 8 + d]!;
        if (neighbor < 0 || region[neighbor] !== epoch || seen[neighbor] === epoch ||
            !(links[i]! & (1 << d)) || !(links[neighbor]! & reverse[d]!)) continue;
        queue[tail++] = neighbor;
        seen[neighbor] = epoch;
      }
    }
    return count === tail;
  }
  return (available:Uint8Array,links:Uint8Array,changeFromConnectedParent?:ChangedArea):boolean=>{
    if(start<0||!available[start])return false;
    if (changeFromConnectedParent && locallyConnected(available, links, changeFromConnectedParent)) return true;
    nextEpoch();
    let count = 0;
    for (let i = 0; i < available.length; i++) count += Number(available[i] !== 0);
    let head=0,tail=1;queue[0]=start;seen[start]=epoch;
    while(head<tail){const cell=queue[head++]!;
      for(let direction=0;direction<8;direction++)if(links[cell]!&(1<<direction)){
        const next=neighbors[cell*8+direction]!;if(next>=0&&available[next]&&seen[next]!==epoch){seen[next]=epoch;queue[tail++]=next;}
      }
    }
    return tail===count;
  };
}

export interface NativeAutoBodyPoint extends Point {readonly gx:number;readonly gy:number;readonly margin:number;readonly source:number}
export interface NativeCoverSpan { readonly y: number; readonly left: number; right: number; readonly wide: boolean }

/** Body points are numbered in row order, omitting blocked cells. A span of
 * a translated footprint therefore covers one contiguous range of point IDs,
 * even if the terrain inside the span contains holes. */
export function createNativeCoverProjector(points: readonly NativeAutoBodyPoint[], lookup: Int32Array,
  cols: number, wideRadius: number) {
  const rows = lookup.length / cols;
  const count = new Uint32Array(lookup.length + 1), wide = new Uint32Array(count.length);
  for (let cell = 0; cell < lookup.length; cell++) {
    const i = lookup[cell]!;
    count[cell + 1] = count[cell]! + Number(i >= 0);
    wide[cell + 1] = wide[cell]! + Number(i >= 0 && Math.min(points[i]!.source, points[i]!.margin) >= wideRadius);
  }
  return (spans: readonly NativeCoverSpan[], x: number, y: number, covers: Uint32Array) => {
    let wideLoss = 0;
    for (const span of spans) {
      const row = span.y + y;
      if (row < 0 || row >= rows) continue;
      const left = Math.max(0, span.left + x), right = Math.min(cols, span.right + x);
      if (left >= right) continue;
      const first = row * cols + left, after = row * cols + right;
      if (span.wide) wideLoss += wide[after]! - wide[first]!;
      const end = count[after]!;
      for (let i = count[first]!; i < end;) {
        const n = Math.min(32 - (i & 31), end - i);
        covers[i >>> 5] = covers[i >>> 5]! | (0xffffffff >>> (32 - n)) << (i & 31);
        i += n;
      }
    }
    return wideLoss;
  };
}

export interface NativeAutoBodyField {
  readonly points:readonly NativeAutoBodyPoint[];
  readonly grid: ReturnType<typeof createNativeAutoGrid>;
  readonly baseLinks:Uint8Array;
  readonly connected:ReturnType<typeof createNativeAutoConnectivity>;
}
export function createNativeAutoBodyField(ground:NativeAutoGroundField,source:NativeSpatialBvh,
  sourcePrimitives:readonly NativeSpatialPrimitive[],frame:readonly[number,number],spawn:Point,sweeps:NativeAutoSweepMode='whole'):NativeAutoBodyField {
  const template=createNativeAutoTraversalTemplate(sourcePrimitives,sweeps),points:NativeAutoBodyPoint[]=[],links:number[]=[];
  for(let gy=0;gy*8+4<frame[1];gy++)for(let gx=0;gx*8+4<frame[0];gx++){
    const point={x:gx*8+4,y:gy*8+4};
    if(!ground.supportsBody(point)||!template.supported(point.x,point.y))continue;
    points.push({x:point.x,y:point.y,gx,gy,margin:ground.margin(point),source:nativePrimitiveDistance(source,point.x,point.y)});
    links.push(ground.links(point)&template.links(point.x,point.y));
  }
  const grid = createNativeAutoGrid(points);
  const baseLinks=Uint8Array.from(links),connected=createNativeAutoConnectivity(points,spawn,8,grid);
  if(!connected(new Uint8Array(points.length).fill(1),baseLinks))throw new Error('Automatic initial source and shore have disconnected body domain');
  return { points, grid, baseLinks, connected };
}
