// Wrist elevations follow the pattern cutter's forearm coordinates. Relief
// is measured in millimetres from the actual quilt, wrap or oilskin surface.
import { Vector3 } from 'three';
import { Sculpt, pi, tau, cos, sin, sides, vec } from '../sculpt.mjs';
import { smooth, mm } from '../arsenal/craft.mjs';
import { rib, pit } from './fold.mjs';
import { fold, opal, vent } from './inlay.mjs';
import { bore } from './bore.mjs';

function cuff(o,type,s){
  const band=type==='band',sleeve=type==='sleeve',dial=type==='dial',spool=type==='spool';
  const h=dial?101:band?144:sleeve?245:spool?216:224;
  const turn=dial?.754:spool?.523:.268;
  const f=(a,t,e=0)=>{
    const theta=a+turn,y=(dial?-53:-66)+t*h;
    const crease=band?4*sin(21*t+4*a):sleeve?
      12*sin(6*a+3*cos(t*4))*(.4+.55*sin(t*pi))+3.8*cos(19*a+3*t):0;
    const wave=sleeve?9*sin(21*t+3*sin(theta))*sin(t*pi):sin(a*7+t);
    const quilt=type==='leather'?3.6*Math.abs(sin(a*6+t*9)*sin(a*6-t*9)):0;
    const r=75+34*smooth(-26,156,y)+crease+wave+quilt+e+(sleeve?19*sin(t*pi):0);
    return mm([r*sin(theta),y+3.5*sin(a*2+t),r*cos(theta)-12*t]);
  };
  const outward=a=>[sin(a+turn),0,cos(a+turn)];
  const curl=(p,w,roll=0,opt={})=>rib(o,p.map(q=>f(...q)),w.map(q=>q*.001),{
    up:(_,v)=>[v.x,0,v.z+.012*(v.y+.066)/(.001*h)],roll,...opt,
  });
  const chip=(p,w)=>opal(o,p.map(q=>f(...q)),w,outward(p[1][0]));
  const stud=(a,t,e,r,ratio=.84)=>pit(o,f(a,t,e),outward(a),r*.001,ratio);
  const fitted=o.parts.filter(part=>part.joint===o.joint);
  const panels=fitted.filter(({g,m})=>[74,48,66,43].includes(g.userData.tailored?.u)
    ||g.type==='TubeGeometry'&&([66,42].includes(g.parameters.tubularSegments)
      ||m==='glaze'&&g.parameters.tubularSegments===70));
  // Redirect short quilt stitches to the rim of a cut before the punch.
  // This keeps the thread out of the finished apertures on both arms.
  const stitches=fitted.filter(({g})=>g.type==='TubeGeometry'&&g.parameters.tubularSegments===1);
  const eye=(a,t,w,b,tilt,e,thick,n=16)=>{
    const start=f(a,t,e),r=1000*Math.hypot(start[0],start[2]+.012*t);
    const matrix=o.matrix,inv=matrix.clone().invert(),c=cos(tilt),q=sin(tilt);
    const at=(x,y)=>vec(f(a+x/r,t+y/h,e)).applyMatrix4(matrix);
    for(const {g} of stitches){
      if(!g.boundingBox)g.computeBoundingBox();
      const center=g.boundingBox.getCenter(new Vector3());
      const p=center.clone().applyMatrix4(inv);
      const x=(Math.atan2(p.x,p.z+.012*t)-turn-a)*r,y=1000*(p.y-start[1]);
      const u=(x*c+y*q)/w,v=(y*c-x*q)/b;
      const d=Math.hypot(u,v);
      if(d>1.13||d<1e-8)continue;
      const dst=at(1.12*x/d,1.12*y/d).sub(center);
      g.translate(...dst.toArray());
    }
    // The mirrored arm needs a right-handed cutting frame as well.
    vent(o,panels,(x,y)=>at(s*x,y).toArray(),w,b,s*tilt,thick,n);
  };
  return {f,curl,chip,stud,eye,turn,panels};
}

