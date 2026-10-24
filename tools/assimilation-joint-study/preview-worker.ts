import {buildReviewFrame} from './stages.ts';
import {sampleAction,type StudyAction} from './timeline.ts';
import {renderJointFrame,STUDY_CAMERA,type RenderMode,type StudyLighting} from './render.ts';
import {lastLightBasis,projectLastLight} from '../../src/art/last-light-spatial.ts';
import type {JointFrame,StudyFamily,StudyPose} from './protocol.ts';
export interface PreviewRequest {id:number;version:number;action:StudyAction;time:number;amount:number;mode:RenderMode;lighting:StudyLighting;}
export interface PreviewImage {family:StudyFamily;rgba:Uint8ClampedArray;width:number;height:number;root:JointFrame['root'];contacts:{x:number;y:number;stance:boolean}[];coverage:number;toolCoverage:number;computeMs:number;}
export interface PreviewSuccess {type:'frame';id:number;version:number;action:StudyAction;time:number;amount:number;lighting:StudyLighting;pose:StudyPose;label:string;phase:string;computeMs:number;projection:{scale:number;right:readonly[number,number];up:readonly[number,number]};images:PreviewImage[];}
export type PreviewResponse=PreviewSuccess|{type:'error';id:number;version:number;message:string};
const basis=lastLightBasis(STUDY_CAMERA);
const scope=self as unknown as {onmessage:((event:MessageEvent<PreviewRequest>)=>void)|null;postMessage:(message:PreviewResponse,transfer?:Transferable[])=>void;};
scope.onmessage=({data:r})=>{try{
 const start=performance.now(),sampled=sampleAction(r.action,r.time,r.amount),images:PreviewImage[]=[];
 for(const family of ['gel-flow','folded-slab'] as const){
  const began=performance.now(),frame=buildReviewFrame(family,sampled.pose),render=renderJointFrame(frame,family,r.mode,r.lighting);
  images.push({family,rgba:render.rgba,width:render.width,height:render.height,root:frame.root,coverage:render.coverage,toolCoverage:render.toolCoverage,computeMs:performance.now()-began,contacts:frame.contacts.map(c=>{const p=projectLastLight([c.point[0],0,c.point[2]],STUDY_CAMERA,basis);return{x:p[0]+32,y:p[1]+6,stance:c.stance};})});
 }
 scope.postMessage({type:'frame',id:r.id,version:r.version,action:r.action,time:r.time,amount:r.amount,lighting:r.lighting,...sampled,computeMs:performance.now()-start,projection:{scale:STUDY_CAMERA.scale,right:[basis.right[0],basis.right[2]],up:[basis.up[0],basis.up[2]]},images},images.map(i=>i.rgba.buffer as ArrayBuffer));
 }catch(error){scope.postMessage({type:'error',id:r.id,version:r.version,message:String(error)});}};
