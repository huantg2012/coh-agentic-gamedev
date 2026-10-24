import {Model,add,mul,cross,unit,type V3,type Triangle} from '../../../docs/art/demos/purification-last-light/model.ts';
import type {JointFrame,JointSurface} from './protocol.ts';

/** Solid hook, shaft and wrapped grip; no independently sliding screen sprite. */
const reference=new Model();reference.object=82;
reference.beam([0,0,-.15],[0,0,.60],.070,.065,'steel');
reference.beam([0,0,.60],[-.04,.025,.69],.075,.065,'steel');
reference.beam([-.04,.025,.69],[-.15,.035,.72],.085,.055,'steel');
reference.beam([0,0,-.085],[0,0,.075],.090,.080,'cloth',.65);
reference.beam([-.15,.035,.72],[-.19,.035,.70],.075,.028,'steel');
const tip:V3=[-.19,.035,.70];
export function buildReviewWeapon(frame:JointFrame):JointFrame{
 const result=new Model(),rest:Triangle[]=[],surfaces:JointSurface[]=[];
 frame.model.triangles.forEach((t,i)=>{if(frame.surfaces[i]!.kind==='tool')return;result.triangles.push(t);rest.push(frame.restTriangles[i]!);surfaces.push(frame.surfaces[i]!);});
 const direction=unit([frame.anchors.toolTip[0]-frame.anchors.grip[0],frame.anchors.toolTip[1]-frame.anchors.grip[1],frame.anchors.toolTip[2]-frame.anchors.grip[2]]);
 const right=unit(cross([0,1,0],direction)),up=unit(cross(direction,right));
 const point=(p:V3):V3=>add(frame.anchors.grip,add(mul(right,p[0]),add(mul(up,p[1]),mul(direction,p[2]))));
 for(const t of reference.triangles){result.object=82;result.triangle(point(t.a),point(t.b),point(t.c),t.material,t.tint);rest.push(t);surfaces.push({kind:'tool',part:'crowbar',material:t.material,tint:t.tint});}
 return {...frame,model:result,restTriangles:rest,surfaces,anchors:{...frame.anchors,toolTip:point(tip)}};
}
