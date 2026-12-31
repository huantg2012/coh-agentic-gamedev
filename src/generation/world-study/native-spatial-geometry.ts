/** Revision-12 geometry primitives. No historical augmentation costs or base-map policy. */
import {compileNativeTerrain, type NativeTerrain} from './native-terrain';
import {NativeBodyCollision} from './native-body-collision';
import { nativeBoundarySquares } from './native-boundary-distance';
import type {NativeVolumeMesh} from './native-volume-geometry';
import type {MasterDefinition} from './r100-master-world';
import {TileType, type Vector2} from '@/types/game-types';
import type {OccluderGrid} from '@/types/map-types';

export const NATIVE_SPATIAL_CELL = 8;
export const NATIVE_SPATIAL_BODY_HALF = 10;
/** Versioned ordering; integer costs are 1/1000 world px. */
export const NATIVE_SPATIAL_DIRECTIONS = [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]] as const;
export const NATIVE_SPATIAL_EDGE_COSTS = [8000,8000,8000,8000,11314,11314,11314,11314] as const;
const step=NATIVE_SPATIAL_CELL;
export const nativeCellPoint=(cell:number,cols:number):Vector2=>({x:(cell%cols+.5)*step,y:(Math.floor(cell/cols)+.5)*step});
export interface NativeSpatialPrimitive {readonly points: readonly number[]; readonly objectId: number; readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number}
export interface NativeSpatialBvh {readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number; readonly left?: NativeSpatialBvh; readonly right?: NativeSpatialBvh; readonly items?: readonly NativeSpatialPrimitive[]}
export function nativePrimitive(points: readonly number[], objectId: number): NativeSpatialPrimitive {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i]!, y = points[i + 1]!;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return {points, objectId, minX, minY, maxX, maxY};
}
/** One boundary convention for actual structure gates and prediction caches.
 * The supplied cells are the entire recognized label, including merged parts. */
export function nativeVoidCellBoundary(cells:readonly number[],cols:number,rows:number,objectId:number):NativeSpatialPrimitive[]{
  const members=new Set(cells),result:NativeSpatialPrimitive[]=[];
  for(const cell of cells){const x=cell%cols,y=Math.floor(cell/cols),l=x*step,t=y*step,r=l+step,b=t+step;
    if(x===0||!members.has(cell-1))result.push(nativePrimitive([l,t,l,b],objectId));
    if(x===cols-1||!members.has(cell+1))result.push(nativePrimitive([r,t,r,b],objectId));
    if(y===0||!members.has(cell-cols))result.push(nativePrimitive([l,t,r,t],objectId));
    if(y===rows-1||!members.has(cell+cols))result.push(nativePrimitive([l,b,r,b],objectId));
  }return result;
}

export function nativePrimitiveTree(items: readonly NativeSpatialPrimitive[], mode?: 'on-demand'): NativeSpatialBvh {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const item of items) {
    minX = Math.min(minX, item.minX); minY = Math.min(minY, item.minY);
    maxX = Math.max(maxX, item.maxX); maxY = Math.max(maxY, item.maxY);
  }
  if (items.length <= 8) return { minX, minY, maxX, maxY, items };
  if (mode === 'on-demand') return pendingPrimitiveTree(items, minX, minY, maxX, maxY);
  return splitPrimitiveTree(items, minX, minY, maxX, maxY);
}
function splitPrimitiveTree(items: readonly NativeSpatialPrimitive[], minX: number, minY: number,
  maxX: number, maxY: number, mode?: 'on-demand'): NativeSpatialBvh {
  const horizontal = maxX - minX >= maxY - minY;
  const sorted = [...items].sort((a, b) => horizontal ? a.minX + a.maxX - b.minX - b.maxX : a.minY + a.maxY - b.minY - b.maxY);
  const middle = Math.floor(sorted.length / 2);
  return { minX, minY, maxX, maxY, left: nativePrimitiveTree(sorted.slice(0, middle), mode), right: nativePrimitiveTree(sorted.slice(middle), mode) };
}

// Separation can reject either branch using its bounds. Keep the closure
// off the normal distance-query path and split each visited branch once.
function pendingPrimitiveTree(items: readonly NativeSpatialPrimitive[], minX: number, minY: number,
  maxX: number, maxY: number): NativeSpatialBvh {
  let expanded: NativeSpatialBvh | undefined;
  const split = () => expanded ??= splitPrimitiveTree(items, minX, minY, maxX, maxY, 'on-demand');
  return { minX, minY, maxX, maxY, get left() { return split().left!; }, get right() { return split().right!; } };
}

