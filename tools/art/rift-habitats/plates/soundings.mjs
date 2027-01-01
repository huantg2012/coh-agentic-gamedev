/**
 * 裂舷捕鲸船 · Independent elevation drawings. Coordinates on the paper
 * are in map units, positive H up. The long views share the U station
 * numbers. The stem drawing is cut across the beam, with x = -V.
 *
 * Portals in plan (all widths are clear at ground level).
 *   broadside      V = +72      U = -104 … -24
 *   rudder slot    U = -120     V =  -48 …  -8  (on the hidden transom)
 *   split cheek    V = -72      U =   56 … 104
 * Bulkheads run from -40 to -24 and from 40 to 56. A partial deck,
 * now stretched membrane, survives only above the middle hold.
 */
const ink = '#372c27';
const brown = '#765240';
const black = '#282324';
const old = '#9c7859';
const brass = '#b7885c';
const ash = '#d6b88e';
const bone = '#ead2a7';
const salt = '#fff0d1';
const pitch = '#423631';
const wine = '#632939';
const rose = '#b9565d';
const pale = '#e49a84';
const dim = '#52443b';
const n = value => Math.round(value * 100) / 100;
const pt = (x,y) => n(x)+' '+n(y);
const paint = (fill,stroke,width,opacity) =>
  `fill="${fill}" stroke="${stroke}" stroke-width="${width}"${opacity===1?'':' opacity="'+opacity+'"'}`;
const path = (d, fill='none', stroke=ink, width=.4, opacity=1) =>
  `<path d="${d}" ${paint(fill,stroke,width,opacity)} fill-rule="evenodd"/>`;
const stroke = (d, color=ink, width=.32, opacity=1) => path(d,'none',color,width,opacity);
const area = (d,color,alpha=1) => path(d,color,'none',.25,alpha);
const poly = (points,fill,colour=ink,width=.38) => path('M'+points.map(p=>pt(...p)).join('L')+'Z',fill,colour,width);
const oval = (x,y,rx,ry,fill,color=ink,width=.32,op=1) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" ${paint(fill,color,width,op)}/>`;
const at = (x,y,angle,drawing) => `<g transform="translate(${pt(x,y)}) rotate(${n(angle)})">${drawing}</g>`;
const repeat=(count,draw)=>Array.from({length:count},(_,i)=>draw(i)).join('');
const wave = (seed)=>.57*Math.sin(seed*4.13)+.43*Math.cos(seed*2.63);

// Curved stock with the colour picked up from a light edge of the cut.
function band(stations, half, fill, color=ink, weight=.37) {
  const station=(p,i,side)=>{
    const prev=stations[i-1]??p,next=stations[i+1]??p;
    const dx=next[0]-prev[0],dy=next[1]-prev[1],r=side*(typeof half==='number'?half:half[i])/Math.hypot(dx,dy);
    return [p[0]-r*dy,p[1]+r*dx];
  };
  return poly([...stations.map((p,i)=>station(p,i,1)),...stations.map((p,i)=>station(p,i,-1)).reverse()],fill,color,weight);
}

function rivet(x,y,r=.7) {
  return oval(x,y,r,r,'#7e5940',black,.29)
    +oval(x-r*.15,y+r*.22,r*.59,r*.55,'#bb9060','none')
    +stroke(`M${pt(x-.45*r,y+.29*r)}l.43 .15`,salt,.25);
}

function run(x,y,len,side=1) {
  return path(`M${pt(x-.59,y)}q.51 -.71 .44 ${-n(len*.32)}l${n(.19*side)} ${-n(len*.68)}
    q.16 ${n(.69*len)} .94 ${n(len)}Z`,'#b79c75',dim,.25)
    +stroke(`M${pt(x-.28,y-.3)}l.21 ${-n(.54*len)}`,salt,.26,.87);
}

function barnacle(x,y,r=1.03,a=0){
  const p=(u,h)=>pt(u*r,h*r);
  return at(x,y,a,
    path(`M${p(-1.31,-.24)}L${p(-.72,.21)} ${p(-.31,1.13)} ${p(.49,1.26)}
      ${p(1,.87)} ${p(.99,.41)} ${p(1.43,-.28)} ${p(.04,-.49)}Z`,'#b49a78',dim,.29)
    +path(`M${p(-.97,-.11)}L${p(-.18,.91)} ${p(.27,.74)} ${p(.29,-.19)}Z`,bone,brown,.25)
    +oval(.22*r,1.01*r,.67*r,.35*r,ink,salt,.33)
    +stroke(`M${p(.56,.69)}L${p(.79,-.19)}`,salt,.28));
}

// Uneven oyster fans. Each lip returns behind the preceding growth ring.
function shell(x,y,w,h,angle,twist=0) {
  const p=(u,z)=>pt(w*u,h*z);
  const outline=`M${p(-.51,-.05)}Q${p(-.36,.13)} ${p(-.44,.45)}
    Q${p(-.33,.33)} ${p(-.28,.62)}L${p(-.22,.56)}
    Q${p(-.13,.88)} ${p(-.055,.68)}Q${p(.06,.59)} ${p(.14,.84+twist)}
    Q${p(.19,.69)} ${p(.22,.9)}L${p(.31,.85)}Q${p(.39,1.2)} ${p(.5,.89)}
    Q${p(.41,.64)} ${p(.42,.48)}Q${p(.35,.57)} ${p(.33,.33)}
    Q${p(.24,.24)} ${p(.19,.3)}Q${p(-.04,-.21)} ${p(-.51,-.05)}Z`;
  let out=path(outline,'#907462',ink,.44);
  out+=area(`M${p(-.45,.08)} Q${p(.08,.01)} ${p(.36,.56)} L${p(.41,.79)}
    Q${p(.19,.43)} ${p(-.04,.54)} L${p(-.19,.48)}Z`,'#c9a285');
  for(let i=0;i<8;i++){
    const v=(i-3.5)/7;
    const e=p(.05+v*.67,.48+Math.abs(v)*.42+.06*wave(i+x));
    out+=stroke(`M${p(-.4,.015)}Q${p(-.07+v*.27,.26+v*.26)} ${e}`,i%3?bone:'#895b4c',.25,.85);
  }
  out+=path(`M${p(-.5,0)}Q${p(-.34,.16)} ${p(-.44,.45)}
    L${p(-.36,.44)} ${p(-.28,.62)} ${p(-.22,.56)}
    Q${p(-.13,.88)} ${p(-.055,.68)}Q${p(.06,.59)} ${p(.14,.84+twist)}
    Q${p(.19,.69)} ${p(.22,.9)}L${p(.31,.85)}Q${p(.39,1.2)} ${p(.5,.89)}
    L${p(.39,.8)}Q${p(.23,.54)} ${p(.18,.65)}
    Q${p(-.01,.32)} ${p(-.13,.51)}L${p(-.25,.34)} ${p(-.3,.39)}Z`,bone,'#a27b60',.26);
  out+=stroke(`M${p(-.35,.27)}L${p(-.28,.55)} ${p(-.21,.44)}Q${p(-.16,.75)} ${p(-.07,.62)}
    Q${p(.03,.51)} ${p(.12,.75+twist)} L${p(.29,.77)} ${p(.4,.96)}`,salt,.47);
  out+=stroke(`M${p(-.37,-.02)}Q${p(-.11,.06)} ${p(.018,.12)}
    T${p(.38,.52)}`,ash,.35);
  return at(x,y,angle,out);
}

function hawse(x,h,r,fill,studs=10) {
  let out=oval(x,h,r+.74,r+.54,ink,black,.39)
    +oval(x,h,r,r,fill,ink,.47)
    +oval(x,h,r*.88,r*.88,'none',ash,.33)
    +oval(x,h,r*.74,r*.74,brown,black,.37)
    +oval(x,h-.25,r*.63,r*.65,'#201f20','#bc8552',.45);
  out+=stroke(`M${pt(x-r*.9,h)}a${r*.91} ${r*.91} 0 0 0 ${pt(r*1.48,r*.71)}`,salt,.42);
  for(let j=0;j<studs;j++){
    const t=2*Math.PI*j/studs;
    out+=rivet(x+.846*r*Math.sin(t),h+.846*r*Math.cos(t),r<5 ? .34 : .55);
  }
  return out;
}

