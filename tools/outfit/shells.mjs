import {arc, sin, cos, pi, tau, sides, rand, signPow, lerp, brass, bronze, red, ivory, leather, cocoa, thread, iron} from './sculpt.mjs';
import {rock,fold,clay,stone,rope,thorn,crack,O} from './relic-parts.mjs';

function parcel(o,wax){
  const c=wax?0xb78a58:0x824832;
  fold(o,c,.87,.82,wax?.24:.317);
  for(let k=0;k<2;k++){
    const flap=(u,v)=>{
      const x=u-.5;
      return [x*(.8-.677*v)+.044*k*v,(k?1:-1)*(.413-.492*v)+.017*sin(4*u+v),.127+k*.02+.051*sin(v*3.5)+.012*cos(6*u)];
    };
    o.patch(21,12,flap,k?c:0x81502e,'hide',!k);
    for(const u of [0,1])o.band(v=>flap(u,v),12,.008,wax?0xd6b788:cocoa,'hide');
  }
  if(wax){
    for(let i=0;i<7;i++)o.line(arc(18,t=>[.225+i*.023+.014*sin(12*t+i),.416*signPow(sin(t*tau),.34),.194*signPow(cos(t*tau),.34)]),[.024,.049,.03,.024],i%2?0x87351f:0x69291d,'glaze',28);
    o.disc([.226,-.015,.198],.156,.067,0x76291b,'glaze');
    o.ring([.226,-.015,.238],.122,.018,red,'glaze');
    for(const s of sides)o.line([[.226,-.083,.238],[.226+s*.078,.03,.238],[.226,.067,.238],[.226,-.083,.238]],.009,red,'glaze');
  }else{
    o.poly([[-.41,.312],[.426,.427],[.402,.029],[-.344,-.27]],.055,leather,'hide',.226,.018);
    o.line([[-.341,-.27,.252],[0,-.145,.259],[.402,.029,.254]],.009,bronze,'hide');
    crack(o,[.064,.342,.263],[.217,.052,.263]);
  }
}
const recipes={
  wax_parcel:o=>parcel(o,true),
  layered_hide:o=>parcel(o,false),
  resin_nodule(o){
    rock(o,O,[.449,.36,.177],0xa96222,'glaze',3,3,.63);
    for(let i=0;i<27;i++){
      const a=tau*rand(i),r=.056+.087*rand(20+i);
      rock(o,[.372*sin(a),.307*cos(a)+.058*sin(a),.037*sin(17*a)],[r,.117,r],i%3?0xba742b:0xbf934b,'glaze',i+3,1);
    }
  },
  ash_cocoon(o){
    o.oval(O,[.352,.44,.29],0x74604c,'linen');
    for(let i=0;i<76;i++){
      const a=tau*rand(i),h=rand(100+i)-.5;
      o.scope(O,[a*.067,0,.7*sin(i*9.7)],1,()=>{
        const r=1-h*h*1.49;
        o.line(arc(32,t=>[.36*r*sin(t*tau),h*.71+.014*sin(t*22+i),.295*r*cos(t*tau)]),i%3?.006:.012,i%3?rope:0x6c543f,'linen',34,4);
      });
    }
    for(let i=0;i<18;i++)rock(o,[.122+.03*sin(i),.373-i*.042,.274-.0011*(i-9)**2],[.044,.06,.03],0xb1a494,'stone',i,0);
  },
  ceramic_seal(o){
    const mid=(a,v)=>.002+.056*sin(4*a+.71)+.019*cos(7*a)+.013*sin(a);
    const shape=(a,r,y)=>[.458*r*signPow(sin(a),.34),y,.271*r*signPow(cos(a),.34)];
    for(const s of sides){
      const part=(u,v)=>{
        const a=u*tau,y=lerp(mid(a)+.011*s,s*.401,v);
        return shape(a,.839-.38*y-.068*v**8,y);
      };
      o.patch(45,10,part,(x,y,z)=>y>.234+.065*cos(x*20)&&z>0?0xbba58b:0x80462c,'stone',s<0);
      o.band(t=>part(t,1),42,.012,clay,'glaze');
      o.patch(45,2,(u,v)=>shape(u*tau,(.77-s*.151)*v,s*.401),s===1?0xae8562:stone,'stone',s>0);
      o.band(t=>part(t,0),44,.009,s>0?0xb28d66:cocoa,'stone');
    }
    o.patch(45,2,(u,v)=>shape(tau*u,.786,mid(tau*u)+(v-.5)*.046),cocoa,'stone');
  },
  salt_case(o){
    o.box([0,-.083,0],[1.03,.303,.428],0x967958,'stone',.056);
    o.scope([0,.102,0],[0,0,-.127],1,()=>{
      o.box(O,[1.04,.18,.45],0xba9b77,'stone',.072);
      for(let i=0;i<146;i++){
        const x=rand(i)-.5,r=.019+.054*rand(i+320);
        rock(o,[x,.062+.053*rand(i+708),.42*rand(i+920)-.21],[r,r*.86,r],i%4?ivory:0xb4987b,'stone',i,0);
      }
    });
  },
  stitched_pouch(o){
    const bag=(u,v)=>{
      const a=u*tau,r=.108+.259*sin(v*pi)**.51+.109*v+.024*sin(11*a+4*v);
      return [r*sin(a),-.45+.848*v+.053*cos(3*a)*v**5,.65*r*cos(a)];
    };
    o.patch(54,25,bag,0x87654c,'linen',false,true);
    o.band(u=>bag(u,1),51,.023,leather,'hide');
    o.seam(u=>bag(u,.974),22,.011,thread);
    o.oval([0,.34,0],[.227,.075,.154],cocoa,'linen');
    o.oval([0,-.443,0],[.124,.03,.079],0x80604c,'hide');
    for(const s of sides){
      const track=t=>bag(.064*s+.079*sin(4*t+s),t);
      o.band(track,31,.014,cocoa,'hide');
      for(let k=1;k<16;k++){
        const v=k/16,u=.064*s+.079*sin(4*v+s);
        o.line([bag(u-.017,v-.009),track(v),bag(u+.017,v+.009)],.009,thread,'linen',4);
      }
    }
  },
  thin_shell_ovoid(o){
    const egg=(u,v)=>{
      const h=pi*v,a=tau*u;
      const r=.362*sin(h)*(1+.153*cos(h))*(1+.034*cos(7*a+2*h));
      return [r*sin(a),-.53*cos(h),r*cos(a)];
    };
    o.patch(44,30,egg,(x,y,z)=>sin(36*x+14*z)+4*y+cos(9*y)>.45?0xc2a987:0x86664d,'glaze',false,true);
    for(const s of [0,.5])o.band(t=>egg(s-.212+.375*t+.036*cos(9*t),t),41,.022,ivory,'glaze');
  }
};
export default function shell(o,id){recipes[id](o);}