function segmentDistanceSq(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, size = dx * dx + dy * dy;
  const t = size === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / size));
  return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
}
function distanceSq(x: number, y: number, p: NativeSpatialPrimitive): number {
  const a = p.points;
  if (a.length === 4) return segmentDistanceSq(x, y, a[0]!, a[1]!, a[2]!, a[3]!);
  const e0 = (a[2]! - a[0]!) * (y - a[1]!) - (a[3]! - a[1]!) * (x - a[0]!);
  const e1 = (a[4]! - a[2]!) * (y - a[3]!) - (a[5]! - a[3]!) * (x - a[2]!);
  const e2 = (a[0]! - a[4]!) * (y - a[5]!) - (a[1]! - a[5]!) * (x - a[4]!);
  if ((e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0)) return 0;
  return Math.min(segmentDistanceSq(x, y, a[0]!, a[1]!, a[2]!, a[3]!), segmentDistanceSq(x, y, a[2]!, a[3]!, a[4]!, a[5]!), segmentDistanceSq(x, y, a[4]!, a[5]!, a[0]!, a[1]!));
}
function boundsDistanceSq(x: number, y: number, p: NativeSpatialBvh): number {return Math.max(p.minX - x, 0, x - p.maxX) ** 2 + Math.max(p.minY - y, 0, y - p.maxY) ** 2;}
export function nativePrimitiveDistance(root: NativeSpatialBvh, x: number, y: number): number {
  return Math.sqrt(visitPrimitiveDistance(root, x, y, Infinity));
}
/** Pass the current bound through recursion rather than allocating a recursive
 * closure for every point query. The arithmetic and child order stay exact. */
function visitPrimitiveDistance(node: NativeSpatialBvh, x: number, y: number, best: number): number {
  if (node.items) {
    for (const item of node.items) {
      best = Math.min(best, distanceSq(x, y, item));
      if (best === 0) break;
    }
    return best;
  }
  // Each child bound is needed to order the search. Use the same value to
  // prune it before recursion, including after the nearer branch improves best.
  const left = node.left!, right = node.right!;
  const dl = boundsDistanceSq(x, y, left), dr = boundsDistanceSq(x, y, right);
  if (dl <= dr) {
    if (dl < best) best = visitPrimitiveDistance(left, x, y, best);
    if (dr < best) best = visitPrimitiveDistance(right, x, y, best);
  } else {
    if (dr < best) best = visitPrimitiveDistance(right, x, y, best);
    if (dl < best) best = visitPrimitiveDistance(left, x, y, best);
  }
  return best;
}
/** Preserve vertex order when projecting the same triangle for source
 * budgeting, shore protection and final acceptance. */
export function nativeFacePoints(mesh: NativeVolumeMesh, face: number) {
  const { indices, positions } = mesh, start = 3 * face;
  const a = indices[start]! * 3, b = indices[start + 1]! * 3, c = indices[start + 2]! * 3;
  return [positions[a]!, positions[a + 1]!, positions[b]!, positions[b + 1]!, positions[c]!, positions[c + 1]!] as const;
}
export function nativeSolidPrimitives(terrain: NativeTerrain, includeRelief=false): NativeSpatialPrimitive[] {
  const ids = new Set(terrain.definition.instances.filter(item => includeRelief || item.role === 'solid').map(item => item.id)), result: NativeSpatialPrimitive[] = [];
  for (const mesh of terrain.meshes) {
    if (!ids.has(mesh.spec.id)) continue;
    for (let face = 0; face < (mesh.groundEdgeStart?.triangle ?? mesh.triangleCount); face++) {
      const p = nativeFacePoints(mesh, face);
      const area = (p[2] - p[0]) * (p[5] - p[1]) - (p[3] - p[1]) * (p[4] - p[0]);
      if (Math.abs(area) > 1e-7) result.push(nativePrimitive(p, mesh.spec.id));
    }
  }
  return result;
}
export function nativeVoidPrimitives(terrain: NativeTerrain): NativeSpatialPrimitive[] {
  const grid = terrain.tileMap, result: NativeSpatialPrimitive[] = [];
  const matter = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < grid.cols && y < grid.rows && grid.tiles[y]![x] !== TileType.VOID;
  for (let y = 0; y < grid.rows; y++) for (let x = 0; x < grid.cols; x++) {
    if (!matter(x, y)) continue;
    const left = x * step, top = y * step, right = left + step, bottom = top + step;
    if (!matter(x - 1, y)) result.push(nativePrimitive([left, top, left, bottom], -1));
    if (!matter(x + 1, y)) result.push(nativePrimitive([right, top, right, bottom], -1));
    if (!matter(x, y - 1)) result.push(nativePrimitive([left, top, right, top], -1));
    if (!matter(x, y + 1)) result.push(nativePrimitive([left, bottom, right, bottom], -1));
  }
  return result;
}