function leather(o,d,{curl,chip,eye,stud}){
  // The first blister occupies one of the stamped suckers. The hooked tip
  // unrolls from the other end of the same S-shaped embossing.
  if(d<4){
    curl([[-.855,.105,16],[-.8,.128,24],[-.749,.151,27],[-.673,.166,18],[-.647,.179,9]],
      [.5,5,8,5,.5],1.29);
    stud(-.757,.146,27,7,.96);
    chip([[-.814,.118,23],[-.782,.141,31],[-.736,.156,32],[-.703,.17,18]],[.4,4.6,4,.3]);
  }
  if(d===1)return;
  if(d===2){
    curl([[-.098,.633,11],[-.116,.706,24],[-.204,.784,33],[-.372,.836,34],[-.564,.832,28],[-.662,.764,22],[-.614,.714,14],[-.534,.727,9]],
      [1,8,12,14,13,9,6,1],1.42,{steps:28});
    curl([[-.11,.691,12],[-.229,.756,23],[-.413,.794,32],[-.54,.779,30],[-.608,.737,19],[-.574,.716,9]],
      [1,7,9,7,5,.5],-1.06);
    return;
  }
  eye(-.053,.474,19,24,-.4,-1,8);
  const high=d===4;
  curl([[-.86,.268,16],[-.813,.36,28],[-.586,.439,41],[-.321,.542,46],[-.148,.679,44],[-.201,.799,49],[-.414,.867,46],[-.674,.846,39],[-.765,.747,29],[-.687,.684,21],[-.55,.717,14],[-.571,.758,10]],
    [1,10,14,16,19,18,17,14,12,9,6,1],-1.54,{steps:47});
  curl([[-.75,.309,13],[-.529,.424,27],[-.297,.513,37],[-.048,.638,46],[.036,.73,40],[-.024,.835,31],[-.212,.899,25],[-.424,.924,2]],
    [1,6,10,14,13,12,9,1],1.44);
  curl([[-.668,.202,21],[-.51,.279,35],[-.155,.307,44],[.172,.369,44],[.248,.484,51],[.145,.596,52],[.02,.687,36],[-.103,.711,21]],
    [1,9,13,15,13,10,8,1],.74);
  curl([[-.17,.663,23],[-.319,.729,39],[-.517,.788,41],[-.635,.748,31],[-.559,.698,18]],
    [1,8,12,8,1],1.52);
  for(const [a,t,e,r] of [[-.775,.379,33,5.9],[-.65,.418,40,5.1],[-.511,.464,45,4.5],[-.362,.521,48,3.9]])stud(a,t,e,r);
  if(!high)return;
  eye(-.491,.624,17,18,.33,-2,9);
  eye(-.328,.172,15,16,.25,-1,8);
  curl([[-.931,.074,4],[-1.066,.193,13],[-1.05,.315,34],[-.93,.431,47],[-.737,.48,53],[-.476,.537,55],[-.305,.634,48],[-.349,.749,33],[-.567,.758,25]],
    [1,11,15,18,16,14,12,8,1],1.71,{steps:35});
  curl([[-.61,.073,8],[-.79,.156,35],[-.807,.251,52],[-.675,.326,49],[-.446,.334,47],[-.223,.297,50],[.028,.207,41],[.061,.106,23],[-.128,.068,2]],
    [1,13,17,19,16,17,13,11,1],-1.91,{steps:34});
  curl([[-.523,.046,6],[-.252,.085,28],[-.137,.151,41],[-.26,.245,48],[-.518,.293,48],[-.764,.361,36],[-.878,.423,28]],
    [1,12,14,16,18,12,1],1.63);
  curl([[.124,.067,0],[.32,.203,22],[.395,.36,37],[.405,.48,48],[.278,.644,39],[.256,.759,18],[.134,.869,2]],
    [1,10,16,15,17,13,1],-1.47);
  for(const [a,t,e,r] of [[-.755,.197,47,5.2],[-.796,.25,56,5.6],[-.728,.303,55,5.3]])stud(a,t,e,r);
}