function warp(points,half=1.8){
  let out=band(points,half,'#936844',ink,.48);
  const dist=[0];
  for(let i=1;i<points.length;i++)
    dist.push(dist[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  for(let s=.42;s<dist.at(-1)-half;s+=half*.85){
    const i=dist.findIndex(t=>t>=s);
    const a=points[i-1],b=points[i];
    const t=(s-dist[i-1])/(dist[i]-dist[i-1]);
    const l=n(half*.94),d=n(half*.76);
    out+=at(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,
      Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,
      path(`M0 ${-l} q${-d} ${l} ${d} ${2*l} q${n(d*1.21)} ${n(-.16*l)} ${n(d*.34)} ${-l}Z`,'#bd966a',brown,.29)
      +stroke(`M.19 ${n(-l*.8)}q-.3 ${l} ${d} ${n(l*1.27)}`,bone,.31));
  }
  return out;
}

function forge(x,h,w,length,lean,m) {
  const p=(dx,dh)=>pt(dx*w,length*dh);
  return at(x,h,lean,path(`M${p(-.41,-.5)} L${p(.34,-.5)} ${p(.51,-.39)}
     ${p(.46,.42)} ${p(.26,.5)} ${p(-.46,.48)}Z`,m.ferric,black,.37)
    +stroke(`M${p(-.28,-.48)}L${p(-.27,.46)}`,'#c09165',.29)
    +stroke(`M${p(.33,-.43)}L${p(.41,.35)}`,pitch,.32)
    +repeat(Math.max(2,Math.floor(length/10)),i=>rivet(0,length*(-.37+.74*i/(Math.max(2,Math.floor(length/10))-1)),w*.22)));
}

function kit(face){
  let serial=0;
  const keys='whaler-'+face+'-';
  const fill=name=>'url(#'+keys+name+')';
  const m={};
  let defs='';
  const palette={
    painted:['#416262','#536661','#526566','#405451','#4b5752','#47615e','#5c6156'],
    pine:['#644a3b','#594136','#725240','#603f32','#6b503c'],
    shadow:['#292728','#393436','#383133','#332d2c','#3c3734'],
  };
  const gradients={
    ferric:['#53372e','#95664b','#653f30','#473832'],
    brass:['#865943','#80a092','#536e65','#906848','#573d2e'],
    oak:['#45322a','#a07a56','#664838','#43312c','#69513e'],
    rib:['#73533e','#c59f73','#8d694e','#5a3d2e'],
    film:['#542833','#95444d','#c35c65','#833b45','#572f36'],
    water:['#325851','#468478','#37645e','#26413d'],
    steel:['#392e2b','#966c4c','#6f4632','#4b4038'],
    shade:['#2b292b','#382e2e','#352e2e','#261f21']
  };
  for(const [name,stops] of Object.entries(gradients)){
    defs+=`<linearGradient id="${keys+name}" x1="0%" y1="0%" x2="${name==='film'?0:100}%" y2="${name==='film'?100:14}%">`+
      stops.map((color,i)=>`<stop offset="${n(i/(stops.length-1))}" stop-color="${color}"/>`).join('')+'</linearGradient>';
    m[name]=fill(name);
  }
  const cut=(outline,contents)=>{
    const id=keys+'cut'+serial++;
    defs+=`<clipPath id="${id}"><path d="${outline}" clip-rule="evenodd"/></clipPath>`;
    return `<g clip-path="url(#${id})">${contents}</g>`;
  };
  // Individual curved strakes are scarfed at different stations. Fine
  // crescent strokes pick up the broken paint just above each overlap.
  const boards=(outline,left,right,rows,step,sweep,grain='painted',base=-2)=>{
    const wet=grain==='shadow',colors=palette[grain];
    let wood='';
    for(let i=-1;i<rows;i++){
      const level=(u,j)=>base+step*j+sweep(u,j)+.13*wave(j*.77+u*.16);
      const span=Math.ceil((right-left)/11);
      const low=[],high=[];
      for(let j=0;j<=span;j++){
        const u=left+(right-left)*j/span;
        low.push([u,level(u,i)]);
        high.push([u,level(u,i+1)]);
      }
      const seam=low.map(([x,y])=>pt(x,y+.54)).join('L');
      wood+=poly([...low,...high.reverse()],colors[((i+1)*3+2)%colors.length],wet?black:ink,.4);
      wood+=stroke('M'+seam,wet?'#756758':'#c29f73',.29,.8);
      let x=left+3+7*Math.abs(wave(4.2*i));
      for(let j=0;x<right-1;j++){
        const phase=j*1.31+i*11;
        const len=Math.min(7+11*Math.abs(wave(phase)),right-x);
        const f=(k,y)=>pt(x+len*k,level(x+len*k,i)+y);
        const y=step*(.44+.21*wave(phase));
        wood+=stroke(`M${f(0,y)} Q${f(.4,y+.47)} ${f(.8,y-.17)} M${f(.66,y+.49)} L${f(1,y+.46)}`,wet?'#7b6a5b':'#b09a77',.26,.48);
        if(j%2===0)wood+=stroke(`M${f(.39,y-.74)} Q${f(.6,y-.31)} ${f(1,y-.74)}`,ink,.26,.72);
        if(j%4===2) {
          const split=x+len*.44;
          wood+=stroke(`M${pt(split-.46,level(split,i))}l.48 1.7 -.24 .53 .58 ${n(step-2.23)}`,black,.32);
          wood+=oval(split-1.48,level(split,i)+step*.45,.31,.36,wet?brown:brass,ink,.25);
        }
        x+=len+1.21;
      }
    }
    return area(outline,wet?black:ink)+cut(outline,wood)+stroke(outline,black,.53);
  };
  return {m,boards,cut,defs:()=>'<defs>'+defs+'</defs>'};
}

// Bone grain follows the two edges of each taper. Incised, broken
// silhouettes remain readable between the ribs at field-map scale.
function jaw(pen, d, glint, keel, cuts, dark=false) {
  let s=path(d,pen.m.rib,black,.53);
  const grain=area(glint,ash,.89)+area(keel,'#48322c',.68)
    +stroke(cuts,ink,.39)+stroke(glint,salt,.34,.9);
  return s+pen.cut(d,grain+(dark?area(d,'#513733',.25):''));
}

function afterRib(pen,far) {
  const d=`M-118 1C-113 15 -116 19 -113 30L-115 32 -112 33
    Q-111 43 -109 46L-110 45 -108 53Q-104 64 -98 69
    L-98 70 -94 73 -95 71Q-89 79 -81 82L-79 82
    Q-85 77 -85 75L-91 69 -89 70C-96 63 -100 54 -104 45
    L-104 41 -106 40Q-108 31 -106 29L-104 30 -106 26 -107 27
    Q-109 14 -104 0Z`;
  let s=jaw(pen,d,
    'M-115 0Q-111 11 -112 30C-110 54 -100 71 -80 82Q-109 60 -108 32L-111 30Q-112 11 -115 0',
    'M-104 0Q-108 13 -108 25Q-107 38 -104 44Q-101 59 -85 76Q-108 48 -104 32Q-107 14 -104 0',
    `M-112 8Q-109 23 -110 27M-109 30Q-106 49 -102 54
     M-108 31L-108 37 -106 36M-103 53Q-100 62 -95 65L-97 61
     M-99 65L-94 71 -95 68M-92 70Q-88 76 -84 78M-109 42L-107 48 -106 47`,far);
  s+=stroke('M-114 31L-112 34 -112 40 -109 44M-108 50L-106 56 -104 56Q-100 68 -87 77',bone,.53);
  s+=run(-82,79,6)+run(-86,75,11)+run(-95,65,5)+run(-99,57,7);
  s+=path('M-115 35L-110 33 -105 34 -105 31 -110 30 -115 31Z',pen.m.ferric)+rivet(-111,32,.9)+rivet(-107,32,.65);
  return s;
}

function longRib(pen,far) {
  const d=`M-94 0Q-87 13 -87 27L-88 26 -86 34 -88 38 -85 38
   C-83 51 -78 64 -74 69L-74 72 -69 76 -69 74Q-64 84 -60 85
   L-55 92 -55 90Q-48 95 -43 96L-41.7 95.6 -48 91 -47 89 -50 89
   Q-67 76 -74 56L-69 60 -64 60 -68 58 -66 56Q-74 54 -76 46
   L-78 35 -76 34 -79 29Q-82 9 -78 0Z`;
  let s=jaw(pen,d,
    `M-91 0C-85 20 -87 28 -81 48
      Q-77 64 -68 76L-71 70 -66 76Q-58 89 -43 96
      Q-54 90 -60 82C-71 70 -78 55 -80 37L-83 34 -84 23Q-86 7 -89 0Z`,
    `M-79 1Q-83 19 -80 35L-77 43 -76 52 -69 57 -76 56
      Q-64 83 -43 95L-48 85 -73 50 -71 18Z`,
    `M-85 5L-83 22 -84 19M-84 27L-83 30 -82 28 -81 38
      M-84 39Q-79 60 -74 65L-77 56M-76 53L-72 56 -67 58
      M-79 40L-81 46 -82 43M-74 63L-66 76M-71 71Q-62 85 -56 87L-61 82
      M-56 86L-53 89 -52 88 -45 94`,far);
  s+=stroke('M-81 47Q-75 68 -61 83M-67 76Q-63 84 -57 86M-54 90L-48 94 -43 95',bone,.55);
  s+=run(-46,92,7)+run(-52,88,14)+run(-55,85,8)+run(-65,75,6)+run(-67,58,9)+run(-69,57,6);
  s+=path('M-89 29L-84 27 -78 28 -79 24 -84 23 -89 25Z',pen.m.steel)+rivet(-85,25,.96)+rivet(-81,25,.77);
  return s;
}

function mast(pen,back) {
  const d=`M-39 0L-39 35 -37 57 -37 78 -35.8 77 -35.2 73 -35 81
      -34.3 80 -33 81.5 -32 78.6 -31 82 -30 81 -29.8 76
      -28.2 79.5 -27.1 78.1 -27.6 63 -25.2 36 -24.4 0Z`;
  let t=path(d,pen.m.oak,ink,.53);
  t+=pen.cut(d,
    area('M-37 78L-36 56 -38 36 -36 0 -32 0 -34 59 -34 78Z',old,.45)
    +stroke('M-37 1L-36 27 -37 34 -35 61 -35 77 M-32 1L-32 34 -31 36 -32 82 M-28 1L-30 41 -29 65 -28 79',black,.49)
    +stroke('M-35 80L-34 76 -35 54 -36 44 M-30 75L-31 62 -30 53 M-29 28L-28 22 -28 14 M-33 18L-33 38',bone,.39)
    +stroke('M-38 4L-37 19 -37 20M-30 40L-31 58M-33 52L-34 64 -33 63 -34 72M-37 42L-37 55 M-27 76L-28 73',brass));
  t+=stroke('M-37 78L-36 77 -35 74 -35 80M-34.4 81L-33.7 79M-31 81.7L-30 80.7 -30.1 77',bone,.52);
  t+=path('M-37.5 56L-27 58 -26 55 -38 52Z',pen.m.steel)+rivet(-35,54.6)+rivet(-30,55.5);
  if(!back)t+=warp([[-38,49],[-35,50],[-31,52],[-26,53]],.76);
  return t+warp([[-38,74],[-35,73],[-32,72],[-29,71],[-26,71]],.93)
    +warp([[-37,71],[-33,70],[-29,69],[-26,70]],.69)+run(-37.6,70.7,4.5);
}

// Each web sits inside the 96-unit roof footprint. Its lowest taut cord
// is held up at H=51, leaving space even for the short pendant bladders.
function web(pen,back=false) {
  const d=`M-40 54L-35 71 -31 72C-16 60 13 58 40 62L56 65
      Q52 56 50 55L46 57Q40 54 36 56Q33 53 27 55
      Q20 51 16 53L11 51Q6 52 4 51Q-14 48 -26 51L-35 52 -40 51Z
      M-15 63Q-11 61 -5 60Q-14 60 -15 63Z
      M29 59Q34 60 37 60Q31 57 29 59Z`;
  const lit=back?'#aa5260':'#e28888';
  let folds=area('M-32 72Q-19 54 12 52Q-14 51 -22 56L-28 63 -25 55 -39 49Z',wine,.89)
    +area('M-27 65Q-25 60 -23 54Q-20 56 -16 54L-18 56 -8 54Q-22 60 -27 65Z',lit)
    +area('M-25 66Q-13 56 3 55L-4 57 10 55Q1 57 -8 58Q-19 62 -25 66Z',lit,.8)
    +area('M-12 58Q9 50 20 55L15 55 26 58Q13 56 -12 58',lit,.73)
    +area('M30 56Q41 55 52 63L46 57 35 54Z',wine,.75)
    +stroke('M-30 69Q-14 58 11 58T51 63M-31 70Q-23 56 4 53Q23 51 44 61',wine,.59)
    +stroke('M-31 70Q-22 58 -22 50M-32 70C-30 61 -30 57 -38 51M-29 69Q-15 55 4 51M-25 66Q-10 58 22 60M-28 68Q-19 56 -13 54L-9 50M17 53Q28 56 34 61',wine,.55)
    +stroke('M-27 67Q-11 52 1 52 M-30 66Q-23 59 -24 54M-17 56L-14 55 -11 55 M-13 59Q-3 54 14 54L23 56 M-4 59Q17 56 27 59 M35 56L45 60',pale,.47)
    +stroke('M-20 62L-18 58 -16 54 -15 52M-29 65L-25 61 -21 60 -13 55M0 57L2 55 6 55 9 53M9 61L6 59 5 56M45 63Q28 56 22 56L17 52',wine,.28);
  for(const [u,h,r] of [[-21,57,1.4],[-16,58,.92],[-8,56,1.77],[-3,55,.7],[2,55,1.4],[8,57,1],[20,57,1],[27,57,.75],[38,58,.73]]){
    folds+=oval(u,h,r,.43,pale,'none')+stroke(`M${pt(u-.2,h+.58)}l.64 .14`,bone,.28);
  }
  const upper='M-35 72C-14 58 15 58 41 62L55 65';
  const lower='M-40 51L-34 53Q-19 49 -12 50C7 50 28 54 38 56L50 58';
  let out=path(d,pen.m.film,ink,.55)+pen.cut(d,folds)
    +stroke(upper,ink,.57)+stroke('M-34 72Q-3 50 52 64',brass,.32)
    +stroke(lower,wine,.63)+stroke('M-39 52L-35 53Q-17 50 -7 51Q20 53 35 56',pale,.37)
    +stroke('M-36 72Q-8 52 25 62L50 66 M-39 55L-37 62 -35 63 -33 71',brown,.39);
  for(const [u,h,r] of [[-20,51,2],[-14,50.4,2.2],[-7,50.6,1.5],[2,51.3,3],[6,51.9,2.3],[16,53,2.5],[29,55,3.4],[45,57,3]]){
    out+=path(`M${pt(u-2.3,h+.33)} q1.6 .24 2.2 ${-r} q.47 ${r} 2.2 ${r+.4}`,'#923f53',wine,.32);
  }
  return out;
}

// Cupped iron rail fitted over a sawn timber. Unlike a decorative trim,
// this has two fastening rows where it crosses the hull's upright frames.
function rail(stations,half,m,weathered=false){
  const p=stations.map(([x,y])=>pt(x,y));
  let s=band(stations,half,m.steel,ink,.47)
    +stroke('M'+p.join('L'),brown,.45)
    +stroke('M'+stations.map(([x,y])=>pt(x,y+half*.73)).join('L'),weathered?bone:brass,.49);
  for(let i=0;i<stations.length;i++){
    const [x,y]=stations[i];
    s+=rivet(x,y,Math.min(.73,half*.46));
    if(i<stations.length-1&&weathered){
      const [nx,ny]=stations[i+1];
      const dx=nx-x,dy=ny-y;
      const f=(q,h)=>pt(x+dx*q,y+dy*q+h+half*.85);
      s+=path(`M${f(.06,0)}L${f(.28,.74)} ${f(.3,.45)} ${f(.36,.95)} ${f(.68,.31)}
        ${f(.78,1.17)} ${f(.92,.13)} ${f(.83,-.43)} ${f(.57,.15)} ${f(.54,-.69)}
        ${f(.42,-.1)} ${f(.2,-.73)}Z`,ash,brown,.27);
      s+=stroke(`M${f(.21,.63)}L${f(.33,.73)} ${f(.44,.69)} ${f(.66,.32)}
        ${f(.78,1.04)} ${f(.86,.42)}`,salt,.33);
    }
  }
  return s;
}

// Iron-bound end grain of the two transverse bulkheads. The front one
// carries the broken mast. The second terminates just behind the bow slot.
function bulkhead(pen,second,far=false){
  const end=second?'M40 0L40.4 51 42 54 51 54 55 51 56 0Z':'M-40 0L-40 47Q-36 49 -24 44L-24 0Z';
  const x=second?40:-40;
  let t=path(end,pen.m.oak,black,.56);
  let grain='';
  for(let j=0;j<4;j++){
    const a=x+4*j,h=second?54:48;
    const ip=(u,y)=>pt(a+u,y);
    grain+=path(`M${ip(.1,0)}L${ip(.32,19)} ${ip(.08,h)} ${ip(4.1,h)}
      ${ip(3.73,20)} ${ip(4,0)}Z`,['#54473d','#695340','#4b5550','#564237'][j],black,.41);
    grain+=stroke(`M${ip(.62,3)}L${ip(.9,24)} ${ip(.83,h)}
       M${ip(3.4,24)}L${ip(3.23,32)} ${ip(3.42,41)}`,brass,.29);
    grain+=stroke(`M${ip(1.7,15)}L${ip(2.28,26)} ${ip(1.78,37)} M${ip(2,41)}l.75 3.2`,ink,.31);
  }
  t+=pen.cut(end,grain);
  t+=forge(x+1.5,second?26:23,2.7,second?52:46,0,pen.m)
    +forge(x+14.5,second?25:21,2.8,second?50:42,.7,pen.m);
  for(const h of second?[8,31,47]:[10,27,40]){
    t+=band([[x+.45,h],[x+7,h+.21],[x+15.38,h-.25]],1.42,pen.m.steel,black,.34)
      +rivet(x+1.7,h,.86)+rivet(x+6.2,h,.43)+rivet(x+10.3,h,.43)+rivet(x+14.3,h-.28,.86);
  }
  if(second){
    t+=path('M40 51L43 55 47 53 50 56 54 54 56 49 54 49 51 52 43 51Z',pen.m.rib)+rivet(42,52)+rivet(54,51);
  }else{
    t+=band([[-40,46],[-35,45],[-31,44],[-24.4,41]],1.69,pen.m.oak,ink,.43)
      +stroke('M-39 47L-36 46 -32 46 -26 43',bone,.47)+rivet(-37,45.3)+rivet(-27,42);
  }
  return t+(far?area(end,'#29232a',.45):'');
}

function limeLine(stations,depth){
  let s='';
  for(let i=0;i<stations.length-1;i++){
    const a=stations[i],b=stations[i+1];
    const p=(t,dy)=>pt(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])+dy*depth);
    const drag=.68+wave(i+9)*.25;
    s+=path(`M${p(0,0)}L${p(.04,.21)} ${p(.22,.26)} ${p(.33,.05)} ${p(.49,.34)}
      ${p(.55,.25)} ${p(.6,.4)} ${p(.83,.02)} ${p(.96,.22)} ${p(1,0)}
      Q${p(.84,-.06)} ${p(.76,-drag)}Q${p(.7,.09)} ${p(.6,-.3)}L${p(.5,-.16)}
      Q${p(.38,-.12)} ${p(.28,-drag*.9)}Q${p(.28,-.1)} ${p(.2,-.06)}Z`,'#a68464',dim,.3);
    s+=stroke(`M${p(.03,.19)}L${p(.14,.13)} ${p(.28,.2)} ${p(.32,.05)} ${p(.48,.33)}
       ${p(.58,.18)} ${p(.67,.32)} ${p(.76,.16)} ${p(.81,-.14)} ${p(.88,.11)}`,bone,.47);
    s+=stroke(`M${p(.12,.06)}Q${p(.29,-.1)} ${p(.26,-drag*.76)}
      M${p(.41,.14)}L${p(.53,.12)} ${p(.58,-.11)}
      M${p(.7,.14)}L${p(.74,-drag*.51)} ${p(.82,.08)}`,ash,.32);
  }
  return s;
}