/** Grid-centre measurements share a distance field for this boundary only.
 * Continuous empty-radius refinement still queries the original segments. */
export function nativeBoundaryDistance(edges: readonly NativeSpatialPrimitive[], cols: number, rows: number) {
  const squared = nativeBoundarySquares(edges, cols, rows);
  let tree: NativeSpatialBvh | undefined;
  return ({ x, y }: Readonly<Vector2>) => {
    const col = x / step - 0.5, row = y / step - 0.5;
    if (squared && Number.isInteger(col) && col >= 0 && col < cols &&
        Number.isInteger(row) && row >= 0 && row < rows) return Math.sqrt(squared[row * cols + col]!);
    tree ??= nativePrimitiveTree(edges);
    return nativePrimitiveDistance(tree, x, y);
  };
}

export interface NativeSpatialGeometry {
  readonly terrain:NativeTerrain; readonly collision:NativeBodyCollision;
  readonly supported:Uint8Array; readonly reachable:Uint8Array; readonly links8:Uint8Array;
  readonly supportedCount:number; readonly reachableCount:number;
  readonly solidPrimitives:readonly NativeSpatialPrimitive[];
  readonly solidTree?: NativeSpatialBvh;
  readonly solidDistance:(point:Readonly<Vector2>)=>number;
  readonly voidDistance:(point:Readonly<Vector2>)=>number;
  readonly sight:OccluderGrid;
}

/** Every graph edge consumes the authoritative swept 20px body, including diagonals. */
export function buildNativeSpatialGeometry(definition:MasterDefinition,seed:number):NativeSpatialGeometry {
  const terrain=compileNativeTerrain(definition,seed,false),{cols,rows}=terrain,count=cols*rows;
  const collision=new NativeBodyCollision({definition,meshes:terrain.meshes},terrain.tileMap);
  const supported=new Uint8Array(count),reachable=new Uint8Array(count),links8=new Uint8Array(count);
  let supportedCount=0;
  for(let i=0;i<count;i++) {supported[i]=Number(collision.supports(nativeCellPoint(i,cols),10,10));supportedCount+=supported[i]!;}
  for(let cell=0;cell<count;cell++) if(supported[cell]) {
    const p=nativeCellPoint(cell,cols),col=cell%cols,row=Math.floor(cell/cols);
    for(let direction=0;direction<8;direction++) {
      const [dx,dy]=NATIVE_SPATIAL_DIRECTIONS[direction]!,x=col+dx,y=row+dy,next=y*cols+x;
      if(x<0||y<0||x>=cols||y>=rows||!supported[next])continue;
      // An 8 px step is shorter than the 20 px body. The two endpoint
      // squares cover the entire axial sweep. For a diagonal, all four
      // supported corners cover its swept rectangle. Otherwise use exact SAT.
      const covered = !dx || !dy || (supported[row * cols + x] && supported[y * cols + col]);
      if (covered || collision.displacementFraction(p,10,10,dx*step,dy*step)>=1-1e-9) links8[cell]=links8[cell]!|(1<<direction);
    }
  }
  const start=Math.floor(terrain.spawnPoint.y/step)*cols+Math.floor(terrain.spawnPoint.x/step),queue=new Int32Array(count);
  if(!supported[start])throw new Error('Native spatial candidate has no supported initial probe');
  let head=0,tail=1;queue[0]=start;reachable[start]=1;
  while(head<tail) {
    const cell=queue[head++]!;
    for(let direction=0;direction<8;direction++) if(links8[cell]!&(1<<direction)) {
      const [dx,dy]=NATIVE_SPATIAL_DIRECTIONS[direction]!,next=cell+dx+dy*cols;
      if(!reachable[next]) {reachable[next]=1;queue[tail++]=next;}
    }
  }
  const solids=nativeSolidPrimitives(terrain),solidTree=nativePrimitiveTree(solids);
  const voidDistance = nativeBoundaryDistance(nativeVoidPrimitives(terrain), cols, rows);
  return {terrain,collision,supported,reachable,links8,supportedCount,reachableCount:tail,solidPrimitives:solids,solidTree,
    solidDistance:p=>nativePrimitiveDistance(solidTree,p.x,p.y),voidDistance,
    sight:{cols,rows,tileSize:step,version:0,isOpaque:(x,y)=>x<0||y<0||x>=cols||y>=rows||!terrain.matter[y*cols+x]}};
}


