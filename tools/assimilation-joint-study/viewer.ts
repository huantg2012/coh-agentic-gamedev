import {STUDY_ACTIONS,STUDY_LEVELS,type StudyAction} from './timeline.ts';
import type {RenderMode,StudyLighting} from './render.ts';
import type {PreviewImage,PreviewRequest,PreviewResponse,PreviewSuccess} from './preview-worker.ts';
const W=128,H=96;
const get=<T extends HTMLElement>(id:string):T=>{const e=document.getElementById(id);if(!e)throw new Error(id);return e as T;};
const mode=get<HTMLSelectElement>('mode'),lighting=get<HTMLSelectElement>('lighting'),scale=get<HTMLSelectElement>('scale'),status=get('status'),error=get('error');
const root=get('clips');
for(const a of STUDY_ACTIONS){const section=document.createElement('section');section.className='clip';section.id=`clip-${a.id}`;section.innerHTML=`<div class="clip-head"><h2>${a.label}</h2><label>同化度 <select id="amount-${a.id}" aria-label="${a.label}同化度">${STUDY_LEVELS.map(v=>`<option value="${v}" ${v===100?'selected':''}>${v}%</option>`).join('')}</select></label></div><div class="controls"><button id="play-${a.id}" aria-pressed="false">播放一次</button><button id="reset-${a.id}">回到起点</button><label>速度 <select id="speed-${a.id}" aria-label="${a.label}速度"><option value="1">1×</option><option value="0.5">0.5×</option></select></label><input id="time-${a.id}" aria-label="${a.label}进度" type="range" min="0" max="${a.duration}" step="0.005" value="0"><output id="readout-${a.id}">0.00 / ${a.duration.toFixed(2)} s</output></div><div class="scroll"><div class="models">${(['gel-flow','folded-slab'] as const).map(f=>`<figure class="model"><figcaption>${f==='gel-flow'?'凝胶':'层片'} · <span id="level-${a.id}-${f}">100%</span></figcaption><canvas id="stage-${a.id}-${f}" class="stage" width="128" height="96" aria-label="${a.label} · ${f==='gel-flow'?'凝胶':'层片'}模型"></canvas><div class="native-row"><canvas id="native-${a.id}-${f}" class="native" width="128" height="96"></canvas><span class="small">1× 原生像素</span></div><div id="metrics-${a.id}-${f}" class="metrics"></div></figure>`).join('')}</div></div>`;root.append(section);}
function ctx(canvas:HTMLCanvasElement):CanvasRenderingContext2D{const c=canvas.getContext('2d');if(!c)throw new Error('Canvas unavailable');c.imageSmoothingEnabled=false;return c;}
interface Card{action:StudyAction;duration:number;time:number;amount:number;version:number;play:HTMLButtonElement;range:HTMLInputElement;select:HTMLSelectElement;speed:HTMLSelectElement;readout:HTMLOutputElement;}
const cards=new Map<StudyAction,Card>(STUDY_ACTIONS.map(a=>[a.id,{action:a.id,duration:a.duration,time:0,amount:1,version:1,play:get(`play-${a.id}`),range:get(`time-${a.id}`),select:get(`amount-${a.id}`),speed:get(`speed-${a.id}`),readout:get(`readout-${a.id}`)}]));
const surfaces=new Map<string,{stage:CanvasRenderingContext2D;native:CanvasRenderingContext2D;ground:ImageData}>();
for(const a of STUDY_ACTIONS)for(const f of ['gel-flow','folded-slab'])surfaces.set(`${a.id}-${f}`,{stage:ctx(get(`stage-${a.id}-${f}`)),native:ctx(get(`native-${a.id}-${f}`)),ground:new ImageData(W,H)});
const sprite=document.createElement('canvas');sprite.width=64;sprite.height=80;const spriteContext=ctx(sprite),spriteData=new ImageData(64,80);
const worker=new Worker(new URL('./preview-worker.ts',import.meta.url),{type:'module'});
let active:StudyAction|undefined,clockTime=0,clockStart=0,clockSpeed=1,timer:ReturnType<typeof setTimeout>|undefined,nextId=0,inFlight:{id:number;action:StudyAction;version:number}|undefined,failed=false;
const pending=new Set<StudyAction>(STUDY_ACTIONS.map(a=>a.id));
function current(c:Card):number{return active===c.action?Math.min(c.duration,clockTime+(performance.now()-clockStart)/1000*clockSpeed):c.time;}
function update(c:Card):void{c.play.textContent=active===c.action?'暂停':'播放一次';c.play.setAttribute('aria-pressed',String(active===c.action));c.range.value=String(c.time);c.readout.textContent=`${c.time.toFixed(2)} / ${c.duration.toFixed(2)} s`;}
function pause():void{if(!active)return;const c=cards.get(active)!;c.time=current(c);active=undefined;c.version++;pending.add(c.action);update(c);}
function changed(c:Card):void{c.version++;pending.add(c.action);update(c);schedule();}
function schedule():void{if(failed||document.hidden||timer||inFlight||(!active&&!pending.size))return;timer=setTimeout(request,active?50:0);}
function request():void{
 timer=undefined;if(document.hidden||inFlight||failed)return;
 if(active){const c=cards.get(active)!;c.time=current(c);pending.add(active);if(c.time>=c.duration){active=undefined;update(c);}}
 const action=pending.values().next().value as StudyAction|undefined;if(!action)return;pending.delete(action);
 const c=cards.get(action)!,r:PreviewRequest={id:++nextId,version:c.version,action,time:c.time,amount:c.amount,mode:mode.value as RenderMode,lighting:lighting.value as StudyLighting};
 inFlight={id:r.id,action,version:c.version};worker.postMessage(r);
}
function ground(image:PreviewImage,m:PreviewSuccess,data:ImageData):void{
 const{right,up,scale}=m.projection,det=right[0]*up[1]-right[1]*up[0];
 const base=m.lighting==='haven'?[52,57,51]:image.family==='gel-flow'?[26,38,38]:[34,36,38];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const sx=(x-64)/scale,sy=(72-y)/scale,wx=(sx*up[1]-right[1]*sy)/det+image.root[0],wz=(right[0]*sy-sx*up[0])/det+image.root[2];
  const mark=Math.abs(wx/.65-Math.round(wx/.65))<.06&&Math.abs(wz/.65-Math.round(wz/.65))<.15?4:0;
  const i=(y*W+x)*4;for(let k=0;k<3;k++)data.data[i+k]=base[k]!+(y<32?-7:mark);data.data[i+3]=255;
 }
 for(const p of image.contacts)for(let dy=-2;dy<=2;dy++)for(let dx=-5;dx<=5;dx++){
  const x=Math.round(p.x)+dx,y=Math.round(p.y)+dy;if(x<0||x>=W||y<0||y>=H||dx*dx/25+dy*dy/4>1)continue;
  for(let k=0;k<3;k++){const i=(y*W+x)*4+k;data.data[i]=data.data[i]!*(p.stance?.82:.96);}
 }
}
function present(m:PreviewSuccess):void{
 for(const image of m.images){const key=`${m.action}-${image.family}`,s=surfaces.get(key)!;ground(image,m,s.ground);s.stage.putImageData(s.ground,0,0);spriteData.data.set(image.rgba);spriteContext.putImageData(spriteData,0,0);s.stage.drawImage(sprite,32,6);s.native.drawImage(s.stage.canvas,0,0);get(`level-${key}`).textContent=`${Math.round(m.amount*100)}%`;get(`metrics-${key}`).textContent=`${image.computeMs.toFixed(1)} ms · 撬棍 ${image.toolCoverage} px`;}
 const c=cards.get(m.action)!;c.time=m.time;update(c);status.textContent=`${m.label} · ${Math.round(m.amount*100)}% · 双模型计算 ${m.computeMs.toFixed(1)} ms · ${active?'手动播放中':'静止检查'}`;
}
function fail(message:string):void{failed=true;pause();if(timer)clearTimeout(timer);worker.terminate();error.hidden=false;error.textContent=message;}
worker.addEventListener('error',e=>fail(e.message));
worker.addEventListener('message',(e:MessageEvent<PreviewResponse>)=>{
 const m=e.data;if(m.id!==inFlight?.id)return;const action=inFlight.action;inFlight=undefined;
 if(m.type==='error'){fail(m.message);return;}if(m.version===cards.get(action)!.version&&!document.hidden)present(m);else pending.add(action);schedule();
});
for(const c of cards.values()){
 c.play.addEventListener('click',()=>{if(active===c.action){pause();schedule();return;}pause();if(c.time>=c.duration)c.time=0;active=c.action;clockTime=c.time;clockStart=performance.now();clockSpeed=Number(c.speed.value);changed(c);});
 get(`reset-${c.action}`).addEventListener('click',()=>{if(active===c.action)pause();c.time=0;changed(c);});
 c.range.addEventListener('input',()=>{const selectedTime=Number(c.range.value);if(active===c.action)pause();c.time=selectedTime;changed(c);});
 c.select.addEventListener('change',()=>{if(active===c.action)pause();c.amount=Number(c.select.value)/100;changed(c);});
 c.speed.addEventListener('change',()=>{if(active===c.action)pause();changed(c);});
}
for(const select of [mode,lighting])select.addEventListener('change',()=>{pause();for(const c of cards.values())changed(c);});
scale.addEventListener('change',()=>document.documentElement.style.setProperty('--zoom',scale.value));
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();if(timer)clearTimeout(timer);timer=undefined;}else schedule();});
window.addEventListener('pagehide',()=>{if(timer)clearTimeout(timer);worker.terminate();});
schedule();