function root(u,h,w,angle=0) {
  const p=(x,y)=>pt(x*w,y*h);
  const d=`M${p(-.6,0)}Q${p(-.1,.09)} ${p(-.08,.93)}
    L${p(.04,.58)} ${p(.23,.95)} Q${p(.12,.23)} ${p(.67,0)}Z
    M${p(-.29,.08)}Q${p(-.12,.14)} ${p(-.1,.38)} Q${p(-.09,.17)} ${p(-.29,.08)}
    M${p(.1,.53)}Q${p(.01,.12)} ${p(.18,.17)}Q${p(.09,.29)} ${p(.1,.53)}`;
  return at(u,0,angle,path(d,wine,ink,.37)
    +stroke(`M${p(-.52,.04)}Q${p(-.17,.1)} ${p(-.09,.68)}
      M${p(-.2,.04)}L${p(-.04,.28)} ${p(-.04,.5)}
      M${p(.04,.13)}Q${p(.04,.36)} ${p(.2,.78)}
      M${p(.14,.4)}Q${p(.21,.05)} ${p(.55,.04)}`,rose,.53)
    +stroke(`M${p(-.34,.09)}L${p(-.2,.14)} ${p(-.14,.31)}
      M${p(.13,.31)}Q${p(.22,.12)} ${p(.34,.1)}`,pale,.33));
}

