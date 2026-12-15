// Recovered items still present in old saves. Their silhouettes follow the
// corresponding object studies, including the occupied negative spaces.
import {arc, rand, lerp, tau, pi, sin, cos, sides, mix, brass, bright, black, ivory, bronze, cocoa, iron, steel} from './sculpt.mjs';
import {rock, boss, tower, crack, O, up, bone, chalk} from './relic-parts.mjs';

function jagged(o,tri,depth,c,edge){
  o.poly(tri,depth,c,'stone',0,.019);
  for(let i=0;i<tri.length;i++){
    const a=tri[i], b=tri[(i+1)%tri.length];
    const pt=t=>[...mix(a,b,t),depth*.5+.015];
    o.line([pt(0),pt(.26),pt(1)],[.005,.009,.005],edge,'metal',5,4);
    if(i%2===0)crack(o,pt(.6),[a[0]*.73,a[1]*.73,depth*.5+.019],.002,edge);
    for(let j=0;j<2;j++){
      const p=pt(rand(i*5+j+10));
      rock(o,[p[0],p[1],depth*(rand(i*5+j)-.5)],[.029,.02,.046],c,'stone',i+j,0);
    }
  }
}
const recipes={
  solidify(o){
    o.scope(O,[-.37,-.27,-.18],1,()=>{
      jagged(o,[[-.18,.51],[-.34,.38],[-.374,.21],[-.334,.04],[.043,.021],[.30,.27],[.212,.459],[.09,.51]],.23,0x444842,brass);
      jagged(o,[[.335,.225],[.089,-.02],[.193,-.384],[.305,-.296],[.405,-.102],[.384,.106]],.219,0x343c39,brass);
      jagged(o,[[-.337,-.021],[-.306,-.306],[-.189,-.468],[-.063,-.512],[.126,-.428],[.023,-.045]],.248,0x49514a,brass);
      for(const a of [[-.325,.008,.04],[.319,.247,.051],[.163,-.404,.067]])o.line([[.057,-.008,.09],a],.012,bright,'light',1,5);
    });
  },
  scatter(o){
    const p=[[-.396,-.457],[-.31,-.153],[-.313,.027],[-.134,.197],[-.079,.338],[.397,.497],[.31,.158],[.261,.072],[.232,-.161],[-.054,-.303],[-.137,-.286]];
    for(let i=0;i<3;i++)o.scope([.107-i*.101,i*.048-.048,(i-1)*.157],[0,-.22,.09*i],1,()=>{
      o.poly(p,.063,0x739bb3,'glass',0,.011);
      for(let j=0;j<p.length;j++) {
        const a=p[j],b=p[(j+1)%p.length];
        o.line([[...a,.04],[...b,.04]],.0054,0xbad2da,'glaze',1,5);
        o.line([[...a,-.038],[...b,-.038]],.011,0x42617b,'lens',1,5);
        if(j%3===0)crack(o,[...a,.043],[a[0]*.6,a[1]*.7,.043],.0035,ivory);
      }
    });
  },
  retrograde(o){
    const slab=[[-.404,-.459],[.401,-.459],[.401,.48],[-.201,.48],[-.257,.321],[-.33,.282],[-.404,.253]];
    o.poly(slab,.09,0x98612c,'lens',-.047,.017);
    tower(o,.115,-.108,.039,.375);
    o.poly([[-.361,-.156],[-.11,-.138],[.02,-.066],[.13,-.068],[.39,.048],[.39,-.175],[-.361,-.18]],.015,cocoa,'stone',.008);
    o.poly(slab,.09,0xd99341,'glass',.055,.012);
    for(let i=0;i<slab.length;i++){
      o.line([[...slab[i],.095],[...slab[(i+1)%slab.length],.095]],.008,brass,'gild',1,4);
      if(i!==2)crack(o,[...slab[i],.113],[slab[i][0]*.54,slab[i][1]*.34,.113],.004,bronze);
    }
  },
  delay(o){
    for(let i=0;i<3;i++)o.scope(O,[.16*sin(i*2),.18*cos(i*2),.95*(i-1)],1,()=>{
      o.band(t=>[.39*sin(t*tau),.478*cos(t*tau),.027*sin(3*t*tau)],60,.019,i===1?brass:0x97703d);
    });
    for(let j=-2;j<=2;j++) o.scope([j*.029,.435,0],[0,pi/2,0],1,()=>o.ring(O,.085,.014,j===2?bright:brass));
    for(const [x,y,r] of [[-.145,-.071,.09],[.118,.09,.066],[.025,-.23,.046]]){
      o.line([[x,Math.sqrt(.182-x*x),0],[x,y,0]],.0018,ivory,'metal',2,4);
      rock(o,[x,y,0],[r*1.2,r,r],brass,'gild',x*17,0);
      o.pin([x-.023,y+.018,r*.66],r*.21,bright,'light');
    }
  },
  siphon(o){
    o.scope(O,[1.18,-.25,.33],1,()=>{
      const surf=(u,v)=>{
        const a=tau*u,h=.42-.17*v+.016*cos(17*a+v)+.011*cos(7*a-6*v);
        return [sin(a)*h+.11*v,.44-.88*v+.041*sin(7*a-v)+.023*sin(17*a+2*v),cos(a)*h];
      };
      o.patch(89,20,(u,v)=>surf(u,1-v),bone,'stone',false,true);
      o.patch(89,8,(u,v)=>mix(surf(u,v),[.11,-.55,0],.17+.37*v),0x664436,'stone',false,true);
      o.patch(89,3,(u,v)=>mix(surf(u,0),[.11,-.55,0],.17*v),chalk,'stone');
      o.oval([.109,-.39,0],[.263,.123,.261],0x8e7868,'stone');
      for(let i=0;i<17;i++)o.band(t=>surf((i+.028)/17,t),29,.014,ivory,'stone');
      for(let j=0;j<39;j++){
        const a=.135+.32*rand(j+5)+(j%3?0:.47),p=surf(a,rand(j+14)*.176);
        rock(o,p,[.041,.039,.039],j%2?0x5d6231:0x95934c,'soot',j,0);
        if(j%2)o.line([p,[p[0],p[1]+.056,p[2]+.041],[p[0]+.04,p[1]+.078,p[2]+.08+.178*rand(j)]],[.014,.012,.002],0x6c723c,'linen',8);
      }
    });
  },
  expand(o){
    for(const s of sides)o.scope([s*.015,s*.026,0],O,[s,1,1],()=>{
      jagged(o,[[.01,.425],[.181,.401],[.291,.306],[.422,.16],[.53,-.312],[.473,-.349],[.265,-.335],[.192,-.027],[.095,.092]],.351,0x384353,steel);
      o.poly([[.005,.409],[.089,.103],[.103,.136],[.026,.405]],.34,0x537e9e,'lens',0,.006);
      for(let i=0;i<14;i++) {
        const a=rand(i)*1.71;
        rock(o,[.429*sin(a),-.147+.496*cos(a),.142*(rand(i+8)-.3)],[.10,.096,.111],i%3===1?iron:0x384353,'stone',i,0);
      }
    });
  },
  muffle(o){
    o.oval([0,0,-.094],[.301,.342,.15],0x262737,'linen');
    o.patch(38,24,(u,v)=>[(u-.5)*.72+.018*sin(17*v),.31*(u-.5)+(v-.5)*.493,.008+.015*cos(v*23+2*u)],0x292c42,'linen');
    for(const s of sides)for(let i=0;i<3;i++) {
      const fold=(u,v)=>{
        const h=u-.5;
        return [s*(h*.795+.071*sin(4*v)-.034*i),s*(.061+.217*v+.376*h+.044*i+.036*sin(6*u+v)+.024*v**6*sin(47*u)),.167-.34*v+.022*i+.073*cos(5*u-2*v+i)-.153*h*h+.021*sin(17*v+4*u)];
      };
      o.patch(42,17,fold,i===2?0x3b4154:0x252b41,'linen',s<0);
      o.band(u=>fold(u,0),39,.012,0x505468,'linen');
      o.seam(u=>fold(u,.075),19,.0028,0x999288);
      for(let k=0;k<11;k++){
        const p=fold(rand(k+4),1);
        o.line([p,[p[0]+.037,p[1]+.034*s,p[2]+.014],[p[0]+rand(k+10)*.061,p[1]+.083*s,p[2]+.01]],.0028,0xb59e7b,'linen',6,3);
      }
    }
    o.disc([.017,0,.069],.163,.044,bronze);
    o.ring([.017,0,.094],.146,.013,brass);
    for(const s of sides)o.disc([.017+s*.065,0,.095],.024,.017,black,'soot');
    o.line([[-.05,0,.098],[0,.007,.152],[.077,0,.101]],.013,bone,'linen');
  },
  kindle(o){
    o.scope([-.02,0,0],[.135,-.16,-.48],1,()=>{
      const shell=(u,v)=>{
        const a=6.7*pi*u,t=tau*v,q=.338*Math.exp(-2.64*u);
        const r=q*(.48+.565*cos(t))*(1+.07*cos(9*a+2*t));
        return [r*cos(a),.027+.679*u+q*.862*sin(t),r*sin(a)-.119*(1-u)];
      };
      o.patch(108,32,shell,0xc5a184,'stone',false,true);
      for(let i=0;i<40;i++){
        const u=i/40;
        o.band(t=>shell(u,t),24,.014*(1-u*.87),0xdebb9b,'stone');
      }
      const lip=(u,v)=>{
        const t=tau*v, r=.227+.044*cos(3*t)+.018*sin(9*t)*u;
        return [.024+(1+u*.45)*cos(t)*r+.023*u,-.124+sin(t)*(.303+u*.061)+.069*cos(t),.048+.251*u+.055*cos(t)+.024*sin(4*t)*u];
      };
      o.patch(10,53,lip,0xb46a52,'stone',true);
      o.patch(7,53,(u,v)=>mix([.034,-.211,.006],lip(0,v),u),0x733e37,'stone');
      o.band(t=>lip(1,t),66,.018,0xedb496,'stone');
      o.line([[-.201,.028,-.103],[-.263,-.248,-.038],[-.208,-.442,.07],[-.091,-.635,.248]],[.077,.082,.052,.011],bone,'stone',23,14);
      o.patch(12,53,(u,v)=>mix([-.068,-.023,-.183],lip(1,v),Math.sin(.5*pi*u)),0xbc765a,'stone',false);
    });
  },
  stitch(o){
    function cord(path,w=.021){
      o.line(path,w,0x762b20,'linen',path.length*2,7);
      const N=path.length-1;
      for(let i=1;i<N;i+=2){
        const p=path[i],a=Math.atan2(path[i+1][1]-p[1],path[i+1][0]-p[0]);
        const point=k=>[p[0]+k*w*cos(a+.92),p[1]+k*w*sin(a+.92),p[2]+w*(1.03-k*k*.4)];
        o.line([point(-1),point(0),point(1)],w*.147,0xca7758,'linen',3,4);
      }
    }
    for(const s of sides)for(let i=0;i<2;i++)cord(arc(42,t=>[s*(.268+.219*cos(t*tau)),.145+.14*sin(t*tau)+s*.101*cos(t*tau)+i*.026,.036*sin(2*t*tau+i)+i*.033]));
    for(let i=0;i<6;i++){
      o.scope([0,.14,0],[.27*i,i*1.16,.32*i],1,()=>cord(arc(36,t=>[.092*sin(t*tau),.205*cos(t*tau),.117*sin(t*tau*2)]),.026));
    }
    for(const s of sides){
      const end=-.37-.075*s;
      for(let i=0;i<2;i++)cord(arc(34,t=>[s*(.035+.085*t)+.009*sin(t*24+i*pi),lerp(.128,end,t),.01*cos(t*24+i*pi)]),.014);
      for(let j=0;j<4;j++)o.ring([.12*s,end+j*.012,0],.023,.009,0x96362b,'linen',up,11);
      for(let k=0;k<12;k++)o.line([[.12*s,end,0],[.12*s+rand(k)*.05-.025,end-.069,.014*cos(k)],[.12*s+rand(k+1)*.113-.052,end-.117-rand(k)*.058,.043*cos(k)]],[.006,.004,.001],k%3?0x96362b:0xbc7058,'linen',6,4);
    }
  },
  compress(o){
    o.box(O,[.645,1,.46],0x4a4847,'stone',.073);
    for(const s of sides){
      o.box([0,s*.367,0],[.665,.173,.473],iron,'metal',.033);
      o.box([.038,0,s*.247],[.182,1,.033],0x362f2a,'metal',.014);
      o.box([.038,.495*s,0],[.18,.044,.516],0x362f2a,'metal',.018);
      for(let i=0;i<3;i++){
        const p=[.038,.261*(i-1),s*.275];o.oval(p,[.048,.048,.042],bronze,'metal');
        o.ring(p,.051,.009,0x231c19);
      }
      for(let k=0;k<7;k++){
        const p=[s*.294,rand(k)*.832-.414,.233];
        crack(o,p,[s*.149,p[1]+.063,.233],.005,k%2?black:steel);
      }
    }
    rock(o,[-.218,-.443,.115],[.108,.071,.106],0x766755,'stone',54,1,.54);
  },
  mirror(o){
    const tri=[[-.451,-.37],[.469,-.37],[.008,.533]];
    o.poly(tri,.145,0xc1c9c5,'glass',0,.013);
    tower(o,.083,-.183,.002,.201);
    for(let i=0;i<3;i++){
      const p=tri[i],q=tri[(i+1)%3];
      for(const s of sides){
        o.line([[...p,s*.073],[...q,s*.073]],.021,bronze,'metal',2,8);
        o.line([[p[0]*.87,p[1]*.87-.008,s*.076],[q[0]*.87,q[1]*.87-.008,s*.076]],.006,ivory,'metal',2,6);
      }
      o.disc([...p,0],.046,.176,iron);
      boss(o,...p,.093,.034);
    }
    crack(o,[-.199,.106,.094],[.399,-.312,.094],.009);
    crack(o,[.128,-.122,.094],[.029,-.319,.094],.004,steel);
  },
  abyss(o){
    o.oval([0,.117,0],[.388,.388,.388],0x22334b,'glaze',O,52);
    for(let i=0;i<12;i++){
      const y=.087-.017*i;
      o.band(t=>{const x=(t-.5)*(.514-.024*i)+.061*sin(i*3);return [x,y+.006*sin(27*t+i),Math.sqrt(.39**2-x*x-(y-.117)**2)];},34,.004,i%5?brass:bright,i%5?'metal':'light');
    }
    o.pin([.024,.113,.501-.11],.039,bright,'light');
    o.ring([0,.107,0],.393,.023,brass,'gild',[-.87,0,pi],36,pi);
    for(const s of sides){
      for(const z of sides){
        const path=[[.38*s,.116,0],[.317*s,-.109,.176*z],[.176*s,-.282,.179*z],[.266*s,-.476,.21*z]];
        o.line(path,[.045,.032,.045,.041],brass,'metal',21,9);
        o.disc(path[3],.07,.057,bronze,'metal',O,9,.043);
      }
      o.disc([.397*s,.114,0],.061,.057,bronze,'metal',[0,0,pi/2]);
    }
    o.ring([0,-.243,0],.22,.045,bronze,'metal',up);
    for(let i=-4;i<=4;i++)o.line([[0,-.281,.249],[.022*i,-.179,.324],[.031*i,-.136-.005*i*i,.342]],[.011,.024,.01],brass,'gild',12,6);
  },
  combust(o){
    const rim=(u,v,inner=0)=>{
      const a=tau*u,t=Math.PI-.03-(1.74-.59*cos(a)+.114*sin(7*a)+.094*sin(15*a))*v;
      const r=.489-inner+.019*sin(9*a+3*v)*v+.009*cos(17*t+a);
      return [r*sin(a)*sin(t),r*cos(t),r*cos(a)*sin(t)];
    };
    o.patch(84,23,rimOverride(false),chalk,'stone',false,true);
    o.patch(84,23,rimOverride(true),0x715243,'soot',true,true);
    function rimOverride(inside){return (u,v)=>rim(u,v,inside?.038:0);}
    o.patch(84,2,(u,v)=>rim(u,1,v*.038),ivory,'stone');
    for(let i=0;i<14;i++){
      const path=arc(16,t=>rim(i/14+.005*sin(t*18),1-t*rand(i+3)*.78,-.002));
      o.line(path,[.005,.002,.0003],cocoa,'soot',16,4);
      const p=rim(i/14,1);
      rock(o,p,[.042,.039,.033],chalk,'stone',i,0);
    }
    for(let i=0;i<16;i++){
      const h=-.223+.211*rand(i),x=.247*cos(i*2.4),z=.261*sin(i*2.4);
      rock(o,[x,h,z],[.149,.107,.141],i%2?0x30292b:0x211c1a,'soot',i,1,.76);
      rock(o,[x+.04,h+.075,z+.06],[.071,.038,.046],i%3?0xc24916:0xff8532,'light',i,0);
    }
  },
};
export default (o,id)=>recipes[id](o);
