import * as hammers from './hammers.mjs';
import * as knives from './knives.mjs';
import * as spears from './spears.mjs';
import { rib, spine, pit } from './fold.mjs';
import { sin,cos,pi,sides } from '../sculpt.mjs';

// Move both the original shaft and the fine woodwork on it. The variation
// depends only on axial position. Its inverse-transpose carries the normals
// without losing the sharpened facets on the edges or the UV cuts.
function bow(o,start,end,dx,dz) {
  const k=pi/(end-start);
  for(const {g} of o.parts){
    const {position:p,normal:n}=g.attributes;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i);
      if(y<=start || y>=end)continue;
      const t=(y-start)*k, d=sin(t)**2;
      p.setXYZ(i,p.getX(i)+dx*d,y,p.getZ(i)+dz*d);
      const x=n.getX(i),z=n.getZ(i);
      const hy=n.getY(i)-(dx*x+dz*z)*k*sin(2*t);
      const r=Math.hypot(x,hy,z)||1;
      n.setXYZ(i,x/r,hy/r,z/r);
    }
  }
}
function baseball_bat(o,d) {
  if(d===3)bow(o,.34,1.07,-.051,.018);
  const right={up:t=>[sin(pi*t*.76),.05,cos(pi*t*.76)]};
  if(d===1){
    spine(o,[[.063,1.035,.138],[.092,1.051,.142],[.119,1.097,.112],[.125,1.169,.091]],[.003,.026,.014,.0003],right);
    pit(o,[.103,1.069,.129],[.5,0,1],.023);
    return;
  }
  rib(o,[[.06,.982,.14],[.139,1.023,.116],[.192,1.083,.031],[.141,1.159,-.109],[.052,1.259,-.141]],
    [.001,.048,.066,.036,.005],right);
  rib(o,[[.083,1.067,.131],[.136,1.138,.109],[.17,1.226,.042],[.093,1.301,-.081],[.05,1.346,-.138]],
    [.001,.026,.037,.019,.003],right);
  spine(o,[[.054,.893,.124],[.105,.955,.123],[.168,1.001,.059],[.197,1.075,.018]],[.001,.021,.037,.017],right);
  if(d===3){
    const w=.216;
    rib(o,[[.055,.42,.045],[.095,.568,.058],[w,.733,.063],[w+.023,.9,.044],[.181,1.07,.043],[.119,1.143,.09]],
      [.002,.055,.054,.065,.046,.005],{up:[.7,0,1],roll:-.96,steps:29});
    rib(o,[[.049,.502,-.061],[.149,.705,-.094],[w,.834,-.062],[.18,.925,.019],[.093,.968,.139]],
      [.002,.031,.046,.039,.002],{up:[1,.15,-.4],roll:.86,steps:26});
    spine(o,[[.04,.479,.072],[-.021,.589,.108],[.04,.836,.112],[.045,1.005,.153]],[.001,.023,.039,.006]);
    pit(o,[w+.027,.86,.059],[.78,.18,.69],.027);
  }
}