// The dark inner strakes are seen through the two *opposite* clear
// openings. They deliberately retain their station and height, even where
// they disappear behind a broken scarf in the near wall.
const aftSide=`M-120 0L-120 28 -118 32 -119 37 -116 39 -111 37 -110 40
  -105 40 -107 43 -99 42 -94 45 -91 44 -92 47 -83 45 -76 47 -72 46
  -74 48 -62 48 -57 50 -58 47 -53 49 -48 47 -44 50 -39 51 -37 49
  -35 51 -25 51 -23 49 -20 51 -11 50 -5 48 18 51 21 51 27 53 31 52
  33 56 39 55 44 57 43 54 49 55 55 52 53 49 55 50 56 41
  54 36 55 31 53 32 56 29 54 19 56 16 55 13 56 0Z`;

const bowSide=`M-24 0L-24 10 -20 11 -22 13 -16 12 -14 15 -12 13 -5 16 -2 14
   2 15 11 15.5 15 13 19 15 24 16
   24 24 25 26 28 25 26 28 30 29 28 31 32 32 32 35 35 36 34 40
   40 39 40 53 43 51 46 53 44 55 49 54 53 57 56 56 61 59
   64 58 69 62 68 64 71 63 76 65 86 73 91 81 95 93
   101 99 110 104 120 110 115 95 114 65 117 43 116 18 120 0Z`;

const prow=`M104 0L104 37 103 51 101 65 99 73
  93 76 91 79 92 83 88 87 87 93 84 94 89 95 89 97 95 98 98 102
  100 101 109 107 115 109 118 112 120 111
  Q114 103 113 91L119.3 94 120 92 114 87 112 79 114 55
  Q115 28 120 17L119 10 120 0Z`;

const sheerAft=(x,j)=>Math.max(0,j+1)*.036*(Math.abs(x+36)/15)**1.47;
const sheerBow=(x,j)=>Math.max(0,j+.32)*.83*(Math.max(x-15,0)/86)**1.84;
function interior(pen,rear){
  const d=rear?bowSide:aftSide;
  const sweep=rear?sheerBow:sheerAft;
  const s=rear?pen.boards(d,-24,120,17,5.3,sweep,'shadow'):pen.boards(d,-120,56,11,5.1,sweep,'shadow');
  let joists='';
  const ribs=rear?
    [[29,32,6],[45,53,2],[64,58,-2],[79,67,-4],[96,79,-7],[109,88,-10]]:
    [[-115,36,12],[-98,43,8],[-79,47,5],[-58,48,3],[-36,51,1],[-16,51,0],[7,52,-1],[27,53,-3],[48,55,-5]];
  for(const [x,h,d] of ribs){
    const p=[[x,0],[x-d*.2,h*.48],[x-d*.44,h*.77],[x-d,h]];
    joists+=band(p,[2.48,1.9,1.77,2.51],'#4b3931',black,.52)
      +stroke('M'+p.map(([x,y])=>pt(x-.87,y)).join('L'),'#8a6751',.35)
      +stroke('M'+p.map(([x,y])=>pt(x+1.03,y)).join('L'),black,.34)
      +rivet(p[1][0],p[1][1],.6);
  }
  joists+=area('M-120 0L-120 8Q-70 5 -30 9Q45 7 120 11L120 0Z','#193533',.58)
    +stroke('M-117 8L-95 8 -89 7 -80 7.5 -77 8 -74 7 -50 7.7M-58 8L-36 8M58 7L74 9 78 8 95 9 104 10','#617568',.45);
  return s+pen.cut(d,joists);
}

function stemHead(pen,rear) {
  let s=pen.boards(prow,83,121,14,7.1,(x,j)=>Math.max(0,x-90)*.034*Math.max(j,0),rear?'pine':'painted');
  const hw=`M110 0Q103 25 107 45L109 73 108 81Q109 104 120 111
    L119 107Q113 100 113 91L119 94 120 92 114 87 112 79 114 55
    Q115 28 120 17L119 10 120 0Z`;
  s+=path(hw,pen.m.oak,ink,.52)
    +area('M112 5Q107 38 110 60L110 82Q108 95 119 110Q110 93 112 80C110 58 112 18 115 4Z',old)
    +stroke('M112 5Q107 38 110 60L110 82Q108 95 119 110M114 90L119 92 M112 65Q112 44 115 29 M111 27L112 18 114 13',ash,.48)
    +stroke('M114 3L111 17 111 30M117 8L116 16 112 29M109 29Q109 43 108 54M110 78L111 66 112 68 112 60 M114 96Q116 104 119 106',ink,.41);
  if(rear){
    s+=forge(106.1,32,3.8,47,.6,pen.m)
      +rail([[104,49],[108,49.7],[112,51]],1.69,pen.m)
      +limeLine([[105,42],[112,46],[115,49]],4.3)
      +shell(109,41,6.4,4.2,14)+shell(107,38,4,2.4,0)
      +root(111,16,10)+root(115,9,6);
  }else{
    s+=path('M94 73L100 82 104 84 110 92 114 101 119 110 108 102 99 96Z',pen.m.water);
  }
  s+=path(`M84 94L88 96 91 99 97 100 96 102 104 104
      111 108 115 109 118 112 120 111 115 107Q108 104 102 99L98 94
      96 94 90 83 86 79 91 90Q93 94 84 94Z`,pen.m.rib,ink,.48)
    +area('M84 94L92 97 90 96 97 98 106 104 118 110 110 105 100 99 94 96 89 95Z',bone)
    +stroke('M87 95L93 98 95 98 98 100 101 100 109 106 115 108 118 111 M92 92L99 99 100 101 M89 84L91 88 92 90',salt,.44)
    +stroke('M88 94Q95 95 100 101L106 103M100 97L105 102 117 108M112 103L115 105M114 90L119 92',ink,.35)
    +run(86.8,94.5,6)+run(90.4,94.6,4.3)+run(118,109,6)+run(116,91,13)+run(118.7,92,6.3)
    +barnacle(103.2,103.8,1.21,27)+barnacle(105.4,104.5,.75,10)+barnacle(98.3,101.2,.84,37)
    +hawse(103.7,86.4,8.07,pen.m.brass,11)
    +stroke('M95 87Q95 93 102 95L106 95 109 93M96 81L99 79 100 79',ash,.47)
    +stroke('M98 78L97 75 98 76 97 72M109 81L108 78 108 75',brown,.44);
  return s;
}

function ringChain(points,m){
  let s='';
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i],a=points[i-1]??[x,y],b=points[i+1]??[x,y];
    const tilt=Math.atan2(b[0]-a[0],a[1]-b[1])*180/Math.PI;
    if(i%2===0){
      s+=at(x,y,tilt,path(`M-2.34 .91C-2.3 4.6 2.28 4.62 2.34 .92L2.34 -.78
        C2.35 -4.49 -2.34 -4.43 -2.34 -.76Z M-.81 .76Q0 2.84 .8 .76L.8 -.66Q0 -2.98 -.81 -.66Z`,m.ferric,black,.43)
        +stroke('M-1.91 .86Q-2 2.33 -.6 2.88M-1.96 .01L-2 -1.04M.94 -2.73L1.56 -2.09',ash,.32));
    } else {
      s+=at(x,y,tilt,path('M-.88 2.7L-.86 -1.8Q0 -3.4 .92 -2.12L.98 2.03Q.35 3.39 -.88 2.7Z',m.steel,black,.41)
        +stroke('M-.4 2.13L-.6 -.48 -.39 -1.9',brass,.41));
    }
  }
  return s;
}

function chain(pen){
  const p=[[104,85],[105.4,80.9],[107.1,76.7],[108,72.5],[109,68.1],[109.5,63.7],
    [110.1,59.3],[110.4,55],[110.3,50.6],[110,46.3],[109.6,42],[109.1,37.7],
    [109.3,33.4],[109.5,29.1],[109,24.7],[108.6,20.4],[108.5,15.9],[108,11.6],[108.4,7.4],
    [110.5,3.6],[114.4,2.5],[117.3,3.15]];
  return ringChain(p,pen.m)+barnacle(106.5,2.1,1.65,-27)+barnacle(112.3,1.2,1.1,-12);
}