function bracer(o,d,{f,curl,chip,eye,stud}){
  // Turn the bell of the lowest lame inwards. The leather bearer behind
  // each square buckle extends far enough to catch its off-centre rivet.
  o.patch(43,4,(u,v)=>{
    const a=(u-.5)*3.35;
    return f(a,.0798*Math.abs(sin(a))+.016*v,(18+2.3*cos(10*a))*(1-v));
  },0x443930,'metal',true);
  for(const t of [.311,.766]){
    const a=.467*tau;
    o.scope(f(a,t,4),[0,a+.268,.05],1,()=>{
      o.box(mm([-26,0,-6]),mm([34,24,11]),0x64371f,'hide',.003);
    });
  }
  if(d===1){
    curl([[.005,.343,18],[.134,.361,21],[.26,.381,24],[.388,.398,19],[.451,.406,13]],
      [1,6,8,6,1],1.27);
    stud(.207,.378,24,6);
    chip([[.081,.354,21],[.201,.372,27],[.283,.389,27],[.39,.403,18]],[.5,4.5,4,.5]);
    return;
  }
  if(d===2){
    curl([[-.057,.337,16],[.097,.35,23],[.329,.387,32],[.637,.433,34],[.911,.465,28],[1.185,.459,17],[1.313,.434,11]],
      [1,7,12,13,11,7,1],1.37);
    curl([[.073,.331,17],[.242,.36,29],[.505,.398,34],[.743,.424,31],[.917,.435,17]],
      [1,5,7,5,1],-1.16,{fine:true});
    return;
  }
  const severe=d===4;
  // The split follows the tips of the sliding lames. Punch five-sided
  // openings into the steel, with the lower corner under the raised beak.
  eye(.585,.336,22,23,.27,5,17,5);
  for(const s of sides){
    const run=(p,w,r)=>curl(p.map(([a,t,e])=>[a*s,t,e]),w,r*s);
    run([[0,.293,46],[.102,.352,53],[.317,.428,51],[.612,.488,42],[.954,.529,32],[1.215,.553,24],[1.52,.574,15]],
      [2,13,17,17,14,9,2],1.14);
    run([[.003,.31,45],[.148,.372,39],[.469,.422,34],[.842,.46,26],[1.215,.488,17],[1.433,.487,12]],
      [1,6,9,10,7,1],-1.33);
    if(s<0&&!severe)continue;
    if(!severe)run([[.062,.328,41],[.268,.276,48],[.539,.212,47],[.784,.181,39],[1.086,.207,26],[1.274,.221,14]],
      [1,10,13,16,11,1],.69);
    run([[.804,.489,27],[.941,.433,41],[1.062,.319,45],[1.109,.235,33],[1.193,.158,13]],
      [1,11,17,11,1],-.78);
  }
  curl([[0,.275,37],[.002,.325,53],[.007,.406,46],[0,.495,30],[0,.539,20]],
    [1,11,15,10,1],-.64);
  if(!severe)return;
  eye(-.574,.334,22,22,-.31,5,17,5);
  for(const s of sides){
    const run=(p,w,r)=>curl(p.map(([a,t,e])=>[a*s,t,e]),w,r*s);
    run([[.005,.089,32],[.115,.149,53],[.338,.202,51],[.628,.229,44],[.899,.282,39],[1.042,.368,37],[1.199,.502,18]],
      [1,13,19,16,14,10,1],-.67);
    run([[.05,.056,15],[.199,.101,32],[.49,.132,38],[.762,.149,36],[1.025,.21,27],[1.209,.288,15]],
      [1,8,11,12,9,1],.9);
  }
  curl([[0,.027,18],[-.018,.099,31],[-.074,.15,43],[-.09,.231,51],[.025,.307,48],[.047,.349,32]],
    [1,7,12,15,13,1],-1.26);
}

