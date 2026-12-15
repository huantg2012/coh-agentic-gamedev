// Families are organized in their art-plate order, never by drop probability.
import { arc, buckle, cos, sin, abs, pi, tau, sides, signPow, rand, sample, lerp, ellipse,
  brass, bright, bronze, iron, black, leather, cocoa, thread, teal, patina, red, ivory, coal, slate, steel } from './sculpt.mjs';
import { O, up, rock, loop, boss, dial, tower, thorn, crack, circle, flat, clay, stone, chalk, timber, bone, glass, felt, rope } from './relic-parts.mjs';

const pieces={
  amber_beetle(o){
    const outline=[[-.43,-.33],[-.386,.192],[.038,.471],[.447,.169],[.318,-.349],[-.292,-.403]];
    o.poly(outline,.149,0x99400a,'glaze',-.055,.041);
    o.poly(outline.map(([x,y])=>[x*.966,y*.966]),.043,0xd18a23,'glaze',.01,.025);
    o.poly(outline,.211,0xe69b28,'glass',.066,.032);
    for(const s of sides){
      for(let k=0;k<3;k++){
        const y=.102-k*.106;
        o.line([[s*.061,y,.072],[s*.158,y+.006,.081],[s*.186,y+(k-1)*.068,.075],[s*.207,y+(k-1)*.133,.081]], [.017,.014,.008,.002],cocoa,'glaze',9);
      }
      o.oval([.053*s,-.061,.092],[.07,.165,.063],0x41221a,'glaze',[0,0,-.072*s]);
      for(const x of [.018,.039,.077,.092])o.line(arc(10,t=>[s*x,-.184+.245*t,.136+.018*sin(t*pi)]),.0025,bronze,'metal',10,4);
      o.line([[.036*s,.187,.071],[.114*s,.251,.067],[.097*s,.303,.066]],.0058,black,'metal');
    }
    o.oval([0,.124,.09],[.106,.071,.071],0x321d18,'glaze');
    o.oval([0,.18,.082],[.057,.042,.047],cocoa,'glaze');
    for(let i=0;i<35;i++){
      const a=tau*rand(i),r=.24+.097*rand(88+i);
      o.pin([r*cos(a),r*sin(a),.069+.048*rand(i+8)],.004+rand(i)*.011,bright,'glass');
    }
    crack(o,[-.265,.298,.204],[-.115,.146,.203]);
  },
  stopped_pocket_watch(o){
    o.scope([.084,-.074,0],O,1,()=>{
      dial(o,O,.38,'clock');
      o.ring([0,0,-.086],.284,.006,brass);
      loop(o,0,.462,0,.114);
      o.disc([0,.377,0],.067,.087,brass,'metal',O,14);
      o.scope([-.369,0,.014],[0,1.182,0],1,()=>{
        o.disc([-.36,0,0],.347,.04,0x936d4c,'metal');
        for(const r of [.346,.297,.204])o.ring([-.36,0,.021],r,.008,brass);
        for(let k=0;k<8;k++){
          const t=tau*k/8;
          o.line([[-.36,0,.023],[-.36+.184*cos(t),.184*sin(t),.024]],.005,bronze);
        }
        o.disc(O,.028,.182,brass,'metal',O,12);
      });
    });
  },
  sealed_hourglass(o){
    for(const s of sides){
      o.disc([0,s*.419,0],.324,.071,timber,'hide',O,28);
      for(const k of [.391,.451])o.ring([0,s*k,0],.306,.016,brass,'metal',up);
      o.disc([0,s*.459,0],.243,.015,cocoa,'hide',O,30);
    }
    const side=[[-.395,.125],[-.32,.201],[-.213,.214],[-.12,.128],[-.042,.041],[0,.023]];
    o.lathe([...side,...side.slice(0,-1).reverse().map(([y,r])=>[-y,r])],0xddcaac,'glass',36);
    o.lathe([[-.391,.146],[-.3,.192],[-.227,.196],[-.21,.183],[-.156,.046],[-.156,.001]],bone,'stone',26);
    o.lathe([[.027,.024],[.137,.121],[.181,.17],[.181,.001]],0xc59b61,'stone');
    for(let k=0;k<3;k++)o.scope([.273*sin(tau*k/3+pi),0,.273*cos(tau*k/3+pi)],O,1,()=>{
      o.lathe([[-.401,.054],[-.324,.051],[-.295,.033],[-.081,.029],[-.03,.048],[.03,.048],[.071,.029],[.272,.032],[.331,.054],[.391,.055]],0x724930,'hide',13);
      for(const y of [-.321,-.054,.054,.321])o.ring([0,y,0],.048,.008,brass,'metal',up,14);
    });
    for(let i=0;i<14;i++)rock(o,[.188*sin(i),-.353+.084*rand(i),.197*cos(i)],[.062,.082,.063],ivory,'stone',i,0);
  },
  brass_monocle(o){
    o.scope([.09,.143,0],[0,0,-.373],1,()=>{
      o.ring(O,.303,.032,brass,'metal',[0,0,1.04],49,tau-.432);
      o.ring([0,0,.01],.274,.011,bronze,'metal',[0,0,1.031],46,tau-.418);
      const lens=ellipse([0,0],[.274,.274],37,1.046,tau+.607);
      o.poly([...lens,[.13,.116]],.04,0x85a6ae,'glass',0,.008);
      o.line([[-.227,.119,.035],[-.159,.186,.038],[-.06,.25,.027]],[.006,.017,.003],ivory,'glaze');
      o.line([[0,-.303,0],[0,-.404,0],[-.014,-.53,0],[.015,-.666,.009],[.017,-.69,0]],[.067,.034,.053,.046,.019],bronze,'metal',23,12);
      for(const y of [-.35,-.397,-.641])o.ring([0,y,0],.055,.009,bright,'gild',up,18);
    });
  },
  milky_fish_eye(o){
    o.scope(O,[.016,.17,.26],1,()=>{
      o.oval(O,[.441,.329,.286],0xbfa591,'glaze',O,36);
      o.oval([.107,0,.242],[.176,.192,.07],0x62513c,'lens');
      o.oval([.119,.003,.305],[.11,.131,.03],black,'lens');
      o.pin([.062,.064,.347],.022,ivory,'glaze');
      for(let j=0;j<19;j++){
        const a=j*2.4;
        const vein=t=>{
          const x=.089+.455*cos(a)*t+.016*sin(17*t),y=.321*sin(a)*t;
          return [x,y,.287*Math.sqrt(Math.max(0,1-(x/.442)**2-(y/.33)**2))];
        };
        o.line(arc(16,t=>vein(.48+t*.36)),.0029,0x804133,'hide',16,4);
      }
      for(const s of sides)for(let k=0;k<3;k++){
        const skin=(u,v)=>{
          const a=u*pi, h=s*(.42+.22*k+(1.1-v*.99)*.63+.074*cos(12*a));
          return [.474*cos(a),.375*sin(h)*sin(a),.345*cos(h)*sin(a)];
        };
        o.patch(36,8,skin,k%2?bone:ivory,'glass',s<0);
        o.band(t=>skin(t,1),29,.006,bone,'glaze');
      }
    });
  },
  doorless_lantern(o){
    const r=.302;
    o.lathe([[-.489,.001],[-.488,.308],[-.412,.303],[-.401,.257]],iron,'metal',6);
    o.lathe([[.197,r],[.239,.341],[.269,.311],[.393,.104],[.423,.098],[.431,.001]],bronze,'metal',6);
    for(let i=0;i<6;i++){
      const a=tau*(i+.5)/6;
      const p=y=>[sin(a)*r,y,cos(a)*r];
      o.line([p(-.454),p(.265)],.025,bronze,'metal',1,8);
      const sheet=(u,v)=>{
        const t=lerp(a,a+tau/6,u),h=(.426+.016*cos(19*t))*(2*v-1);
        return [sin(t)*.289,.625*h-.111,cos(t)*.289];
      };
      if(i!==5)o.patch(6,5,sheet,0x51433a,'metal');
      else for(const s of sides)o.patch(23,3,(u,v)=>[(u-.5)*.282,s*(.281-v*(.039+.062*rand(Math.floor(u*22))))-.107,.271],bronze,'metal',s>0);
      o.pin(p(.179),.014);
    }
    loop(o,0,.493,0,.148);
    o.lathe([[-.418,.127],[-.217,.114],[-.189,.073],[-.168,.045],[-.151,.002]],bronze,'metal',19);
    o.line([[0,-.166,0],[.017,-.07,0]],.025,black,'linen');
  },
  salted_vial(o){
    const bottle=[[-.443,.01],[-.441,.322],[-.39,.379],[.053,.382],[.146,.329],[.222,.166],[.244,.119],[.301,.121],[.308,.152],[.356,.155],[.361,.109]];
    o.lathe(bottle,0x729797,'glass',40,.41);
    o.lathe([[-.421,.002],[-.379,.333],[-.192,.349],[-.191,.001]],0xb69b77,'stone',37,.35,([x,y,z])=>[x,y>-.22?y+x*.359:y,z]);
    o.disc([0,.381,0],.127,.151,0x8e623b,'hide',O,19,.14);
    o.ring([0,.31,0],.148,.017,brass,'metal',up,22);
    for(let i=0;i<51;i++){
      const t=i/50,r=.019+rand(99+i)*.023;
      rock(o,[.116+.176*t+.038*sin(11*i),.309-.167*t+.038*cos(9*i),.082+.155*t+.047*sin(4*i)],
        [r,r*.84,r*.92],i%3?ivory:chalk,'stone',i,0);
    }
    o.line([[-.32,-.334,.194],[-.315,.043,.194],[-.246,.144,.16]],[.004,.011,.002],ivory,'glaze');
  },
  bone_clasp_mask(o){
    const band=(t,v)=>{
      const a=tau*t;
      return [.461*sin(a),-.212-.126*cos(a)+v*(.416+.057*cos(a))+.016*sin(11*a+v),.284*cos(a)+.067*abs(cos(a))**21];
    };
    o.patch(58,19,band,0x635049,'hide',false,true);
    o.band(t=>band(t,1),53,.014,leather,'hide');
    o.seam(t=>band(t,.946),38,.007,rope);
    for(let k=0;k<3;k++)o.band(u=>[(u-.5)*(.631-.08*k),.062-.103*k-.176*abs(u-.5),.363-.234*abs(u-.5)],21,.014,bone,'stone');
    for(const s of sides)o.scope([s*.389,.004,.168],[0,.91*s,0],1,()=>{
      o.disc(O,.094,.046,bone,'stone',undefined,18);
      for(const q of sides)o.line([[-.043,q*.051,.027],[.043,-q*.051,.028]],.009,cocoa,'hide',2);
    });
  },
  lead_fastened_breastplate(o){
    const vest=(u,v)=>{
      const a=u*tau,r=.392+.038*v+.031*sin(v*3*pi);
      return [r*sin(a),-.429+.789*v+.042*sin(9*a)*(1-v)**4+.086*abs(sin(a))*v**4,.224*cos(a)];
    };
    o.patch(46,14,vest,0x575154,'metal',false,true);
    for(const s of sides)o.band(t=>[s*(.299+.02*sin(t*pi)),.284+.179*sin(t*pi),.183*cos(t*pi)],15,.051,leather,'hide');
    const strap=t=>[.417*sin((t-.5)*pi*1.07),.033+.214*t,.256*cos((t-.5)*pi*1.07)];
    for(const s of sides){
      o.line(arc(22,t=>[.416*sin(t*tau),.31+.061*sin(t*tau)**2,.225*cos(t*tau)]),.014,s===1?steel:iron,'metal',30);
      o.line([[s*.325,.304,.156],[s*.4,.155,.079],[s*.378,-.127,.121],[s*.281,-.361,.149]],.016,bronze,'metal');
      for(let i=0;i<4;i++)boss(o,s*.318,.27-i*.14,.141,.023,brass);
    }
    o.patch(23,2,(u,v)=>{const [x,y,z]=strap(u);return [x,y+(v-.5)*.148,z];},leather,'hide');
    for(const v of [-.061,.061])o.seam(t=>{const [x,y,z]=strap(t);return[x,y+v,z+.004];},18,.0069,thread);
    o.scope([.165,.182,.256],[0,.18,.26],1,()=>buckle(o,0,0,0,.241,.199,steel));
    for(let i=0;i<8;i++)rock(o,[-.267+.087*cos(i),-.323+.127*sin(i),.183],[.067,.086,.033],i%2?felt:bone,'linen',i,0);
  },
  split_heel_boot(o){
    // Toe, welt and broken heel use independent profiles to leave the heel crack open.
    const foot=[[-.301,.174,.43,0,.063],[-.271,.197,.424,0,.071],[-.177,.201,.401,0,.066],[-.123,.183,.31,0,.021],[.036,.17,.241,0,-.075],[.199,.15,.188,0,-.135],[.434,.187,.191,0,-.156],[.444,.159,.178,0,-.149],[.317,.146,.154,0,-.133]];
    o.lathe(foot,0x53362c,'hide',38,.811,([x,y,z],a,t)=>[x+.014*sin(4*pi*t)*cos(a),y+.017*sin(3*a)*t,z]);
    o.lathe([[-.36,.211,.45,0,.078],[-.292,.21,.45,0,.078],[-.283,.201,.445,0,.078]],cocoa,'hide',37,.693,([x,y,z])=>[x,y-.046*Math.max(0,z),z]);
    for(const s of sides){
      o.box([s*.094,-.399,-.239],[.152,.132,.236],leather,'hide',.026,[0,.04*s,.056*s]);
      o.band(t=>[s*.128,-.114+.524*t,.226-.241*t+.055*t*t],24,.014,timber,'hide');
    }
    for(let i=0;i<5;i++)for(const s of sides){
      const y=-.071+.085*i,z=.212-.039*i;
      o.ring([s*.102,y,z],.025,.008,brass,'metal',O,14);
      o.line([[s*.102,y,z+.011],[0,y+.021,z+.04],[-s*.102,y+.077,z-.026]],.008,rope,'linen',6);
    }
    o.seam(t=>[.199*cos(pi*t),-.287,.066+.418*sin(pi*t)],21,.004,thread);
  },
  coiled_tape_measure(o){
    o.scope([-.108,.048,0],O,1,()=>{
      o.disc(O,.344,.194,bronze,'metal');
      for(const s of sides){
        o.disc([0,0,s*.103],.316,.022,0x58493c,'metal');
        o.ring([0,0,s*.128],.322,.018,brass);
        o.pin([0,0,s*.118],.072,bronze);
        for(let i=0;i<6;i++)boss(o,.256*sin(tau*i/6),.256*cos(tau*i/6),s*.129,.017);
      }
      const tape=(u,v)=>{
        const [x,y]=sample([[.088,-.259],[.222,-.316],[.35,-.31],[.59,-.224],[.651,-.261],[.602,-.422],[.41,-.411],[.112,-.335]],u);
        return [x,y+.018*sin(tau*u),.162*(v-.5)];
      };
      o.patch(42,4,tape,rope,'linen');
      for(const v of [0,1])o.band(t=>tape(t,v),42,.009,bronze,'hide');
      o.box([.131,-.315,0],[.148,.063,.204],brass,'metal',.011,[0,0,.35]);
      for(let i=0;i<23;i++)o.line([tape(i/23,.05),tape(i/23,i%4?.27:.56)],.0046,bright,'gild',1,4);
    });
  },
  hollow_loom_shuttle(o){
    const hull=[[-.621,0],[-.39,.137],[-.26,.174],[.29,.164],[.439,.109],[.62,0],[.354,-.142],[.113,-.172],[-.247,-.162],[-.434,-.11]];
    o.poly(hull,.125,timber,'hide',0,.022,[flat(0,0,.273,.104)]);
    o.poly([[.332,.149],[.619,0],[.331,-.146],[.369,0]],.155,brass,'metal',0,.014);
    for(const s of sides){
      o.pin([.42,.025*s,.099],.016);
      for(let k=0;k<3;k++)o.line(arc(25,t=>[(t-.5)*.7,s*(.112+.015*k+.008*sin(t*9)),.086]),.003,cocoa,'hide',25,4);
    }
  }
};
export default function relic(o,id) {
  if(!pieces[id])throw Error('Missing '+id);
  pieces[id](o);
}
