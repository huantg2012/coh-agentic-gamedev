import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {LAST_LIGHT_DATA} from '../../src/generated/tide-layout.ts';
import {
 CHAMBER_DEVICE_WORLD_ANCHORS,CHAMBER_DEVICE_FLOORS,LAST_LIGHT_SPAWN,
 LAST_LIGHT_WALK,LAST_LIGHT_FOOT_RADIUS,LAST_LIGHT_WORLD_WALK_SPEED,
 REST_WORLD_APPROACH,projectLastLight,sampleLastLightSurface,
 type WorldPoint,type ChamberDevice,type LastLightRoute,
} from '../../src/systems/last-light-layout.ts';
import {
 createLastLightMovementState,stepLastLightMovement,canStandLastLight,lastLightProjectedWalkingSpeed,
 canInteractLastLight,getLastLightObservation,isLastLightSightClear,
 type LastLightMovementState,
} from '../../src/systems/last-light-locomotion.ts';

// Preserve the public projection helpers as a compatibility path on live
// geometry. Camera-relative movement is also swept by tools/haven/motion.ts.
const speed=120;
const results:string[]=[];
const stateAt=(x:number,z:number,route:LastLightRoute='main')=>createLastLightMovementState({x,y:0,z},route);
function walk(state:LastLightMovementState,point:WorldPoint,label:string):void {
 // Keep the legacy projection walk as an independent control. The live state
 // traverses the same segment using the orbit camera's horizontal basis.
 const legacy={...state};
 walkProjected(legacy,point,label);
 for(let tick=0;tick<800;tick++){
  const distance=Math.hypot(state.x-point.x,state.z-point.z);
  if(distance<.018){
   assert.equal(state.route,legacy.route,`${label}: camera and projection routes diverged`);
   return;
  }
  const before=state.y;
  stepLastLightMovement(state,{x:0,y:-1},Math.min(1000/60,distance/LAST_LIGHT_WORLD_WALK_SPEED*1000),
    LAST_LIGHT_WORLD_WALK_SPEED,Math.atan2(state.x-point.x,state.z-point.z));
  assert(canStandLastLight(state,state.route),`${label}: camera walk lost foot clearance`);
  assert(Math.abs(state.y-before)<.16,`${label}: camera walk jumped layers`);
 }
 throw new Error(`${label}: camera walk stuck ${JSON.stringify(state)} target ${JSON.stringify(point)}`);
}
function walkProjected(state:LastLightMovementState,point:WorldPoint,label:string):void {
 for(let tick=0;tick<800;tick++){
  if(Math.hypot(state.x-point.x,state.z-point.z)<.018)return;
  const h=sampleLastLightSurface(state.route,state.x,state.z)!;
  const onPlane={...point,y:state.y+h.dx*(point.x-state.x)+h.dz*(point.z-state.z)};
  const a=projectLastLight(state),b=projectLastLight(onPlane),distance=Math.hypot(b.x-a.x,b.y-a.y);
  stepLastLightMovement(state,{x:(b.x-a.x)/distance,y:(b.y-a.y)/distance},Math.min(1000/60,distance/speed*1000),speed);
  assert(canStandLastLight(state,state.route),`${label}: full-circle foot clearance lost`);
 }
 throw new Error(`${label}: stuck ${JSON.stringify(state)} target ${JSON.stringify(point)}`);
}
function via(state:LastLightMovementState,points:readonly (readonly [number,number,LastLightRoute?])[],label:string):void{
 for(const [x,z,route='main']of points){
  const h=sampleLastLightSurface(route,x,z);
  assert(h,`${label}: target has no floor`);
  walk(state,{x,y:h.height,z},label);
  assert.equal(state.route,route,`${label}: wrong floor at ${x},${z}`);
 }
}

const allKeys=Object.keys(CHAMBER_DEVICE_WORLD_ANCHORS) as ChamberDevice[];
for(const key of allKeys){const anchor=CHAMBER_DEVICE_WORLD_ANCHORS[key],floor=CHAMBER_DEVICE_FLOORS[key];assert(canStandLastLight(anchor,floor),`${key} approach clearance`);assert(canInteractLastLight(createLastLightMovementState(anchor,floor),key),`${key} approach interaction`);}
assert(canStandLastLight(REST_WORLD_APPROACH,'main'),'seat approach clearance');
results.push('all six independent interaction approaches and seat have full 0.22m clearance');