function cable(){
  const cord=[[104,86],[103,82],[102.4,75],[101,65],[99.3,55],[97,45],[94.1,35],
    [90,24],[85,15],[80,9],[73,5],[66,3.2],[62,3.6],[61,5.8],[64,7.4],[73,6.4],
    [83,3.2],[94,2.2],[103,3.8],[111,3.3],[116,2.1]];
  return warp(cord,1.94)
    +stroke('M101 80L101 75 99 68M95 43L93 39 93 34 91 34M84 14L82 15 81 11',ash,.43)
    +path('M116 4L118 3 119 3.1 117.7 2 120 .6 116 1.4 118 .1 115 .9Z',old,brown,.32);
}

function shatter(pen){
  let s=pen.boards(bowSide,-24,120,17,5.1,sheerBow);
  const swell=`M-24 6Q-5 5 5 8L12 7 16 9 21 8Q33 9 40 14L44 13 61 21
    63 19 85 33 96 36 111 44 116 35 119 0 -24 0Z`;
  s+=pen.cut(bowSide,area(swell,'#173937',.42)
    +area('M-24 0L-24 3Q21 3 37 9Q83 17 104 42L116 38Q109 11 120 0Z','#292329',.54)
    +area('M43 52Q44 32 29 25Q46 30 48 5L50 31 58 47Z',old,.2)
    +stroke('M-17 8L-1 8 9 9 12 8 24 10Q43 13 63 24L72 28 82 35M49 12L74 26 89 33',ash,.29,.58)
    +stroke('M41 42L44 36 44 33M74 61L75 48 76 45 75 41 M86 61L86 53 89 38 M-6 12L-6 9 -5 8 -4 4',brown,.49));
  s+=forge(-17.3,6.8,3.35,12,6,pen.m)+forge(11,7.7,3.05,14.6,4,pen.m)
    +forge(34,20,3.34,38,-1,pen.m)+forge(51,28.2,4.33,54,6,pen.m)
    +forge(70,44,4.32,39,9,pen.m)+forge(82,51.7,2.97,31,10,pen.m)
    +forge(95,57.8,2.73,39,10,pen.m);
  s+=rail([[-23,10],[-14,12.6],[-1,13.6],[9,13.55],[15,12.1],[23,14.2]],1.16,pen.m,true)
    +rail([[25.4,22],[32,24],[40.4,27],[51,31],[72,42],[84,49],[96,57],[105,65]],1.42,pen.m)
    +rail([[41,44.9],[53,48.1],[68,55.1],[81,61.3],[92,69],[98,75]],1.61,pen.m)
    +rail([[41,51],[50,53],[63,57.5],[70,61],[78,64],[85,71],[93,81],[96,88]],1.88,pen.m,true);
  s+=path(`M24 15L29 20 28 17 31 18 33 26 30 26 33 31 32 35 36 35 35 40
    40 39 40 53 43 51Q41 38 43 35Q35 32 36 28Q34 21 25 13Z`,pen.m.rib,ink,.37)
    +stroke('M24 15L30 19 33 26 34 29 37 32 35 38 40 38 41 53',bone,.48)
    +stroke('M26 19L30 23 33 24M37 37L39 37 39 31 36 30M39 24L44 28',ink,.45)
    +run(42,51,6)+run(49.3,52.6,3.5)+run(62,58,5.6)+run(68,60,4.6)
    +run(78,63.3,7.1)+run(80,66.6,3.4)
    +barnacle(71.3,63.3,1.45,33)+barnacle(68.8,62.5,.85,38)
    +barnacle(60.4,58.7,1.03,20)+barnacle(82.4,69.6,.94,50);
  s+=staining(49.3,46.5,5,16)+staining(66,52,5,13)+staining(79,47,5,10)+staining(96,71,4,12)+staining(86,32,5,9)+staining(14,13,5,9)+staining(67,33,4,8)+staining(74,42,5,6)+cheekRim(pen);
  s+=hawse(78.3,53.1,4.76,pen.m.steel,7)+hawse(89.5,59.5,4.11,pen.m.steel,7);
  s+=path(`M15 11Q36 13 46 35Q43 22 53 28L67 40
     Q66 29 75 35C62 20 38 11 30 6L22 1 21 5 6 .6Z
     M36 16Q40 19 42 23Q44 18 51 23L48 18Z
     M50 22Q59 26 64 34Q63 28 60 26Z
     M21 8Q32 12 34 16L32 11Z`,wine,brown,.34)
    +stroke('M10 2Q25 4 31 10L38 14Q49 17 47 24Q57 27 66 37 M19 11Q34 11 43 28 M36 14L41 20 42 23 46 24 52 21',rose,.57)
    +stroke('M15 5L29 9 33 13 38 14 M48 20L54 22Q61 26 65 32M40 19L41 24 45 24 46 23',pale,.37);
  s+=root(-17,7,9)+root(-2,9,12)+root(26,12,18)+root(36,15,15)
    +root(46,18,15)+root(61,20,19)+root(72,11,20)+root(96,22,22)+root(113,17,9);
  s+=limeLine([[-24,2],[-13,3],[1,4.2],[15,7],[25,9],[40,13],[53,18],[73,29],[84,34],[109,48],[114,48]],5.8);
  for(const [x,y,w,h,a] of [[13,3,11,4,5],[18,4,14,5,5],[27,7,15,5,14],
    [36,8,17,6,13],[43,12.1,15,4.5,19],[48,13,12,8,17],[57,18,15.5,8,22],
    [64,22,12,5.5,14],[71,23,20,9.5,15],[78,30.5,13,8,22],[85,35,14.6,9.1,28],
    [91,37,9.7,8.2,25],[55,12,8,4.3,22],[62,15,11,4.6,23],[71,17,10,4.1,25],
    [80,21.2,12,6.8,19],[89,26,9,4.2,18],[99,31,10,5.4,34],[106,42,8,6,31]]){
    s+=shell(x,y,w,h,a);
  }
  s+=lamina(27,6,16,5,12)+lamina(43,11,17,6,15)+lamina(50,13,14,7,23)+lamina(63,20,17,6,16)+lamina(71,24,21,9,19)+lamina(83,30,16,12,21)+lamina(84,35,12,10,14)+lamina(77,21,12,6,24,1)+lamina(90,26,12,5,29)+lamina(61,15,13,5,9);
  s+=run(33,8.5,6)+run(51,13,7)+run(66,15,9)+run(80,21.5,13)+run(83,21,9)
    +run(101,32,15)+run(89,27,8)+run(106,39,8);
  for(const [x,y,r,a] of [[-20,3,1.2,22],[-17.5,1,1.5,18],[-12,2,1.1,-14],[-7,2.8,1.3,0],[4,.8,1.6,0],
    [6.4,2,1.1,35],[12,2,1.24,21],[41,2,1.9,-12],[46,1.5,1.36,17],[44,2.8,1.28,3],
    [48.3,2,1,-27],[52,3,2.65,11],[56,2.4,1.71,19],[58.4,1,1,43],[93,20.7,2,32],[85,32.3,1.3,22]]){
    s+=barnacle(x,y,r,a);
  }
  return s;
}

function counter(pen){
  const piece='M-120 0L-120 28 -119 31 -118 31 -119 35 -115 33 -115 37 -111 36 -106 41 -108 35 -105 35 -104 29 -106 24 -104 21 -104 0Z';
  let s=pen.boards(piece,-120,-104,9,5.3,(x,j)=>j*.12*(x+114));
  s+=forge(-117.7,15,2.8,29,-1,pen.m)
    +rail([[-119,30],[-114,31],[-107,34]],1.4,pen.m,true)
    +rail([[-119,18],[-114,19],[-107,20]],1.42,pen.m)
    +path('M-119 23L-120 31Q-119 43 -111 53L-109 55 -110 51 -107 52Q-116 40 -116 24Z',pen.m.rib,ink,.4)
    +stroke('M-119 24Q-119 43 -110 54M-114 40L-111 47 -109 49',bone,.44)
    +run(-111,49,5.2)+run(-108.6,51,10);
  s+=afterRib(pen,false)+root(-114,20,9)+root(-108,11,6);
  s+=limeLine([[-120,8],[-111,12],[-105,15]],4.2)+shell(-116,7,7,5.6,22)+shell(-111,9,8.1,7,18)
    +shell(-107,12,4.6,4,21)+run(-108,12,7.1)+run(-117,7,4.1)+barnacle(-116,22.8,1.29,14)
    +barnacle(-114,23.1,.96,34)+barnacle(-110,1.5,1.72,16);
  return s;
}

