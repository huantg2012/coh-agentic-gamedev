import {arc, buckle, sqrt, abs, sin, cos, pi, tau, sides, sample, signPow,
  brass, bright, bronze, iron, black, leather, cocoa, thread, teal, patina, red, ivory} from './sculpt.mjs';

const pitch=[pi/2,0,0];
function bonnet(o,trim,index) {
  // The cover is open below the nape and cut back for the keeper's pressure line.
  const hood=(u,v)=>{
    const a=tau*u,t=v*pi*.5,q=abs(Math.atan2(sin(a),cos(a)));
    const face=Math.max(0,Math.min(1,(1.04-q)/.64)),brow=face*face*(3-2*face);
    const lip=(index===3?1.41:.93)-.23*q+.042*cos(8*a)+.037*sin(3*a);
    const bottom=lip*brow+(1-brow)*(-1.076-.26*abs(sin(a))+.096*sin(6*a)-.052*cos(12*a));
    const y=bottom+(1.92-bottom)*sin(t)**.89;
    const fold=.059*sin(15*a+3*y)+.025*cos(24*a+6*y)+.027*sin(12*a-5*y);
    const r=(y<.93?1:sqrt(Math.max(0,1-((y-.93)/.991)**1.35)));
    const flare=.132*Math.max(0,.59-y)+.111*(1-v)**8;
    const w=(1.436+fold+flare)*r;
    return [w*sin(a)+.033*sin(2*y)*(1-r),y+.017*sin(18*a)*r,(-.07+(index===1?.126:.297)*brow*r)+(1.589+fold*.81+flare)*r*cos(a)];
  };
  o.patch(100,33,hood,0x202c37,'linen',false,true);
  o.band(u=>hood(u,0),160,.049,leather,'hide');
  o.band(u=>hood(u,.019),160,.031,trim,'hide');
  o.seam(u=>hood(u,.036),119,.013,thread);
  for(const u of [0,.5,.21,.79]) {
    o.band(v=>hood(u,v),35,.018,leather,'hide');
    for(let k=0;k<12;k++){
      const a=hood(u,.055+k*.076),b=hood(u,.082+k*.076);
      if(u===0||u===.5)o.line([[a[0]-.051,a[1]+.012,a[2]],[b[0]+.051,b[1]+.012,b[2]]],.013,thread,'linen',1,4);
    }
  }
  for(const s of sides) {
    const edge=(u,v)=>hood(s*(.134+u*.092),.24+v*.24+.017*sin(u*pi));
    for(const u of [.18,.51,.82]){
      const a=edge(u-.14,.33),b=edge(u+.14,.65);
      o.line([a,b],.014,thread,'linen',2,5);
    }
    const flap=(u,v)=>[s*(.43+.68*u+.12*v),-1.068+1.136*v+.44*u,.94+1.01*(1-u)-.62*u-.77*v*(1-u)];
    o.patch(12,6,flap,0x35221b,'hide',s===-1);
    o.band(u=>flap(u,0),12,.032,bronze,'hide');
    o.seam(u=>flap(u,.045),12,.013,thread);
  }
  const strap=(u,v)=>{
    const a=.68+u*(tau-1.36);
    return [1.615*sin(a),.075+.25*v+.065*cos(a),1.666*cos(a)-.09];
  };
  o.patch(56,4,strap,leather,'hide');
  for(const h of [0,1])o.band(u=>strap(u,h),45,.017,trim);
  for(let i=0;i<=24;i++){
    const [x,y,z]=strap(i/24,.5);o.oval([x*1.001,y,z*1.001],[.032,.032,.032],i%4?black:brass,'metal',undefined,8);
  }
  o.scope([0,.13,-1.773],[0,pi,0],1,()=>buckle(o,0,0,0,.45,.34));
  o.box([0,.57,-1.651],[.18,.86,.055],cocoa,'hide',.028);
  for(const s of sides) {
    o.scope([s*1.113,.235,1.156],[0,s*.83,0],1,()=>{
      o.box([0,0,0],[.218,.29,.06],leather,'hide',.029);
      o.pin([0,0,.043],.075,brass);
    });
  }
  for(const s of sides)o.scope([s*1.54,.24,.55],[0,1.22*s,0],1,()=>buckle(o,0,0,0,.32,.33));
}

