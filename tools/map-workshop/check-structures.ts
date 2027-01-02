/** TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-structures.ts [--archive] [--variants] [--benchmark] */
import assert from 'node:assert/strict';
import * as T from 'three';
import { readFileSync, readdirSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { facilityParts } from '@/generation/world-study/rift-facilities';
import { createRiftRelief } from '@/generation/world-study/rift-relief';
import { keeperEyeHeight } from '@/config/rift-distance';
import { TileType } from '@/types/game-types';
import { createR100EnvironmentRecipe, createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import {
  deckCross, deckLong, deckPoint, floorHeight, groundHeight, type RiftSurface, type RiftDeck,
  packSurface, surfaceLayerStep, surfaceRay,
} from '@/generation/world-study/rift-surface';
import { buildRiftStructures } from '@/systems/crystal/rift-structures';
import { habitatPoint, type HabitatPose, type UV } from '@/generation/world-study/rift-habitats';
import { memberLabels } from '@/systems/crystal/sites/habitat-tools';
import { RIFT_DISTRICTS } from '@/generated/rift-districts';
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
  const meshes=buildRiftStructures(s,true), top=meshes.find(m=>m.name==='桥面');
  assert(top);
  const p=top.geometry.getAttribute('position'), triangles=top.geometry.index!;
  // Joists can span a change in grade. Check the terrain fit independently
  // of the local profile, then test the walking lane against the actual floor.
  const offset=(i:number)=>p.getY(i)-groundHeight(s,p.getX(i),p.getZ(i));
  for(let i=0;i<triangles.count;i+=3) {
    const a=triangles.getX(i), b=triangles.getX(i+1), c=triangles.getX(i+2);
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3;
    const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
    if(Math.abs(deckCross(d,x,z))>d.halfWidth-10)continue;
    const area=(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a))-(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a));
    if(Math.abs(area)<1e-6)continue;
    const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
    near(y-groundHeight(s,x,z),(offset(a)+offset(b)+offset(c))/3,'deck triangle centre');
    assert(y<=floorHeight(s,x,z,1)+.001,'walking surface above floor');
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
  for(const u of [-d.halfLength+s.unit,-d.span,0,d.span,d.halfLength-s.unit]) {
    const {x,y:z}=deckPoint(d,u);
    const y=floorHeight(s,x,z,1);
    const surface=new T.Raycaster(new T.Vector3(x,y+keeperEyeHeight,z),down).intersectObjects(meshes,false)[0];
    assert(surface && surface.point.y>=y-d.thickness-.001 && surface.point.y<=y+.001,
      'missing walking surface '+[s.districts.archetype,d.axis,u,y,surface?.point.y]);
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
    const underside=ceiling.distance+keeperEyeHeight;
    assert(underside>=d.rise-d.thickness-.001 && underside<=d.rise+.001,'bridge underside');
  }
  inspectFinish(meshes);
}

function inspectFinish(meshes:T.Mesh[]) {
  const materials=new Set<T.Material>(), geometry=new Set<T.BufferGeometry>();
  let released=0;
  for (const m of meshes) {
    assert(!(m.material instanceof Array));
    materials.add(m.material);
    geometry.add(m.geometry);
    assert(!m.matrixAutoUpdate);
    assert(m.material instanceof T.MeshStandardMaterial && m.material.vertexColors);
    const shader={...T.ShaderLib.standard, uniforms:{...T.ShaderLib.standard.uniforms}};
    m.material.onBeforeCompile(shader as never, null as never);
    const treatment=m.geometry.getAttribute('treatment');
    assert(treatment && treatment.count===m.geometry.getAttribute('uv').count);
    assert(shader.vertexShader.includes('treatment'));
    // Shared PBR texture arrays belong to the renderer, not the individual meshes.
    for(const key of ['siteBase','siteNormal','siteResponse']) {
      assert(shader.uniforms[key]?.value instanceof T.DataArrayTexture);
      assert(shader.fragmentShader.includes(key));
    }
  }
  for(const resource of [...materials,...geometry]) {
    resource.addEventListener('dispose',()=>released++);
    resource.dispose();
  }
  assert.equal(released,materials.size+geometry.size);
}

// The same sightlines must agree in the renderer and in the grid used by
// the guards. These are the choices made at the three working entrances.
function checkSight(s: RiftSurface, at: HabitatPose, meshes: T.Mesh[]) {
  const ray = (from: UV, to: UV, open: boolean) => {
    const a = habitatPoint(at, from);
    const b = habitatPoint(at, to);
    const eye = (p: typeof a) => new T.Vector3(p.x, groundHeight(s,p.x,p.y) + keeperEyeHeight, p.y);
    const label = at.site + ' ' + from + ' → ' + to;
    assert.equal(surfaceRay(s,a,b),open,'巡逻视线 ' + label);
    assert.equal(!hit(meshes,eye(a),eye(b)),open,'场景视线 ' + label);
  };
  if (at.site === 'grove') {
    ray([-84,-14],[56,-36],false); // Divider hides the opposite branch.
    ray([56,-36],[109,-36],true); // Flood bank stops feet, not sight.
    ray([-84,-14],[-32,20],true);
  } else if (at.site === 'ridge') {
    ray([0,66],[0,-56],false); // Solid hearth.
    ray([56,0],[103,0],true);
    ray([0,66],[45,35],true);
  } else {
    ray([-72,0],[8,0],false); // First bulkhead.
    ray([8,0],[80,0],false); // Second bulkhead.
    ray([-72,-32],[8,-32],true);
    ray([8,32],[80,32],true);
  }
}