for(const key of ['purifier','offering','rift'] as const){const state=createLastLightMovementState();walk(state,CHAMBER_DEVICE_WORLD_ANCHORS[key],key);assert(canInteractLastLight(state,key));}
const restState=createLastLightMovementState();walk(restState,REST_WORLD_APPROACH,'rest');
results.push('spawn → purifier / offering / Rift / rest walking paths');

// Follow the new forecourt past the stair foot, then return along the same
// paved route. No retained bridge crosses the old forecourt breach here.
const coreState=createLastLightMovementState();
const forecourt=[[4.1,1.15],[5.6,-.15],[7.45,1.3],[9.55,1.63]] as const;
via(coreState,forecourt,'core forecourt');
walk(coreState,CHAMBER_DEVICE_WORLD_ANCHORS.core,'core approach');assert(canInteractLastLight(coreState,'core'));
via(coreState,[...forecourt].reverse(),'forecourt return');walk(coreState,LAST_LIGHT_SPAWN,'forecourt return spawn');
assert.equal(coreState.route,'main');
results.push('spawn ↔ core via the paved forecourt');

const upperState=createLastLightMovementState();
const climb=[[5.6,-.15,'main'],[7.25,-2.35,'west-ramp'],[8.96,-4.63,'upper']] as const;
const turn=[7.63,-5.63,'upper'] as const;
via(upperState,[...climb,turn],'gallery ascent');
assert.equal(upperState.route,'upper');
walk(upperState,CHAMBER_DEVICE_WORLD_ANCHORS.growth,'growth');assert(canInteractLastLight(upperState,'growth'));
via(upperState,[turn,climb[2]],'around upper stair opening');
walk(upperState,CHAMBER_DEVICE_WORLD_ANCHORS.storage,'storage');assert(canInteractLastLight(upperState,'storage'));
via(upperState,[...climb].reverse(),'gallery descent');
walk(upperState,LAST_LIGHT_SPAWN,'stair return spawn');assert.equal(upperState.route,'main');
results.push('spawn → stair → growth → storage → stair → spawn');

// The former irregular landing passed the single right-biased waypoint route
// above, while the left half of the real ramp stopped short of the upper floor.
// Derive its complete cross-section from production triangles instead of
// blessing another hand-picked centre path or reducing the actor's foot radius.
const rampVertices=LAST_LIGHT_WALK.filter(t=>t.route==='west-ramp').flatMap(t=>t.points)
 .filter((point,index,points)=>points.findIndex(other=>Math.hypot(point[0]!-other[0]!,point[1]!-other[1]!,point[2]!-other[2]!)<1e-7)===index);
const bottomHeight=Math.min(...rampVertices.map(p=>p[1]!)),topHeight=Math.max(...rampVertices.map(p=>p[1]!));
const bottom=rampVertices.filter(p=>Math.abs(p[1]!-bottomHeight)<1e-7);
const top=rampVertices.filter(p=>Math.abs(p[1]!-topHeight)<1e-7).sort((a,b)=>a[0]!-b[0]!);
assert.equal(bottom.length,2,'west ramp must retain its full-width bottom');
assert.equal(top.length,2,'west ramp must retain its full-width top');
const bottomCentre={x:(bottom[0]![0]!+bottom[1]![0]!)/2,z:(bottom[0]![2]!+bottom[1]![2]!)/2};
const topCentre={x:(top[0]![0]!+top[1]![0]!)/2,z:(top[0]![2]!+top[1]![2]!)/2};
const rampWidth=Math.hypot(top[1]![0]!-top[0]![0]!,top[1]![2]!-top[0]![2]!);
const across={x:(top[1]![0]!-top[0]![0]!)/rampWidth,z:(top[1]![2]!-top[0]![2]!)/rampWidth};
const rampPoint=(progress:number,offset:number)=>({
 x:bottomCentre.x+(topCentre.x-bottomCentre.x)*progress+across.x*offset,
 z:bottomCentre.z+(topCentre.z-bottomCentre.z)*progress+across.z*offset,
});
const onFloor=(point:{x:number;z:number},route:LastLightRoute):WorldPoint=>{
 const h=sampleLastLightSurface(route,point.x,point.z);assert(h,`landing target has no ${route} surface`);
 return{...point,y:h.height};
};