function band(o,d,{f,curl,chip,eye,stud,panels}){
  // Turn the cut edges of the two cream wraps and the indigo ones below
  // them back into the weave. Their corner folds follow the original bias.
  for(let j=0;j<4;j++)for(const edge of sides){
    o.patch(58,3,(u,v)=>{
      const a=(u-.5)*tau;
      const t=.225+.18*j+edge*(.104-v*.024)+(j%2?-.167:.186)*sin(a);
      return f(a,t,(3.7+j*4)*(1-v));
    },j%3?0x1f2630:0xaa8558,'linen',edge<0,true);
    panels.push(o.parts.at(-1));
  }
  // Draw the slack rear part of the cord tight against the navy wrap.
  // Keep the crossing at the toggle fixed so both free ends stay knotted.
  const inverse=o.matrix.clone().invert();
  const point=new Vector3();
  for(const {g,joint} of o.parts){
    if(joint!==o.joint||g.parameters?.tubularSegments!==220)continue;
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(inverse);
      const a=Math.atan2(point.x,point.z+.008);
      const dr=.009*smooth(.12,.71,Math.abs(a-1.079));
      point.x-=dr*sin(a);
      point.z-=dr*cos(a);
      p.setXYZ(i,...point.applyMatrix4(o.matrix).toArray());
    }
    g.computeVertexNormals();
  }
  if(d===1){
    curl([[.383,.746,16],[.477,.731,22],[.589,.71,26],[.691,.694,27],[.76,.69,21]],
      [1,6,8,5,.5],1.14);
    stud(.599,.714,27,6);
    chip([[.437,.74,18],[.514,.723,26],[.617,.703,31],[.716,.688,25]],[.5,4,5,.5]);
    return;
  }
  if(d===2){
    curl([[.816,.668,24],[.654,.694,34],[.38,.752,39],[.112,.796,36],[-.204,.827,32],[-.54,.87,21],[-.691,.873,14]],
      [1,7,12,13,10,6,1],1.63);
    curl([[.771,.701,23],[.536,.763,32],[.252,.813,39],[.047,.842,33],[-.172,.867,23]],
      [1,6,8,5,1],-1.47,{fine:true});
    return;
  }
  eye(.285,.845,24,14,-.12,4,16);
  curl([[.824,.672,22],[.702,.799,37],[.506,.948,46],[.222,1.033,43],[-.079,1.011,36],[-.358,.891,29],[-.621,.83,15]],
    [1,10,14,16,15,12,2],-1.49);
  curl([[.807,.684,23],[.603,.678,38],[.396,.689,42],[.066,.732,44],[-.308,.805,39],[-.58,.886,29],[-.85,.913,17]],
    [1,8,12,13,11,8,1],1.72);
  curl([[.733,.694,25],[.92,.769,33],[1.21,.835,33],[1.586,.884,26],[1.966,.884,16]],
    [1,8,10,8,1],1.28);
  if(d===3)return;
  eye(-.213,.201,26,15,.29,3,13);
  eye(1.303,.427,18,16,-.43,4,16);
  eye(1.157,.851,18,12,.22,3,16);
  // The two overpasses alternate depth. The embroidered wave remains on
  // the navy strip between them and the red toggle hangs in the clearance.
  curl([[-1.664,.683,14],[-1.408,.736,25],[-.892,.878,41],[-.605,.98,44],[-.224,.947,51],[.07,.85,54],[.321,.758,51],[.621,.717,42],[.813,.681,25]],
    [1,12,15,16,14,17,15,11,1],1.68);
  curl([[.587,.716,28],[.776,.812,39],[.992,.923,48],[1.352,.983,39],[1.618,.887,38],[1.947,.789,32],[2.451,.75,22],[2.902,.76,4]],
    [1,11,14,18,15,13,10,1],-1.67);
  curl([[-1.598,.267,7],[-1.227,.316,28],[-.823,.352,36],[-.49,.318,44],[-.118,.258,48],[.236,.186,43],[.537,.108,37],[.726,.063,22],[.873,.12,9]],
    [1,9,12,11,12,14,13,7,1],1.52);
  curl([[-1.509,.095,8],[-1.065,.138,27],[-.786,.172,41],[-.46,.223,44],[-.028,.284,36],[.281,.36,34],[.519,.484,37],[.717,.643,24]],
    [1,10,13,12,13,14,10,2],-1.63);
  curl([[-1.004,.278,14],[-.784,.158,32],[-.46,.074,37],[-.164,.049,39],[.142,.108,47],[.452,.262,44],[.617,.4,32],[.766,.592,23]],
    [1,11,16,15,13,18,12,1],1.35);
  curl([[.835,.674,23],[1.089,.571,37],[1.376,.601,39],[1.745,.592,36],[1.909,.491,32],[2.31,.377,22],[2.796,.31,9]],
    [1,11,16,14,12,9,2],-1.24);
  curl([[.941,.601,14],[.968,.43,34],[1.235,.274,37],[1.609,.2,33],[2.082,.236,27],[2.561,.31,14]],
    [1,10,17,15,12,1],1.65);
}