function rooms(s:RiftSurface) {
  for(const b of s.structures.filter(b=>b.kind==='supply')) {
    const pieces=buildRiftStructures({...s,structures:[b],decks:[]},true);
    for(const mesh of pieces) checkBlock(mesh,b);
    inspectFinish(pieces);
  }
  const roofs=[...new Map(s.structures.filter(b=>b.kind==='roof').map(b=>[b.place,b])).values()];
  assert(roofs.length);
  function checkBlock(mesh:T.Mesh,b:RiftSurface['structures'][number],aisle?:{wide:boolean;clear:number}) {
    const attr=mesh.geometry.getAttribute('position');
    for(let i=0;i<attr.count;i++) {
      const x=attr.getX(i), z=attr.getZ(i), h=attr.getY(i)-groundHeight(s,x,z);
      const dx=Math.abs(x-b.x)-b.sizeX/2, dz=Math.abs(z-b.y)-b.sizeY/2;
      assert(Math.max(dx,dz)<.001,b.kind+' extended beyond physical size '+[dx,dz]);
      if(b.kind!=='roof') assert(h<b.height+b.bottom+.001,b.kind+' overshot '+h);
      // Hanging rings and roots run over the two wall strips. Only the
      // space between the inner faces is a through passage.
      else if(aisle && Math.abs(aisle.wide ? z-b.y : x-b.x)<aisle.clear-.001)
        assert(h>=b.bottom-.001,'lintel obstructs passage');
    }
  }
  for (const roof of roofs) {
    const parts=s.structures.filter(b=>b.place===roof.place && b.kind!=='supply');
    const meshes=buildRiftStructures({...s,structures:parts,decks:[]},true);
    if (roof.habitat) {
      checkSight(s,roof.habitat,meshes);
      const labels = memberLabels[roof.habitat.site];
      assert.deepEqual(meshes.map(m => m.name).sort(), Object.values(labels).sort());
      const cutaway = buildRiftStructures({...s, structures:parts.filter(b=>b.kind!=='roof'), decks:[]}, true);
      const retained = meshes.filter(m => m.name !== labels.roof);
      assert.deepEqual(cutaway.map(m => m.name), retained.map(m => m.name));
      for (const [i, part] of cutaway.entries()) {
        const original = retained[i]!.geometry;
        assert.deepEqual(part.geometry.index!.array, original.index!.array);
        assert.deepEqual(part.geometry.getAttribute('position').array, original.getAttribute('position').array);
      }
      inspectFinish(meshes);
      inspectFinish(cutaway);
      continue;
    }
    const window=parts.find(b=>b.kind==='cover')!;
    const wall=parts.find(b=>b.kind==='wall')!;
    assert(window && wall);
    for(const part of ['实墙','屋面','端柱 1','端柱 2','低窗台']) assert(meshes.some(m=>m.name===part));
    const wide=window.y!==wall.y, l=wide?roof.sizeX:roof.sizeY;
    const clear=Math.abs(wide ? window.y-roof.y : window.x-roof.x)-(wide?window.sizeY:window.sizeX)/2;
    for(const mesh of meshes) {
      const p=mesh.geometry.getAttribute('position');
      const part=mesh.name==='屋面'?roof:mesh.name==='低窗台'?window:mesh.name==='实墙'?wall:
        parts.find(b=>b.kind==='post' && Math.abs(p.getX(0)-b.x)<=b.sizeX/2+.001 && Math.abs(p.getZ(0)-b.y)<=b.sizeY/2+.001);
      assert(part,'unmatched room member '+mesh.name);
      checkBlock(mesh,part,{wide,clear});
    }
    const at=(u:number,v:number,h:number) => {
      const x=roof.x+(wide ? u : v), z=roof.y+(wide ? v : u);
      return new T.Vector3(x,groundHeight(s,x,z)+h,z);
    };
    for(const v of [-25,0,25]) for (let u=-l/2-4;u<l/2+4;u+=4) {
      const a=at(u,v,keeperEyeHeight);
      assert(!hit(meshes,a,at(u+4,v,keeperEyeHeight)),'door blocked');
      if (Math.abs(u)<l/2-4) {
        const ceiling=new T.Raycaster(a,down.clone().negate()).intersectObjects(meshes,false)[0];
        // A gap between joists can expose the higher continuous roof. Keep
        // the original lower tolerance for interpolation on uneven ground.
        assert(ceiling && ceiling.distance+keeperEyeHeight>roof.bottom-2,'door headroom');
      }
    }
    const side=Math.sign(wide ? window.y-roof.y : window.x-roof.x);
    const sight=(h:number,sign:number) => hit(meshes,at(0,28*sign,h),at(0,(Math.min(roof.sizeX,roof.sizeY)/2+5)*sign,h));
    assert(sight(window.height-6,side),'missing sill');
    assert(!sight(keeperEyeHeight,side),'window obstructed');
    assert(sight(keeperEyeHeight,-side),'missing backing wall');
    inspectFinish(meshes);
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
    const view=(v:number,h:number)=>{
      const {x,y}=at(0,v);
      return new T.Vector3(x,groundHeight(s,x,y)+h,y);
    };
    const a=at(0,-24), b=at(0,24);
    // A sightline can clear the lintel and still hit the sloped shell.
    // The same shot taken above the entire chimney clears the building.
    const left=at(-80,-40),right=at(80,-40);
    assert.equal(surfaceRay(s,left,right,0,0,73,73),false,'shot through kiln hood');
    assert.equal(surfaceRay(s,left,right,0,0,120,120),true,'air above kiln obstructed');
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
    inspectFinish(room);
  }
}