// Hold W continuously with the production camera looking straight up the
// flight. The compatibility projection is independently exercised below.
const naturalAscent=createLastLightMovementState(onFloor(rampPoint(.5,0),'west-ramp'),'west-ramp');
const uphillYaw=Math.atan2(bottomCentre.x-topCentre.x,bottomCentre.z-topCentre.z);
for(let tick=0;tick<240&&naturalAscent.route!=='upper';tick++){
 const beforeHeight=naturalAscent.y;
 stepLastLightMovement(naturalAscent,{x:0,y:-1},1000/60,LAST_LIGHT_WORLD_WALK_SPEED,uphillYaw);
 assert(canStandLastLight(naturalAscent,naturalAscent.route),'forward ascent must retain full foot support');
 assert(Math.abs(naturalAscent.y-beforeHeight)<=.16,'forward ascent may not teleport between storeys');
}
assert.equal(naturalAscent.route,'upper','holding forward from the stair centre must clear the landing');
results.push('continuous camera-relative forward input clears the upper landing');

const centreHalfWidth=rampWidth/2-LAST_LIGHT_FOOT_RADIUS-.005;
let crossingLanes=0;
for(let lane=0;lane<=12;lane++){
 const offset=-centreHalfWidth+2*centreHalfWidth*lane/12;
 const below=onFloor(rampPoint(.8,offset),'west-ramp'),above=onFloor(rampPoint(1.15,offset),'upper');
 const state=createLastLightMovementState(below,'west-ramp');
 walk(state,above,`full-width ascent lane ${lane}`);assert.equal(state.route,'upper');
 walk(state,below,`full-width descent lane ${lane}`);assert.equal(state.route,'west-ramp');
 // The join must support the entire foot disk from either side, not merely
 // permit one substep to hop over a small unsupported or collider-only seam.
 for(const progress of [.94,.98,.9999,1.0001,1.02,1.05]){
  const route=progress<=1?'west-ramp':'upper',point=onFloor(rampPoint(progress,offset),route);
  assert(canStandLastLight(point,route),`unsupported landing cross-section t=${progress}, offset=${offset}`);
 }
 crossingLanes++;
}
for(const side of [-1,1]){
 // Approach the landing sideways from its two wings, turn down the ramp, then
 // reverse into the upper floor without using the old corrective waypoint.
 const wing=onFloor(rampPoint(1.15,side*(rampWidth/2+.15)),'upper');
 const turn=onFloor(rampPoint(1.10,side*.30),'upper');
 const below=onFloor(rampPoint(.75,side*.30),'west-ramp');
 const state=createLastLightMovementState(wing,'upper');
 walk(state,turn,`landing wing ${side} turn`);
 walk(state,below,`landing wing ${side} descent`);assert.equal(state.route,'west-ramp');
 walk(state,turn,`landing wing ${side} return ascent`);assert.equal(state.route,'upper');
 walk(state,wing,`landing wing ${side} return turn`);
 const outside=rampPoint(.8,side*(rampWidth/2+.05));
 assert(!canStandLastLight({...outside,y:topHeight},'west-ramp'),'opening the landing must not open the ramp sides');
}
results.push(`${crossingLanes} full-width landing lanes ascend/descend with supported cross-sections; both wings turn down/back up; ramp sides remain closed`);

// The old gap is now paved. The two actual breaks in floor
// support lie over the stair projection and the channel cut into the south rim.
const stairCentre=rampPoint(.5,0);
assert(!canStandLastLight({...stairCentre,y:0},'main'),'main floor may not extend under the stair');
assert(!canStandLastLight({x:7.7,y:2.6,z:-4.15},'upper'),'upper stair notch must be empty');
const riftCenter=LAST_LIGHT_DATA.riftCut.reduce((p,q)=>({x:p.x+q[0]!/LAST_LIGHT_DATA.riftCut.length,y:0,z:p.z+q[1]!/LAST_LIGHT_DATA.riftCut.length}),{x:0,y:0,z:0});
assert(!canStandLastLight(riftCenter,'main'),'Rift notch must be empty');
assert.throws(()=>stateAt(riftCenter.x,riftCenter.z),'invalid spawn must not snap across the Rift');
assert.throws(()=>stateAt(stairCentre.x,stairCentre.z),'main cannot enter solid ramp volume');
assert.throws(()=>stateAt(7.7,-4.15,'upper'),'invalid spawn must not snap down the stair');
const upperAnchor=createLastLightMovementState(CHAMBER_DEVICE_WORLD_ANCHORS.storage,'upper');assert(!canInteractLastLight(upperAnchor,'core'),'no cross-floor interaction');
// Aim across the narrow cut at the midpoint of its east bank. Both banks have
// valid floor, so checking only the final route would miss a tunnelling bug.
const edgeState=stateAt(2.95,5.939);
assert(canStandLastLight({x:1,y:0,z:edgeState.z},'main'),'opposite bank must support the foot disk');
const stopX=(2.032+2.335)/2+LAST_LIGHT_FOOT_RADIUS*Math.hypot(1,(2.335-2.032)/(6.862-5.016));
for(let i=0;i<20;i++){
 stepLastLightMovement(edgeState,{x:-1,y:0},100,10000,0);
 assert(canStandLastLight(edgeState,edgeState.route),'large speed cannot tunnel');
 assert.equal(edgeState.route,'main');
 assert(Math.abs(edgeState.x-stopX)<.00002&&Math.abs(edgeState.z-5.939)<.00002,'feet must stay on the east bank');
}
results.push('stair openings and Rift cut excluded; no invalid spawn snap, cross-floor interaction, or fast edge tunneling');