/** Runtime-only refinement evidence. This is never a recipe/source field. The
 * exterior mask includes B; only uniquely recognized closed H can be moved. */
export interface NativeSpatialActualVoidFeedback {
  readonly cols:number;readonly rows:number;
  readonly exteriorMask:Uint8Array;
  readonly holes:readonly Readonly<{holeId:string;cells:readonly number[]}>[];
}
export interface NativeSpatialActualVoidFeedbackResult {
  readonly feedback?:NativeSpatialActualVoidFeedback;
  readonly reason?:string;
}
/** Derive a complete disjoint partition of actual VOID. Uncertain identities
 * disable the proposal cache rather than mislabeling a bay or filling an H. */
export function createNativeSpatialActualVoidFeedback(geometry:NativeSpatialGeometry,
  groups:import('./native-spatial-structures').NativeSpatialGroupResult,
  placements:readonly import('./native-spatial-structures').NativeSpatialHolePlacement[]):NativeSpatialActualVoidFeedbackResult {
  const {cols,rows,matter}=geometry.terrain,count=cols*rows,labels=groups.holeLabelByCell;
  const exteriorLabels=new Set<number>(),byLabel=new Map<number,typeof groups.structures[number]>();
  for(let cell=0;cell<count;cell++)if(!matter[cell]&&(cell<cols||cell>=count-cols||cell%cols===0||cell%cols===cols-1))exteriorLabels.add(labels[cell]!);
  for(const structure of groups.structures)if(structure.kind==='hole'){
    const label=labels[structure.cells[0]!]!;
    if(structure.componentCount!==1||label<0||exteriorLabels.has(label)||byLabel.has(label))return{reason:'actual-void-hole-component-ambiguous'};
    byLabel.set(label,structure);
  }
  if(byLabel.size!==placements.length)return{reason:'actual-void-hole-count-mismatch'};
  const usedLabels=new Set<number>(),usedIds=new Set<string>(),holes:{holeId:string;cells:readonly number[]}[]=[];
  for(const placement of placements){
    const found=new Set<number>();
    for(const [x,y,w,h]of placement.rects)for(let row=Math.max(0,Math.floor(y/8));row<Math.min(rows,Math.ceil((y+h)/8));row++)for(let col=Math.max(0,Math.floor(x/8));col<Math.min(cols,Math.ceil((x+w)/8));col++){
      const px=col*8+4,py=row*8+4,cell=row*cols+col;if(px>=x&&px<x+w&&py>=y&&py<y+h&&!matter[cell])found.add(labels[cell]!);
    }
    const label=found.size===1?[...found][0]!:undefined,structure=label===undefined?undefined:byLabel.get(label);
    if(!structure||usedLabels.has(label!)||usedIds.has(placement.holeId))return{reason:'actual-void-hole-authoring-ambiguous'};
    usedLabels.add(label!);usedIds.add(placement.holeId);holes.push({holeId:placement.holeId,cells:[...structure.cells]});
  }
  const exteriorMask=new Uint8Array(count);
  for(let cell=0;cell<count;cell++)if(!matter[cell]){
    if(usedLabels.has(labels[cell]!))continue;
    if(!exteriorLabels.has(labels[cell]!))return{reason:'actual-void-unassigned-closed-component'};
    exteriorMask[cell]=1;
  }
  return{feedback:{cols,rows,exteriorMask,holes}};
}
