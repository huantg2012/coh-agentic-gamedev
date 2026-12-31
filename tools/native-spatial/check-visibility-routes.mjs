/** Focused physical counterexamples for G2 / G3 / G4; no production generation. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {NativeBodyCollision} from '../../src/generation/world-study/native-body-collision.ts';
import {TileType} from '../../src/types/game-types.ts';
import {nativeCellPoint,nativePrimitiveTree,nativePrimitiveDistance,nativeVoidPrimitives,NATIVE_SPATIAL_DIRECTIONS} from '../../src/generation/world-study/native-spatial-geometry.ts';
import {identifyNativeSpatialStructures} from '../../src/generation/world-study/native-spatial-measure.ts';
import {nativeSpatialShortestPaths,evaluateNativeSpatialVisibility} from '../../src/generation/world-study/native-spatial-visibility.ts';
import {evaluateNativeSpatialRoutes} from '../../src/generation/world-study/native-spatial-routes.ts';
import {hasLineOfSight} from '../../src/utils/grid-raycast.ts';
const policy={probeStepPx:32,referenceSightPx:224,revealRouteMinPx:80,revealRouteMaxPx:240,maxCoverRoutePx:320,minHoleCoreRadiusPx:32,minSolidAreaPx2:1600,minSolidSpanPx:80,encounterRadiusPx:112,minRouteLengthPx:224,minRouteEncounters:6,minRouteHoleShare:.60,maxRouteHoleShare:.75,holeToSolidRatio:2,windowSize:6,minWindowHoles:3,narrowWidthPx:160,maxNarrowRatio:.20,maxNarrowRunPx:224};
function fixture(width,height,holes=[],spawn={x:20,y:20},exit={x:width-20,y:height-20}){
 const cols=width/8,rows=height/8,tiles=Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>holes.some(h=>(c+.5)*8>=h[0]&&(c+.5)*8<h[2]&&(r+.5)*8>=h[1]&&(r+.5)*8<h[3])?TileType.VOID:TileType.FLOOR)),tileMap={cols,rows,tileSize:8,tiles};
 const definition={instances:[]},terrain={definition,meshes:[],cols,rows,width,height,tileMap,matter:Uint8Array.from(tiles.flat(),x=>Number(x!==TileType.VOID)),spawnPoint:spawn},collision=new NativeBodyCollision({definition,meshes:[]},tileMap),count=cols*rows,supported=new Uint8Array(count),reachable=new Uint8Array(count),links8=new Uint8Array(count);
 for(let i=0;i<count;i++)supported[i]=Number(collision.supports(nativeCellPoint(i,cols),10,10));
 for(let i=0;i<count;i++)if(supported[i])for(let d=0;d<8;d++){const [dx,dy]=NATIVE_SPATIAL_DIRECTIONS[d],x=i%cols+dx,y=Math.floor(i/cols)+dy,next=y*cols+x;if(x>=0&&y>=0&&x<cols&&y<rows&&supported[next]&&collision.displacementFraction(nativeCellPoint(i,cols),10,10,dx*8,dy*8)>=1-1e-9)links8[i]|=1<<d;}
 const start=Math.floor(spawn.y/8)*cols+Math.floor(spawn.x/8),queue=[start];assert(supported[start]);reachable[start]=1;for(let i=0;i<queue.length;i++)for(let d=0;d<8;d++)if(links8[queue[i]]&(1<<d)){const[dx,dy]=NATIVE_SPATIAL_DIRECTIONS[d],next=queue[i]+dx+dy*cols;if(!reachable[next]){reachable[next]=1;queue.push(next);}}
 const tree=nativePrimitiveTree(nativeVoidPrimitives(terrain));const geometry={terrain,collision,supported,reachable,links8,supportedCount:supported.reduce((a,b)=>a+b,0),reachableCount:queue.length,solidPrimitives:[],solidDistance:()=>Infinity,voidDistance:p=>nativePrimitiveDistance(tree,p.x,p.y),sight:{cols,rows,tileSize:8,version:0,isOpaque:(c,r)=>c<0||r<0||c>=cols||r>=rows||tiles[r][c]===TileType.VOID}};
 const layout={tileMap,spawnPoint:spawn,extractionPoint:{position:exit},kindlingNodes:[],contaminantNodes:[]};return{geometry,layout,groups:identifyNativeSpatialStructures(geometry,[],policy)};
}
const report={status:'running',sourceHashes:Object.fromEntries(['src/generation/world-study/native-spatial-visibility.ts','src/generation/world-study/native-spatial-routes.ts','src/generation/world-study/native-spatial-geometry.ts','src/generation/world-study/native-spatial-measure.ts','tools/native-spatial/check-visibility-routes.mjs'].map(file=>[file,createHash('sha256').update(fs.readFileSync(file)).digest('hex')])),cases:[],scope:'Synthetic physical counterexamples; not production admission or aesthetic acceptance.'};
const single=fixture(640,480,[[272,192,368,288]],{x:36,y:36},{x:604,y:444});
const began=performance.now(),g2=evaluateNativeSpatialVisibility(single.geometry,single.groups.structures,policy);assert.equal(g2.metrics.holes.length,1);assert(g2.metrics.qCells.length>1);
const qSet=new Set();for(const hole of g2.metrics.holes){const structure=single.groups.structures.find(s=>s.id===hole.id),removed=new Set(structure.cells),ablated={...single.geometry.sight,isOpaque:(c,r)=>!removed.has(r*single.geometry.terrain.cols+c)&&single.geometry.sight.isOpaque(c,r)};
 for(const witness of hole.witnesses){qSet.add(witness.q);const q=nativeCellPoint(witness.q,80),v=nativeCellPoint(witness.v,80),t=nativeCellPoint(witness.t,80);assert(Math.hypot(q.x-t.x,q.y-t.y)<=224);assert(!hasLineOfSight(single.geometry.sight,q,t));assert(hasLineOfSight(ablated,q,t));assert(hasLineOfSight(single.geometry.sight,v,t,224));assert(witness.routePx>=80&&witness.routePx<=240);assert.equal(nativeSpatialShortestPaths(single.geometry,[witness.q],240).distance[witness.v]/1000,witness.routePx);}}
assert.deepEqual([...qSet].sort((a,b)=>a-b),g2.metrics.qCells);report.cases.push({id:'single-hole-attribution-full-q-set-and-actual-body-route',status:'passed',qCount:qSet.size,maxCoveragePx:g2.metrics.coverage.maxRoutePx,ms:performance.now()-began});
const empty=fixture(640,480);const noHole=evaluateNativeSpatialVisibility(empty.geometry,[],policy);assert.equal(noHole.accepted,false);assert(noHole.reasons.includes('no-attributed-cover-positions'));report.cases.push({id:'visible-open-ground-cannot-substitute-for-hole-cover',status:'passed'});
const fake={...single.groups.structures[0],id:'wrong-attribution',cells:[]};const wrong=evaluateNativeSpatialVisibility(single.geometry,[fake],policy);assert.equal(wrong.metrics.qCells.length,0);report.cases.push({id:'removing-an-unrelated-void-does-not-attribute-witness',status:'passed'});
// A single observation point may prove two different holes. Shared original
// sight must retain the same per-hole targets, counters and declaration order.
const pair = fixture(640, 480, [[176,192,272,288],[352,192,448,288]]);
const holes = pair.groups.structures.filter(s => s.kind === 'hole').sort((a,b) => a.id.localeCompare(b.id));
assert.equal(holes.length, 2);
const combined = evaluateNativeSpatialVisibility(pair.geometry, [...holes].reverse(), policy).metrics;
const separate = holes.map(h => evaluateNativeSpatialVisibility(pair.geometry, [h], policy).metrics);
assert.deepEqual(combined.holes, separate.map(r => r.holes[0]));
const allQueries = separate.flatMap(r => r.qCells);
assert.deepEqual(combined.qCells, [...new Set(allQueries)].sort((a,b) => a-b));
assert(combined.qCells.length < allQueries.length, 'At least one probe must see both holes');
const { cols, rows } = pair.geometry.terrain;
for (let y = 0; y < rows; y += 4) for (let x = 0; x < cols; x += 4) {
  if (!pair.geometry.reachable[y*cols+x]) continue;
  const q = nativeCellPoint(y*cols+x, cols);
  for (const [dx, dy] of NATIVE_SPATIAL_DIRECTIONS) {
    let blocked = false;
    for (let n = 1; n * 8 * Math.hypot(dx,dy) <= policy.referenceSightPx; n++) {
      const tx = x+n*dx, ty = y+n*dy, t = ty*cols+tx;
      if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) break;
      if (!pair.geometry.reachable[t]) continue;
      const visible = hasLineOfSight(pair.geometry.sight, q, nativeCellPoint(t, cols));
      assert(!blocked || !visible, 'A clear ray must include each shorter axial or diagonal prefix');
      blocked = !visible;
    }
  }
}
report.cases.push({id:'shared-original-rays-preserve-hole-attribution-and-prefixes',status:'passed'});
const narrow=fixture(560,112,[],{x:20,y:52},{x:540,y:52}),narrowResult=evaluateNativeSpatialRoutes(narrow.geometry,[],policy,narrow.layout),direct=narrowResult.metrics.routes[0];assert(direct.transverse.narrowRatio>.9);assert(direct.transverse.maxNarrowOrUncertainRunPx>448);assert(narrowResult.reasons.includes('direct-exit:max-narrow-run'));assert(narrowResult.qualityDiagnostics.includes('direct-exit:narrow-ratio'));report.cases.push({id:'112px-wide-520px-long-corridor-still-hard-fails',status:'passed',ratio:direct.transverse.narrowRatio,maxRunPx:direct.transverse.maxNarrowOrUncertainRunPx});
const broad=fixture(560,400,[],{x:20,y:20},{x:540,y:20});broad.layout.kindlingNodes=[{id:'near-top',position:{x:300,y:20}}];const broadResult=evaluateNativeSpatialRoutes(broad.geometry,[],policy,broad.layout),broadDirect=broadResult.metrics.routes[0],search=broadResult.metrics.routes.find(r=>r.id==='node:near-top');assert.equal(broadDirect.transverse.narrowRatio,0);assert(broadDirect.transverse.sections.every(s=>s.kind!=='wide'||s.widthLowerPx>=224));assert(search.interactionSeats>1);assert.notEqual(search.target,Math.floor(20/8)*70+Math.floor(300/8));
for(const route of broadResult.metrics.routes){assert.equal(route.cells[0],Math.floor(20/8)*70+Math.floor(20/8));assert.equal(route.cells[route.cells.length-1],Math.floor(20/8)*70+Math.floor(540/8));}
assert.equal(broadResult.metrics.routes.filter(r=>r.kind==='explore').length,12);assert(broadResult.reasons.includes('insufficient-complete-route-encounter-evidence'));report.cases.push({id:'wide-space-edge-hugging-not-misclassified-and-all-legal-search-seats',status:'passed',interactionSeats:search.interactionSeats,fullRoutes:broadResult.metrics.routes.length});
const repeated=fixture(1280,384,Array.from({length:6},(_,i)=>[128+i*160,80,208+i*160,160]),{x:36,y:196},{x:1244,y:196});
const first=evaluateNativeSpatialRoutes(repeated.geometry,repeated.groups.structures,policy,repeated.layout);assert.equal(first.metrics.routes[0].events.length,6);assert(first.qualityDiagnostics.includes('direct-exit:hole-share'));assert(!first.reasons.includes('direct-exit:hole-share'));assert(first.reasons.includes('overall-route-hole-share'));assert.equal(first.metrics.overallEncounters.holeShare,1);assert.equal(first.metrics.routes[0].holeShare,1);
repeated.layout.kindlingNodes=[{id:'a',position:{x:900,y:196}},{id:'b',position:{x:900,y:196}}];const doubled=evaluateNativeSpatialRoutes(repeated.geometry,repeated.groups.structures,policy,repeated.layout);assert.deepEqual(doubled.metrics.regions,first.metrics.regions);for(const route of doubled.metrics.routes)assert.equal(new Set(route.events.map(e=>e.id)).size,route.events.length);assert.equal(doubled.metrics.overallEncounters.total,doubled.metrics.routes.reduce((n,r)=>n+r.events.length,0));assert(doubled.metrics.overallEncounters.total>first.metrics.overallEncounters.total);report.cases.push({id:'overall-100-percent-share-rejected-and-cross-route-exposure-counted-explicitly',status:'passed',encounters:6,duplicateSearchNodes:2});
const shared=fixture(800,640,[[144,144,448,240]],{x:100,y:100},{x:764,y:604}),sharedResult=evaluateNativeSpatialRoutes(shared.geometry,shared.groups.structures,policy,shared.layout),sharedHole=shared.groups.structures[0].id;
assert(sharedResult.metrics.routes.every(route=>route.events.find(event=>event.id===sharedHole)?.at===0));assert.deepEqual(sharedResult.metrics.regions.filter(region=>region.structures.includes(sharedHole)).map(region=>region.id),[0]);assert.equal(sharedResult.metrics.regionalEvents.length,1);assert.equal(sharedResult.metrics.repeatedTrunkEvents,sharedResult.metrics.routes.length-1);
for(const result of [sharedResult,first,doubled,broadResult])for(const event of result.metrics.regionalEvents){const route=result.metrics.routes.find(route=>route.id===event.routeId);assert(route.events.some(first=>first.id===event.id&&first.region===event.region&&first.at===event.at&&first.bodyEdge===event.bodyEdge));}
report.cases.push({id:'first-smoothed-encounter-alone-controls-regional-vote-not-later-raw-proximity',status:'passed',wholeRoutes:sharedResult.metrics.routes.length,regionalVotes:1,region:0});
report.status='passed';const output=process.env.QA_REPORT;if(output){assert(!fs.existsSync(output));fs.mkdirSync(new URL('.',new URL(output,`file://${process.cwd()}/`)).pathname,{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');}console.log(JSON.stringify(report,null,2));
