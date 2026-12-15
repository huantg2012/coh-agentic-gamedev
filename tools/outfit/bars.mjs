import { arc, cos, sin, pi, tau, sides, brass, bright, bronze, iron, black, leather, cocoa,
  steel, ivory, patina, thread, teal, slate, rand } from './sculpt.mjs';

const O=[0,0,0], silver=0xd5d2b7, enamel=0x173660;
function trim(o,y,r,h,color=brass) {
  o.scope([-.08,y,0],O,1,()=>{
    const d=h*.5;
    o.lathe([[-d,r*.85],[-d+.005,r],[-d+.009,r],[d-.009,r*.957],[d-.005,r],[d,r*.85]],color,'metal',20);
  });
}
function crest(o,high){
  const outer=[[0,.126],[.067,.095],[.139,.093],[.119,-.024],[.102,-.083],[.055,-.129],[0,-.168],[-.055,-.129],[-.102,-.083],[-.119,-.024],[-.139,.093],[-.067,.095]];
  for(const s of sides)o.scope([-.08,1.127,.053*s],[0,s<0?pi:0,.057],high?1.07:.91,()=>{
    o.poly(outer,.034,brass,'gild',0,.009);
    o.poly(outer.map(([x,y])=>[x*.91,y*.89]),.014,high?enamel:iron,'glaze',.022,.005);
    // Beacon and breakers on the tiny enamel escutcheon.
    o.poly([[-.036,-.046],[-.017,.043],[.017,.043],[.036,-.046]],.006,bright,'gild',.039,.001);
    o.poly([[-.033,.063],[0,.087],[.033,.063]],.006,bright,'metal',.04,.002);
    o.box([0,.052,.041],[.039,.022,.009],ivory,'light',.002);
    for(const y of [-.058,-.089])o.line(arc(12,t=>[-.072+.144*t,y+.01*sin(t*4*pi),.042]),.005,bright,'gild',14,5);
    for(const x of [-.105,.105])o.pin([x,.065,.036],.008);
    if(high)for(const k of sides)for(let i=0;i<8;i++) {
      const a=.35+i*.216;
      o.oval([.164*k*sin(a),-.171*cos(a)-.011,.018],[.013,.037,.008],i%2?brass:bright,'gild',[0,0,k*(pi*.77-a)],9);
    }
  });
  for(let k=0;k<3;k++)for(const s of sides){
    const h=.497+.134*k;
    if(!high){
      o.line([[-.126,h+.063,.024*s],[-.08,h-.01,.052*s],[-.034,h+.063,.024*s]],[.007,.016,.005],brass,'gild',8);
    }else {
      o.line(arc(24,t=>{
        const a=t*tau*1.4+pi*k+s*1.57;
        return [-.08+.052*sin(a),.346+.18*k+.229*t,.052*cos(a)];
      }),[.002,.009,.008,.002],bright,'gild',24);
    }
  }
}
function wing(o,rank){
  for(let k=0;k<rank-1;k++){
    const length=.366+.037*rank-.057*k;
    const feather=(t,v)=>{
      const u=(v-.5)*2, width=(.047+.011*k)*Math.pow(sin(t*pi),.73)*(1-.17*sin(12*pi*t));
      return [-.031+.037*k+.161*sin(pi*t*.65)+.034*k*t+width*u,
        1.258-length*t+.045*u*t,.038+.019*k-.022*u*u+.008*sin(t*tau)];
    };
    const primary=rank===4?((x,y)=>y<1.25-length*.73?0x5cb3bd:silver):silver;
    o.patch(28,8,feather,primary,'metal');
    o.band(t=>feather(t,.5),23,.0067,bright,'gild');
    for(let i=0;i<9;i++)for(const s of sides){
      const t=.077+i*.087;
      o.line([feather(t,.5),feather(t+.092,.5+s*.46)],[.0036,.001],i%3?steel:bright,'metal',3,4);
    }
  }
  o.line([[-.098,1.276,0],[-.06,1.285,.02],[.023,1.193,.045]],.022,silver,'metal');
  for(let i=0;i<rank;i++)trim(o,1.16+i*.033,.061,.028,i%2?brass:silver);
}
function phial(o,rank){
  const h=rank===2?.31:rank===3?.406:.467;
  o.scope([.008,1.241-h*.5,0],[0,0,.165],1,()=>{
    o.oval(O,[.097,h*.49,.096],rank===4?0x95bc9c:rank===3?0x348782:0x1a4636,'lens',O,24);
    o.oval([-.021,.014,.082],[.014,h*.224,.009],patina,'glaze',[0,0,-.052],13);
    for(let k=0;k<4;k++)o.line(arc(20,t=>{
      const a=k*pi/2+(rank===4?1.44*t+.6:.31);
      return [.103*sin(a)*sin(t*pi),-h*.52*cos(pi*t),.103*cos(a)*sin(t*pi)];
    }),rank===4?.011:.009,brass,'gild',20);
    for(const s of sides){
      o.disc([0,h*.435*s,0],.056,.034,bronze,'metal',O,16);
      o.ring([0,h*.387*s,0],.066,.009,bright,'gild',[pi/2,0,0],22);
      if(rank===3)o.ring([0,h*.248*s,0],.09,.012,brass,'metal',[pi/2,0,0],22);
      if(rank===4)o.line(arc(22,t=>[.047+.056*(1-t)*sin(8*t),s*(h*.568+.063*(1-t)*cos(8*t)),.049]),[.014,.008,.002],bright,'gild',22);
      o.line([[0,h*.47*s,0],[-.062-.044*s,h*.56*s,0],[-.104-.044*s,h*.558*s,0]],.022,bronze);
    }
    if(rank===2)o.ring([0,-h*.58,.013],.033,.006,brass);
  });
  for(let i=0;i<rank-1;i++){
    const y=.405+.123*i; trim(o,y,.059,.044,cocoa); o.pin([-.08,y,.059],.014);
  }
}
export default function bars(o,id){
  const [,q,variant='standard']=id.split('_');
  const rank=['','plain','good','fine','excellent'].indexOf(q);
  if(rank<1)throw Error(id);
  const light=variant==='light',resistant=variant==='resistant';
  const color=light?[0,0,0xa9a8a1,0x5a91a7,0xbac5d3][rank]:resistant?[0,0,0x3c6242,0x25736b,0x23545a][rank]:[0,0xa13f2a,0x444755,0x2c394d,enamel][rank];
  // Same pivot and crown as the live animation. The material and relief are individual.
  const rod=(x,y,z)=>sin(92*y+17*z+32*x)+cos(52*x-23*z+y*4.7)>1.68?steel:color;
  o.scope([-.08,0,0],O,1,()=>{
    o.lathe(arc(37,t=>[.117+1.093*t,(light?.041:resistant?.051:.047)+.002*sin(2.6*t)]),rod,'metal',15);
    o.lathe([[-.473,.041],[-.452,.058],[-.439,.059],[.242,.062],[.272,.048]],cocoa,'hide',16);
    for(let k=0;k<11;k++)o.scope([0,-.399+.059*k,0],[.015,0,.152],1,()=>{
      o.lathe([[-.034,.063],[-.026,.068],[.023,.067],[.031,.061]],light?0x1e314b:k%3?0x4c3025:leather,'hide',17);
    });
    o.line(arc(134,t=>[.068*sin(t*tau*11),-.433+.646*t,.068*cos(t*tau*11)]),light?.0053:.0028,light?silver:bronze,light?'metal':'hide',134,5);
  });
  for(const s of sides)o.line([[-.08,-.446,.018*s],[-.079,-.479,.019*s],[-.064,-.518,.023*s],[-.027,-.557,.026*s]],[.031,.029,.018,.007],rank>3?brass:steel,'metal',9,7);
  for(const y of [-.432,.243])trim(o,y,.069,.051,rank>1?brass:iron);
  if(rank>1)trim(o,.3,.061,.031,light?silver:brass);
  o.line([[-.08,1.15,0],[-.08,1.222,0],[-.124,1.35,0],[-.228,1.402,0],[-.345,1.361,0],[-.421,1.253,0],[-.452,1.14,0]],[.048,.054,.053,.05,.043,.022],rank===1?steel:color,'metal',42,16);
  o.scope([-.435,1.193,0],[0,0,-.262],1,()=>{
    o.lathe([[-.063,.013,.032],[-.051,.025,.036],[.036,.044,.045],[.048,.05,.05]],rank===2&&!light?brass:steel,'metal',12);
    if(rank>1)o.ring([0,.04,0],.046,.006,bright,'gild',[pi/2,0,0],18);
  });
  if(light)wing(o,rank);
  else if(resistant)phial(o,rank);
  else if(rank>2)crest(o,rank===4);
  else if(rank===2)trim(o,1.154,.056,.035);
}
