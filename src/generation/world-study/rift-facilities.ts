/** Walk-in shelters, crossings and cover. Each placement is anchored to an
 * actual destination or route. Never put a wall across an accepted patrol,
 * interaction or district path. Coordinates here are multiples of one tile. */
import type { Vector2 } from '@/types/game-types';
import { TileType } from '@/types/game-types';
import { TileGrid } from '@/systems/tile-grid';
import { bodyHasSupport } from '@/systems/ai/physical-grid';
import type { R100PatrolWindow } from './r100-patrol-windows';
import type { GeneratedRiftLayout } from '@/generation/types';
import type { DistrictPlan, DistrictPlace } from './rift-districts';
import { broadRoute } from './field-patrols';
import type { RiftReliefPolicy } from './rift-relief';
import { deckPoint, lintelThickness, type RiftBlock, type RiftDeck } from './rift-surface';

type Axis = RiftDeck['axis'];
type Rect = { x:number; y:number; sizeX:number; sizeY:number };
const snap = (v:number) => Math.round(v / 8) * 8;
const box = (x:number,y:number,sizeX:number,sizeY:number):Rect => ({x,y,sizeX,sizeY});
const overlap = (a:Rect,b:Rect,pad:number) =>
  Math.abs(a.x-b.x)*2 < a.sizeX + b.sizeX + pad*2 && Math.abs(a.y-b.y)*2 < a.sizeY + b.sizeY + pad*2;
const rect = (origin:Vector2,axis:Axis,along:number,cross:number,length:number,width:number) =>
  axis==='x' ? box(origin.x+along,origin.y+cross,length,width) : box(origin.x+cross,origin.y+along,width,length);
const axes: Axis[] = ['x','y'];

/** A clear interaction circle can still be stranded behind cover at the
 * mouth of a narrow inlet. Keep one ground approach to every occupied
 * cell, sharing the parent tree and reserving each common trunk once.
 * Cardinal neighbours with full support sweep only their two footprints. */
function reserveApproaches(layout: GeneratedRiftLayout, goals: readonly Vector2[], reserve: (p: Vector2) => void) {
  const grid = new TileGrid(layout.tileMap);
  const {cols, rows, tileSize} = grid;
  const index = (p: Vector2) => {
    const x = Math.floor(p.x / tileSize), y = Math.floor(p.y / tileSize);
    if (!(x >= 0 && x < cols && y >= 0 && y < rows)) throw Error('Facility approach outside terrain');
    return y * cols + x;
  };
  const centre = (cell: number) => ({
    x: (cell % cols + .5) * tileSize, y: (Math.floor(cell / cols) + .5) * tileSize,
  });
  const start = index(layout.spawnPoint), parent = new Int32Array(cols * rows).fill(-1);
  const queue = [start];
  if (!bodyHasSupport(grid, layout.spawnPoint, 10, 10)) throw Error('Unsupported facility approach origin');
  parent[start] = start;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!;
    for (const next of [cell + 1, cell - 1, cell + cols, cell - cols]) {
      if (parent[next] !== -1) continue;
      if (!bodyHasSupport(grid, centre(next), 10, 10)) { parent[next] = -2; continue; }
      parent[next] = cell;
      queue.push(next);
    }
  }
  const kept = new Uint8Array(parent.length);
  kept[start] = 1;
  for (const p of goals) {
    let cell = index(p);
    if (parent[cell]! < 0) throw Error('Unreachable facility approach at ' + p.x + ',' + p.y);
    while (!kept[cell]) {
      kept[cell] = 1;
      reserve(centre(cell));
      cell = parent[cell]!;
    }
  }
}

/** Integral image lets candidate frames and swept route reservations be
 * checked in constant time without a second search over the entire level. */
function summedArea(cols:number,rows:number,mask:Uint8Array) {
  const stride = cols+1, data = new Uint32Array((rows+1)*stride);
  for(let row=0;row<rows;row++) {
    let total=0;
    for(let col=0;col<cols;col++) {
      total += mask[row*cols+col]!;
      const i=(row+1)*stride+col+1;
      data[i]=data[i-stride]!+total;
    }
  }
  return (r:Rect,pad=0) => {
    const x0=Math.floor((r.x-r.sizeX/2-pad)/8), x1=Math.ceil((r.x+r.sizeX/2+pad)/8);
    const y0=Math.floor((r.y-r.sizeY/2-pad)/8), y1=Math.ceil((r.y+r.sizeY/2+pad)/8);
    if(x0<0 || y0<0 || x1>cols || y1>rows) return Infinity;
    return data[y1*stride+x1]!-data[y0*stride+x1]!-data[y1*stride+x0]!+data[y0*stride+x0]!;
  };
}