function sleeve(o,d,{f,curl,chip,eye,stud}){
  // On the upper drawcord, the two ends clear the cloud badge. The seal
  // at the wrist has three compression rings. Start on the highest one.
  for(const s of sides){
    const cord=[[.636,.896,8],[.681+s*.062,.87,16],[.729+s*.084,.824,18],[.747+s*.105,.753+s*.031,18]].map(q=>f(...q));
    o.line(cord,.0034,0x9a602a,'linen',11,6);
    o.oval(cord.at(-1),[.006,.008,.006],0xae7135,'linen',[0,0,.3*s],8);
  }
  o.shellMaterial='glaze';
  if(d===1){
    curl([[-.234,.219,1],[-.119,.223,7],[.005,.222,12],[.117,.218,7],[.226,.213,1]],
      [.5,6,9,6,.5],.91);
    stud(-.019,.218,11,6.4,.94);
    chip([[-.17,.22,6],[-.083,.217,14],[.042,.216,15],[.165,.217,5]],[1,5,6,.5]);
    return;
  }
  if(d===2){
    curl([[-.169,.213,2],[.022,.232,11],[.253,.276,22],[.522,.317,28],[.821,.34,21],[1.109,.318,18],[1.354,.292,1]],
      [1,7,12,15,12,8,1],1.43);
    curl([[.053,.22,3],[.289,.253,16],[.595,.286,24],[.924,.285,16],[1.145,.272,3]],[1,6,7,6,1],-1.37);
    return;
  }
  eye(.665,.322,25,15,.31,-7,16);
  curl([[-.433,.249,0],[-.13,.237,14],[.158,.292,32],[.488,.393,44],[.804,.444,41],[1.095,.415,32],[1.376,.381,27],[1.696,.372,2]],
    [1,8,14,20,19,13,10,1],1.56);
  curl([[-.232,.222,2],[.067,.219,18],[.302,.231,27],[.536,.221,33],[.84,.242,39],[1.06,.317,35],[1.228,.38,25],[1.406,.384,2]],
    [1,8,11,12,13,17,12,2],-1.53);
  curl([[-.118,.295,0],[.123,.355,16],[.462,.441,29],[.732,.492,23],[.997,.467,15],[1.203,.46,0]],
    [1,7,13,16,11,1],-1.16);
  if(d===3)return;
  eye(-.131,.391,27,19,.52,-9,16);
  eye(-.773,.296,18,14,.31,-6,17);
  eye(1.554,.256,21,12,.49,-8,17);
  curl([[-1.599,.253,2],[-1.195,.263,21],[-.817,.37,41],[-.523,.391,54],[-.216,.473,51],[.078,.5,39],[.366,.476,34],[.697,.418,37],[1.038,.367,32]],
    [1,11,16,20,19,15,15,11,1],-1.47);
  curl([[-1.268,.225,1],[-.972,.195,16],[-.659,.197,27],[-.321,.247,44],[-.065,.293,54],[.107,.397,48],[.269,.486,32],[.433,.51,12]],
    [1,11,13,17,18,15,10,1],1.74);
  curl([[-.789,.158,1],[-.534,.165,18],[-.198,.182,29],[.113,.244,41],[.425,.246,48],[.77,.188,41],[1.102,.159,23],[1.431,.17,1]],
    [2,10,16,21,16,13,9,2],-1.54);
  curl([[.073,.129,1],[.386,.165,15],[.621,.183,24],[.988,.237,42],[1.338,.364,43],[1.695,.402,47],[2.074,.356,27],[2.536,.274,1]],
    [1,9,16,21,17,14,11,1],1.24);
  curl([[1.221,.176,4],[1.637,.16,23],[1.863,.197,34],[2.074,.297,33],[2.46,.346,26],[2.813,.413,1]],
    [1,9,17,16,13,1],-1.53);
  curl([[-2.876,.34,1],[-2.268,.277,23],[-1.821,.205,34],[-1.389,.25,41],[-1.109,.39,43],[-.812,.467,29],[-.426,.476,33],[-.237,.471,21]],
    [1,11,15,17,22,17,11,1],1.72);
}