function backHull(pen){
  let s=pen.boards(aftSide,-120,56,12,5.1,sheerAft);
  s+=pen.cut(aftSide,area('M-120 10Q-97 5 -73 11L-61 9Q-34 8 1 18L8 17Q32 18 56 32L56 0 -120 0Z','#17362e',.52)
     +area('M-120 3Q-64 9 -25 6Q21 9 54 28L56 0 -120 0Z','#362222',.34)
     +stroke('M-119 7Q-99 6 -81 9L-73 8 -46 9M-31 11L-2 14 18 19 23 19 56 31','#84a798',.4)
     +stroke('M-111 37L-109 32 -109 28 -108 23 M-96 30L-95 27 -94 26 -94 21M-60 45L-59 35 -60 32 -59 27M-32 24L-32 22 -34 19 -34 16 M-4 48L-5 43 -5 39 -3 34M22 51L24 40 24 34',brown,.58));
  s+=rail([[-118,31],[-106,34],[-86,36],[-64,37],[-40,37.1],[-15,37],[8,39],[28,41],[48,44]],1.61,pen.m)
    +rail([[-118,16],[-105,17],[-81,18],[-64,18.7],[-37,19],[-14,19],[13,21],[29,23],[52,26]],1.56,pen.m)
    +rail([[-119,34],[-108,39],[-96,41],[-85,43],[-72,45],[-55,46],[-42,48],[-18,48],
      [-4,46],[11,48],[25,50],[37,52],[50,52]],1.73,pen.m,true);
  for(const [x,y,w,h,a] of [[-115,19,3.7,36,9],[-97,22,4,39,5],[-78,23,3.6,44,3],[-49,24,3.45,47,2],
    [-29,24,3.9,48,1],[-5,24,3.74,48,-2],[21,26,4.08,50,-4],[38,26,3.8,53,-6]]){
    s+=forge(x,y,w,h,a,pen.m);
  }
  for(const [u,y,w,h] of [[-102,34,4,10],[-74,45,4,7],[-68,37,6,13],[-50,36,4,6],[-48,18,5,7],[-34,37,5,13],[-29,24,5,8],[-12,37,6,13],[16,42,6,7],[37,43,5,12]])s+=staining(u,y,w,h);
  const edge='M49 0L50 13 49 19 50 27 48 37 49 49 45 55 49 54 55 51 52 47 54 41 56 42 54 36 55 31 53 32 56 29 54 19 56 16 55 13 56 0Z';
  s+=path(edge,pen.m.rib,black,.52)
    +stroke('M46 55L51 51 52 46 51 41 54 39 52 36 54 32M54 30L52 27 54 19 53 15 54 2',ash,.58)
    +stroke('M50 49L51 47 50 40 52 39 51 33M51 27L52 16 51 11 53 3',ink,.44)
    +forge(52.4,32,3.66,8,78,pen.m)+forge(52.5,16.9,3.25,7.2,87,pen.m)
    +run(-103.1,39,5.7)+run(-70,45,4.6)+run(-57.4,46.1,5.1)
    +barnacle(-69.2,47,1.17,8)+barnacle(-66.5,47.1,1.52,16)+barnacle(-62.7,47.6,.89,25)
    +barnacle(-35,50.3,1.33,-16)+barnacle(-32.1,49.7,.94,12);
  s+=path('M-93 0Q-85 4 -79 13L-73 9 -62 13Q-64 11 -63 10Q-42 7 -27 16Q-17 12 -6 21L14 24 19 28 22 25 35 30 49 36Q30 21 28 17Q22 17 16 13L9 17Q1 9 -12 9L-23 5Q-36 6 -68 3L-72 1Z M-65 7L-69 9 -76 8Q-73 5 -65 7Z M-9 14Q-1 16 10 22Q-1 18 -7 20Z',wine,brown,.35)
     +stroke('M-80 3L-77 9 -70 9 -62 11 -53 9 -31 14Q-17 10 -6 18L-1 19 5 21 12 21Q20 24 25 26L43 32 M-47 7L-29 11 -26 15 -23 13 -15 13 -1 19M19 15L24 21 34 27',rose,.49)
     +stroke('M-79 7L-73 11 -67 11 M-5 19Q4 19 11 23 M14 20L22 23 26 26 40 31',pale,.37);
  s+=limeLine([[-119,6],[-107,7.4],[-94,8],[-85,6],[-78,7],[-61,6.4],[-49,7],
    [-31,10],[-12,11],[-4,15],[9,15],[18,20],[32,22],[43,27],[54,30]],5);
  for(const [x,h,w] of [[-116,13,6],[-103,9,15],[-85,13,12],[-71,10,18],[-47,7,18],[-36,10,15],[-29,16,13],[-9,14,15],[4,17,17],[26,22,23],[37,18,10],[50,17,8]])s+=root(x,h,w);
  for(const [x,h,w,t,a] of [[-115,6,6,4,11],[-110,6,8,4.5,12],[-84,6,11,4,-8],
    [-76,6,12.4,6,9],[-69,7,7.5,4.3,20],[-42,6.3,11,6.4,16],[-32,7.5,14,6.3,6],
    [-24,8,9,5,11],[-12,10,15,7,8],[-3,11,14.8,8.2,15],[10,14,18.1,8,18],
    [23,18,16.5,7.6,16],[32,21,17.2,7.2,14],[42,26,12,8.4,24],[49,29,8.3,5.7,22],
    [31,12,10,5,13],[39,16,11,5.6,18],[46,20,8.2,5,27]]){
    s+=shell(x,h,w,t,a);
  }
  s+=lamina(-75,6,13,5,6)+lamina(-42,6,12,5,7)+lamina(-30,8,16,5,7)+lamina(-12,10,12,6,12)+lamina(-6,12,16,6,13)+lamina(16,16,15,7,18)+lamina(33,21,19,8,20)+lamina(47,28,11,7,24);
  s+=run(-77,7,4)+run(-44,7,5)+run(-21,9,6)+run(-14,9,4)+run(12,14,7.1)
    +run(18,17,11.2)+run(39,15,7)+run(46,18,7.1)
    +barnacle(-101,2.1,1.82,13)+barnacle(-106,1.4,1.38,-12)+barnacle(-56,1.4,1.4,20)
    +barnacle(-52,2,2.1,14)+barnacle(17,3,2.2,5)+barnacle(21,2,1.42,19)
    +barnacle(43,11,2,14)+barnacle(46,10,1.4,32)+barnacle(51,3,1.62,-14);
  return s;
}

function tackle(){
  return stroke('M-68 59Q-50 56 -35 72 M-70 60Q-54 53 -35 71M-38 71Q-5 53 48 65',brown,.46)
    +stroke('M-67 60Q-48 56 -35 72 M-36 71Q-5 53 48 65',ash,.26)
    +path('M-67 57Q-47 48 -36 70L-38 62 -42 59 -45 55 -50 54 -54 51Q-56 55 -64 55Z M-56 54Q-53 54 -47 56Q-49 54 -55 53Z',wine,ink,.32)
    +stroke('M-65 56Q-50 50 -39 64',rose,.42)+run(-58,54,6.4);
}

function broadside(pen,rear){
  if(rear){
    return interior(pen,true)
      +afterRib(pen,true)+mast(pen,true)+web(pen,true)+tackle()+limbers(pen)
      +backHull(pen)+longRib(pen,false)+bilge()
      +bulkhead(pen,true)+stemHead(pen,true)+chain(pen);
  }
  // The H96 arch grows on the OUTSIDE of the opposite (-V) strakes.
  // Its root at U=-86, V=-64 is hidden from the broken (+V) broadside.
  return longRib(pen,true)+interior(pen,false)+afterDeck(pen)+bulkhead(pen,true,true)
    +tackle()+web(pen)+limbers(pen)+mast(pen,false)+bulkhead(pen,false)+counter(pen)
    +shatter(pen)+stemHead(pen,false)+cable();
}

export function elevation(face) {
  const pen=kit(face);
  const drawing = face==='right' ? headOn(pen) : broadside(pen,face==='back');
  const drawings = pen.cut('M-130 -.18H130V120H-130Z',drawing);
  return `<g stroke-linejoin="round" stroke-linecap="round">${pen.defs()}<g transform="scale(${face==='back'?-1:1} -1)">${drawings}</g></g>`;
}

// Looking along -U from the stem. x is -V here. The after ribs, mast
// and port cheek are drawn anew in projection across the beam.
function ribEnds(pen) {
  let s=jaw(pen,`M-65 24Q-64 66 -52 77L-47 82 -46 81 -49 75
       Q-60 60 -58 41L-59 27Z`,
    'M-63 35Q-63 66 -47 81Q-61 65 -62 35Z',
    'M-61 30Q-61 60 -49 75Q-58 55 -57 23Z',
    'M-63 48Q-60 63 -57 67M-56 68L-51 75 -51 73',true);
  s+=jaw(pen,`M64 33L65 31 63 51 64 56 62 55Q61 70 55 81L55 84 51 86
    53 86Q49 93 43 96L41 96Q51 78 52 67L48 70 46 69 51 63 54 57 55 41Z`,
    'M62 43Q62 75 43 96Q59 81 60 39Z',
    'M55 47Q57 67 44 92L52 71 51 67 48 69 50 62 54 53Z',
    'M58 48L56 65M57 68L55 77 52 81M60 70L56 78M53 81L48 88 50 83 M47 89L44 92',true);
  s+=run(44,92,9)+run(50,80,8)+run(47,69,6)+run(-49,77,6);
  s+=path(`M-54 26L-53 78 -51 76 -50 80 -49 78 -48 82 -46 79
    -45 81 -44 76 -43 78 -42 50 -42 23Z`,pen.m.oak,black,.45)
    +stroke('M-51 72L-50 79 M-48 77L-48 60 M-45 80L-45 63',ash,.37)
    +stroke('M-49 79L-49 67 M-46 81L-47 67',black,.4)
    +warp([[-53,71],[-49,70],[-45,71],[-43,72]],.82)
    +warp([[-54,73],[-49,72],[-44,73]],.65);
  s+=path('M-64 48Q-53 60 -52 69L-47 70Q-37 63 -16 61L16 56 51 57 64 51 62 48Z',pen.m.film,black,.51)
    +stroke('M-62 50Q-54 57 -51 68Q-46 62 -35 60L-9 57M-52 68Q-43 54 -13 53',pale,.38)
    +stroke('M-53 66Q-57 55 -53 51M-46 69L-39 63 -35 63 -32 61',wine,.54);
  return s;
}

