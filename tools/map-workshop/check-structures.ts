/** TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-structures.ts [--archive] [--variants] [--benchmark] */
import assert from 'node:assert/strict';
import * as T from 'three';
import { readFileSync, readdirSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { facilityParts } from '@/generation/world-study/rift-facilities';
import { createRiftRelief } from '@/generation/world-study/rift-relief';
import { keeperEyeHeight } from '@/config/rift-distance';
import { TileType } from '@/types/game-types';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import {
  deckCross, deckLong, deckPoint, floorHeight, groundHeight, type RiftSurface, type RiftDeck,
  packSurface, surfaceLayerStep, surfaceRay,
} from '@/generation/world-study/rift-surface';
import { buildRiftStructures } from '@/systems/crystal/rift-structures';
import { Parts, finishes, type Point } from '@/systems/crystal/rift-site-parts';
import { editFacility, facilities, type Facility } from '@/dev/map-workshop/facilities';
import { facilityCamera } from '@/dev/map-workshop/facility-camera';
import { roomCutaway } from '@/dev/map-workshop/room-cutaway';
import { weatherShelter } from '@/generation/world-study/rift-weather';
import { fromProduction, type Field } from '@/dev/map-workshop/model';
import riftSites from '@/dev/showroom/rift-sites.models';

const near = (a:number, b:number, tag:string) => assert(Math.abs(a-b)<.0003, tag+' · '+a+' / '+b);
const down = new T.Vector3(0,-1,0);
function hit(meshes:T.Mesh[], start:T.Vector3, end:T.Vector3) {
  return new T.Raycaster(start,end.clone().sub(start).normalize(),0,end.distanceTo(start))
    .intersectObjects(meshes,false)[0];
}

function checkDeck(s:RiftSurface,d:RiftDeck) {
  const meshes=buildRiftStructures(s), top=meshes.find(m=>m.name==='rift/crossing')!;
  assert.equal(meshes.length,3);
  const p=top.geometry.getAttribute('position'), triangles=top.geometry.index!;
  for(let i=0;i<triangles.count;i+=3) {
    const a=triangles.getX(i), b=triangles.getX(i+1), c=triangles.getX(i+2);
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3;
    const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
    const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
    near(y,floorHeight(s,x,z,1),'deck triangle centre');
  }
  for(const m of meshes) {
    const v=m.geometry.getAttribute('position');
    for(let i=0;i<v.count;i++) {
      const x=v.getX(i), z=v.getZ(i), y=v.getY(i)-floorHeight(s,x,z,1);
      const u=Math.abs(deckLong(d,x,z)), cross=Math.abs(deckCross(d,x,z));
      assert(u<=d.halfLength+.001 && cross<=d.halfWidth+.001,'bridge escaped its physical plan');
      assert(y<20,'guard rail crosses eye band');
      if(u<d.span-.001) assert(y>=-d.thickness-.001, 'trim hanging across the underpass '+[u,cross,y]);
      if (cross<=d.halfWidth-10 && y>.001) assert.fail('blocked walking lane');
    }
  }
  for (const u of [-20,0,20]) {
    const at=(v:number) => {
      const a=deckPoint(d,u,v);
      return new T.Vector3(a.x,groundHeight(s,a.x,a.y)+keeperEyeHeight,a.y);
    };
    const a=at(d.halfWidth), b=at(-d.halfWidth);
    assert(!hit(meshes,a,b),'underpass occluded');
    const p=at(0);
    const ceiling=new T.Raycaster(p,down.clone().negate()).intersectObjects(meshes,false)[0];
    assert(ceiling);
    near(ceiling.distance,d.rise-d.thickness-keeperEyeHeight,'bridge underside');
    // The ray hits a subdivision at each of these positions, never a plank edge.
    assert(ceiling.uv && Math.abs(ceiling.uv.x-.5)<.3 && Math.abs(ceiling.uv.y-.5)<.3,
      'bridge underside exposed a tessellation seam');
  }
  return meshes[0]!.geometry.index!.count/3;
}

function inspectFinish(meshes:T.Mesh[]) {
  const materials=new Set<T.Material>(), geometry=new Set<T.BufferGeometry>();
  let released=0;
  for (const m of meshes) {
    assert(!(m.material instanceof Array));
    materials.add(m.material);
    geometry.add(m.geometry);
    // Every material is a stand-alone batch. No hidden atlas lifetime or
    // update hook for an individual post, board or lamp.
    assert(!Object.values(m.material).some(x=>x instanceof T.Texture));
    assert(!m.matrixAutoUpdate);
    if (m.material instanceof T.MeshStandardMaterial) {
      const shader={...T.ShaderLib.standard};
      m.material.onBeforeCompile(shader as never, null as never);
      assert(shader.vertexShader.includes('joinery=uv'));
      assert(shader.fragmentShader.includes('totalEmissiveRadiance+=fire'));
      assert(shader.fragmentShader.includes('relief*sign(area)'));
      assert.equal(shader.fragmentShader.includes('#define CROSSING'),m.name==='rift/crossing');
    }
    m.material.addEventListener('dispose',()=>released++);
    m.geometry.addEventListener('dispose',()=>released++);
  }
  assert.equal(materials.size,meshes.length);
  assert.equal(geometry.size,meshes.length);
  for(const m of materials) m.dispose();
  for(const g of geometry) g.dispose();
  assert.equal(released,2*meshes.length);
}

function rooms(s:RiftSurface) {
  for (const b of s.structures) {
    const pieces=buildRiftStructures({...s,structures:[b],decks:[]});
    let ceilingInterior=0;
    for(const mesh of pieces) {
      const attr=mesh.geometry.getAttribute('position');
      const uv=mesh.geometry.getAttribute('uv');
      for(let i=0;i<attr.count;i++) {
        const x=attr.getX(i), z=attr.getZ(i), h=attr.getY(i)-groundHeight(s,x,z);
        const dx=Math.abs(x-b.x)-b.sizeX/2, dz=Math.abs(z-b.y)-b.sizeY/2;
        assert(Math.max(dx,dz)<.001,b.kind+' extended beyond physical size '+[dx,dz]);
        assert(h<b.height+b.bottom+.001,b.kind+' overshot '+h);
        if (b.bottom>0) assert(h>=b.bottom-.001,'lintel obstructs passage');
        if (b.kind==='roof' && dx < -8 && dz < -8 && Math.abs(h-b.bottom-.86)<.001) {
          assert(Math.abs(uv.getX(i)-.5)<.3 && Math.abs(uv.getY(i)-.5)<.3,
            'ceiling exposed a tessellation seam');
          ceilingInterior++;
        }
      }
    }
    if (b.kind==='roof') assert(ceilingInterior>0);
    inspectFinish(pieces);
  }
  const roofs=s.structures.filter(b=>b.kind==='roof');
  assert(roofs.length);
  for (const roof of roofs) {
    const parts=s.structures.filter(b=>b.place===roof.place);
    const window=parts.find(b=>b.kind==='cover')!;
    assert(window);
    const meshes=buildRiftStructures({...s,structures:parts,decks:[]});
    const wide=roof.sizeX>roof.sizeY, l=Math.max(roof.sizeX,roof.sizeY);
    const at=(u:number,v:number,h:number) => {
      const x=roof.x+(wide ? u : v), z=roof.y+(wide ? v : u);
      return new T.Vector3(x,groundHeight(s,x,z)+h,z);
    };
    for(const v of [-25,0,25]) for (let u=-l/2-4;u<l/2+4;u+=4) {
      const a=at(u,v,keeperEyeHeight);
      assert(!hit(meshes,a,at(u+4,v,keeperEyeHeight)),'door blocked');
      if (Math.abs(u)<l/2-4) {
        const ceiling=new T.Raycaster(a,down.clone().negate()).intersectObjects(meshes,false)[0];
        assert(ceiling && Math.abs(ceiling.distance-(roof.bottom-keeperEyeHeight))<2,'door headroom');
      }
    }
    const side=Math.sign(wide ? window.y-roof.y : window.x-roof.x);
    const sight=(h:number,sign:number) => hit(meshes,at(0,28*sign,h),at(0,(Math.min(roof.sizeX,roof.sizeY)/2+5)*sign,h));
    assert(sight(window.height-6,side),'missing sill');
    assert(!sight(keeperEyeHeight,side),'window obstructed');
    assert(sight(keeperEyeHeight,-side),'missing backing wall');
  }
  return roofs.length;
}

// A smooth dip under the window leaves its two ends high. The original
// single board crossed the eye band even though no vertex exceeded the sill.
function checkCurvedSill() {
  const cols=32, rows=32, tileSize=8, centre={x:128,y:128};
  const tiles=Array.from({length:rows},()=>Array<number>(cols).fill(TileType.FLOOR));
  const kit=facilityParts(createRiftRelief('cinder-ridge'),'ridge');
  for (const axis of ['x','y'] as const) {
    const structures=kit.walls(centre,axis,'hall',40,112);
    structures.push(kit.roof(centre,axis,'hall',96,128));
    const sill=structures.find(b=>b.kind==='cover')!;
    assert.equal(sill.height,22);
    const heights=Float32Array.from({length:cols*rows},(_,i)=>{
      const col=i%cols, row=Math.floor(i/cols);
      const along=Math.abs((axis==='x' ? col : row)*8+4-128);
      // Also exercise the grid diagonals in the turned assembly.
      return Math.min(0,(along-36)*3/8)+(axis==='y' ? (col+row)%2 : 0);
    });
    const s=packSurface({tileMap:{cols,rows,tileSize,tiles}},
      {archetype:'ridge',name:'',places:[],links:[]},heights,new Float32Array(heights.length),structures,[]);
    const at=(u:number,v:number)=>({x:sill.x+(axis==='x'?u:v),y:sill.y+(axis==='x'?v:u)});
    const p:Point=(u,v,h)=>{
      const {x,y}=at(u,v);
      return [x,groundHeight(s,x,y)+h,y];
    };
    const view=(v:number,h:number)=>new T.Vector3(...p(0,v,h));
    const a=at(0,-24), b=at(0,24);
    assert.equal(surfaceLayerStep(s,a,b,0),-1,'a window is not a door');
    assert.equal(surfaceLayerStep(s,at(-80,-40),at(80,-40),0),0,'aisle blocked');
    const room=buildRiftStructures(s);
    for (const h of [keeperEyeHeight,sill.height-6]) {
      const visible=surfaceRay(s,a,b,0,0,h,h);
      assert.equal(visible,h===keeperEyeHeight);
      assert.equal(surfaceRay(s,b,a,0,0,h,h),visible);
      assert.equal(!hit(room,view(-24,h),view(24,h)),visible,'window / '+axis);
      assert.equal(!hit(room,view(24,h),view(-24,h)),visible,'window back / '+axis);
    }
    const regular=new Parts(), fitted=new Parts();
    regular.panel(p,0,5.8,63.95,3.91,20.46,22,finishes.ridge.edge);
    fitted.sill(p,5.8,63.95,3.91,20.46,22,finishes.ridge.edge,tileSize);
    const board=regular.mesh('reference','ridge'), bent=fitted.mesh('fitted','ridge');
    if (axis==='x') assert(hit([board],view(-24,keeperEyeHeight),view(24,keeperEyeHeight)));
    const pos=bent.geometry.getAttribute('position'), uv=bent.geometry.getAttribute('uv'), idx=bent.geometry.index!;
    // At most two rows of nine cells. Each yields four triangles per cap
    // and two triangles for each piece of its exposed perimeter.
    assert(idx.count/3<=2*9*8+2*(9+2)*4);
    let area=0;
    for(let i=0;i<idx.count;i+=3) {
      const tri=[0,1,2].map(k=>idx.getX(i+k));
      const points=tri.map(j=>new T.Vector3().fromBufferAttribute(pos,j));
      const [q,r,t]=points as [T.Vector3,T.Vector3,T.Vector3];
      const footprint=Math.abs((r.x-q.x)*(t.z-q.z)-(r.z-q.z)*(t.x-q.x))/2;
      if (!footprint) continue;
      const mid=q.clone().add(r).add(t).multiplyScalar(1/3);
      const top=q.y-groundHeight(s,q.x,q.z)>21;
      near(mid.y-groundHeight(s,mid.x,mid.z),top?22:20.46,'board triangle');
      if (!top) continue;
      area+=footprint;
      for(const j of tri) {
        const along=axis==='x'?pos.getX(j)-sill.x:pos.getZ(j)-sill.y;
        near(uv.getX(j),along/63.95+.5,'continuous sill UV');
      }
    }
    assert(Math.abs(area-63.95*3.91)<.01,'incomplete sill cap');
    inspectFinish([...room,board,bent]);
  }
  for (const slope of [0,.25]) {
    const plane:Point=(x,z,h)=>[x+128,12+slope*(x-z)+h,z+168];
    const regular=new Parts(), fitted=new Parts();
    regular.panel(plane,0,5.8,63.95,3.91,20.46,22,finishes.ridge.edge);
    fitted.sill(plane,5.8,63.95,3.91,20.46,22,finishes.ridge.edge,tileSize);
    const a=regular.mesh('plain','ridge'), b=fitted.mesh('fitted','ridge');
    for (const key of ['position','normal','color','uv'])
      assert.deepEqual(a.geometry.getAttribute(key).array,b.geometry.getAttribute(key).array);
    assert.deepEqual(a.geometry.index!.array,b.geometry.index!.array);
    inspectFinish([a,b]);
  }
}

// A cutaway must preserve other roofs, walls and gameplay data. Compare
// every shaded triangle against a real roof cell, including the perimeter.
function checkCutaways(s: RiftSurface) {
  const original = s.structures.slice();
  const ceiling = s.ceiling.slice();
  assert.equal(roomCutaway(s, 'bridge'),undefined);
  for (const roof of original.filter(b => b.kind === 'roof')) {
    const open = roomCutaway(s,'room-' + roof.place)!;
    assert.deepEqual(open.model.structures, original.filter(b => b !== roof));
    const points = open.patch.geometry.getAttribute('position');
    const cells = new Map<number,number>();
    for (let i=0; i<points.count; i+=3) {
      const centre = new T.Vector3();
      for (let j=i; j<i+3; j++) centre.add(new T.Vector3().fromBufferAttribute(points,j));
      const {x,y,z} = centre.multiplyScalar(1/3);
      assert.equal(weatherShelter(s,x,z,0),'roof');
      near(y,groundHeight(s,x,z)+.24,'roof shelter height');
      const slot = Math.floor(z/s.unit)*s.cols + Math.floor(x/s.unit);
      cells.set(slot,1+(cells.get(slot) ?? 0));
    }
    assert(cells.size && open.edge.geometry.getAttribute('position').count > 0);
    const bounds = (n: number,w: number) => [Math.floor((n-w/2)/s.unit),Math.ceil((n+w/2)/s.unit)] as const;
    const [left,right] = bounds(roof.x,roof.sizeX), [top,bottom] = bounds(roof.y,roof.sizeY);
    for (let z=top;z<bottom;z++) for(let x=left;x<right;x++) {
      const slot = z*s.cols+x;
      if (Number.isFinite(s.cover[slot])) assert.equal(cells.get(slot),8);
      cells.delete(slot);
    }
    assert.equal(cells.size,0);
    for(const part of [open.edge,open.patch]) {part.geometry.dispose();part.material.dispose();}
  }
  assert.deepEqual(s.structures, original);
  assert.deepEqual(s.ceiling, ceiling);
}

// Archived standard variants are centred for the turntable. A split in the
// parts list can change draw order but must not change individual triangles.
function triangles(roots: readonly T.Object3D[]) {
  const geometry: string[] = [];
  for (const root of roots) root.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    const p = object.geometry.getAttribute('position');
    const index = object.geometry.index;
    const points = Array.from({ length:p.count }, (_,i) => p.getX(i)+','+p.getY(i)+','+p.getZ(i));
    const at = (i:number) => points[index ? index.getX(i) : i];
    for(let i=0; i<(index?.count ?? p.count);i+=3) geometry.push([at(i),at(i+1),at(i+2)].join('/'));
  });
  return geometry.sort();
}