for(const input of [{x:1,y:0},{x:0,y:1},{x:-1,y:0},{x:0,y:-1},{x:1,y:1},{x:-1,y:1},{x:1,y:-1},{x:-1,y:-1}]){
 const s=stateAt(0,0),a=projectLastLight(s);stepLastLightMovement(s,input,100,speed);const b=projectLastLight(s),n=Math.hypot(input.x,input.y);
 assert(Math.abs(b.x-a.x-input.x/n*12)<.01&&Math.abs(b.y-a.y-input.y/n*12)<.01,`screen-relative speed ${JSON.stringify(input)}`);
 const slope=stateAt(stairCentre.x,stairCentre.z,'west-ramp'),c=projectLastLight(slope);stepLastLightMovement(slope,input,20,speed);const d=projectLastLight(slope);
 assert(Math.abs(d.x-c.x-input.x/n*2.4)<.01&&Math.abs(d.y-c.y-input.y/n*2.4)<.01,`slope screen-relative speed ${JSON.stringify(input)}`);
}
const frozen=createLastLightMovementState(),before={...frozen};stepLastLightMovement(frozen,{x:0,y:0},100,speed);assert.deepEqual(frozen,before);stepLastLightMovement(frozen,{x:NaN,y:1},100,speed);assert.deepEqual(frozen,before);
const one=createLastLightMovementState(),long=createLastLightMovementState();stepLastLightMovement(one,{x:1,y:0},100,speed);stepLastLightMovement(long,{x:1,y:0},2000,speed);assert.deepEqual(long,one);
results.push('projection compatibility: normalized eight-way screen-relative speed on floor and stair, zero/invalid input freeze, 100ms stall cap');
for(const route of ['main','west-ramp'] as const)for(const input of [{x:1,y:0},{x:0,y:1},{x:1,y:1},{x:-1,y:1}]){
 const s=route==='main'?stateAt(0,0):stateAt(stairCentre.x,stairCentre.z,route),before={...s};
 const pixels=lastLightProjectedWalkingSpeed(s,input,1.8);stepLastLightMovement(s,input,100,pixels);
 assert(Math.abs(Math.hypot(s.x-before.x,s.z-before.z)-.18)<.0002,'world walking pace must match gait across projection/slope');
}
results.push('projection compatibility: 1.8m/s world pace across input axes and stair, independent of foreshortening');

for(const key of ['core','storage','purifier'] as const){const state=createLastLightMovementState(CHAMBER_DEVICE_WORLD_ANCHORS[key],CHAMBER_DEVICE_FLOORS[key]);const observation=getLastLightObservation(state,key.toUpperCase() as 'CORE'|'STORAGE'|'PURIFIER');assert(observation.visible,`${key}: approach can observe own device`);assert(observation.distance<58,`${key}: observation distance native pixels`);}
assert(!isLastLightSightClear({x:10,y:1,z:-4},{x:10,y:3.5,z:-4}),'upper floor physically occludes vertical sight');
assert(isLastLightSightClear({x:3.8,y:1.43,z:3.8},{x:3.8,y:2,z:3.8}),'clear nearby air ray');
results.push('3D device observation and real upper-floor occlusion');

const benchmark=createLastLightMovementState(),start=performance.now();
for(let i=0;i<1000;i++){
 stepLastLightMovement(benchmark,{x:i%200<100?1:-1,y:0},1000/60,LAST_LIGHT_WORLD_WALK_SPEED,.38);
 for(const key of allKeys)canInteractLastLight(benchmark,key);
}
const frameMs=(performance.now()-start)/1000;
console.log(JSON.stringify({passed:results.length,checks:results,benchmark:{iterations:1000,movementAndSixInteractionQueriesMeanMs:frameMs}},null,2));