function shell(o,index) {
  const profile=[[-1.23,.24,1.64,1.18],[-1.12,.48,1.91,.82],[-.76,.71,1.98,.5],[-.32,1.01,1.82,.45],
    [.06,1.16,1.55,.42],[.42,1.15,1.48,.63],[.74,1.05,1.53,.78],[1.02,.7,1.62,1.13]];
  const face=(u,v)=>{
    const [y,w,centre,edge]=sample(profile,v),a=(u-.5)*pi;
    const x=w*sin(a),z=edge+(centre-edge)*Math.pow(cos(a),.74);
    return [x,y+.15*(1-v)*abs(sin(a)),z+.016*sin(a*21+5*y)];
  };
  const hide=[0x43291f,0x293337,0x842d21,0xad865a][index];
  o.patch(40,28,face,hide,'hide');
  for(const s of sides) {
    const edge=v=>face(.5+s*.493,v);
    o.band(edge,26,.042,bronze);
    const cheek=u=>face(.5+s*(.15+.21*u),.11+u*.4);
    o.band(cheek,14,.04,leather,'hide');
    o.seam(cheek,11,.014,thread);
    for(let k=0;k<4;k++)o.pin(cheek(k/3),.047);
    const ridge=v=>face(.5+s*.067,.20+v*.365);
    o.band(ridge,16,.019,brass);
  }
  const seam=t=>face(.5,.13+t*.48);
  o.band(seam,12,.029,cocoa,'hide');
  for(let i=0;i<6;i++)for(const s of sides){
    const a=seam(i/6),b=seam((i+.65)/6);
    o.line([[-s*.058,a[1],a[2]+.012],[s*.058,b[1],b[2]+.015]],.012,thread,'linen',2,4);
  }
}
function lens(o,p,angle,r,frame,glass,style=1) {
  o.scope(p,[0,angle,0],r,()=>{
    o.disc([0,0,-.18],1.11,.58,cocoa,'hide');
    o.disc([0,0,.095],1.025,.18,frame,'metal');
    o.ring([0,0,.135],.945,.076,bright,'gild');
    o.ring([0,0,.15],.827,.068,black,'hide');
    o.oval([0,0,.172],[.81,.81,.225],glass,'lens',undefined,26);
    o.line(arc(12,u=>[.655*cos(1+u*1.14),.655*sin(1+u*1.14),.318]),[.008,.037,.01],style?0x8fbcba:0xb59f7a,'glaze',12);
    for(let i=0;i<8;i++)o.pin([.982*cos(i*pi/4),.982*sin(i*pi/4),.212],.046,bronze);
  });
}
function inlet(o,base,casing,kind) {
  o.scope(base,[.18,0,0],1,()=>{
    for(const [k,z] of [.04,.105,.265,.365].entries()){
      o.disc([0,0,z],k===0?.448:.396,.098,k===2?casing:k===0?leather:brass,k===2?'glaze':'metal');
      o.ring([0,0,z+.037],.402,.02,bronze);
    }
    for(let i=0;i<28;i++){
      const a=i*tau/28;
      o.line([[.39*cos(a),.39*sin(a),.124],[.379*cos(a),.379*sin(a),.333]],.024,casing,'glaze',1,5);
    }
    o.disc([0,0,.406],.324,.033,black,'soot');
    o.ring([0,0,.426],.345,.031,casing,'glaze');
    for(let k=-3;k<=3;k++) {
      const x=k*.084,h=Math.sqrt(.319**2-x*x);
      o.box([x,0,.441],[.041,h*2,.037],casing,'glaze',.014);
    }
    if(kind===2) {
      o.ring([0,0,.458],.22,.017,brass);
      for(let i=0;i<4;i++)o.box([0,0,.463],[.606,.02,.025],brass,'gild',.006,[0,0,i*pi/4]);
      o.pin([0,0,.481],.064,bright);
    }
  });
}
function watch(o) {
  const visor=(u,v)=>{
    const x=signPow(sin((u-.5)*pi),.87);
    return [x*1.38,.282+(v-.5)*(.818-.11*cos(2*pi*x))+.06*cos(pi*x),1.73-.77*x*x];
  };
  o.patch(42,14,visor,(x,y,z)=>y<1.66?0x0c2024:y<1.667+.005*sin(x*87)?0x244548:0x24505a,'lens');
  for(let i=0;i<13;i++){
    const x=.14+i*.057;
    const mark=t=>{const q=visor(x+.013*t,.37+(.14+.13*sin(i*12))*t);q[2]+=.003;return q;};
    o.band(mark,3,.008,0x447270,'lens');
  }
  for(const v of [0,1]){
    o.band(u=>visor(u,v),32,.088,teal);
    o.line(arc(32,u=>{const p=visor(u,v);return [p[0],p[1]+(v?.058:-.058),p[2]+.054];}),.025,bright,'gild',32);
  }
  for(const s of sides) {
    o.scope([s*1.29,.28,1.046],[0,.87*s,0],1,()=>{
      o.box([0,0,0],[.27,.96,.13],teal,'metal',.055);
      for(const h of [-.34,.34])o.pin([0,h,.081],.069,brass);
      o.ring([0,0,.071],.086,.018,brass);
    });
    o.line([[0,.74,1.69],[s*.22,.85,1.61],[s*.55,.73,1.58]],.022,bright,'gild');
    o.line([[s*.5,-.68,1.71],[s*.74,-.59,1.5],[s*1.04,-.27,1]],.053,bronze);
    for(let k=0;k<3;k++)o.ring([s*(.56+.095*k),-.54+.083*k,1.72-.09*k],.049,.012,bright,'gild',[0,s*.6,0],18);
  }
  lens(o,[.95,.934,1.49],.2,.278,brass,0x17363f);
  o.line([[1.25,.46,1.24],[1.36,.81,1.26],[1.02,.94,1.41]],.047,brass);
  o.box([0,-.748,1.978],[.96,.464,.274],brass,'metal',.129);
  for(const h of [-.088,.088])o.box([0,h-.748,2.115],[.798,.104,.051],black,'soot',.025);
  for(const x of [-.43,.43])o.pin([x,-.748,2.12],.037);
}
function pearl(o) {
  // Fan ribs follow a scallop, changing thickness at each outer flute.
  for(const s of sides) {
    const leaf=(u,v)=>{
      const t=pi*(.023+u*.382),w=(1.19+.063*cos(10*pi*u))*v;
      return [s*(.015+w*sin(t)),.298+w*cos(t)*.81,1.842-.694*(w*sin(t))**2+.043*v*cos(10*pi*u)];
    };
    o.patch(65,12,leaf,ivory,'glaze',s===1);
    for(let i=0;i<=5;i++)o.band(v=>leaf(i/5,v),11,.021,i?0xf6dfbd:brass,'glaze');
    o.band(u=>leaf(u,1),63,.026,bright);
    o.scope([.525*s,.178,1.777],[0,.33*s,0],1,()=>{
      const hull=[[-.408,0],[-.213,.14],[.29,.113],[.416,.043],[.241,-.105],[-.251,-.116]].map(([x,y])=>[x*s,y]);
      o.poly(hull,.176,brass,'gild',0,.047);
      o.poly(hull.map(([x,y])=>[x*.89,y*.77]),.05,black,'metal',.133,.014);
      o.oval([0,0,.161],[.264,.075,.021],0x9b5620,'lens');
      o.oval([0,0,.178],[.025,.062,.012],bright,'light');
    });
    const curl=arc(29,t=>{
      const r=.27*(1-t)+.02,x=.6+cos(10.3*t)*r,y=-.32+sin(10.3*t)*r;
      return [s*x,y,1.905-.765*x*x-.16*y];
    });
    o.line(curl,[.039,.032,.016],bright,'metal',28);
    o.line([[0,-.035,1.836],[s*.38,-.367,2.03],[s*.26,-.91,2.12],[0,-1.43,2.093]],.052,brass);
  }
  o.poly([[0,-.074],[-.382,-.371],[-.283,-.885],[0,-1.433],[.283,-.885],[.382,-.371]],.13,iron,'metal',2,.018);
  for(let i=-3;i<=3;i++)o.line([[i*.091,-.19-.072*abs(i),2.067],[i*.083,-.73,2.174],[i*.025,-1.277+.003*abs(i),2.115]],.026,bright,'gild');
  for(let i=0;i<5;i++){
    const fin=(u,v)=>[-.087-.18*i-u*(1.44-.11*i),1.46-.194*i+.14*sin(pi*u)+(.121-.33*v)*Math.pow(1-u,.63)-u*.54,
      1.941-.087*i-.56*u*u-.215*u*i+.073*sin(pi*v)];
    o.patch(16,6,fin,i%2?0x396a6e:patina,'metal');
    o.band(t=>fin(t,0),16,.022,bright);o.band(t=>fin(t,.63),16,.013,brass);
    o.pin(fin(.07,.55),.055);
  }
}
export default function masks(o,id) {
  const index=['mask_bilge','mask_watch','mask_quay','mask_tide'].indexOf(id);
  if(index<0)throw Error(id);
  o.scope([0,1.64,0],[0,0,0],.1,()=>{
    bonnet(o,index===2?red:leather,index);shell(o,index);
    if(index===1)return o.scope([0,0,.295],[0,0,0],1,()=>watch(o));
    if(index===3)return o.scope([0,.015,.15],[0,0,0],1,()=>pearl(o));
    for(const s of sides)lens(o,[s*.492,.236,1.516],.275*s,.433,index===2?iron:brass,index===2?0x17191d:0x183038,index===0);
    if(!index) return inlet(o,[0,-.737,1.92],ivory,0);
    for(const s of sides){
      o.scope([s*.82,-.526,1.414],[0,.63*s,0],1.23,()=>inlet(o,[0,0,0],red,2));
      o.line([[0,.679,1.583],[s*.204,.74,1.551],[s*.22,.82,1.539]],.024,ivory,'glaze');
      o.pin([s*.814,-.135,1.645],.06);
    }
    o.line([[0,.65,1.622],[0,1,1.689]],.021,ivory,'glaze',2);
    o.box([0,-.712,1.988],[.516,.889,.14],black,'metal',.069);
    for(let i=-2;i<=2;i++)o.line([[i*.05,-.288,2.054],[i*.11,-.614,2.112],[i*.124,-1.126,2.037]],.026,brass);
  },'head');
}
