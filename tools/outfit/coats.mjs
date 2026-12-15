import * as T from 'three';
import { keeperPart, jointOrigin } from './keeper.mjs';
import { arc, buckle, abs, sin, cos, pi, tau, sides, sample, mix, signPow, rand, lerp,
  brass, bright, bronze, iron, black, leather, cocoa, thread, teal, patina, red, ivory, coal, slate } from './sculpt.mjs';

const patterns={
  coat_sail: [0x9e764d,0x735137,0xd9b477,0x7d5332],
  coat_pilot: [0x253f44,0x344e4e,0xcb8c44,0x765032],
  coat_diver: [0x752c23,0x4c2122,0xb5804a,0x763728],
  coat_pearl: [0x1d3945,0x21424d,0xf1d29b,0x368179],
};
const O=[0,0,0];
/** Tailor the lining from the keeper's original oilskin pattern. Leave the hood,
 * gloves, and the trouser and boot surfaces on the original character. */
function lining(o,body) {
  const {POSITION:p,NORMAL:n,JOINTS_0:j,WEIGHTS_0:w,tri}=keeperPart('cloth');
  const vertices=[],norms=[],indices=[],src=new Map(),lookup=[];
  for(let k=0;k<tri.length;k+=3){
    const face=tri.slice(k,k+3);
    if(face.some(i=>p[3*i+1]>1.465 || (p[3*i+1]>1.396 && abs(p[i*3])<.135)))continue;
    for(const i of face){
      if(!src.has(i)){
        const x=p[i*3],y=p[i*3+1],z=p[i*3+2],r=Math.hypot(x,z)||.001;
        const arm=abs(x)>.275 && y>.98;
        const f=arm?.0028:.0039;
        src.set(i,lookup.length);lookup.push(i);
        vertices.push(x+n[i*3]*f+(arm?0:x*.001/r),y+n[i*3+1]*f,z+n[i*3+2]*f+(arm?0:z*.001/r));
        norms.push(...n.slice(i*3,i*3+3));
      }
      indices.push(src.get(i));
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(norms,3));
  g.setIndex(indices);
  o.add(g,(x,y)=>abs(x)>.289 && y>1?0x203141:body,'linen');
  o.parts.at(-1).skin=i=>arc(3,(_,k)=>[j[4*lookup[i]+k],w[4*lookup[i]+k]]);
}
function skirt(o,id,[base,shade,edge]){
  const pearl=id==='coat_pearl',travel=id==='coat_pilot',heavy=id==='coat_diver';
  const yoke=(a,f)=>{
    const t=abs(a),fold=(.011*sin(a*13+f*.96)+.005*cos(a*23-1.6*f))*(1.2-f);
    const drape=pearl?.023*cos(13*t):travel?.049*sin(a*3.3)-.011*sin(13*a):.014*sin(6*a+.32);
    const width=.213+.131*(1-f)**1.3+fold, depth=.165+.072*(1-f)+fold;
    return [width*sin(a),.443+.574*f+(drape+.007*sin(25*a))*(1-f)**3,depth*cos(a)+.023];
  };
  for(const s of sides){
    const cut=(u,v)=>{
      const split=.008+(1-v)**2*(pearl?.44:travel?.38+.164*s:.28),a=s*(split+u*(pi-split-.035));
      const p=yoke(a,v);
      if(u>.9)p[1]+=(u-.9)*.22*(1-v);
      return p;
    };
    o.patch(54,21,cut,base,'linen',s<0);
    o.band(v=>cut(0,v),28,.0054,leather,'hide');
    o.band(v=>cut(.008,v),28,.0027,edge);
    o.band(u=>cut(u,0),67,.0041,edge,'hide');
    if(!pearl)o.seam(u=>cut(u,.02),61,.00185,thread);
    for(const u of [.29,.61,.971]){
      o.band(v=>cut(u,v),23,.0038,shade,'hide');
      o.seam(v=>cut(u+.008,v),23,.0016,edge);
    }
    if(pearl){
      for(let k=0;k<2;k++){
        const ripple=t=>{
          const p=cut(.005+t*.975,.19+.165*cos(t*tau+.53)-k*.048+.1*(1-t)**5);
          return [p[0]*1.018,p[1],p[2]*1.027];
        };
        o.band(ripple,60,k?.0025:.005,k?patina:edge,'glaze');
      }
    }else if(!travel){
      for(let k=0;k<(heavy?5:2);k++){
        const leatherPanel=(u,v)=>{
          const a=k===0?.012:k===1?.42:.43+(k-1)*.14;
          const p=cut(a+.126*u,.014+v*(.18-.043*u));
          return [p[0]*1.026,p[1],p[2]*1.038];
        };
        o.patch(10,4,leatherPanel,heavy?iron:0x563b2d,heavy?'metal':'hide',s<0);
        for(const v of [0,1]){
          o.band(u=>leatherPanel(u,v),10,.0032,heavy?brass:leather);
          for(const u of [.07,.91])o.pin(leatherPanel(u,v?.84:.15),.0054);
        }
      }
    }else{
      const pocket=(u,v)=>cut(.107+u*.175,.46+.18*v+.052*u);
      o.band(t=>pocket(t,0),15,.0062,leather,'hide');
      o.seam(t=>pocket(t,.053),15,.0018,edge);
    }
  }
}
function sleeves(o,id,trim,edge){
  for(const s of sides){
    const suffix=s===1?'L':'R',fo=jointOrigin('forearm.'+suffix),w=jointOrigin('hand.'+suffix);
    // Local Y from wrist to elbow, so the vambrace retains a free wrist when lifting the lantern.
    o.scope(mix(w,fo,.27),[-.08,0,.796*s],1,()=>{
      o.lathe([[-.055,.068],[-.052,.073],[.02,.078],[.068,.079],[.073,.073]],trim,id==='coat_pearl'?'metal':'hide',30);
      for(const y of [-.047,.053]){
        o.ring([0,y,0],y<0?.073:.08,.006,leather,'hide',[pi/2,0,0],29);
        o.ring([0,y+.006,0],y<0?.073:.08,.0024,edge,'metal',[pi/2,0,0],28);
        for(let k=0;k<6;k++)o.pin([.078*sin(k*pi/3),y,.078*cos(k*pi/3)],.0052);
      }
      if(id==='coat_pearl')for(let k=0;k<12;k++){
        const f=t=>[(.076+t*.006)*sin(t*.33+tau*k/12),-.041+.085*t,(.076+t*.006)*cos(t*.33+tau*k/12)];
        o.band(f,7,.0019,bright,'metal');
      }
      else buckle(o,0,.008,.079,.045,.036);
    },'forearm.'+suffix);
  }
}
function mantling(o,id,pattern){
  const [base,shade,edge]=pattern, heavy=id==='coat_diver',pearl=id==='coat_pearl',pilot=id==='coat_pilot';
  // Mantle follows the shoulder apex. The underarm remains independent.
  const arch=(a,v,r=0)=>{
    const t=1-v,d=Math.pow(t,.67);
    const q=sin(a),z=cos(a),fold=.005*sin(13*a+t)+.0035*sin(21*a-2*v);
    const h=.255*t+.035*sin(a*2+.7)*t;
    const drop=pilot?(.071*q+.048*sin(a*4))*t**3:.02*cos(a*6+.16)*t;
    return [( .146+.252*d+r+fold)*q,1.494-h+drop-.024*abs(z),
      (.145+.055*d+fold+r)*z+.011+.028*Math.max(0,z)*d];
  };
  const pin=(a,v)=>arch(a,v,.013);
  const draw=(a,v)=>arch(a,v,.006);
  o.joint=(x,y)=>abs(x)>.221&&y<1.424?'arm':'torso';
  o.patch(84,18,(u,v)=>arch(tau*u,v),pilot?shade:base,'linen',false,true);
  o.band(u=>arch(tau*u,0),85,.0063,leather,'hide');
  o.band(u=>arch(tau*u,.028,.003),85,.0028,edge);
  if(id==='coat_sail'){
    const quilt=(u,v)=>{
      const cells=cos(18*tau*u+12*v)*cos(18*tau*u-12*v);
      return arch(tau*u,.24+.759*v,.008+.008*abs(cells));
    };
    o.patch(162,26,quilt,0xc49a63,'linen',false,true);
    for(const s of sides)for(let k=0;k<26;k++){
      const path=v=>arch(k*tau/26+s*.91*v,.231+.75*v,.017);
      o.band(path,16,.0021,0x6b4629,'hide');
    }
    o.band(u=>arch(tau*u,.226,.016),86,.006,leather,'hide');
    for(let k=0;k<24;k++){
      o.pin(pin(k*tau/24,.111),.0061,bright);
      o.band(t=>draw(k*tau/24,t*.205),4,.003,leather,'hide');
    }
  }
  if(pilot){
    for(const s of sides){
      const seam=(t,v)=>arch(s*(.05+t*2.8),v+.133+.112*cos(t*4.2)+.072*t,.017);
      o.patch(46,8,(u,v)=>seam(u,v*.482),s===1?0x493b32:0x243637,'linen',s===-1);
      o.band(u=>seam(u,0),47,.004,edge);
      o.seam(u=>seam(u,.023),43,.0019,thread);
    }
  }
  if(heavy)for(const s of sides)for(let k=0;k<3;k++){
    const plate=(u,v)=>{
      const a=pi*(.174+.652*u),height=.395-.202*k+.367*v+.046*cos(tau*u);
      const p=arch(a*s,height,.026+.026*(1-v));
      return [p[0]+s*.023*(1-v),p[1]+.033*cos(tau*u)-k*.013,p[2]];
    };
    o.patch(28,9,plate,[0x595256,0x443e40,0x373539][k],'metal',s<0);
    for(const v of [0,1])o.band(t=>plate(t,v),30,.007,bronze);
    o.band(t=>plate(t,.031),30,.003,bright,'gild');
    for(const u of [0,1])o.band(v=>plate(u,v),9,.0065,brass);
    for(let j=0;j<7;j++){
      const p=plate((.37+j)/6.74,.14);
      o.oval(p,[.0072,.0072,.0072],bright,'gild',O,7);
    }
  }
  if(pearl){
    for(let row=0;row<4;row++){
      const count=[25,23,20,17][row];
      for(let i=0;i<count;i++){
        const center=tau*(i+.5*(row%2))/count;
        const scale=(u,v)=>{
          const t=2*u-1,a=center+t*(.675-.265*v)*tau/count;
          const level=.00+.18*row+.284*v+.089*t*t*(1-v);
          const flutes=(.0026*cos(10*pi*u)+.0055*cos(pi*t/2))*(1-.67*v);
          return arch(a,level,.015+.005*row+.009*(1-v)+flutes);
        };
        o.patch(14,4,scale,[0x638684,0xbcb198,0xa5afb3,0xebe0be,0x787e84][(i+row*3)%5],'glaze');
        o.band(u=>scale(u,0),12,.0027,edge);
        if(i%3===1)o.band(v=>scale(.51,v),4,.0014,ivory,'glaze');
      }
    }
  }
  o.joint='chest';
  o.lathe([[1.422,.194,.161],[1.465,.175,.159],[1.51,.162,.155],[1.516,.15,.145],[1.485,.144,.14]],shade,'hide',42);
  for(const h of [.006,.041])o.band(t=>[.163*sin(t*tau),1.464+h+.012*cos(t*tau),.156*cos(t*tau)],42,.0075,edge);
  o.joint=null;
}
function pouch(o,x,y,z,w,skin) {
  o.scope([x,y,z],O,w,()=>{
    o.box([0,0,0],[1,1,.47],skin,'hide',.12);
    o.box([0,.205,.228],[1.03,.594,.13],leather,'hide',.059);
    o.band(t=>[(t-.5)*.934,-.077+.12*(t-.5)**2,.295],10,.023,bronze,'hide');
    o.box([0,-.094,.299],[.225,.57,.065],cocoa,'hide',.03);
    buckle(o,0,-.12,.352,.319,.284);
    o.pin([0,.121,.34],.048);
  });
}
function trims(o,id,pattern) {
  const [base,shade,edge]=pattern;
  const pilot=id==='coat_pilot',heavy=id==='coat_diver',pearl=id==='coat_pearl';
  o.joint='pelvis';
  // Waist strap sits over the join between coat body and free-moving skirts.
  // Bias-cut waist and storm flap. The strap lies on this gusset during bending.
  o.lathe([[.94,.227,.17,0,.019],[.993,.224,.184,0,.017],[1.051,.22,.18,0,.018],
    [1.094,.192,.159,0,.009],[1.151,.18,.146,0,.008]],base,'linen',56,1,
    ([x,y,z],t)=>[x+.004*sin(18*t+y),y,z+.006*sin(18*t-2*y)]);
  o.lathe([[.999,.222,.18,0,.018],[1.006,.227,.184,0,.018],[1.054,.227,.184,0,.018],[1.059,.223,.18,0,.018]],cocoa,'hide',48);
  for(const y of [1.004,1.053])o.band(t=>[.227*sin(t*tau),y,.184*cos(t*tau)+.018],48,.0027,bronze,'hide');
  buckle(o,0,1.028,.207,.094,.072);
  for(let i=0;i<22;i++){
    const a=.38+i*.262;
    o.oval([.227*sin(a),1.031,.185*cos(a)+.018],[.0043,.0043,.0043],brass,'metal',O,7);
  }
  for(const s of sides)o.ring([s*.14,.992,.173],.021,.0047,brass);
  // The existing Satchel bone supplies the front right hip pocket.
  if(!pearl)o.scope([.201,.924,-.063],[0,1.97,-.063],1,()=>pouch(o,0,0,0,.108,shade));
  const chain=t=>[-.14-.086*t,.98-.136*sin(pi*t)-t*.04,.175-.094*t+.016*sin(t*pi)];
  for(let i=0;i<15;i++)o.ring(chain(i/14),.013,.0034,i%2?bronze:brass,'metal',[0,-.42+(i%2)*1.31,.22],10);
  o.line(arc(16,chain),.002,bronze,'metal',20);
  const pend=[-.138,.87,.222];
  o.line([[-.14,.992,.17],[-.141,.957,.183],pend],.004,brass);
  if(pearl){
    const shell=(u,v)=>[pend[0]+(.009+v*.058)*cos(.18+u*2.78),pend[1]+.013-.086*v*sin(.29+u*2.55),
      pend[2]+(.013+.006*cos(u*16*pi))*v+.012*sin(pi*u)];
    o.patch(39,6,shell,ivory,'glaze');
    for(let k=0;k<=7;k++)o.band(v=>shell(k/7,v),6,.002,brass);
    o.oval([-.14,.771,.208],[.012,.019,.012],ivory,'glaze');
  }else{
    o.scope(pend,[.07,-.42,.04],1,()=>{
      o.disc(O,.056,.021,pilot?0x16373a:iron,'metal');
      o.ring([0,0,.012],.053,.0047,brass);
      for(let k=0;k<8;k++){
        const a=pi*k/4;
        o.line([[0,0,.015],[.048*cos(a),.048*sin(a),.016]],[.0061,.001],bright,'gild',2,4);
      }
      o.pin([0,0,.02],.007);
    });
  }
  o.joint='torso';
  if(heavy){
    const bib=(u,v)=>[(u-.5)*(.222+.057*v),1.061+.346*v,.202+.089*sin(v*2.43)-.071*(u-.5)**2];
    o.patch(12,18,bib,cocoa,'hide');
    for(const u of [0,.11,.89,1])o.band(v=>bib(u,v),9,.0084,bronze,'metal');
    for(let i=0;i<7;i++){
      const v=.083+i*.143;
      o.band(u=>bib(u,v),10,.01,i%2?leather:iron);
      for(const u of [.1,.9])o.pin(bib(u,v),.013,brass);
    }
  }else if(pearl){
    for(const s of sides){
      o.line([[s*.031,1.057,.194],[s*.034,1.22,.231],[s*.051,1.42,.24]],.005,edge);
    }
    for(let i=0;i<3;i++){
      const y=1.361+i*.049,z=.246-i*.019;
      o.box([0,y,z],[.109,.027,.022],bronze,'metal',.004);
      for(const s of sides)o.pin([s*.046,y,z+.006],.012,bright);
    }
  }else{
    const path=(u,v)=>{
      const [x,y,z]=sample([[-.154,1.03,.162],[-.086,1.139,.187],[.044,1.252,.267],[.147,1.394,.221],[.194,1.471,.121],[.19,1.485,-.034],[.159,1.389,-.139]],v);
      return [x+(u-.5)*.073,y-(u-.5)*.057,z+.006*cos((u-.5)*pi)];
    };
    o.patch(7,38,path,cocoa,'hide');
    for(const u of [0,1]){
      o.band(v=>path(u,v),34,.0046,leather,'hide');
      o.seam(v=>path(u*.82+.09,v),33,.0014,edge);
    }
    if(pilot){
      for(let k=0;k<4;k++){
        const p=path(.5,.105+k*.129);
        o.scope(p,[-.14,lerp(-.31,.41,k/3),-.69],1,()=>pouch(o,0,0,.028,.105,0x533127));
      }
    }else{
      for(let k=0;k<2;k++){
        const p=path(.5,.184+.294*k);
        o.scope(p,[0,k?.26:-.18,-.67],1,()=>buckle(o,0,0,.008,.116,.081));
      }
    }
  }
}
export default function coat(o,id) {
  const pattern=patterns[id];
  if(!pattern)throw Error(id);
  lining(o,pattern[0]);
  skirt(o,id,pattern);
  sleeves(o,id,pattern[3],pattern[2]);
  mantling(o,id,pattern);
  trims(o,id,pattern);
}