function elbow(o,d,side){
  // Use the dome's own 53:47 forearm/upper-arm binding. The flexing
  // leather, the two fans, the stud circle and the rear notch stay intact.
  const dish=o.parts.find(({g,joint})=>g.type==='SphereGeometry'&&g.parameters.widthSegments===36
    &&joint['forearm.'+side]>.5);
  for(const upper of [0,1]){
    const bind={['forearm.'+side]:1-upper,['upper_arm.'+side]:upper};
    o.scope([0,0,0],[0,0,0],1,()=>{
      const section=[[113,0],[108,1],[108,28],[113,29]];
      o.patch(28,3,(u,v,i,j)=>{
        const [r,y]=section[j],a=pi*(.325+u*1.35);
        return mm([r*cos(a),113+150*upper+y,r*sin(a)-13]);
      },0x583221,'hide');
    },bind);
  }
  o.scope([.1,.2,-.022],[0,1.43,.08],1,()=>{
    const axis=[0,0,1];
    if(d===1){
      fold(o,[[6,3,62],[12,6,65],[19,9,68],[27,12,63],[33,15,55]],[.2,6,10,7,.4],1.36);
      pit(o,mm([18,9,68]),axis,.0084,.91);
      opal(o,[[8,3,64],[14,7,71],[22,10,71],[27,12,60]].map(mm),[.4,5.7,5.1,.4],axis);
      return;
    }
    const vane=(a,lift,spread,phase=0)=>{
      const path=[];
      for(const t of [0,.118,.274,.461,.632,.798,.94,1]){
        const b=a+.887*t+.114*sin(t*pi)+phase*sin(2*t*pi);
        const r=7+74*sin(1.487*t);
        path.push([r*sin(b),r*cos(b),62.5*cos(1.381*t)+lift*sin(pi*t)]);
      }
      fold(o,path,[1.6,.43,.72,.91,1,.92,.52,.21].map((q,i)=>i?q*spread:q),
        -1.34,{steps:31,up:(_,p)=>[p.x,p.y,p.z*1.65]});
    };
    if(d===2){
      vane(1.428,18,14,.09);
      fold(o,[[11,1,61],[24,-4,68],[39,-16,67],[49,-34,55],[51,-51,31],[43,-63,13]],
        [1,4,7,6,4,1],1.42,{fine:true});
      return;
    }
    // Pierce the actual convex bronze dome along its spiral grooves,
    // preserving the local curvature on both walls of each socket.
    const inverse=o.matrix.clone().invert();
    const cast=new Sculpt(o.id);
    cast.shellMaterial=o.shellMaterial;
    const metal=o.parts.filter(p=>p===dish||p.joint===dish.joint&&p.g.type==='TubeGeometry'&&p.g.parameters.tubularSegments===19);
    cast.parts=metal.map(p=>({g:p.g.clone().applyMatrix4(inverse)}));
    const depth=(x,y)=>.063*Math.sqrt(Math.max(.001,1-(x*x+y*y)/(.081*.081)));
    for(const [a,r,w,h] of d===3?[[2.085,46,23,13]]:[
      [.776,48,21,12],[2.085,46,23,14],[3.391,49,19,11],[4.641,46,22,14],[5.862,51,18,11],
    ]){
      bore(cast,metal.length,r*.001*sin(a),r*.001*cos(a),w*.001,h*.001,pi*.5-a-.457,depth,16);
    }
    metal.forEach((p,i)=>{p.g=cast.parts[i].g.applyMatrix4(o.matrix);});
    for(const {g,c,m} of cast.parts.slice(metal.length))o.add(g,c,m);
    vane(.942,25,16,.052);
    vane(2.162,21,14,-.128);
    fold(o,[[14,6,61],[29,11,72],[53,10,72],[72,-3,53],[78,-21,28],[76,-26,14]],
      [1,6,9,8,5,1],1.34);
    if(d===3)return;
    vane(-.335,27,18,-.12);
    vane(3.39,24,18,.14);
    vane(4.674,28,17,-.062);
    // Recurve only at alternating tips so the cheeks keep unequal throats.
    fold(o,[[-5,9,62],[-12,29,78],[-5,55,77],[19,74,52],[41,72,36],[47,63,14]],
      [1,7,11,13,7,1],1.6,{up:[0,.47,1]});
    fold(o,[[-9,-12,62],[-34,-31,74],[-58,-32,68],[-78,-17,51],[-84,5,31],[-77,17,14]],
      [1,8,14,13,9,2],-1.43,{up:[-.71,0,1]});
    fold(o,[[15,-9,61],[29,-31,71],[31,-55,68],[12,-75,48],[-12,-79,29],[-24,-77,14]],
      [1,9,12,12,7,1],1.57,{up:[0,-.69,1]});
  },dish.joint);
}