async function checkArchives(entries: Map<string, T.Object3D[]>) {
  const base = 'docs/art/workshop/';
  const loader = new GLTFLoader();
  const records = new Set(readdirSync(base));
  for (const dir of [...records].sort().reverse()) {
    if (!/^rift-sites-.*-body-v\d+$/.test(dir)) continue;
    // In-progress sculptures are visible in the workshop. Compare the
    // field model only with a set that has reached whole-scene review.
    if (!records.has(dir.replace('-body-', '-review-'))) continue;
    const path = base + dir + '/';
    const row = JSON.parse(readFileSync(path + 'record.json', 'utf8'));
    const roots = entries.get(row.model);
    if (!roots) continue;
    const raw = readFileSync(path + 'body.glb');
    const model = await loader.parseAsync(Uint8Array.from(raw).buffer, '');
    const saved = triangles([model.scene]), current = triangles(roots);
    assert.equal(saved.length, current.length, dir);
    for (let i=0;i<saved.length;i++) assert.equal(saved[i],current[i],dir+' · '+i);
    entries.delete(row.model);
  }
  assert.equal(entries.size, 0, 'missing archived shapes '+[...entries.keys()].join(', '));
  console.log('九件设施的标准件与已完整留档版本的素模逐面一致。');
}

// A width/length swap can pass footprint tests while boxes, hanging roots
// and end fittings stay in place after 180 degrees. Check the actual vertices.
function checkQuarterTurns(field: Field) {
  const s = field.surface!;
  const heights = new Float32Array(s.heights.length);
  function points(site: Facility) {
    const meshes = buildRiftStructures({
      ...s, heights, structures: site.blocks, decks: site.deck ? [site.deck] : [],
    });
    const result = meshes.map(mesh => mesh.geometry.getAttribute('position'));
    for (const m of meshes) {
      m.geometry.dispose();
      for (const material of [m.material].flat()) material.dispose();
    }
    return result;
  }
  // Project real geometry, not just the footprint corners used to fit it.
  const v = new T.Vector3();
  function inView(site: Facility, positions: ReturnType<typeof points>) {
    for (const aspect of [320/460, 1, 1020/605]) {
      const camera = new T.PerspectiveCamera(36, aspect, .5, 40000);
      const pose = facilityCamera({...field, heights},site,aspect,camera.fov);
      camera.position.copy(pose.position);
      camera.lookAt(pose.target);
      camera.updateMatrixWorld();
      let extent=0;
      for (const a of positions) for (let i=0; i<a.count; i++) {
        v.fromBufferAttribute(a,i).project(camera);
        extent=Math.max(extent,Math.abs(v.x),Math.abs(v.y));
      }
      assert(extent<.981 && extent>.3, [field.world,site.type,site.turns,aspect,extent].join('/'));
    }
  }
  for (const type of ['supply', 'building', 'deck'] as const) {
    const first = facilities(field).find(p => p.type === type)!;
    const initial = points(first);
    let turned = field;
    for (let step = 1; step <= 4; step++) {
      turned = editFacility(turned,first.id,'turn');
      const site = facilities(turned).find(p => p.id === first.id)!;
      assert.equal(site.turns,step%4);
      assert.equal(site.heading,(first.heading+step)%4);
      const actual = points(site);
      inView(site,actual);
      assert.equal(actual.length,initial.length);
      const tag = type + ' ' + step * 90;
      for (const [j, old] of initial.entries()) {
        const current = actual[j]!;
        assert.equal(old.count,current.count);
        for (let i = 0; i < old.count; i++) {
          let x = old.getX(i)-first.x, y = old.getZ(i)-first.y;
          for (let n = 0; n < step; n++) [x,y] = [-y,x];
          near(current.getX(i)-site.x,x,tag);
          near(current.getZ(i)-site.y,y,tag);
          near(current.getY(i),old.getY(i),tag);
        }
      }
      if (step === 4) assert.deepEqual(site, first);
    }
  }
}