const nose=`M-72 0L-71 21 -72 42 -72 51 -68 53 -69 57 -64 56
  -62 59 -54 59 -48 64 -43 66 -42 69 -37 69 -34 72 -35 74 -30 75
  -26 81 -19 88 -17 93 -18 99 -15 98 -8 104 -4 106 -2 110 1 112
  6 104 11 103 14 99 18 97 18 91 23 85 24 81 30 78 32 76
  39 73 38 71 45 66 50 66 49 64 54 62 55 59 62 60 65 56 68 56 72 51
  71 35 72 29 71 17 72 0Z`;

function beak(pen) {
  const spine=`M-16 0L-12 16 -11 34 -12 47 -10 56 -11 77 -8 93 -2 110 1 112
     5 105 9 85 11 70 10 58 13 49 12 33 11 24 15 0Z`;
  let s=path(spine,pen.m.oak,black,.6)
    +area('M-11 0Q-6 34 -9 49L-9 68Q-9 95 1 111L-6 76 -4 44 -6 23 -4 0Z',old,.85)
    +area('M6 3L4 32 7 71 3 101 9 86 9 78 10 68 9 58 11 49 9 39 10 22 13 2Z',dim)
    +stroke('M-13 3L-9 23 -10 34 -10 51 -8 57 -8 75 -5 94 -1 107 M-8 4L-5 18 -7 34 -5 57 -7 68 -5 84M7 98L9 73 8 59 10 46 9 36 11 12',ash,.45)
    +stroke('M-4 3L-2 12 -5 29 -4 53 M-9 35L-8 50 -7 49M-4 76L-6 86 -2 100 M6 49L7 62 5 90 M9 37L8 42 7 28 6 14 10 4',ink,.45)
    +path('M-3 0L-2 21 -3 38 -2 49 -3 62 -2 82 -3 96 0 111 2 103 4 93 3 66 4 44 3 18 4 0Z',pen.m.steel,black,.48)
    +stroke('M-2 1L-1 21 -2 39 -1 51 -2 62 -1 84 -2 96 0 108',brass,.47)
    +stroke('M2 2L1 21 2 42 1 55 2 99',pitch,.47);
  for(const [h,w] of [[9,14],[30,12.2],[54,10.7],[72,10.2],[91,8.3]]){
    s+=path(`M${pt(-w,h)}L-1 ${h+5} 1 ${h+5} ${pt(w,h)} ${pt(w,h-3)}
       3 ${h+.7} .7 ${h-1.1} -3 ${h+.7} ${pt(-w,h-3)}Z`,pen.m.ferric,black,.48)
      +stroke(`M${pt(-w,h-.5)}L-.2 ${h+4.1} ${pt(w,h-.5)}`,ash,.39)
      +rivet(-w*.72,h-.1,.72)+rivet(.1,h+2.3,.93)+rivet(w*.73,h-.23,.79);
  }
  s+=path('M-12 92L-10 100 -9 105 -6 104 -3 109 1 112 6 104 11 103 9 99 6 96 3 98 1 97 -6 102 -6 98Z',pen.m.rib,black,.48)
    +stroke('M-12 93L-9 100 -8 104 -6 103 -2 107 1 111 4 105 8 103',bone,.59)
    +stroke('M-6 102L-4 106 0 101 2 108 M5 102L9 101',ink,.44)
    +run(-9,98,8)+run(9,100,5)+barnacle(5,104,.87,-36);
  return s;
}

// The two cast rings seen at a grazing angle are fitted *through* the
// cheeks. Front hemp and the starboard anchor chain have distinct leads.
function collar(pen,side) {
  const s=side;
  const cheek=`M-6 41Q-1 74 -3 80Q-10 92 -18 94Q-13 97 -11 97L-15 99
    -12 100Q-3 98 -2 99Q7 91 6 84L4 66Q1 56 -6 41Z`;
  const upper=`M-16 95Q-9 94 -6 91L-4 89 -1 88
    Q-4 96 -11 96L-13 98 -11 100Q-4 99 2 93L1 97 -8 101 -16 100 -14 98Z`;
  let g=path(cheek,pen.m.rib,black,.46)
    +path('M-2 55L-1 68 -2 84 -6 91 -2 94 3 88 5 85 4 72 0 58Z',s<0?pen.m.water:pen.m.oak)
    +path(upper,pen.m.rib,ink,.41)
    +stroke('M-16 95L-13 98 -14 99 -9 99 -8 98 -5 98 2 93M-6 45Q1 60 -1 81 M4 81L3 70 2 69 0 59',ash,.54)
    +stroke('M-5 47L-1 57 0 65 2 74M-11 93L-7 94 -5 93 -3 93',ink,.35)
    +run(-13,95,4)+run(3,91,6);
  g+=`<g transform="translate(2 86.4) scale(.48 1)">${hawse(0,0,8.07,pen.m.brass,9)}</g>`;
  g+=run(4.8,80,6)+run(3,74,5);
  return `<g transform="translate(${s*47} 0) scale(${s} 1)">${g}</g>`;
}

function headOn(pen) {
  const sweep=(x,j)=>Math.max(0,j+.67)*2.11*(1-(Math.abs(x)/73)**.79);
  let t=ribEnds(pen)+shoulders(pen)+pen.boards(nose,-72,72,17,5.2,sweep);
  let coat=area('M-74 7Q-26 7 -2 25Q14 16 20 16L29 11 41 12 74 3 74 0 -74 0Z','#122f2b',.55)
    +area('M-72 32Q-36 38 -5 63L2 56 18 54 72 33 72 38Q20 49 3 76Q-52 31 -72 34Z','#976d4a',.19)
    +stroke('M-71 10Q-27 11 -4 27M12 26L16 25 22 20 27 20 M23 16L30 15 39 12 51 10 68 9','#82a392',.39)
    +stroke('M-66 42L-65 38 -66 32 M-54 54L-54 41 -52 43 -51 37 M-21 55L-22 49 -21 47 -22 42M26 64L26 58 24 57 23 46M39 41L40 35 42 33 41 30M61 53L60 46 62 48 61 38',brown,.57);
  for(const side of [-1,1]){
    const s=(u,h)=>[u*side,h];
    coat+=rail([s(70,17),s(52,18),s(36,22),s(19,29),s(7,36)],1.58,pen.m)
      +rail([s(71,40),s(53,44),s(36,50),s(24,57),s(16,64),s(7,71)],1.75,pen.m)
      +rail([s(71,50),s(62,54),s(50,59),s(38,66),s(27,75),s(15,87),s(8,97)],2.08,pen.m,true);
    for(const [x,h,a] of [[69,51,2],[54,59,-3],[35,68,-6],[18,85,-3]]){
      coat+=forge(x*side,h*.5,3.8,h,a*side,pen.m);
    }
    coat+=band([s(72,0),s(70,24),s(71,44),s(70,54)],2.34,pen.m.oak,ink,.56)
      +stroke(`M${pt(side*70,1)}L${pt(side*68.9,24)} ${pt(side*70.1,43)} ${pt(side*69.4,53)}`,ash,.44);
  }
  t+=pen.cut(nose,coat)+stroke(nose,black,.52)
    +limeLine([[-71,51],[-63,56],[-55,58],[-39,67],[-26,77],[-17,89],[-7,101]],4.4)
    +limeLine([[7,102],[18,88],[30,76],[43,66],[56,59],[64,57],[71,52]],4.3)
    +collar(pen,-1)+collar(pen,1)+beak(pen)
    +path(`M-69 1L-63 8 -57 6 -53 18Q-45 11 -36 20L-35 15 -19 27 -30 12
      Q-50 5 -54 4L-57 2Z M-53 10Q-44 11 -41 15L-48 13Z
      M13 13Q28 4 34 14L40 11 56 18Q53 15 70 9L62 8 56 11 48 7 39 8 30 7 21 5Z`,wine,ink,.35)
    +stroke('M-62 7L-55 6 -53 14 -44 13 -39 16 -35 16 -21 24 M26 9Q32 9 35 13L40 10 56 16',rose,.55)
    +limeLine([[-71,7],[-55,8],[-42,13],[-29,14],[-12,21],[-5,24]],6)
    +limeLine([[7,26],[18,17],[33,14],[45,11],[58,13],[71,7]],4.2);
  for(const [x,h,w] of [[-68,10,6],[-58,13,16],[-35,15,13],[-21,19,13],[-11,24,10],[-3,19,12],[6,17,13],[13,20,10],[28,11,20],[48,14,12],[58,18,9],[65,8,11]]){
    t+=root(x,h,w);
  }
  for(const [x,h,w,d,a] of [[-67,6,9,5,11],[-61,8,10,6,20],[-48,8,13.6,6,18],[-41,10,11,7,24],
    [-32,13,16,6,21],[-24,14,12,8,25],[-17,19,11,6,25],[-12,24,9,5,26],[-10,28,6,4,22],
    [11,23,7,6,-43],[17,17,10,6,-35],[24,14,10,6,-32],[32,13,13,6,-26],[43,9,12,5,-26],[58,11,9,5,-15],[65,7,10,6,-25]]){
    t+=shell(x,h,w,d,a);
  }
  t+=lamina(-56,8,13,6,18)+lamina(-33,13,16,6,18)+lamina(-18,18,15,7,23)+lamina(17,18,13,6,-30)+lamina(33,12,15,6,-26)+lamina(60,10,12,6,-16);
  t+=run(-45,12,7.5)+run(-27,15,6.4)+run(-15,19,8)+run(22.5,14,5.6)+run(56.1,13,9)
    +run(-61.5,56,8.5)+run(-65,55,4.3)+run(67,55,6.7)
    +barnacle(-39.2,67.4,1.25,13)+barnacle(-37,69,1.03,11)
    +barnacle(25,79.1,1.37,-24)+barnacle(27.1,77,1.07,-20)+barnacle(31,74.4,1,-34)
    +barnacle(-32,3,2.1,12)+barnacle(-36,2,1.4,18)+barnacle(-5,1.6,1.71,14)
    +barnacle(22,1.4,1.66,8)+barnacle(51,1.8,1.47,20)+barnacle(54,2.2,1.27,12);
  for(const [u,y,w,h] of [[-49,44,6,10],[-34,50,4,8],[-31,21,6,6],[-21,62,4,8],[-17,66,5,11],[8,50,3,7],[22,57,5,14],[41,48,6,11],[54,43,5,7],[62,40,4,15]])t+=staining(u,y,w,h);
  const cableEnd=[[-49,86],[-52.4,82],[-55,75],[-57,63],[-58.7,52],[-60,39],
    [-62,27],[-65,14],[-68,8],[-68.1,5],[-65.3,3],[-59.5,4.8],[-57,3],[-61,2]];
  return t+warp(cableEnd,1.93)
    +ringChain([[49,85],[52,82],[54.1,78.4],[55.4,74.2],[56.3,70],[57,65.6],[57.6,61.4],
      [58.2,57.1],[58.7,52.8],[59.2,48.5],[59.6,44.2],[60,39.9],[60.5,35.6],
      [60.9,31.3],[61.2,27],[61.7,22.7],[62.4,18.4],[63.3,14.1],[64.1,9.8],[65.6,5.8],[68.1,3.1]],pen.m);
}

