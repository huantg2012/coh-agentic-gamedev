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
  },
  gray_felt_glove(o){
    o.scope(O,[.04,0,-.157],1,()=>{
      const palm=[[-.39,.196,.103],[-.181,.246,.12],[-.026,.256,.14],[.222,.271,.125],[.326,.238,.129],[.407,.164,.075],[.456,.077,.046],[.466,.001,.001]];
      o.lathe(palm,felt,'linen',27,.83,([x,y,z])=>[x+.037*y,y,z+.011*sin(16*x-12*y)]);
      o.line([[-.157,-.254,.031],[-.229,-.081,.061],[-.294,.027,.061],[-.327,.134,.052],[-.341,.158,.052],[-.341,.183,.055]],[.1,.108,.091,.083,.055,.003],felt,'linen',21,16);
      o.oval([-.317,.104,.053],[.079,.087,.079],felt,'linen');
      o.band(t=>[.252*cos(pi*t),-.068+.037*sin(t*tau),.136*sin(pi*t)],19,.012,leather,'hide');
      o.seam(t=>[.251*cos(pi*t),-.048+.037*sin(t*tau),.138*sin(pi*t)],21,.0054,bone);
      o.oval([0,-.349,0],[.256,.128,.146],stone,'linen');
      for(let i=0;i<84;i++){
        const a=tau*rand(i+2),p=[.252*sin(a),-.375+.143*rand(319+i),.158*cos(a)];
        o.line(arc(11,t=>[p[0]+.027*sin(t*12+a),p[1]+.034*cos(t*12+a),p[2]+.031*t]),.009,i%2?rope:bone,'linen',13,4);
      }
      o.oval([0,-.431,0],[.18,.041,.097],cocoa,'soot');
    });
  },
  scorched_scarf(o){
    for(let k=0;k<3;k++)o.scope([0,.272+.046*k,0],[.31+.1*k,.1,-.189+.183*k],1,()=>{
      o.lathe([[-.102,.281],[-.047,.304],[.083,.293],[.102,.274],[.092,.201],[-.099,.203]],k===2?0x796049:0x664a38,'linen',46,1,([x,y,z],a)=>[x,y+.018*sin(4*a),z]);
      for(let i=0;i<4;i++)o.band(t=>[.302*sin(t*tau),-.048+i*.032+.018*sin(4*t*tau),.302*cos(t*tau)],42,.006,i===2?rope:timber,'linen');
    });
    for(const s of sides){
      const f=(u,v)=>[s*(.106+.169*v)+.236*(u-.5),.318-v*(s<0?.84:.661)+.123*(u-.5)+.039*rand(23+Math.floor(u*23))*v**4,.141+.107*cos(v*3)+.031*cos(11*u+3*v)];
      o.patch(37,20,f,(x,y)=>y<-.344+.081*sin(47*x)?cocoa:0x80614a,'linen',true);
      for(let i=0;i<21;i++){
        const u=(i+.5)/21,p=f(u,1);
        o.band(t=>f(u,t*.84+.16),18,.0036,i%4?rope:bone,'linen');
        o.line([p,[p[0]+.016*sin(i),p[1]-.017-.074*rand(i),p[2]+.02*sin(i)]],.005,i%3?cocoa:bronze,'linen',2,4);
      }
    }
  },
  unlined_coat(o){
    for(let k=0;k<3;k++)o.box([0,-.068+k*.035,.071*k-.132],[.743,.687,.147],k===1?bone:felt,'linen',.061,[.01,.014,.04*k]);
    for(const s of sides){
      o.line([[.249*s,.242,-.013],[.379*s,.201,.011],[.388*s,-.131,.056],[.273*s,-.23,.118]],[.117,.12,.115,.1],0x655040,'linen',22,13);
      o.scope([s*.314,-.17,.151],[.52,-.51*s,0],1,()=>{
        o.ring(O,.091,.017,rope,'linen',O,18);
        o.disc([0,0,-.013],.084,.01,cocoa,'hide');
      });
      o.poly([[s*.193,.359],[s*.034,.288],[-s*.012,-.113],[s*.212,.189],[s*.144,.204],[s*.266,.287]],.043,s===1?0x85684c:0x604634,'linen',.125,.01);
    }
    o.poly([[-.308,-.328],[.326,-.272],[.3,.11],[.16,.156]],.056,0x6d5541,'linen',.104,.013);
    o.box([.192,-.143,.166],[.236,.124,.038],leather,'hide',.017,[0,0,-.126]);
    o.seam(t=>[.085+.201*t,-.177-.024*t,.192],11,.004,thread);
    boss(o,-.047,-.082,.177,.043);
  },
  split_tongue_bell(o){
    loop(o,0,.357,0,.092);
    const shape=[[-.222,.356],[-.194,.321],[-.157,.294],[.127,.201],[.23,.17],[.254,.129],[.273,.001]];
    const skew=([x,y,z],a,v)=>[x,y+.018*cos(a*10)*(1-v)**3,z];
    o.lathe([...shape].reverse().map(([y,r])=>[y-.012,r*.91]),0x57422f,'metal',43,1,skew);
    o.lathe(shape,0xad7436,'metal',43,1,skew);
    o.band(t=>[.346*sin(t*tau),-.218+.018*cos(10*t*tau),.346*cos(t*tau)],48,.018,bright);
    for(const s of sides){
      o.line([[0,.194,0],[0,-.121,0],[s*.049,-.281,.014],[s*.067,-.35+.034*s,.068]],[.024,.031,.046,.018],bronze,'metal',14);
    }
    o.ring([0,.21,0],.187,.011,brass,'metal',up,28);
    o.line([[.05,-.221,.344],[.083,-.101,.26],[.041,-.065,.259],[.061,.04,.222],[.021,.121,.205]],.005,cocoa,'hide');
  },
  crooked_clay_whistle(o){
    const shape=[[-.443,.002],[-.402,.142],[-.341,.236],[-.218,.302],[-.111,.304],[.023,.247],[.144,.138],[.231,.088,.084,.021],[.358,.076,.078,.105],[.449,.094,.084,.144],[.454,.068,.064,.146],[.353,.058,.057,.106]];
    const fn=(u,v)=>{
      const [y,x,z=x,dx=0]=sample(shape.map(([h,r,d=r,t=0])=>[h,r,d,t]),v);
      return [dx+x*sin(tau*u),y,z*cos(tau*u)];
    };
    o.patch(48,33,fn,(x,y,z)=>y*1.92+sin(7*x+2*y)*.43+sin(13*z)*.23>-.4?ivory:clay,'glaze',false,true);
    o.disc([.115,.375,0],.046,.04,cocoa,'hide',O);
    o.scope([-.056,-.101,.289],[-.27,-.246,0],1,()=>{
      o.disc(O,.079,.021,black,'soot');o.ring([0,0,.011],.081,.011,bone,'stone');
    });
    for(let k=0;k<5;k++)o.line(arc(11,t=>fn(.128*k-.3+.012*sin(t*17.6+k),.28+t*.29)),.002,bronze,'hide',12,4);
  },
  missing_tooth_music_box(o){
    o.box([-.043,-.18,0],[.719,.369,.458],timber,'hide',.027);
    o.box([-.043,.006,0],[.633,.025,.398],black,'soot',.011);
    for(const z of [-.194,.204])for(const x of [-.377,.29])o.box([x,-.171,z],[.068,.37,.069],bronze,'metal');
    o.scope([-.043,.212,-.262],[-.462,0,0],1,()=>{
      o.box(O,[.721,.459,.082],timber,'hide',.033);
      o.box([0,0,.038],[.646,.384,.036],cocoa,'hide');
      for(const x of [-.309,.309])o.line([[x,-.188,.065],[x,.189,.065]],.012,brass);
    });
    o.disc([-.062,.044,.01],.097,.565,bronze,'metal',[0,0,pi/2],26);
    for(let i=0;i<21;i++){
      const x=-.328+i*.026;
      o.ring([x,.041,.01],.095,.0059,brass,'metal',[0,pi/2,0],17);
      if(![3,4,11,17].includes(i))o.line([[x,.02,.209],[x,.074,.091],[x,.137,.036]],.0086,bright,'gild',4,5);
    }
    o.line([[.224,.043,0],[.39,.034,0],[.41,.186,0],[.527,.179,0]],.017,brass);
    o.oval([.535,.179,0],[.044,.043,.042],bronze,'metal');
    for(let i=-4;i<=4;i++)o.line([[0,-.274,.243],[.021*i,-.24,.248],[.049*i,-.117-.006*i*i,.243]],[.013,.007,.011],brass);
    o.ring([0,-.233,.256],.054,.01,brass);
  },
  crooked_hook_needle(o){
    o.line([[.014,-.55,0],[.004,-.191,0],[0,.229,0],[.004,.39,0],[.073,.496,0],[.193,.461,0],[.228,.358,0],[.172,.302,0]],[.001,.037,.068,.041,.044,.032,.016,.003],steel,'metal',41,7);
    for(let k=0;k<4;k++)o.ring([0,.179+k*.027,0],.063,.014,rope,'linen',[1.39,0,.014],16);
    o.line([[0,.223,.061],[.084,.161,.044],[.048,-.026,.064],[.066,-.179,.034]],.012,rope,'linen');
    o.line([[0,-.506,.009],[0,-.117,.066],[0,.1,.044]],[.001,.006,.001],ivory,'gild');
  },
  wooden_thread_spool(o){
    o.scope(O,[0,.23,pi/2],1,()=>{
      o.disc(O,.197,.751,timber,'hide',O);
      for(const s of sides){
        o.disc([0,s*.356,0],.35,.068,timber,'hide',O,17);
        o.ring([0,s*.39,0],.284,.009,bronze,'hide',up);
        o.disc([0,s*.41,0],.073,.037,bronze,'metal',O,17);
      }
      for(let i=0;i<3;i++)o.line(arc(308,t=>{
        const a=tau*16*t+i*2.094,r=.25+.011*cos(a*7+1.53*i);
        return [r*sin(a),.313-.628*t+.01*sin(7*a),r*cos(a)];
      }),.016,i===0?bone:rope,'linen',320,5);
      o.line([[.027,-.132,.234],[.052,-.303,.344],[.033,-.366,.346],[.123,-.393,.289]],.022,rope,'linen');
    });
  },
  double_clasp_strap(o){
    const strap=(u,v)=>{
      const a=pi*(.045+.91*u);
      return [-.409*cos(a),.17-.452*sin(a),.193*(v-.5)+.06*sin(2*a)];
    };
    for(const v of [0,1]){
      o.band(t=>strap(t,v),28,.018,bronze,'hide');
      o.seam(t=>strap(t,.067+v*.866),25,.0062,thread);
    }
    o.patch(33,7,strap,0x583320,'hide');
    o.box([-.401,.113,.023],[.057,.198,.224],leather,'hide',.027);
    o.scope([-.409,.206,.109],[0,-.31,0],1,()=>buckle(o,0,0,0,.244,.234));
    o.ring([.39,.204,0],.119,.024,brass);
    o.box([.39,.071,.014],[.143,.192,.194],leather,'hide',.043);
    boss(o,.39,.082,.122,.044);
    for(let i=1;i<7;i++)o.pin(strap(i/7,1),.0095);
  },
  lead_type_stamp(o){
    o.box([0,-.109,0],[.77,.344,.376],0x605854,'metal',.069);
    const grip=arc(21,t=>[.181*cos(pi*t),.083+.271*sin(pi*t),0]);
    o.line(grip,.074,0x675e55,'metal',23,13);
    for(let i=0;i<4;i++){
      o.box([-.244+i*.155,-.291,.017],[.126,.048,.268],steel,'metal');
      for(const z of [-.087,0,.087])o.box([-.244+i*.155,-.326,z],[.093,.026,.046],iron,'metal',.009);
    }
    crack(o,[-.105,.036,.191],[.07,-.18,.192]);
    o.line([[-.28,-.154,.19],[-.19,-.13,.19],[-.116,-.127,.19],[-.12,-.061,.19]],[.007,.004,.003,.001],cocoa,'hide');
  },
  broken_eye_scale_weight(o){
    o.lathe([[-.406,.001],[-.401,.286],[-.343,.342],[-.19,.359],[.004,.31],[.156,.174],[.263,.111],[.277,.01]],0x685548,'metal',19,.86,([x,y,z],a,v)=>[x+.025*cos(3*a),y+.138*x*(1-v),z+.013*sin(6*a)]);
    o.ring([0,.308,0],.117,.051,0x725039,'metal',[0,0,1.4],23,tau-.729);
    o.ring([0,-.323,0],.335,.005,brass,'metal',[1.52,0,.142],28);
  },
  waterlogged_spine(o){
    for(let i=-1;i<=1;i++)o.scope([.283*i,-.051*abs(i),.027*i],[.102*i,.143*i,-.21*i],1,()=>{
      o.lathe([[-.124,.144,.19],[-.084,.108,.164],[.002,.112,.156],[.11,.147,.18]],bone,'stone',17,.689,([x,y,z],a)=>[x,y+.013*sin(3*a),z]);
      o.line([[-.11,.007,.126],[-.131,.126,.185],[0,.184,.212],[.122,.141,.168],[.101,.005,.121]],[.054,.048,.068,.042,.051],bone,'stone',17,8);
      o.line([[0,.057,.18],[0,.191,.152],[.027*i,.327-.095*abs(i),.055]],[.079,.045,.031],chalk,'stone',6,7);
      for(const s of sides)rock(o,[s*.13,.003,.072],[.069,.119,.099],0xae9674,'stone',i+s,1);
      o.oval([0,-.027,.143],[.104,.09,.046],0x76533c,'soot');
      for(const s of sides)o.line([[.098*s,.038,.115],[.168*s,.12,.084],[(.213+.044*abs(i))*s,.134-.047*s*i,.043]],[.077,.039,.022],bone,'stone',8,6);
    });
  },
  silver_back_hand_mirror(o){
    o.scope([.031,.136,0],[0,0,-.173],1,()=>{
      o.oval(O,[.271,.334,.043],0x77838a,'lens',O,35);
      const rim=arc(48,t=>[.271*sin(t*tau),.338*cos(t*tau),0]);
      o.line(rim,.033,0xbab6ab,'metal',50,9);
      o.band(t=>[.247*sin(t*tau),.322*cos(t*tau),.021],51,.011,brass);
      o.line([[0,-.306,0],[0,-.431,0],[0,-.559,0],[0,-.678,0]], [.086,.033,.056,.071,.023],0xc1ab8a,'metal',24,11);
      for(const s of sides){
        o.line([[0,-.388,.028],[s*.055,-.291,.064],[s*.126,-.321,.021]],.014,brass);
        o.line([[0,.307,0],[s*.037,.385,0],[s*.064,.369,0],[s*.033,.346,.014]],.012,brass);
        for(let k=1;k<4;k++)o.line([[0,-.318,.052],[s*.031*k,-.251,.052]],.009,ivory,'glaze',2);
      }
      o.scope(O,[0,pi,0],1,()=>{
        o.oval(O,[.246,.316,.052],steel,'metal');
        tower(o,0,-.089,.061,.227);
        for(const s of sides)for(let k=0;k<4;k++)o.line(arc(14,t=>{
          const d=.054*(1-t);
          return [s*(.156+d*cos(t*tau)),-.144+k*.096+d*sin(t*tau),.048];
        }),.009,bright,'gild',14);
      });
    });
  },
  empty_photo_frame(o){
    const outer=[[-.411,.441],[.411,.441],[.411,-.218],[.336,-.213],[.353,-.267],[.254,-.317],[.234,-.441],[-.411,-.441]];
    const inner=[[-.344,.366],[.344,.366],[.344,-.161],[.292,-.161],[.192,-.281],[.177,-.366],[-.344,-.366]];
    o.poly(outer,.081,timber,'hide',0,.01,[inner]);
    o.poly(inner,.036,0xdec5a1,'linen',-.005,.004);
    for(const [k,edge] of [inner,outer].entries())edge.forEach(([x,y],i)=>{
      const [u,v]=edge[(i+1)%edge.length];o.line([[x,y,.049],[u,v,.049]],k?.012:.008,brass,'gild',1,6);
    });
    for(const s of sides){
      for(const a of [1,-1])if(a!==-1||s!==1)boss(o,s*.381,.401*a,.062,.026);
      for(let i=0;i<4;i++)o.line([[0,.416,.053],[s*.071,.537,.047],[s*(.112+.069*i),.423,.049]],[.018,.014,.005],bright,'gild',10);
    }
    o.box([0,-.16,-.162],[.163,.568,.045],timber,'hide',.022,[-.429,0,0]);
    o.box([0,.11,-.058],[.194,.082,.046],bronze,'metal');
  },
  inverted_face_mask(o){
    const face=(u,v)=>{
      const a=1.27*(2*u-1),d=.11+.323*(1-v)**.53;
      return [d*sin(a),.472-.963*v+.061*cos(a*2)*(1-v)**6,.252*cos(a)*(.9+.1*v)];
    };
    o.patch(42,30,face,0xbc9c79,'stone',true);
    for(const s of sides){
      o.scope([s*.116,-.193,.221],[0,.386*s,-.086*s],1,()=>{
        o.oval(O,[.078,.043,.013],cocoa,'soot');
        for(const a of sides)o.line([[-.081,0,0],[0,.049*a,.021],[.081,0,0]],[.004,.013,.004],bone,'stone');
      });
      o.ring([s*.322,.219,.111],.048,.019,bronze,'metal',[0,s*.9,0]);
      o.line([[s*.315,.238,.122],[s*.414,.144,.053],[s*.381,-.076,-.046],[s*.439,-.129,-.071]],[.028,.025,.017,.003],leather,'hide',14);
    }
    o.line([[0,-.118,.238],[0,.043,.269],[0,.098,.306],[0,.126,.261]],[.026,.051,.065,.028],bone,'stone',12,14);
    for(const s of sides)o.line([[-.179,.316,.212],[0,.308+s*.033,.271],[.179,.316,.212]],[.003,.021,.003],bone,'stone',14);
    o.line([[-.148,.31,.236],[0,.307,.269],[.148,.312,.232]],.005,cocoa,'hide');
  },
  blind_needle_compass(o){
    o.scope([0,-.202,.056],[-1.14,0,0],1,()=>{
      dial(o,O,.391,'compass');
      o.ring([0,0,.031],.391,.009,brass,'gild',O,8);
      o.box([0,-.383,0],[.147,.076,.126],brass,'metal');
      o.disc([0,.377,0],.042,.319,brass,'metal',[0,0,pi/2],12);
    });
    o.scope([0,.256,-.344],[-.347,0,0],1,()=>{
      o.disc(O,.381,.063,bronze,'metal',undefined,8);
      o.disc([0,0,.025],.344,.026,iron,'metal',undefined,8);
      for(let k=0;k<8;k++){
        const a=k*pi/4,r=k%2?.135:.25;
        o.line([[0,0,.041],[r*cos(a),r*sin(a),.041]],[.034,.001],0x9e733d,'gild',3,4);
      }
      o.ring([0,0,.045],.351,.011,brass,'metal',O,8);
      o.pin([0,0,.046],.04);
    });
    o.line([[-.148,-.043,-.262],[0,-.041,-.268],[.148,-.043,-.262]],.043,brass);
  },
  creased_negative(o){
    const film=(u,v)=>{
      const x=u-.5;
      return [x,.607*(v-.5)+.049*sin(tau*u),.129*sin(6.55*u)+.075*abs(x)+.063*v*v];
    };
    o.patch(59,22,(u,v)=>film(u,.126+.747*v),(x,y)=>y<-.054+.03*cos(17*x)+.03*sin(x*11)?0x473631:0x9b755c,'glaze');
    for(let k=0;k<2;k++){
      const rim=(u,v)=>film(u,k?.873+.127*v:.127*v);
      o.patch(39,4,rim,0x453126,'hide');
      for(let i=0;i<15;i++){
        const point=film(.031+.067*i,k?.943:.057);
        o.box(point,[.028,.044,.006],stone,'glaze',.004,[0,-.65*cos((.031+.067*i)*6.55),.027]);
      }
    }
    o.band(v=>film(.577,v),17,.009,bronze);
    o.poly([[.345,.231],[.482,.064],[.328,.104]],.012,bone,'linen',.104,.006);
  },
  one_eyed_puppet_head(o){
    const shape=[[-.381,.219,.179],[-.354,.321,.246],[-.289,.374,.251],[.209,.397,.269],[.366,.367,.217],[.417,.294,.161],[.423,.001,.001]];
    o.lathe(shape,(x,y,z)=>sin(62*x+2*y+z)>.21?0x996238:0x855031,'hide',35,.49);
    o.disc([0,-.429,0],.142,.176,timber,'hide',O,19);
    o.disc([0,-.522,0],.094,.016,cocoa,'soot',O,20);
    o.oval([-.115,.093,.239],[.169,.133,.081],0x37241c,'soot');
    o.oval([-.117,.081,.269],[.148,.101,.081],ivory,'glaze');
    o.oval([-.095,.092,.336],[.072,.076,.029],0x322621,'lens');
    o.pin([-.124,.13,.367],.016,ivory,'glaze');
    for(const s of sides)o.line([[-.285,.092,.265],[-.113,.093+s*.119,.303],[.041,.099,.271]],[.007,.041,.016],timber,'hide',18,9);
    for(const x of [-.245,-.106,.09,.256]){
      const y=x>0?-.32:-.132;
      crack(o,[x,y,.263],[x+.013,y+.223,.264]);
    }
  },
  cold_ash_pipe(o){
    o.scope([-.273,-.126,0],[.15,0,.28],1,()=>{
      o.lathe([[-.217,.001],[-.192,.147],[-.065,.198],[.193,.233],[.211,.207],[.214,.155],[.02,.141],[-.043,.001]],0x6c5443,'stone',29);
      o.ring([0,.189,0],.219,.017,bronze,'metal',up);
      o.disc([0,.067,0],.147,.01,0x64615d,'stone',O);
      for(let i=0;i<30;i++){
        const t=i*2.4,r=.138*rand(i);
        rock(o,[r*sin(t),.083+.051*rand(i+47),r*cos(t)],[.032,.025,.03],i%3?0x857f72:0xc7bfb1,'stone',i,0);
      }
    });
    o.line([[-.24,-.215,0],[-.009,-.18,0],[.109,-.062,0],[.275,.276,0],[.417,.351,0],[.527,.354,0]],[.126,.088,.061,.046,.038,.043],0x4f2f20,'glaze',30,11);
    o.ring([.079,-.116,0],.077,.012,brass,'metal',[1.6,-.626,0],20);
  },
  ceramic_charcoal_box(o){
    o.lathe([[-.332,.001],[-.31,.311],[-.265,.399],[.008,.419],[.033,.413],[.032,.371],[-.192,.351]],0xb4a38c,'glaze',36,.531);
    for(let i=0;i<21;i++){
      const a=i*2.406,r=.29*rand(i);
      rock(o,[r*cos(a),-.066+.093*rand(i+55),r*sin(a)],[.092,.087,.12],i%3?coal:0x403632,'stone',i,1);
    }
    o.scope([0,.127,-.076],[-.31,0,.113],1,()=>{
      o.lathe([[-.047,.389],[-.032,.416],[.044,.383],[.087,.243],[.093,.002]],ivory,'glaze',34,.64);
      o.ring([0,.105,0],.071,.015,bronze);
    });
    o.line(arc(27,t=>[.448*cos(t*pi),-.083+.591*sin(t*pi),-.071*sin(pi*t)]),.023,brass,'metal',28);
    for(const s of sides)o.disc([.427*s,-.083,0],.059,.061,brass,'metal',[0,0,pi/2]);
    crack(o,[.053,.027,.421],[.113,-.281,.396]);
  },
  frosted_furnace_core(o){
    o.disc([0,-.335,0],.412,.091,iron,'metal',O,12);
    for(let i=0;i<6;i++)o.scope(O,[0,i*pi/3+.513,0],1,()=>{
      o.box([0,.009,.206],[.147,.709,.177],0x52392d,'metal',.043);
      o.box([0,-.334,.343],[.188,.114,.291],iron,'metal',.041);
      o.disc([0,-.28,.412],.045,.016,black,'soot',O);
      o.ring([0,-.276,.412],.052,.009,bronze,'metal',up,17);
      for(let k=0;k<21;k++)rock(o,[(rand(k)-.5)*.114,.33-.03*k,.117],[.052,.058,.056],k%4?ivory:0xb9d2d4,'glaze',i+k,0);
    });
  },
  brass_back_buckle(o){
    const path=[[-.356,-.335],[-.341,-.054],[-.221,.032],[.217,.032],[.351,-.056],[.363,-.332],[.257,-.406],[-.269,-.406]];
    o.poly(path,.088,0xb27936,'metal',0,.024,[circle(-.167,-.222,.087),circle(.167,-.222,.087)]);
    o.box([0,.132,0],[.457,.557,.163],leather,'hide',.057);
    o.line(arc(18,t=>[t*.422-.211,.124+.008*sin(t*36),.104]),.019,rope,'linen',23);
    for(const s of sides)o.seam(t=>[s*.188,-.063+t*.426,.083],9,.0071,thread);
    o.line([[0,.181,.061],[0,.061,.145],[0,-.226,.097]],[.043,.046,.01],brass,'metal',11);
    o.disc([0,.133,0],.04,.518,bronze,'metal',[0,0,pi/2],17);
  },
  wrinkled_bottom_satchel(o){
    const pack=(u,v)=>{
      const a=tau*u,f=.468-.063*v+.029*cos(13*a+3*v);
      return [f*signPow(sin(a),.568),-.362+.674*v+.032*(1-v)*cos(7*a),(.173+.032*sin(11*a+4*v))*signPow(cos(a),.612)];
    };
    o.patch(96,19,pack,0x846147,'linen',false,true);
    o.oval([0,-.317,0],[.432,.064,.17],felt,'linen');
    o.band(t=>pack(t,0),89,.014,leather,'hide');
    o.oval([0,.303,0],[.419,.061,.171],leather,'hide');
    const flap=(u,v)=>[(u-.5)*.916,.279+.086*cos(v*pi)-.209*v+.055*abs(u-.5),-.149+.411*sin(v*pi*.531)];
    o.patch(39,21,flap,0x795641,'hide');
    o.band(t=>flap(t,.985),34,.0084,rope,'linen');
    for(const u of [0,1])o.band(v=>flap(u,v),15,.0068,leather,'hide');
    o.seam(t=>flap(t,.942),24,.004,thread);
    for(const s of sides){
      o.ring([.447*s,.212,.022],.092,.013,bronze,'metal',[0,.932*s,0]);
      o.line([[.456*s,.172,.033],[.495*s,-.023,.034],[.475*s,-.123,.025]],.034,leather,'hide');
    }
  },
  reverse_woven_basket(o){
    o.lathe([[-.356,.031],[-.347,.344],[-.132,.411],[.121,.46],[.133,.437],[-.322,.33],[-.329,.002]],0x6b4729,'hide',44,.771);
    for(let level=0;level<2;level++)for(let i=0;i<41;i++){
      const cane=t=>{
        const a=tau*i/41+(level?.409:-.409)*t;
        const v=.5*(level+t),r=.363+.114*v+.0026*sin(i*7);
        return [r*signPow(sin(a),.797),-.331+v*.468,r*signPow(cos(a),.797)];
      };
      o.band(cane,8,.022,i%5?0x98683e:0xb38351,'linen');
    }
    for(const v of [0,.5,1])for(const s of sides)o.band(t=>{
      const a=t*tau,r=.366+.114*v;
      return [r*signPow(sin(a),.797),-.331+v*.467+.012*s*cos(22*a),r*signPow(cos(a),.797)];
    },102,.018,s<0?timber:rope,'linen');
    for(const s of sides)o.band(t=>[.461*cos(pi*t),.124+.445*sin(pi*t)+.013*s*sin(71*t),.012*s*cos(71*t)],87,.026,s<0?timber:rope,'linen');
  },
  wax_sealed_button(o){
    const holes=sides.flatMap(x=>sides.map(y=>circle(x*.097,y*.097,.054,17)));
    o.poly(circle(0,0,.379,43),.089,bone,'glaze',0,.013,holes);
    o.ring([0,0,.042],.328,.028,0xbd9872,'glaze');
    // Flowing wax obscures one of the four buttonholes.
    const wax=(u,v)=>{
      const a=tau*u,r=.37+.024*sin(a*7)+.013*cos(a*13);
      const q=lerp(1,.63+.49*sin(a-.63)+.086*cos(6*a),v);
      return [r*q*cos(a),r*q*sin(a),.031+.099*sin(pi*v*.816)+.025*cos(a*3)];
    };
    o.patch(69,12,wax,0x972e20,'glaze');
    o.disc([0,0,-.057],.41,.063,red,'glaze',undefined,27);
    o.band(t=>wax(t,.02),68,.036,red,'glaze');
  },
  clouded_lens(o){
    const outline=ellipse([0,0],[.412,.412],43,-.231,pi*1.55);
    outline.push([.109,-.262],[.196,-.194],[.212,-.127],[.314,-.083]);
    o.poly(outline,.071,0x8a9290,'glass',0,.015);
    o.line(arc(42,t=>[.418*cos(t*5.102-.231),.418*sin(t*5.102-.231),0]),.017,brass,'metal',47);
    for(let i=0;i<43;i++){
      const a=rand(i)*tau,d=.149*rand(21+i);
      o.oval([.111+d*sin(a),-.019+d*cos(a),.023],[.021+.048*rand(i+21),.038,.019],bone,'glass',O,9);
    }
    crack(o,[-.282,.25,.045],[-.089,.041,.043],.0028,ivory);
    o.line([[-.271,.215,.041],[-.209,.289,.063],[-.147,.322,.026]],[.003,.015,.002],ivory,'glaze');
  },
  ceramic_capsule(o){
    for(const s of sides)o.scope(O,[0,0,s*pi/2],1,()=>{
      const profile=[[-.001,.197],[.018,.208],[.239,.211],[.3,.199],[.361,.164],[.42,.093],[.438,.001]];
      o.lathe(profile,s>0?ivory:0x244456,'glaze',36);
      o.ring([0,.004,0],.208,.007,brass,'metal',up);
      for(let k=0;k<3;k++)o.line(arc(13,t=>{
        const angle=t*.711+.039*sin(t*27)+k*.492-.709;
        return [.211*sin(angle),.059+.173*t,.211*cos(angle)];
      }),.0023,s>0?clay:brass,'stone',14,4);
    });
  },
  hollow_reed_joint(o){
    const reed=(t,v)=>{
      const a=tau*t,r=.197+.009*sin(14*a)+.009*cos(3*a)+.031*sin(pi*v);
      return [r*sin(a)+.052*v,-.433+v*(.808-.171*cos(a)+.012*cos(a*11)),r*cos(a)];
    };
    o.patch(49,17,reed,(x,y,z)=>sin(x*84+z*47)>.341?0xb99354:0x977136,'linen',false,true);
    o.patch(49,8,(u,v)=>{const [x,y,z]=reed(u,v);return [x*.91,y,z*.884];},timber,'hide',true,true);
    o.band(u=>reed(u,1),47,.012,ivory,'stone');
    o.band(u=>reed(u,0),44,.015,bone,'stone');
    o.ring([.007,-.171,0],.215,.025,0x83602f,'hide',up,35);
    o.pin([.076,-.175,.221],.042,leather);
  },
  sunken_inkstone(o){
    o.scope(O,[.451,.31,.005],1,()=>{
      const body=[[-.41,-.342],[.317,-.384],[.402,-.314],[.392,.316],[.312,.39],[-.322,.392],[-.391,.331]];
      o.poly(body,.127,0x514a48,'stone',-.056,.027);
      o.poly(body,.058,0x645750,'stone',.032,.022,[flat(0,0,.329,.301,28)]);
      o.oval([-.043,-.144,.04],[.243,.127,.013],black,'lens');
      crack(o,[-.353,.199,.082],[-.322,.319,.081]);
      crack(o,[.21,-.291,.077],[.245,-.355,.077]);
      for(let k=0;k<22;k++)o.oval([.138*sin(k)+.061,-.101+.08*rand(k),.041],[.031,.024,.006],black,'glaze',O,8);
    });
  },
  hollow_eyelet(o){
    o.ring([0,-.082,0],.338,.065,0x9a7448,'metal',[0,0,-1.32],38,tau-.524);
    for(const s of sides)o.oval([s*.089,-.408,0],[.011,.066,.061],brass,'metal',[0,0,-.21*s],14);
    const strap=(t,v)=>[(v-.5)*.264,.298+.154*cos(t*tau),.103*sin(t*tau)];
    o.patch(26,5,strap,leather,'hide');
    for(const v of [0,1])o.seam(t=>strap(t,.06+.88*v),18,.007,thread);
    o.line([[-.117,.372,.093],[.117,.372,.093]],.009,cocoa,'hide');
  },
  ash_tooth(o){
    const crown=[[-.433,.133],[-.381,.207],[-.179,.241],[-.119,.256],[.105,.206],[.317,.097],[.503,.014],[.531,.001]];
    const erosion=([x,y,z],a,t)=>[x+.064*t*t+.022*sin(5*a)*sin(t*pi),y+.061*cos(4*a)*(1-t)**5,z+.031*sin(a*4)*sin(pi*t)];
    o.lathe(crown,(x,y,z)=>y<-.061+.054*sin(29*x+3*z)?0x79533d:0xb5aaa0,'stone',29,.71,erosion);
    o.lathe([[-.446,.14],[-.388,.114],[-.17,.001]],cocoa,'stone',28,.91,erosion);
    for(const s of sides)o.line([[s*.144,-.374,.113],[s*.201,-.168,.137],[s*.117,.113,.183],[.081,.431,.051]],[.004,.012,.005,.001],bone,'stone');
  },
  creased_ticket_wallet(o){
    for(const k of [-1,0,1])o.scope([0,0,k*.049],[0,0,k*.026],1,()=>{
      const contour=[[-.397,-.332],[.41,-.323],[.392,.213],[.251,.347],[-.411,.327]];
      o.poly(contour,.031,k===0?0xcbb08a:k===1?iron:timber,k===0?'linen':'hide',0,.009);
    });
    o.patch(26,6,(u,v)=>[.252+u*.139,.345-u*.151-.141*v*(1-u),.072+.037*sin(u*pi)+.029*v],rope,'linen');
    o.band(t=>[-.398,-.32+.64*t,.019+.034*sin(pi*t)],23,.047,leather,'hide');
    o.seam(t=>[-.349,-.307+.618*t,.081],15,.0064,thread);
    o.line([[-.35,-.283,.079],[0,-.294,.079],[.376,-.271,.079]],.004,brass);
  },
  double_hole_token(o){
    const contour=[[-.536,-.113],[-.472,-.201],[.454,-.187],[.552,-.106],[.532,.139],[.441,.214],[-.436,.206],[-.543,.141]];
    for(const s of sides)o.scope([s*.006,-s*.016,.032*s],[0,0,s*.032],1,()=>{
      o.poly(contour,.043,s===1?0xc2a478:0x77644d,'metal',0,.012,[circle(-.294,.009,.119),circle(.374,.019,.059)]);
    });
    for(let i=0;i<14;i++){
      const x=.23*rand(i)-.075,y=.316*rand(33+i)-.131;
      o.pin([x,y,.066],.002+.009*rand(23+i),bronze,'stone');
    }
  },
  sealed_flower_calyx(o){
    o.oval(O,[.271,.263,.246],0x482621,'hide');
    for(let i=0;i<5;i++)o.scope(O,[0,0,tau*i/5],1,()=>{
      const petal=(u,v)=>{
        const w=.296*Math.pow(sin(v*pi),.77),k=u*2-1;
        return [k*w+.127*v*v,.504-.552*v-.147*k*k*v*(1-v),
          -.078+.216*v+.196*sin(pi*v)+k*.103*sin(pi*v)-.096*k*k+(i===1?-.153*v:0)];
      };
      o.patch(14,19,petal,i===1?0x8c5b37:0xb79568,'hide',true);
      o.band(t=>petal(.5,t),18,.013,bone,'linen');
      o.band(t=>petal(.91,t),18,.0067,ivory,'linen');
      o.patch(12,14,(u,v)=>{const [x,y,z]=petal(u,v);return [x,y,-z*.861];},0x947353,'hide');
    });
  },
  split_porcelain_spoon(o){
    const spoon=(u,v)=>{
      const a=(u-.5)*2,y=lerp(.141,-.466,v);
      const w=.332*Math.pow(sin(pi*v),.671)+.039;
      return [a*w,y+.069*cos(a*pi)*v*v,.13*a*a-.057*sin(pi*v)];
    };
    for(const s of sides){
      const fork=(u,v)=>spoon(.5+s*(.5*u+(1-u)*Math.max(v-.37,0)*.334),v*(s===1?.937:1));
      o.patch(16,21,fork,ivory,'glaze',s>0);
      o.band(t=>fork(0,t),23,.023,bone,'glaze');
      o.band(t=>fork(1,t),21,.017,ivory,'glaze');
    }
    o.poly([[-.071,.11],[.07,.11],[.059,.292],[.122,.417],[.091,.551],[-.091,.551],[-.122,.417],[-.059,.289]],.057,ivory,'glaze',.023,.013,[circle(0,.459,.049)]);
    o.line([[-.071,.176,.057],[.011,.106,.048],[.09,.117,.062]],.004,clay,'stone');
  },
  paper_spiral(o){
    const path=[[.013,.038],[.132,-.094],[.153,.127],[-.089,.17],[-.223,-.093],[.05,-.267],[.304,-.141],[.244,.263],[-.121,.353],[-.39,.149],[-.377,-.229],[-.036,-.425],[.425,-.207],[.41,.244],[.061,.389]];
    for(let i=0;i<path.length-1;i++){
      const strip=(u,v)=>{
        const [x,y]=path[i].map((a,k)=>lerp(a,path[i+1][k],u));
        return [x+.052*(v-.5),y+.015*sin(v*pi),.301*(v-.5)+.014*cos(4*u+i)];
      };
      o.patch(5,4,strip,i%3?0xa4885e:0xd0af7d,'linen');
      for(const v of [0,1])o.band(t=>strip(t,v),6,.007,bone,'linen');
      o.band(t=>strip(0,t),4,.008,timber,'hide');
    }
  }
};
export default function relic(o,id) {
  if(!pieces[id])throw Error('Missing '+id);
  pieces[id](o);
}