function variants(s: RiftSurface, world: Parameters<typeof createRiftRelief>[0]) {
  const kit = facilityParts(createRiftRelief(world), s.districts.archetype);
  const heights = new Float32Array(s.heights.length);
  for (const axis of ['x','y'] as const) for (const gap of [40,48,56]) for (const extra of [16,32]) {
    const centre = {x:192, y:192};
    const length = Math.max(kit.wallLength, gap*2+16);
    const structures = [
      ...kit.walls(centre,axis,'check',gap,length),
      kit.roof(centre,axis,'check',gap*2+16,length+extra),
    ];
    assert.equal(rooms({...s, heights, structures, decks:[]}),1);
  }
  console.log(world,'两种朝向、三种门宽与两种屋长的净空检查通过。');
}

const shapes = new Map<string,T.Object3D[]>();
const exhibits = new Map<string, T.Box3>();
riftSites({
  add(entry) {
    assert(!exhibits.has(entry.id) && entry.roots.length > 0);
    const bounds = new T.Box3();
    const labels = entry.roots.map(root=>root.name);
    if(entry.id.endsWith('/supply')) assert.deepEqual(labels,['围挡','载物与绑缚']);
    if(entry.id.endsWith('/shelter')) {
      for(const part of ['实墙','屋面','端柱 1','端柱 2','低窗台']) assert(labels.includes(part));
    }
    for (const mesh of entry.roots) {
      assert(mesh instanceof T.Mesh && mesh.geometry.index?.count);
      bounds.expandByObject(mesh);
    }
    assert(!bounds.isEmpty());
    exhibits.set(entry.id, bounds);
    shapes.set(entry.id,[...entry.roots]);
  },
});