function cane(o,d){
  // The crook mount inverts this shaft. Leave the whole silver collar
  // clear for the index finger during both driven stabs and the return.
  if(d>=3)bow(o,.082,.566,d===3?.053:.077,-.013);
  if(d===4)bow(o,-.376,-.118,-.051,-.014);
  if(d===1){
    spine(o,[[.014,.736,.051],[-.016,.811,.066],[.018,.875,.086],[.065,.926,.043]],[.0003,.013,.021,.001]);
    return;
  }
  rib(o,[[.032,.608,.047],[-.042,.581,.073],[-.093,.517,.039],[-.066,.463,-.032],[-.016,.378,-.041]],
    [.002,.035,.043,.032,.003],{up:t=>[-sin(pi*t),0,cos(pi*t)]});
  spine(o,[[.038,.646,.04],[.049,.579,.068],[-.018,.526,.079],[-.077,.473,.016]],[.001,.015,.021,.007]);
  if(d<3)return;
  const p=d===3?-.112:-.125;
  rib(o,[[-.035,.557,.046],[p,.431,.018],[p-.008,.292,-.006],[-.072,.159,.022],[.019,.087,.058],[.052,.045,-.007]],
    [.003,.042,.046,.04,.034,.001],{up:[-.7,.14,1],roll:.77,steps:28});
  rib(o,[[.025,.546,-.051],[.091,.461,-.059],[.133,.354,.009],[.079,.225,.069],[.016,.115,.053]],
    [.001,.019,.031,.026,.002],{up:t=>[sin(pi*t),0,-cos(pi*t)],steps:24});
  spine(o,[[.024,.146,.041],[-.049,.088,.038],[-.059,.028,.012],[-.042,-.047,-.023]],[.003,.018,.021,.001],{up:[-.55,0,.69]});
  if(d===4){
    rib(o,[[.003,-.407,.053],[.062,-.362,.014],[.105,-.306,-.024],[.076,-.204,-.05],[.03,-.161,-.041]],
      [.003,.033,.044,.032,.001],{up:[.88,.02,.4],roll:1,steps:24});
    rib(o,[[-.026,-.484,-.048],[-.075,-.417,-.065],[-.127,-.305,-.036],[-.077,-.214,.071],[.011,-.105,.048]],
      [.003,.023,.029,.025,.0002],{up:t=>[-sin(pi*t),0,-cos(pi*t)]});
    spine(o,[[-.035,.56,-.048],[-.083,.458,-.019],[-.089,.403,.032],[-.128,.275,.027],[-.086,.181,.058],[-.016,.108,.055]],
      [.004,.014,.018,.02,.018,.004],{up:[-.2,.16,1],steps:29});
  }
}

function telescopic_baton(o,d){
  const curl=(lo,hi,r,offset,turns,bulge,thick)=>{
    const a=t=>offset+turns*t;
    const point=t=>{
      const w=r-.016*t+bulge*(sin(pi*t)**2);
      return [w*sin(a(t)),lo+(hi-lo)*t,w*cos(a(t))];
    };
    const pts=Array.from({length:13},(_,i)=>point(i/12));
    rib(o,pts,[.001,thick*.95,thick,thick*.86,.001],{up:t=>[sin(a(t)),.1,cos(a(t))],steps:24});
  };
  if(d===1){
    curl(.531,.713,.078,-.39,1.13,.007,.019);
    return;
  }
  curl(.41,.848,.078,-1.61,4.55,.022,.044);
  spine(o,[[.036,.56,.063],[.072,.582,.057],[.107,.667,.015],[.066,.731,-.023]],[.001,.019,.025,.001],{up:[1,.2,.7]});
  if(d>=3){
    curl(.293,.798,.083,-2.51,3.9,.079,.047);
    curl(.782,1.166,.064,-2.94,5.81,d===3?.038:.072,.037);
    rib(o,[[.062,.318,-.025],[.107,.391,-.04],[.137,.538,-.027],[.104,.654,-.014],[.058,.736,.02]],
      [.002,.027,.034,.028,.004],{up:[.8,0,.67]});
  }
  if(d===4){
    curl(.954,1.234,.062,-3.42,5.86,.044,.029);
    curl(.581,.949,.069,.4,3.86,.074,.038);
    curl(.287,.526,.081,-.64,3.36,.014,.031);
    for(const s of sides){
      spine(o,[[.012*s,1.026,.055*s],[-.063*s,1.069,.055*s],[-.083*s,1.124,.001],[-.031*s,1.24,.029]],
        [.002,.015,.017,.001],{up:[-s,0,0]});
    }
  }
}

const clubs={baseball_bat,cane,telescopic_baton};
export default function weapon(o,id,d){
  const design=clubs[id]??spears[id]??hammers[id]??knives[id];
  if(!design)throw Error('未雕刻 '+id);
  o.scope([-.08,0,0],[0,0,0],1,()=>design(o,d));
}