// Accreted lips spread like nested fans along the flooded edge. A single
// colony catches the light on some of its rings and loses it on others.
function lamina(x,y,w,h,angle,stain=0) {
  const f=(u,z)=>pt(u*w,h*z);
  const lip=(q)=>`M${f(-.5,q*.09)}Q${f(-.32,.08+q*.24)} ${f(-.41,.35+q*.24)}
    C${f(-.36,.31+q*.23)} ${f(-.24,.25+q*.16)} ${f(-.19,.38+q*.36)}
    Q${f(-.15,.4+q*.39)} ${f(-.09,.37+q*.32)}C${f(.04,.21+q*.32)} ${f(.21,.28+q*.27)} ${f(.28,.63+q*.36)}
    Q${f(.34,.49+q*.38)} ${f(.5,.61+q*.36)}`;
  const back=`Q${f(.38,.73)} ${f(.35,.42)}Q${f(.25,.51)} ${f(.13,.21)}
      C${f(-.04,-.14)} ${f(-.32,-.09)} ${f(-.5,.09)}Z`;
  let s=path(lip(.91)+back,stain?'#80614c':'#a17e60',ink,.39)
    +area(`${lip(.96)}Q${f(.41,.93)} ${f(.3,.6)}
      Q${f(.27,.67)} ${f(.25,.46)}
      C${f(.1,.17)} ${f(-.16,.47)} ${f(-.15,.31)}
      Q${f(-.22,.13)} ${f(-.33,.21)}Q${f(-.34,.11)} ${f(-.5,.09)}Z`,bone)
    +stroke(lip(.11),ash,.27)+stroke(lip(.46),old,.34)+stroke(lip(.78),salt,.48)
    +stroke(`M${f(-.36,-.01)}Q${f(-.2,.11)} ${f(-.23,.28)}
      M${f(-.15,.05)}Q${f(.04,.03)} ${f(.17,.26)}
      M${f(.22,.24)}Q${f(.33,.61)} ${f(.35,.56)}`,bone,.34)
    +stroke(`M${f(-.25,.32)}L${f(-.2,.41)} ${f(-.19,.57)}
      M${f(.11,.23)}Q${f(.18,.3)} ${f(.22,.54)}M${f(.27,.65)}L${f(.29,.76)}`,old,.25);
  return at(x,y,angle,s);
}

function staining(x,y,w,h) {
  const p=(u,v)=>pt(u*w,-v*h);
  return at(x,y,0,area(`M${p(-.51,0)}L${p(-.3,.31)} ${p(-.27,.79)} ${p(-.16,.23)}
     ${p(-.08,.74)} ${p(.04,1)} ${p(.05,.41)} ${p(.25,.18)} ${p(.32,.6)}
     ${p(.41,.07)} ${p(.39,-.11)}Z`,'#924833',.6)
     +stroke(`M${p(-.1,.07)}L${p(-.2,.18)} ${p(-.16,.31)}
       M${p(.1,.14)}L${p(.07,.67)} ${p(.15,.5)}`,'#c89369',.32,.69)
     +oval(-w*.29,-h*.39,.32,.29,old,'none')+oval(w*.19,-h*.83,.37,.44,brown,'none'));
}

function limbers(pen) {
  return path(`M26 51L38 57 36 61 32 60 40 63 39 65 49 65
      53 68 55 67 51 64 56 65 56 62 50 61 51 54 46 51 44 59 40 58 37 54Z`,pen.m.oak,ink,.53)
    +stroke('M30 53L36 56 40 61 47 62 48 54 M36 62L46 64 52 67 49 64 55 64',ash,.46)
    +stroke('M35 55L39 58 43 59 45 58 46 55 M41 63L51 65 47 63 51 63',ink,.44)
    +path('M43 62L43 65 47 65 49 61 46 60Z',pen.m.ferric,brown,.33)+rivet(46,62.9,.73)
    +barnacle(47,65.3,1.22,15)+run(48.4,60.3,5.9)+run(39,61,5.1)
    +warp([[50,66],[50.4,63],[51.5,60.7]],.73);
}

// On the head-on projection the two cheek plates meet the heavier centre
// timbers. Break each knee individually, following the surviving fasteners.
function shoulders(pen) {
  const left=`M-46 50L-51 78 -49 89 -44 94 -40 94 -38 97 -27 97 -25 100 -18 99
     -17 102 -12 102 -8 105 -6 95 -13 86 -16 73 -27 66 -40 61Z`;
  const right=`M8 92L8 104 15 101 20 102 19 100 32 98 34 99 37 98 43 96 48 91
     51 85 49 66 44 49 23 60 18 76Z`;
  const pitch=(x,j)=>Math.max(1,j)*.51*(1-Math.abs(x)/55);
  let s=pen.boards(left,-52,-6,10,5.82,pitch,'painted',48)
    +pen.boards(right,6,51,10,5.82,pitch,'painted',48);
  s+=rail([[-45,92],[-39,94],[-29,95],[-19,97],[-10,102]],1.44,pen.m,true)
    +rail([[44,92],[37,95.5],[29,96],[17,99],[10,101]],1.57,pen.m,true)
    +rail([[-47,73],[-38,76],[-28,80],[-20,84],[-10,88]],1.56,pen.m)
    +rail([[46,73],[38,76],[27,81],[19,84],[10,88]],1.62,pen.m)
    +forge(-32,85,3.4,21,5,pen.m)+forge(28,86,3.21,21,-7,pen.m)
    +staining(-32.5,80,5,11)+staining(27,80,6,12)
    +run(38,95,7)+run(30,96,4.4)+run(-28,95,6)+run(-38,94,4.2)
    +barnacle(-22,99.5,1.15,23)+barnacle(-19.8,100.1,.88,20);
  return s;
}

function afterDeck(pen) {
  const beam=`M-110 39Q-84 43 -78 46L-73 46 -69 49 -71 47
     Q-62 49 -56 48L-52 50 -43 49Q-35 52 -25 45
     L-25 42Q-36 48 -48 46L-66 45 -80 43 -92 41 -103 37Z`;
  return path(beam,pen.m.oak,ink,.46)
    +stroke('M-109 39L-105 40 -97 41 -93 41 -78 46 -75 46 -74 45 -70 47M-67 47L-57 48 -51 49 -40 49Q-34 50 -26 45',ash,.47)
    +stroke('M-95 41L-81 44 -78 44 -62 46 -51 47 M-44 48L-38 47 -33 47',pitch,.42)
    +path('M-65 47L-56 51 -56 49 -50 50 -53 47Z',dim,ink,.4)
    +band([[-60,45],[-55,43],[-49,39],[-43,33],[-40,25]],[1.3,1.8,1.87,1.6,1.8],pen.m.oak,black,.41)
    +stroke('M-61 46Q-43 41 -39 24',brass,.48)
    +forge(-53.5,42,3.42,6.8,-42,pen.m)
    +run(-69,46,4)+run(-53.4,46,7)+run(-95,41,5)+run(-90,42,7);
}

function bilge() {
  return root(-85,16,9)+root(-90,10,7)
    +lamina(-88,3,9,4,14)+lamina(-82,7,6,6,19)
    +staining(-81,24,3,14)+staining(-87,25,4,6)
    +run(-82,11,6)+barnacle(-88,1.1,1.55,14)+barnacle(-84,1.2,.96,-12);
}

function cheekRim(pen) {
  return path('M76 64Q85 73 88 81L87 80 90 85 89 88 96 95 95 89 89 81 87 76 84 75Z',pen.m.rib,black,.43)
    +stroke('M78 67L85 75 87 81 89 84 90 89 94 92',bone,.58)
    +run(85.5,77.5,5.4)+run(89.1,87,9.5)+barnacle(88.5,83.7,1.1,53);
}