// A cutaway must preserve other roofs, walls and gameplay data. Compare
// every shaded triangle against a real roof cell, including the perimeter.
function checkCutaways(s: RiftSurface) {
  const original = s.structures.slice();
  const ceiling = s.ceiling.slice();
  assert.equal(roomCutaway(s, 'bridge'),undefined);
  for (const place of new Set(original.filter(b => b.kind === 'roof').map(b => b.place))) {
    const roofs = original.filter(b => b.kind === 'roof' && b.place === place);
    const open = roomCutaway(s,'room-' + place)!;
    assert.deepEqual(open.model.structures, original.filter(b => !roofs.includes(b)));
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
    const expected = new Set<number>();
    for (const roof of roofs) {
      const [left,right] = bounds(roof.x,roof.sizeX), [top,bottom] = bounds(roof.y,roof.sizeY);
      for (let z=top;z<bottom;z++) for(let x=left;x<right;x++) {
        const slot = z*s.cols+x;
        if (Number.isFinite(s.cover[slot]) && (!roof.habitat || !s.blocked[slot])) expected.add(slot);
      }
    }
    assert.equal(cells.size,expected.size);
    for (const slot of expected) assert.equal(cells.get(slot),8);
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
  console.log('二十一件设施的标准件与已完整留档版本的素模逐面一致。');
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
      const district = RIFT_DISTRICTS.find(row => entry.id === 'rift-sites/' + row.worldId + '/shelter');
      assert(district);
      assert.deepEqual(labels.sort(), Object.values(memberLabels[district.archetype]).sort());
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

assert.equal(shapes.size,21);
if (process.argv.includes('--archive')) await checkArchives(shapes);
checkCurvedSill();

for(const [world,seed] of [['crystal-fibre',156],['cinder-ridge',92],['ruptured-film',156]] as const) {
  const recipe = createR100ProductionRecipe(world,seed,'low');
  // The straight aisle, two piers and sill belong to saved rule-2 halls.
  // Keep the original mesh, headroom and sight checks on those actual maps.
  const legacy = createR100EnvironmentRecipe(world,seed,'low',recipe.weather,1,2);
  const oldMap = createR100ProductionMap(legacy);
  const old = oldMap.native!.surface!;
  assert(old.structures.every(b => !b.habitat));
  checkQuarterTurns(fromProduction({world,seed,grade:'low'},legacy,oldMap,0));
  checkCutaways(old);
  rooms(old);
  const map = createR100ProductionMap(recipe);
  checkQuarterTurns(fromProduction({world,seed,grade:'low'},recipe,map,0));
  const s=map.native!.surface!;
  assert(s.structures.some(b => b.habitat && b.kind === 'roof'));
  assert(s.decks.length);
  checkCutaways(s);
  const dimensions = (kind: string) => exhibits.get('rift-sites/' + world + '/' + kind)!.getSize(new T.Vector3());
  near(dimensions('crossing').x, s.decks[0]!.halfLength * 2, world + ' span');
  assert(dimensions('crossing').z<=s.decks[0]!.halfWidth * 2+.001,world+' width');
  const roof = s.structures.find(b=>b.kind==='roof')!;
  const supply = s.structures.find(b=>b.kind==='supply')!;
  assert(dimensions('shelter').y>roof.bottom,world+' roof');
  assert(Math.abs(dimensions('supply').y - supply.height) < 1);
  const meshes=buildRiftStructures(s);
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
  inspectFinish(meshes);
  // The compiler levels the crossing, but the workshop can repaint the
  // entire footprint. Force both diagonals to matter under an edited deck.
  const heights=s.heights.map((_,i)=>Math.sin(i%s.cols)*1.1+Math.cos(i/s.cols)*1.8+((i%3)-1)*.31);
  for(const axis of ['x','y'] as const) {
    const d={...s.decks[0]!,x:256,y:256,axis};
    checkDeck({...s,heights,decks:[d],structures:[]},d);
  }
  console.log(world,{draws:meshes.length,triangles,rooms:rooms(s)});
  if (process.argv.includes('--variants')) variants(s,world);
}