export function planFacilities(layout:GeneratedRiftLayout, plan:DistrictPlan, policy:RiftReliefPolicy, margin:Float32Array, stations:readonly R100PatrolWindow[]) {
  const {cols,rows,tiles} = layout.tileMap;
  const land = new Uint8Array(rows*cols), reserved = new Uint8Array(rows*cols), objects = new Uint8Array(rows*cols);
  for(let y=0;y<rows;y++) for(let x=0;x<cols;x++)
    land[y*cols+x]=Number(tiles[y]![x]!==TileType.FLOOR || margin[y*cols+x]! < 10);
  const mark = (p:Vector2,radius:number, target=reserved) => {
    const x1=Math.max(0,Math.floor((p.x-radius)/8)), x2=Math.min(cols,Math.ceil((p.x+radius)/8));
    for(let j=Math.max(0,Math.floor((p.y-radius)/8));j<Math.min(rows,Math.ceil((p.y+radius)/8));j++)
      target.fill(1,j*cols+x1,j*cols+x2);
  };
  const keep = (p:Vector2,r:number) => {mark(p,r);mark(p,r,objects);};
  const route = (points:Vector2[],radius:number) => {
    for(let j=1;j<points.length;j++) {
      const a=points[j-1]!,b=points[j]!,n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/4);
      for(let k=0;k<=n;k++) mark({x:a.x+(b.x-a.x)*k/(n||1),y:a.y+(b.y-a.y)*k/(n||1)},radius);
    }
  };
  const toPoint = ({col,row}:{col:number;row:number}) => ({x:(col+.5)*8,y:(row+.5)*8});
  keep(layout.spawnPoint, 118);
  keep(layout.extractionPoint.position, 62);
  const nodes = [...layout.kindlingNodes,...layout.contaminantNodes];
  for(const site of nodes) keep(site.position,site.tier==='safe'?46:23);
  for(const {id,seat} of stations) {
    const node=nodes.find(n=>n.id===id);
    keep(seat,14);
    if(node) route([seat,node.position],12);
  }
  for(const e of layout.enemySpawns) {
    route([e.spawn,...e.patrol.waypoints].map(toPoint),18);
    keep(toPoint(e.spawn),22);
  }
  // Keep both the initial view and the first sideward movement in frame.
  // A roof can contain a guarded resource but must not mask the sentry.
  const first = layout.enemySpawns[0];
  if (first) {
    route([layout.spawnPoint, toPoint(first.spawn)], 8);
    const [a,b] = first.patrol.waypoints.map(toPoint);
    if (a && b && first.patrolRules) {
      const t = Math.min(1, 1.4*first.patrolRules.patrolSpeed/Math.hypot(a.x-b.x,a.y-b.y));
      route([layout.spawnPoint,{x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)}],8);
    }
  }
  // Preserve the wide walking line used for encounter placement as well as
  // the single-body resource forks. A gate can still open onto this lane.
  const entry = layout.spawnPoint, end = layout.extractionPoint.position;
  const exitIndex = Math.floor(end.y/8)*cols + Math.floor(end.x/8);
  const walkway = broadRoute(new TileGrid(layout.tileMap),entry,exitIndex,
    i=>toPoint({col:i%cols,row:Math.floor(i/cols)}),margin,22,42);
  route(walkway,22);
  // The living volume extends through its envelope, but its core must
  // remain accessible. In particular a ramp cannot bury the striking point.
  const anchors = [
    ...layout.contaminationPins.paintFloors.map(p=>({x:(p.floorCol+.5)*32,y:(p.floorRow+.5)*32})),
    ...layout.contaminationPins.corridorAabbs.map(p=>({x:(p.coreCol+.5)*32,y:(p.coreRow+.5)*32})),
  ];
  for (const p of anchors) keep(p,22);
  for(const link of plan.links) route(link.points,16);
  reserveApproaches(layout, [
    ...nodes.map(n => n.position), ...stations.map(w => w.seat),
    ...layout.enemySpawns.map(e => toPoint(e.spawn)), ...anchors,
  ], p => mark(p,12));

  const terrain = summedArea(cols,rows,land), busy = summedArea(cols,rows,reserved), occupied = summedArea(cols,rows,objects);
  const frames:Rect[] = [], structures:RiftBlock[] = [], decks:RiftDeck[] = [];
  const clear = (r:Rect,extra=8) => !terrain(r,extra) && !frames.some(f=>overlap(f,r,extra));
  const place = (role: DistrictPlace['role']) => plan.places.find(p=>p.role===role)!;
  const cache = place('cache'), landmark=place('landmark'), depth=place('depth');
  const dist = (p:Vector2,q:Vector2) => Math.hypot(p.x-q.x,p.y-q.y);

  // The transverse path remains on the ground; the ends admit two 20-wide
  // bodies. A complete landing is needed at BOTH ends for AI to turn around.
  let best: RiftDeck|undefined, score=Infinity;
  for(const axis of axes) for(let y=64;y<rows*8-64;y+=16) for(let x=64;x<cols*8-64;x+=16) {
    const d:RiftDeck={x,y,axis,halfLength:144,span:48,halfWidth:32,rise:46,thickness:5,name:policy.deckName};
    const envelope=rect(d,axis,0,0,384,112);
    if(terrain(envelope) || occupied(rect(d,axis,0,0,320,80))) continue;
    if(busy(rect(d,axis,-96,0,96,64)) || busy(rect(d,axis,96,0,96,64))) continue;
    const cross = rect(d,axis,0,0,48,144);
    if(terrain(cross)) continue;
    const access = Math.min(1,busy(cross)/25);
    const cost=dist(d,cache)*.63+dist(d,landmark)*.25+dist(d,depth)*.12-195*access
      +(axis==='y'&&plan.archetype==='ridge'?60:0);
    if(cost<score) {score=cost;best=d;}
  }
  if(best) {
    decks.push(best);
    frames.push(rect(best,best.axis,0,0,368,104));
    // A roof may not cut off the transverse entrance.
    for(const side of [-1,1]) {
      const p=deckPoint(best,0,side*52);
      frames.push(rect(p,best.axis,0,0,64,48));
    }
  }

  // Two open ends and a low window. The roof spans the room, never its
  // approach. Try to shelter a cache; if a patrol crosses at an angle, turn
  // the building or move it just off the shortest route instead.
  const shelter = (target: DistrictPlace, range: number) => {
    let pieces:RiftBlock[]|undefined, frame:Rect|undefined, bestScore=Infinity;
    for(const axis of axes) for(let iy=-range;iy<=range;iy++) for(let ix=-range;ix<=range;ix++) {
      const centre={x:snap(target.x)+ix*16,y:snap(target.y)+iy*16};
      const bounds=rect(centre,axis,0,0,176,112);
      if(!clear(bounds,12)) continue;
      const length = plan.archetype === 'grove' ? 96 : 112;
      const height=policy.wallHeight;
      const cost=dist(target,centre)+(axis==='y'&&plan.archetype==='ridge'?12:0);
      if(cost>=bestScore) continue;
      const parts:RiftBlock[]=[];
      const add=(along:number,cross:number,len:number,width:number,h:number,kind:RiftBlock['kind'],bottom=0)=>
        parts.push({...rect(centre,axis,along,cross,len,width),height:h,bottom,kind,place:target.id});
      add(0,-40,length,16,height,'wall');
      add(0,40,length-48,16,policy.coverHeight,'cover');
      for(const end of [-1,1]) add(end*(length/2-12),40,24,16,height,'post');
      if(parts.some(part=>busy(part))) continue;
      // Entry/exit clearance, including both turn-in pads, is required.
      if(terrain(rect(centre,axis,0,0,length+64,48))) continue;
      add(0,0,length+16,96,lintelThickness,'roof',height);
      pieces=parts;frame=bounds;bestScore=cost;
    }
    if(!pieces || !frame) return false;
    structures.push(...pieces);
    frames.push(frame);
    return true;
  };
  const destinations = [landmark, depth, cache];
  for (const target of destinations) shelter(target, 11);
  // A crowded cluster may have no usable room within 176 units of its
  // centre. Seek a nearby approach with the same two clear openings.
  if (!structures.length) destinations.some(target => shelter(target, 36));

  // A broken line of low cover near real supplies, never a random fill pass.
  for(const site of nodes) {
    if(site.tier==='safe') continue;
    const x=snap(site.position.x),y=snap(site.position.y);
    for(const side of [-1,1]) {
      let placed=false;
      for(const axis of axes) {
        const p=rect({x,y},axis,0,side*56,48,16);
        if(busy(p)||!clear(p,16)) continue;
        structures.push({...p,height:policy.coverHeight,bottom:0,kind:'supply',place:site.id});
        frames.push(p); placed=true;break;
      }
      if(placed) break;
    }
  }
  return {decks,structures};
}