function spool(o,d,{f,turn,eye}){
  // In wheel space the crank sweeps over the negative-X cheek. All new
  // courses return to the existing guide on the other side of the drum.
  if(d>=3)eye(.445,.455,10,12,-.21,-1,7);
  o.scope(f(0,.59,10),[-.16,turn,0],1,()=>{
    if(d>=3){
      const plate=o.parts.find(({g})=>g.type==='RoundedBoxGeometry');
      vent(o,[plate],(x,y)=>vec(mm([38-x,y-28,0])).applyMatrix4(o.matrix).toArray(),10,14,.21,11,14);
    }
    for(const s of sides){
      o.line([[.014*s,-.049,.001],[.017*s,-.067,-.001],[.012*s,-.079,.009]],
        [.0049,.0037,.0033],0x966836,'metal',9,7);
    }
    if(d===1){
      fold(o,[[10,42,54],[15,40,61],[22,36,63],[27,30,60],[32,21,55]],
        [.5,6,8,6,.5],.96);
      pit(o,mm([20,37,64]),[0,0,1],.0061,.94);
      opal(o,[[12,42,58],[17,39,67],[24,34,67],[31,26,58]].map(mm),[.5,4.6,5,.5],[0,0,1]);
      return;
    }
    if(d===2){
      fold(o,[[29,35,36],[43,23,43],[48,4,48],[41,-16,43],[21,-36,37],[8,-57,25],[1,-76,10]],
        [1,6,11,13,10,7,1],1.61,{up:[.61,0,1]});
      fold(o,[[48,19,10],[56,5,27],[50,-19,32],[23,-45,32],[7,-62,17]],
        [1,6,9,7,1],-.87,{up:[.87,0,1]});
      return;
    }
    fold(o,[[1,-77,9],[11,-54,36],[27,-31,57],[45,-11,73],[52,15,75],[45,42,68],[26,59,56],[2,65,36],[-13,56,10]],
      [1,8,12,13,14,12,10,8,1],-1.69,{steps:34,up:[.34,0,1]});
    fold(o,[[4,-76,9],[19,-65,22],[49,-59,39],[72,-45,54],[82,-21,61],[73,6,64],[49,15,56],[36,17,38]],
      [1,7,11,15,13,12,9,2],1.56,{steps:33,up:[.72,0,1]});
    fold(o,[[54,-49,25],[74,-37,38],[83,-12,29],[71,15,26],[56,40,32],[42,52,18],[30,48,9]],
      [1,6,11,14,12,9,1],-1.62,{up:[.85,0,1]});
    fold(o,[[19,-45,43],[35,-33,56],[56,-13,66],[57,8,61],[43,17,51]],
      [1,5,9,6,1],1.09,{fine:true});
    if(d===3)return;
    // The lower return passes under the axle and around the guide without
    // encroaching on its hanging hook or the sweep of the wooden handle.
    fold(o,[[2,-80,10],[-19,-79,26],[-36,-65,47],[-36,-45,65],[-14,-36,74],[8,-42,76],[19,-62,53],[44,-65,41],[69,-44,39]],
      [1,8,12,11,12,15,14,10,1],-1.34,{steps:33});
    fold(o,[[-44,-49,9],[-51,-41,32],[-43,-34,54],[-24,-36,66],[-7,-38,69],[12,-47,54],[19,-61,28]],
      [2,7,11,9,7,6,1],1.61);
    fold(o,[[19,-69,21],[43,-66,34],[66,-55,46],[79,-28,58],[74,0,44],[56,21,21],[44,33,10]],
      [1,9,14,13,12,7,1],1.77,{up:[.86,0,1]});
    fold(o,[[-46,26,21],[-47,43,48],[-30,57,69],[-4,65,78],[17,65,76],[42,50,72],[60,28,65],[68,6,53],[66,-11,29]],
      [1,9,11,13,15,14,10,9,1],1.67,{steps:37,up:[0,.41,1]});
    fold(o,[[-28,55,13],[-16,70,34],[14,79,40],[39,77,41],[59,57,35],[67,29,34],[58,2,29]],
      [1,8,13,14,12,8,1],-1.38,{up:[0,.72,1]});
    fold(o,[[40,56,27],[52,62,47],[69,46,58],[80,19,54],[74,0,46],[59,-16,29],[43,-25,10]],
      [1,6,12,12,9,6,1],1.55,{up:[.96,0,1]});
  });
}

