/** Bounded integration journey: full static geometry aids routing, actual keys
 * drive normal RiftScene. No health, time, loot, visibility or position edits. */
import assert from 'node:assert/strict';
const expectedRevision = Number(process.env.QA_ALGORITHM_REVISION ?? 9);
assert(Number.isSafeInteger(expectedRevision) && expectedRevision > 0, 'QA_ALGORITHM_REVISION must be a positive integer');
import fs from 'node:fs';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'/Users/yilungao/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const world=process.env.QA_WORLD??'ash-strata',grade=process.env.QA_GRADE??'low',seed=Number(process.env.QA_SEED??20261010);
const out=path.resolve(process.env.QA_OUTPUT_DIR??`docs/qa/artifacts/r100-spatial-rollout-2026-10-10/journey-${world}-${grade}`);fs.mkdirSync(out,{recursive:true});
const report={status:'running',world,grade,seed,scope:'Controlled world/seed in isolated memory gym. Full static body-support graph and one safe node are read for diagnostic routing. Real keys, normal enemies, fog, clock, health and rewards. Proves integration of movement/search/discovery/extraction, not novice discovery difficulty, deep search or natural economy.',events:[],errors:[]};
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
assert(!fs.existsSync(path.join(out,'report.json')),'Refusing to replace existing evidence');
const base=process.env.GAME_URL??'http://127.0.0.1:3027';
const snapshot=await fetch(`${base}/source-snapshot.json`).then(r=>r.ok?r.json():null).catch(()=>null);
if(process.env.QA_REQUIRE_SNAPSHOT==='1')assert(snapshot?.files,'Immutable source snapshot required');
if(snapshot)fs.writeFileSync(path.join(out,'source-snapshot.json'),JSON.stringify(snapshot,null,2)+'\n');
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>report.errors.push(String(e)));
 if(process.env.QA_FORMAL==='1'){
  await page.goto(`${base}/`);
  await page.waitForFunction(()=>window.__game?.scene.getScene('MainMenuScene')?.interactive(),null,{timeout:120000});
  await page.getByRole('button',{name:'新游戏',exact:true}).click();
  await page.waitForFunction(()=>{const s=window.__game?.scene.getScene('PurificationScene');return s?.scene.isActive()&&!s.menuEntry&&!s.transitioning;});
  await page.evaluate(()=>window.__game.scene.getScene('PurificationScene').enterRift());
  await page.locator(`[data-departure-grade="${grade}"]`).click();
  await page.locator('[data-prepare-action="next"]').click();
  report.controlledDeparture=await page.evaluate(async ({world,seed})=>{
   const {selectR100WorldId}=await import('/src/generation/world-study/r100-world-selection.ts');
   let selected=seed;while(selected<seed+2000&&selectR100WorldId(selected)!==world)selected++;
   if(selected>=seed+2000)throw Error('No bounded selection seed for this world');
   const original=crypto.getRandomValues;
   crypto.getRandomValues=function(array){if(array instanceof Uint32Array&&[1,2].includes(array.length)){crypto.getRandomValues=original;return array.fill(selected);}return Reflect.apply(original,this,[array]);};
   return {seed:selected,world,method:'Fixed map and weather seeds supplied before normal Shift+Enter; no gameplay position, clock, save or reward edits'};
  },{world,seed});
  await page.keyboard.press('Shift+Enter',{delay:100});
  await page.waitForFunction(()=>{const s=window.__game?.scene.getScene('RiftScene');return s?.scene.isActive()&&s.nativeWorldPresentation&&s.devRuntime&&!s.stagedEntry?.isActive()&&!s.nativeEntryFence?.isActive();},null,{timeout:120000});
  await page.evaluate(()=>{
   const s=window.__game.scene.getScene('RiftScene');
   window.__r100Gym={getState:()=>({runtime:{running:true},recipe:s.recovery.identity.generation,metadata:{controlledFormal:true}}),getLayout:()=>s.nativeWorldPresentation.world.layout,getNative:()=>s.nativeWorldPresentation.world};
  });
 }else{
  await page.goto(`${base}/r100-gym.html?world=${world}&grade=${grade}&seed=${seed}`);
  await page.waitForFunction(()=>window.__r100Gym?.getState().runtime.running||!document.getElementById('error')?.hidden,null,{timeout:120000});
 }
 if(report.controlledDeparture){report.requestedFixtureSeed=seed;report.actualDepartureSeed=report.controlledDeparture.seed;}
 const admission=await page.evaluate(()=>window.__r100Gym?.getState());assert(admission?.runtime.running,process.env.QA_FORMAL==='1'?'Formal entry did not start':await page.locator('#error').textContent());report.recipe=admission.recipe;report.metadata=admission.metadata;
 await page.evaluate(async()=>{
  const {audioManager}=await import('/src/managers/audio-manager.ts'),{bodyHasSupport,bodyDisplacementFraction}=await import('/src/systems/ai/physical-grid.ts');
  const scene=audioManager.game.scene.getScene('RiftScene'),g=scene.formFloorGrid,physical=scene.nativeBody;
  if(g.tileSize!==8||!physical)throw Error('Journey requires the actual 8px/native body queries');
  const supported=Array.from({length:g.cols*g.rows},(_,i)=>bodyHasSupport(g,{x:(i%g.cols+.5)*g.tileSize,y:(Math.floor(i/g.cols)+.5)*g.tileSize},10,10));
  window.__spatialJourney={scene,g,supported,physical,bodyHasSupport,bodyDisplacementFraction};
 });
 const state=()=>page.evaluate(()=>{const {scene:s}=window.__spatialJourney;return{pos:{...s.player.getPosition()},hp:s.combat.getHealth(),chaos:s.chaos.getValue(),elapsedMs:s.runController.getElapsedMs(),ended:s.runController.isRunEnded(),known:s.minimap.exportRuntimeState().extractionDiscovered,carried:s.search.getCarriedKindling(),prompt:s.search.getPrompt(),nodes:s.search.nodes.map(n=>({id:n.id,collected:n.collected})),canExtract:s.extraction.canExtract()};});
 const hold=async(keys,ms)=>{report.events.push({keys,ms,at:Date.now()});try{for(const k of keys)await page.keyboard.down(k);await page.waitForTimeout(ms);}finally{for(const k of keys)await page.keyboard.up(k);}};
 const face=async target=>{
  const result=await page.evaluate(async target=>{
   const s=window.__spatialJourney.scene,p=s.player.getPosition(),dx=target.x-p.x,dy=target.y-p.y;
   const key=Math.abs(dx)>Math.abs(dy)?dx>0?'d':'a':dy>0?'s':'w';
   const desired={d:0,s:Math.PI/2,a:Math.PI,w:-Math.PI/2}[key],code={w:87,a:65,s:83,d:68}[key];
   const event=type=>window.dispatchEvent(new KeyboardEvent(type,{key,code:`Key${key.toUpperCase()}`,keyCode:code,which:code,bubbles:true}));
   const start=performance.now();event('keydown');
   try{do{await new Promise(resolve=>requestAnimationFrame(resolve));}while(Math.abs(Math.atan2(Math.sin(s.player.getFacingAngle()-desired),Math.cos(s.player.getFacingAngle()-desired)))>.10&&performance.now()-start<700);}
   finally{event('keyup');}
   return {key,elapsedMs:performance.now()-start,facing:s.player.getFacingAngle(),position:{...s.player.getPosition()}};
  },target);
  report.events.push({face:result});await page.waitForTimeout(180);
 };
 async function go(target){
  const plan=await page.evaluate(target=>{
   const {scene:s,g,supported,physical,bodyHasSupport,bodyDisplacementFraction}=window.__spatialJourney,start={...s.player.getPosition()};
   const center=k=>({x:(k%g.cols+.5)*8,y:(Math.floor(k/g.cols)+.5)*8});
   const begin=Math.floor(start.y/8)*g.cols+Math.floor(start.x/8);
   if(!physical.supports(start,10,10))throw Error('Actual player lacks native 20px support');
   const nativeSweep=(a,b)=>physical.displacementFraction(a,10,10,b.x-a.x,b.y-a.y);
   const gridSweep=(a,b)=>bodyDisplacementFraction(g,a,10,10,b.x-a.x,b.y-a.y);
   // Connect the actual position by a native sweep, rather than rounding to a
   // grid center or assuming a point-supported neighbor is body-reachable.
   let seeds=[];
   if(supported[begin]&&physical.supports(center(begin),10,10)&&nativeSweep(start,center(begin))===1)seeds=[begin];
   else{
    const col=Math.floor(start.x/8),row=Math.floor(start.y/8);
    for(let y=row-4;y<=row+4;y++)for(let x=col-4;x<=col+4;x++){
     if(x<0||y<0||x>=g.cols||y>=g.rows)continue;
     const cell=y*g.cols+x,q=center(cell);
     if(supported[cell]&&Math.hypot(q.x-start.x,q.y-start.y)<=32&&physical.supports(q,10,10)&&nativeSweep(start,q)===1)seeds.push(cell);
    }
    seeds.sort((a,b)=>Math.hypot(center(a).x-start.x,center(a).y-start.y)-Math.hypot(center(b).x-start.x,center(b).y-start.y));
   }
   if(!seeds.length)throw Error(`No native swept connection from actual position ${JSON.stringify(start)}`);
   const prev=new Int32Array(supported.length).fill(-2),queue=[...seeds];for(const cell of queue)prev[cell]=-1;let end=-1,edgeChecks=0;
   for(let i=0;i<queue.length;i++){
    const k=queue[i],x=k%g.cols,y=Math.floor(k/g.cols),a=center(k);
    if(Math.hypot(a.x-target.x,a.y-target.y)<=30){end=k;break;}
    for(const [dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){
     const xx=x+dx,yy=y+dy,j=yy*g.cols+xx;
     if(xx<0||yy<0||xx>=g.cols||yy>=g.rows||!supported[j]||prev[j]!==-2)continue;
     const b=center(j);edgeChecks++;
     if(gridSweep(a,b)!==1||!physical.supports(b,10,10)||nativeSweep(a,b)!==1)continue;
     prev[j]=k;queue.push(j);
    }
   }
   if(end<0)throw Error('No complete swept 20px body route to interaction range');
   const raw=[];for(let k=end;k>=0;k=prev[k])raw.push(center(k));raw.reverse();
   const points=[raw[0]];
   for(let i=1;i<raw.length-1;i++){const a=raw[i-1],b=raw[i],c=raw[i+1];if(b.x-a.x!==c.x-b.x||b.y-a.y!==c.y-b.y)points.push(b);}
   if(raw.length>1)points.push(raw.at(-1));
   const segments=[];
   for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],gridFraction=gridSweep(a,b),nativeFraction=nativeSweep(a,b);
    if(gridFraction!==1||nativeFraction!==1)throw Error(`Compressed route lost full body sweep at segment ${i}`);
    segments.push({from:a,to:b,gridFraction,nativeFraction});
   }
   const entry={actual:start,snappedCenter:center(begin),selectedCenter:raw[0],actualGridSupported:bodyHasSupport(g,start,10,10),actualNativeSupported:true,seedCount:seeds.length,nativeSweep:nativeSweep(start,raw[0])};
   return{points,distance:Math.hypot(raw[0].x-start.x,raw[0].y-start.y)+(raw.length-1)*8,entry,edgeChecks,segments};
  },target);
  report.events.push({route:plan,target});save();
  if(process.env.QA_FRAME_INPUT==='1'){
   report.inputMode='Animation-frame DOM keyboard events through normal Phaser input; diagnostic routing only, no player/physics/time/state writes';
   const movement=await page.evaluate(async points=>{
    const {scene:s,g,physical,bodyHasSupport,bodyDisplacementFraction}=window.__spatialJourney,held=new Set(),events=[],codes={w:87,a:65,s:83,d:68};
    const arrivalTolerance=1.5,axisDeadzone=.65;
    const change=next=>{for(const key of [...held])if(!next.includes(key)){window.dispatchEvent(new KeyboardEvent('keyup',{key,code:`Key${key.toUpperCase()}`,keyCode:codes[key],which:codes[key],bubbles:true}));held.delete(key);events.push({key,down:false,at:performance.now()});}for(const key of next)if(!held.has(key)){window.dispatchEvent(new KeyboardEvent('keydown',{key,code:`Key${key.toUpperCase()}`,keyCode:codes[key],which:codes[key],bubbles:true}));held.add(key);events.push({key,down:true,at:performance.now()});}};
    const start=performance.now();let index=0,previous={...s.player.getPosition()},stationarySince=start,failure=null;
    const diagnostic=message=>{
     const actual={...s.player.getPosition()},waypoint=points[index]??null;
     return{message,actual,waypoint,index,held:[...held],arrivalTolerance,axisDeadzone,
      actualGridSupported:bodyHasSupport(g,actual,10,10),actualNativeSupported:physical.supports(actual,10,10),
      waypointGridSupported:waypoint?bodyHasSupport(g,waypoint,10,10):null,waypointNativeSupported:waypoint?physical.supports(waypoint,10,10):null,
      gridSweep:waypoint?bodyDisplacementFraction(g,actual,10,10,waypoint.x-actual.x,waypoint.y-actual.y):null,
      nativeSweep:waypoint?physical.displacementFraction(actual,10,10,waypoint.x-actual.x,waypoint.y-actual.y):null};
    };
    try{while(index<points.length){
     await new Promise(resolve=>requestAnimationFrame(resolve));const p=s.player.getPosition();
     if(s.runController.isRunEnded())throw Error('Run ended during ordinary keyboard navigation');
     if(performance.now()-start>180000)throw Error('180s frame-input leg budget exhausted');
     if(Math.hypot(p.x-previous.x,p.y-previous.y)>.3){stationarySince=performance.now();previous={...p};}
     else if(held.size&&performance.now()-stationarySince>5000)throw Error('Physical route blocked for5s');
     const target=points[index],dx=target.x-p.x,dy=target.y-p.y;
     // The former 4.5px tolerance cut 8px staircase corners early. Shell's
     // exact center edges were valid; its off-center early turn was blocked.
     if(Math.hypot(dx,dy)<=arrivalTolerance){index++;change([]);continue;}
     const keys=[];if(Math.abs(dx)>axisDeadzone)keys.push(dx>0?'d':'a');if(Math.abs(dy)>axisDeadzone)keys.push(dy>0?'s':'w');change(keys);
    }}catch(error){failure=diagnostic(String(error.stack??error));}
    finally{change([]);}
    return{status:failure?'failed':'passed',failure,events,arrivalTolerance,axisDeadzone,elapsedWallMs:performance.now()-start,position:{...s.player.getPosition()}};
   },plan.points);
   report.events.push({frameNavigation:movement});save();assert.equal(movement.status,'passed',JSON.stringify(movement.failure));const s=await state();assert(Math.hypot(s.pos.x-target.x,s.pos.y-target.y)<=44);return s;
  }
  let last=null,stuck=0;const start=Date.now();let lastFrame=start;
  report.walkFrames??=[];
  for(const p of plan.points)for(let tick=0;tick<150;tick++){
   const s=await state();assert(!s.ended,'run ended during real input');assert(Date.now()-start<90000,'90s diagnostic leg exhausted');
   if(Date.now()-lastFrame>=15000){const file=`walk-${report.walkFrames.length+1}.png`;await page.screenshot({path:path.join(out,file)});report.walkFrames.push({file,state:s});lastFrame=Date.now();}
   const dx=p.x-s.pos.x,dy=p.y-s.pos.y;if(Math.hypot(dx,dy)<=1.5)break;
   stuck=last&&Math.hypot(s.pos.x-last.x,s.pos.y-last.y)<.3?stuck+1:0;last=s.pos;assert(stuck<10,`body blocked on route at ${JSON.stringify(s.pos)} toward ${JSON.stringify(p)}`);
   const keys=[];if(Math.abs(dx)>.65)keys.push(dx>0?'d':'a');if(Math.abs(dy)>.65)keys.push(dy>0?'s':'w');
   await hold(keys,Math.max(25,Math.min(220,Math.hypot(dx,dy)/80*1000)));
  }
  const s=await state();assert(Math.hypot(s.pos.x-target.x,s.pos.y-target.y)<=44);return s;
 }
 if(process.env.QA_FORMAL!=='1')await page.locator('#game-container').focus();report.entry=await state();assert.equal(report.entry.known,false);
 const nearX=Number(process.env.QA_NEAR_X),nearY=Number(process.env.QA_NEAR_Y);
 if(Number.isFinite(nearX)&&Number.isFinite(nearY)){
  const near=await page.evaluate(({x,y})=>{const {scene:s,g,supported}=window.__spatialJourney,begin=Math.floor(s.player.getPosition().y/8)*g.cols+Math.floor(s.player.getPosition().x/8),seen=new Set([begin]),queue=[begin];let chosen=null,best=Infinity;
   for(let i=0;i<queue.length;i++){const cell=queue[i],col=cell%g.cols,row=Math.floor(cell/g.cols),p={x:(col+.5)*8,y:(row+.5)*8},d=Math.hypot(p.x-x,p.y-y);if(d<best){best=d;chosen=p;}for(const [dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const xx=col+dx,yy=row+dy,next=yy*g.cols+xx;if(xx>=0&&yy>=0&&xx<g.cols&&yy<g.rows&&supported[next]&&!seen.has(next)){seen.add(next);queue.push(next);}}}
   if(best>96)throw Error('No reachable diagnostic near-view seat within96px');return chosen;
  },{x:nearX,y:nearY});
  report.scope='Normal shoulder-light near-view reached with actual WASD; diagnostic static full-body routing, no relocation or visibility/health/time edits. Not a complete expedition.';
  report.nearTarget={requested:{x:nearX,y:nearY},seat:near};report.atNear=await go(near);
  if(process.env.QA_FACE){assert(['w','a','s','d'].includes(process.env.QA_FACE));await hold([process.env.QA_FACE],75);}
  await page.waitForTimeout(350);report.nearState=await state();assert(!report.nearState.ended);await page.screenshot({path:path.join(out,'near.png')});assert.deepEqual(report.errors,[]);report.status='passed';
 }else{
 const target=await page.evaluate(({id,sourceKind})=>{const layout=window.__r100Gym.getLayout();if(!id&&sourceKind)id=window.__r100Gym.getNative().searchSites.find(site=>site.sourceKind===sourceKind)?.nodeId;if(sourceKind&&!id)throw Error('No requested source relationship');return{node:id?[...layout.kindlingNodes,...layout.contaminantNodes].find(n=>n.id===id):layout.kindlingNodes.find(n=>n.tier==='safe'),exit:layout.extractionPoint.position,revision:window.__r100Gym.getState().recipe.package.algorithmRevision};},{id:process.env.QA_NODE_ID??null,sourceKind:process.env.QA_SOURCE_KIND??null});assert.equal(target.revision,expectedRevision);
 report.scope=`Diagnostic normal-camera pickup samples, ${process.env.QA_FORMAL==='1'?'controlled departure entropy through formal entry':'controlled world/seed in isolated memory gym'}. Static full-body route to selected searchable node (first safe by default; QA_NODE_ID explicit when set). Ordinary keyboard input; no health, time, loot, visibility or position writes. Not a natural first-time discovery or full expedition.`;
 report.target=target.node;
 const standOff=process.env.QA_STANDOFF==='1'?await page.evaluate(pos=>{const{physical,g,bodyHasSupport}=window.__spatialJourney;for(const [dx,dy]of [[0,140],[-100,100],[100,100],[-140,0],[140,0],[0,-140],[0,100],[0,-100]]){const p={x:pos.x+dx,y:pos.y+dy};if(bodyHasSupport(g,p,10,10)&&physical.supports(p,10,10)&&physical.displacementFraction(p,10,10,pos.x-p.x,pos.y-p.y)===1)return p;}throw Error('No standoff seat with supported sweep');},target.node.position):null;
 report.standOffSeat=standOff;report.afterApproach=await go(standOff??target.node.position);
 const dx=target.node.position.x-report.afterApproach.pos.x,dy=target.node.position.y-report.afterApproach.pos.y;
 await face(target.node.position);
 await page.waitForTimeout(350);
 const inspect=()=>page.evaluate(nodeId=>{
  const {scene:s,physical}=window.__spatialJourney,c=s.cameras.main,canvas=s.game.canvas,rect=canvas.getBoundingClientRect();
  const worldToScreen=(x,y)=>({x:rect.x+(c.x+(x-c.worldView.x)*c.zoom)*rect.width/canvas.width,y:rect.y+(c.y+(y-c.worldView.y)*c.zoom)*rect.height/canvas.height});
  const renderer=s.devRuntime?.snapshot(),sites=window.__r100Gym.getNative()?.searchSites??[];
  const nodes=s.search.nodes.map(n=>{
   const sprite=n.visual.sprite,site=sites.find(v=>v.nodeId===n.id);
   const b=sprite?.getBounds();
   return{id:n.id,kind:n.kind,tier:n.tier,position:{...n.position},collected:n.collected,
    visibility:s.visibilityAt(n.position),representation:site?'native-material-patch':'legacy-sprite',site,
    spriteVisible:sprite?.visible??false,screenFoot:worldToScreen(n.position.x,n.position.y),
    screenBounds:site?{topLeft:worldToScreen(n.position.x-40,n.position.y-32),bottomRight:worldToScreen(n.position.x+40,n.position.y+32)}
     :{topLeft:worldToScreen(b.x,b.y),bottomRight:worldToScreen(b.right,b.bottom)},
    bodySupportedAtAnchor:physical.supports(n.position,10,10),materialRuntime:renderer?.searchSites};
  });
  const native=window.__r100Gym.getNative();
  return{target:nodes.find(n=>n.id===nodeId),nodes,player:{position:{...s.player.getPosition()},health:s.combat.getHealth(),chaos:s.chaos.getValue()},camera:{scrollX:c.scrollX,scrollY:c.scrollY,zoom:c.zoom,worldView:{x:c.worldView.x,y:c.worldView.y,width:c.worldView.width,height:c.worldView.height},viewport:{x:c.x,y:c.y,width:c.width,height:c.height},canvas:{width:canvas.width,height:canvas.height,client:{x:rect.x,y:rect.y,width:rect.width,height:rect.height}}},nativeKeys:Object.keys(native),nativeIdentity:{worldId:native.worldId,entities:native.entities,diagnostics:native.diagnostics},layoutSummary:{seed:window.__r100Gym.getLayout().seed,spawn:window.__r100Gym.getLayout().spawnPoint,kindlingNodes:window.__r100Gym.getLayout().kindlingNodes,contaminantNodes:window.__r100Gym.getLayout().contaminantNodes}};
 },target.node.id);
 report.before=await inspect();assert(report.before.target.visibility>=.6,'Before target outside real view');await page.screenshot({path:path.join(out,'before.png')});
 if(process.env.QA_FAR_TURN==='1'){
  const pos=(await state()).pos;
  await face({x:pos.x*2-target.node.position.x,y:pos.y*2-target.node.position.y});
  report.farTurnedAway=await inspect();await page.screenshot({path:path.join(out,'far-turned-away.png')});
  await face(target.node.position);report.farReturned=await inspect();
  assert(report.farReturned.target.visibility>=.6,'Far target did not return to FOV');
 }
 if(standOff){report.searchApproach=await go(target.node.position);const dx=target.node.position.x-report.searchApproach.pos.x,dy=target.node.position.y-report.searchApproach.pos.y;await face(target.node.position);}
 if(process.env.QA_VISUAL_SWEEP==='1'){
  report.near=await inspect();await page.screenshot({path:path.join(out,'near.png')});
  const pos=(await state()).pos;
  await face({x:pos.x*2-target.node.position.x,y:pos.y*2-target.node.position.y});
  report.turnedAway=await inspect();await page.screenshot({path:path.join(out,'turned-away.png')});
  await face(target.node.position);report.returnedView=await inspect();
  assert(report.returnedView.target.visibility>=.6,'Target did not return to actual FOV');
 }
 await hold(['e'],1650);await page.waitForTimeout(500);
 report.afterSearch=await state();
 if(standOff){await go(standOff);const p=(await state()).pos,dx=target.node.position.x-p.x,dy=target.node.position.y-p.y;await face(target.node.position);await page.waitForTimeout(200);}
 report.after=await inspect();assert(report.after.target.visibility>=.6,'After target outside real view');await page.screenshot({path:path.join(out,'after.png')});
 assert(report.afterSearch.nodes.find(n=>n.id===target.node.id)?.collected,'safe node not collected by real E input');
 if(process.env.QA_FORMAL==='1'){
  await page.keyboard.press('Escape',{delay:100});await page.locator('.pause-menu-panel').waitFor();
  const original=await page.evaluate(()=>JSON.parse(localStorage.getItem('coh-save-v1')));
  assert(original.riftCheckpoint?.state.search.nodes.find(n=>n.id===target.node.id)?.collected);
  fs.writeFileSync(path.join(out,'saved-before.json'),JSON.stringify(original,null,2));
  await page.reload();await page.waitForFunction(()=>window.__game?.scene.getScene('MainMenuScene')?.interactive(),null,{timeout:120000});
  await page.getByRole('button',{name:'继续游戏',exact:true}).click();
  await page.waitForFunction(()=>{const s=window.__game?.scene.getScene('RiftScene');return s?.scene.isActive()&&s.nativeWorldPresentation&&s.devRuntime&&!s.stagedEntry?.isActive()&&!s.nativeEntryFence?.isActive();},null,{timeout:120000});
  report.cold=await page.evaluate(nodeId=>{const s=window.__game.scene.getScene('RiftScene'),node=s.search.nodes.find(n=>n.id===nodeId);return{position:{...s.player.getPosition()},state:s.devRuntime.snapshot().searchSites,collected:node.collected,revealVisible:node.visual.reveal.some(p=>p.visible),carried:s.search.getCarriedKindling()};},target.node.id);
  assert(report.cold.collected&&report.cold.state.collected.includes(target.node.id));assert(!report.cold.revealVisible);
  assert.equal(report.cold.carried,report.afterSearch.carried);await page.screenshot({path:path.join(out,'cold.png')});
  await page.keyboard.press('Escape',{delay:100});await page.locator('.pause-menu-panel').waitFor();
  const restored=await page.evaluate(()=>JSON.parse(localStorage.getItem('coh-save-v1')));
  assert.deepEqual(restored.riftCheckpoint.identity,original.riftCheckpoint.identity);
  assert.deepEqual(restored.riftCheckpoint.state.player.position,original.riftCheckpoint.state.player.position);
  assert.deepEqual(restored.inventory.riftWorldHistory,original.inventory.riftWorldHistory);
  fs.writeFileSync(path.join(out,'saved-after.json'),JSON.stringify(restored,null,2));
 }
 assert.deepEqual(report.errors,[]);report.status='passed';

 }
}catch(error){report.status='failed';report.failure=String(error.stack??error);process.exitCode=1;}
finally{save();await browser.close();}
console.log(`${report.status}: ${world}/${grade} ${report.failure??''}`);