assert.equal(shapes.size,9);
if (process.argv.includes('--archive')) await checkArchives(shapes);
checkCurvedSill();

const families=new Set<number>();
for(const [world,seed] of [['crystal-fibre',156],['cinder-ridge',92],['ruptured-film',156]] as const) {
  const recipe = createR100ProductionRecipe(world,seed,'low');
  const map = createR100ProductionMap(recipe);
  checkQuarterTurns(fromProduction({world,seed,grade:'low'},recipe,map,0));
  const s=map.native!.surface!;
  assert(s.decks.length);
  checkCutaways(s);
  const dimensions = (kind: string) => exhibits.get('rift-sites/' + world + '/' + kind)!.getSize(new T.Vector3());
  near(dimensions('crossing').x, s.decks[0]!.halfLength * 2, world + ' span');
  near(dimensions('crossing').z, s.decks[0]!.halfWidth * 2, world + ' width');
  const roof = s.structures.find(b=>b.kind==='roof')!;
  const supply = s.structures.find(b=>b.kind==='supply')!;
  assert(Math.abs(dimensions('shelter').y - (roof.bottom + roof.height)) < 1);
  assert(Math.abs(dimensions('supply').y - supply.height) < 1);
  const meshes=buildRiftStructures(s);
  assert.equal(meshes.length,3);
  if(process.argv.includes('--benchmark')) {
    // Time assembly alone. These are static batches, never rebuilt per frame.
    const times:number[]=[];
    for(let pass=0;pass<6;pass++) {
      const start=performance.now();
      const copy=buildRiftStructures(s);
      times.push(performance.now()-start);
      for(const mesh of copy) {
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
      }
    }
    const ms=times.slice(1).sort((a,b)=>a-b)[2]!;
    const bytes=meshes.reduce((sum,m)=>sum+m.geometry.index!.array.byteLength+
      Object.values(m.geometry.attributes).reduce((n,a)=>n+a.array.byteLength,0),0);
    console.log(world,{medianAssemblyMs:ms.toFixed(1),bufferMiB:(bytes/1048576).toFixed(2)});
  }
  let triangles=0;
  for(const mesh of meshes) {
    for(const a of Object.values(mesh.geometry.attributes)) assert(a.array.every(Number.isFinite));
    triangles+=mesh.geometry.index!.count/3;
  }
  assert(triangles<70000);
  inspectFinish(meshes);
  // The compiler levels the crossing, but the workshop can repaint the
  // entire footprint. Force both diagonals to matter under an edited deck.
  const heights=s.heights.map((_,i)=>Math.sin(i%s.cols)*1.1+Math.cos(i/s.cols)*1.8+((i%3)-1)*.31);
  for(const axis of ['x','y'] as const) {
    const d={...s.decks[0]!,x:256,y:256,axis};
    const count=checkDeck({...s,heights,decks:[d],structures:[]},d);
    families.add(count);
  }
  console.log(world,{draws:meshes.length,triangles,rooms:rooms(s)});
  if (process.argv.includes('--variants')) variants(s,world);
}
assert.equal(families.size,3,'each bridge needs a distinct structural silhouette');