function dial(o,d,{f,turn,eye}){
  // Open the leather under the lugs only. The glass, minute marks, subdial
  // and both the fluted crown and its finger clearance remain untouched.
  const back=o.parts.find(({g})=>g.type==='CylinderGeometry'&&g.parameters.radialSegments===52).g;
  const p=back.attributes.position,inv=o.matrix.clone().invert(),q=new Vector3();
  for(let i=0;i<p.count;i++){
    q.fromBufferAttribute(p,i).applyMatrix4(inv);
    const t=(q.y+.053)/.101,r=.072+.034*smooth(-.026,.156,q.y);
    const v=Math.hypot(q.x,q.z+.012*t);
    if(v>=r)continue;
    q.x*=r/v;q.z=(q.z+.012*t)*r/v-.012*t;
    p.setXYZ(i,...q.applyMatrix4(o.matrix).toArray());
  }
  back.computeVertexNormals();
  if(d>=3)eye(.722,.769,10,9,-.36,-2,7);
  if(d===4)eye(.685,.194,10,9,.31,-2,7);
  o.scope(f(0,.497,6),[-.152,turn,0],1,()=>{
    // Rolled leather cheeks carry the two proud lug rivets into the band.
    for(const s of sides){
      o.patch(12,10,(u,v)=>{
        const r=11+19*u*u;
        const z=1-10*smooth(0,.8,u)-26*smooth(.69,1,u);
        return mm([s*(36+38*u),(16-5*u)*sin(tau*v),z+r*(cos(tau*v)-1)]);
      },0x623623,'hide',s<0);
    }
    if(d===1){
      fold(o,[[43,12,16],[44,18,22],[38,25,25],[31,33,22],[26,37,17]],
        [.5,5,7.5,5,.5],1.26);
      pit(o,mm([39,24,25]),[0,0,1],.006,.88);
      opal(o,[[43,17,21],[40,22,29],[36,27,28],[29,34,19]].map(mm),[.5,4.8,4.6,.5],[0,0,1]);
      return;
    }
    if(d===2){
      fold(o,[[47,6,12],[48,17,23],[42,31,29],[30,41,34],[14,46,29],[-4,46,19],[-11,42,15]],
        [1,6,9,10,8,4,1],1.47);
      fold(o,[[49,12,12],[51,24,21],[43,37,26],[26,46,27],[14,46,19]],[.5,4,6,4,.5],-.84,{fine:true});
      return;
    }
    fold(o,[[47,5,13],[49,16,21],[45,27,35],[33,39,44],[16,49,39],[-2,51,25],[-14,44,15]],
      [1,5,9,10,9,7,1],-1.35);
    fold(o,[[45,7,13],[58,13,22],[69,26,27],[66,42,26],[52,52,31],[35,51,38],[19,46,30],[10,43,18]],
      [1,6,9,10,9,8,6,1],1.51,{steps:30});
    fold(o,[[62,15,-20],[69,25,-5],[70,38,16],[62,45,24],[52,46,19]],
      [1,6,8,6,1],-1.34,{up:[.83,0,1]});
    if(d===3)return;
    fold(o,[[32,42,26],[47,51,32],[63,49,21],[75,37,2],[76,11,-9],[73,-8,-7],[66,-21,7],[53,-22,21],[44,-15,18]],
      [1,6,9,10,11,10,8,6,1],-1.53,{steps:35,up:[.64,0,1]});
    fold(o,[[44,14,15],[57,20,22],[74,16,30],[82,-2,32],[72,-20,34],[53,-28,33],[34,-39,34],[13,-47,29],[-5,-46,17]],
      [1,6,8,9,10,9,9,7,1],1.36,{steps:33});
    fold(o,[[54,-13,19],[66,-24,21],[65,-36,19],[55,-48,15],[39,-51,22],[26,-42,34],[11,-44,25],[-4,-43,18]],
      [1,6,10,9,9,8,4,1],-1.76);
    fold(o,[[63,-8,-28],[68,-24,-13],[65,-40,-3],[52,-48,12],[37,-46,20],[23,-42,15]],
      [2,5,8,8,6,1],1.61,{up:[.86,0,1]});
    fold(o,[[-10,44,17],[5,53,29],[23,58,34],[39,56,38],[56,49,25],[62,35,10]],
      [1,4,7,6,5,1],1.37,{fine:true});
  });
}

export default function sculpt(o,id,d){
  const type=id.slice(6);
  for(const s of type==='dial'?[1]:type==='spool'?[-1]:sides){
    const side=s>0?'L':'R';
    o.scope([.50124*s,1.03595,.00706],[-.08,0,.796*s],[s,1,1],()=>{
      if(type==='elbow')return elbow(o,d,side);
      const make={leather,bracer,band,sleeve,spool,dial}[type];
      make(o,d,cuff(o,type,s));
    },'forearm.'+side);
  }
}
