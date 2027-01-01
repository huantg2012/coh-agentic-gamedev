// 余烬脊环窑。图纸用 U、V、H 原尺寸绘制，0° 是正门，90° 是塌口。
// 砖灰缝、拉箍和断茬都按同一周向里程展开。只在图纸最外层翻转 H。
const section = [
  [0,104], [4,103], [64,88], [68,87], [72,82], [80,72], [84,68],
  [92,60], [96,56], [100,52], [104,47], [108,43], [116,36],
  [120,33], [128,28], [132,27], [142,26],
];
const corbels = [68, 80, 96, 104];
const colour = {
  brick: ['#994d35','#b65e41','#ab573b','#85432f','#a7583d','#894736','#c17453','#914332'],
  salt: ['#c68764','#d69f7d','#b58069','#e2b494','#b77253','#dfac91'],
  burnt: ['#743e30','#64342a','#7e4837','#764333','#5d372d','#96503b'],
  hearth: ['#743726','#692f21','#532a21','#83402c','#91412b','#4d2c22'],
};
const ink = '#37241f', coke = '#2c2321', paper = '#f4efe4', iron = '#574139';
const round = n => +n.toFixed(2);
const sin = d => Math.sin(Math.PI * d / 180);
const cos = d => Math.cos(Math.PI * d / 180);
const wrap = a => ((a + 540) % 360) - 180;
const noise = k => {
  const n = Math.sin(k * 77.037 + 29.49) * 24587.73;
  return n - Math.floor(n);
};
const pick = (a, k) => a[Math.floor(noise(k) * a.length)];
const row = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
function radius(h) {
  for (let i = 1; i < section.length; ++i) {
    const [top, next] = section[i], [base, r] = section[i-1];
    if (h <= top) return r + (next-r) * (h-base) / (top-base);
  }
  return 26;
}
const path = (d, fill = 'none', pen = ink, w = .35, op = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${pen}" stroke-width="${w}" opacity="${op}"/>`;
const line = (d, pen, w, op) => path(d,'none',pen,w,op);
const poly = (pts, ...props) => path('M' + pts.map(([x,y]) => round(x)+','+round(y)).join('L') + 'Z', ...props);
const rect = (x,y,w,h,fill,pen=ink,sw=.35,r=0) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${r}" fill="${fill}" stroke="${pen}" stroke-width="${sw}"/>`;
const circle = (x,y,r,fill,pen=ink,sw=.3) =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="${fill}" stroke="${pen}" stroke-width="${sw}"/>`;
const group = (t, body) => `<g transform="${t}">${body}</g>`;
const at = (x,y,body,sx=1,sy=1) => group(`translate(${round(x)} ${round(y)}) scale(${round(sx)} ${round(sy)})`,body);
const spin = (deg, body) => group(`rotate(${round(deg)})`,body);
const clip = (id, body) => `<g clip-path="url(#${id})">${body}</g>`;
function stud(x,y,r=.53) {
  return circle(x,y-.09,r+.1,coke,'none') + circle(x,y,r,'#996647',coke,.25)
    + circle(x-.22*r,y+.34*r,r*.49,'#e5bf90','none');
}

// 错缝砌体。返碱斑、熏黑处和缺角固定在砖上，转到相邻立面仍可对读。
const efflorescence = [
  [30,49,15,9], [49,38,10,11], [7,76,11,13], [-36,22,8,9],
  [81,53,16,6], [128,22,12,16], [141,76,13,12], [147,45,10,8],
  [215,51,13,11], [246,93,13,7], [296,74,9,10], [324,104,17,8], [70,112,14,10],
];
const field = (a,h,areas) => areas.some(([u,v,w,d]) => ((wrap(a-u)/w)**2 + ((h-v)/d)**2) < 1);
const smuts = [[-4,41,28,32], [-55,28,20,36], [98,35,21,23], [184,43,12,57], [196,30,12,30], [-140,102,19,24]];
function brick(x0,x1,x2,x3,h,H,key,shades,plain=false) {
  const width = x1-x0, m = Math.min(.16,width*.08);
  const cut = Math.min(width*.22, noise(key+1) ** 4 * .8+.13);
  const B=h+.08, T=H-.08;
  const points=[[x0+m,B+cut],[x0+m+cut,B],[x1-m,B],[x2-m,T-cut*.72],
    [x2-m-cut,T],[x3+m,T],[x3+m,T-cut]];
  const washed=shades===colour.salt;
  let piece = poly(points,pick(washed && noise(key+6)<.49?colour.brick:shades,key),ink,.25);
  if (width > 2.5) {
    piece += poly([[x3+.14,T],[x2-cut-.18,T],[x2-cut-.29,T-.18],[x3+.29,T-.33]],
      '#f4c591','none',.25,.35);
    piece += poly([[x0+m+.1,B+cut],[x0+m+cut,B],[x1-m,B],[x1-m-.23,B+.33],[x0+cut+.22,B+.22]],
      '#48271f','none',.25,.44);
    if (!plain && washed) {
      const cx=.17+.66*noise(key+4),cy=.1+.8*noise(key+7);
      const bias=.64+noise(key+3)*.7;
      const curve=Array.from({length:15},(_,i)=>{
        const r=.32+.49*noise(key+22*i), a=i*24;
        const u=Math.max(.03,Math.min(.97,cx+.78*r*cos(a)));
        const v=Math.max(.03,Math.min(.97,cy+bias*r*sin(a)));
        return [x0+(x3-x0)*v+(width-.5)*u+.2,h+v*3.75+.12];
      });
      piece+=poly(curve,'#f2d1ad','none',.25,.39+noise(key+5)*.27);
    }
    if (!plain && noise(key+5) < .4) {
      const x=(x0+x3)/2 + width*(.17+.46*noise(key+3)), y=h+1.1+noise(key+8)*1.55;
      const d=.16+.83*noise(key+11);
      piece += poly([[x-d,y+.41],[x+.53*d,y+d*.93],[x+.92,y+.26],[x+.39,y+.19],[x-.23,y-d*.54]],
        noise(key+4)<.38?'#efb382':'#461e18','none',.25,.46);
      piece += line(`M${round(x-.27)} ${round(y-d*.54)}l.68 ${round(.21+d*.52)}`,'#eab17b',.26,.81);
    }
  }
  return piece;
}
function course(yaw,h,H,R,S,n,offset,layer='wall') {
  const step = 360/n;
  return row(n,i=>{
    const a=(i+offset+.5)*step, view=wrap(a-yaw), k=i*47+h*311+offset*32;
    if (Math.abs(view) >= 90+step/2) return '';
    const left=sin(Math.max(view-step/2,-90)), right=sin(Math.min(view+step/2,90));
    let shades = colour.brick;
    if (layer==='hearth') shades=colour.hearth;
    else if (field(a,h+2,efflorescence) && noise(k+7)>.19) shades=colour.salt;
    else if (field(a,h+2,smuts) || h===0 || h>=124 || noise(k+32)<.11) shades=colour.burnt;
    return brick(R*left,R*right,S*right,S*left,h,H,k,shades,layer!=='wall');
  });
}

// 拱脚 H28，半圆净券 R32。右侧断缘各画一条，坐标为 [-V,H]。
const breachL = [
  [-29,0],[-28,4],[-30,5],[-27,7],[-27,11],[-25,12],[-26,16],
  [-29,16],[-28,20],[-31,21],[-30,24],[-27,25],[-28,28],[-25,29],
  [-24.5,33],[-27,34],[-27,37],[-25,39],[-25,42],
];
const breachR = [
  [27,0],[28,3],[25,5],[25,8],[28,9],[29,12],[26,13],[25,16],
  [27,18],[25,19],[25,24],[29,26],[30,29],[27,31],[27,34],[24.5,34],
  [25,38],[27,39],[26,42],
];
const breachTop = [
  [-21,42.5],[-20,45],[-15,45],[-13,47],[-11,46],[-9,49],[-4,48],
  [-3,51],[1,52],[4,50],[7,50],[9,47],[13,48],[15,44],[19,45],[21,42.5],
];
const breach = [...breachL,...breachTop,...[...breachR].reverse()];
const door = 'M-32 0V28A32 32 0 0 0 32 28V0Z';
function reach(edge, H) {
  for (let i=1; i<edge.length; i++) {
    const [x,h]=edge[i-1], [X,t]=edge[i];
    if (t>=H) return Math.abs(x+(X-x)*(H-h)/(t-h));
  }
  return Math.abs(edge.at(-1)[0]) * Math.max(0,(52-H)/10);
}
function edgeInset(face,sign,h) {
  if (face==='front'&&sign===1) return reach(breachL,h);
  if (face==='back'&&sign===-1) return reach(breachR,h);
  if (face==='right'&&sign===-1) return Math.sqrt(Math.max(0,32**2-Math.max(0,h-28)**2));
  return 0;
}
function outline(face) {
  const side = sign => {
    const result=[];
    for (let h=0; h<132; h+=4) {
      const lip=corbels.includes(h)?1.5:0;
      for (let t=0; t<=4; ++t) {
        const r=radius(h+t)+lip*(1-t/8);
        result.push([sign*Math.sqrt(r*r-edgeInset(face,sign,h+t)**2),h+t]);
      }
    }
    return result;
  };
  return [...side(-1),...side(1).reverse()];
}
function masonry(yaw,url) {
  let s='';
  for(let h=0; h<132; h+=4) {
    const lip=corbels.includes(h)?1.5:0, R=radius(h)+lip, S=radius(h+4)+lip*.5;
    const count=Math.round((R+S)*Math.PI/(lip?7:9));
    s+=course(yaw,h,h+4,R,S,count,h%8?.52:.02);
    if(lip) {
      s+=path(`M${-R} ${h}h${R*2}v-1h${-R*2}Z`,'#331d17','none',.25,.48);
      s+=line(`M${-R} ${h}h${R*2}`,ink,.59);
      s+=line(`M${-S} ${h+3.88}h${S*2}`,'#e9b78b',.39,.76);
    }
    s+=rect(-R,h,R*2,4,url('turn'),'none');
  }
  return s;
}

// 双层断茬。近壁缺口露出另一侧被烟熏黑的内沿。
function chimney(yaw) {
  const crest=[134,136,138,142,143,140,141,142,141,137,134,133,134,134,137,137,142,141,139,142,143,139,135,134];
  return [true,false].map(far=>row(24,i=>{
    const a=i*15-yaw,b=a+15, H=crest[i],k=19*i;
    if ((cos(a+7.5)<0)!==far) return '';
    const l=Math.min(sin(a),sin(b)),r=Math.max(sin(a),sin(b));
    const R=h=>radius(h)-(far?2.9:0);
    let s='';
    for(let h=132;h<H;h+=4) {
      const t=Math.min(H,h+4),L=l*R(h),B=r*R(h),T=r*R(t),A=l*R(t);
      const shade=far?pick(['#472e26','#513126','#59332b'],i):pick(h===132?colour.burnt:colour.brick,k+h);
      if(t===H) {
        const d=Math.min(.78,(T-A)*.25);
        s+=poly([[L,h],[B,h],[T,H-.52],[T-d,H],[A+d,H-noise(k)*.7],[A,H-.66]],shade,ink,.42);
        if(!far) s+=line(`M${round(A+d)} ${round(H-noise(k)*.7-.27)}L${round(T-d)} ${H-.27}`,'#efb180',.29);
      } else {
        s+=poly([[L,h],[B,h],[T,t],[A,t]],shade,ink,.36);
      }
    }
    return s;
  })).join('');
}
function floaters(yaw) {
  const fragments=[
    [-36,14,138,3.4,6.2,21],[-39,-7,147,2.1,3.2,-18],[-26,32,152,2.4,4.1,25],
    [3,14,146,1.7,2.3,-32],[27,-34,149,3.6,2.5,32],[32,-25,136,1.6,2.8,-21],
    [18,-15,153,1.45,2.8,-27],[-33,9,132,1.7,2.4,14],
  ];
  return fragments.map(([u,v,h,w,d,tilt],i)=>{
    const x=u*cos(yaw)-v*sin(yaw), f=u*sin(yaw)+v*cos(yaw);
    if(f<0 && h<143 && Math.abs(x)<27) return '';
    return at(x,h,spin(tilt*cos(yaw)+15*sin(yaw),
      poly([[-w*.46,-d*.3],[-w*.32,d*.53],[w*.35,d*.4],[w*.48,-d*.19],[0,-d*.49]],
        pick(colour.brick,6*i+5),ink,.39)
      + poly([[-w*.46,-d*.3],[-w*.32,d*.53],[-w*.06,d*.23],[0,-d*.49]],'#643526',ink,.28)
      + line(`M${round(-w*.22)} ${round(d*.43)}L${round(w*.24)} ${round(d*.31)}`,'#eab07d',.25)));
  }).join('');
}
function vane() {
  // 烧裂的幡尾仍系在两个独立的铁环上。侧立面中幡在窑颈后。
  return path('M-62 89.5L-58.1 96.3L-57.1 94.9L-56.1 89.5Z',iron,coke,.47)
    + path('M-59.7 95L-57.8 132.5H-57.06L-58.6 95Z','#946348',ink,.45)
    + path('M-63.7 90.4L-60.1 97.4H-58.1L-58 92L-55.7 91.8V89.7L-59.5 89.2Z',iron,coke,.47)
    + line('M-63 90.6L-59.8 96.75L-59.5 91.2H-56.5','#c08c60',.35)
    + stud(-59.35,94.43,.54)+stud(-59.26,91,.59)
    + path('M-57.85 132.1H-65L-67.21 133.86L-64.13 133.59L-62.5 134.33L-61.61 132.57H-52L-51.6 133.23L-49.2 132.22L-51.82 131.51L-52.11 131.98H-61.75L-62.93 130.61L-66.47 130.64L-65 132.1Z',
      '#73412e',ink,.35)
    + stud(-57.55,132.26,.76)
    + path('M-57.9 127.82L-61 127.74V122.59H-58.61M-57.9 127L-59.68 126.75V123.28L-58.05 123.12',
      '#603328',ink,.35)
    + rect(-58.63,127.2,1.84,.99,'#9e714c',ink,.3,.21)
    + rect(-58.83,122.49,1.84,1.03,'#92654a',ink,.3,.21)
    + path('M-60.18 128.12C-67.2 127.61 -70.35 124.61 -77.18 124.46C-84.23 124.29 -91.61 129.56 -101.12 127.51L-98.35 127.04L-104 126.68L-107.91 127.46L-112 125.56L-106 126.56L-102.74 125.48L-97.13 126.28L-91.27 124.31L-95.93 123.13L-97.65 124L-99.27 122.93L-103.13 122.03L-105.73 120.03L-99.43 121.37L-96.72 120.86L-92 121.44L-89 120.62L-84.5 121.15L-81.5 119.47L-85.87 117.34L-90.47 117.41L-94.7 115.13L-88.12 116.3L-83.85 115.81C-80.22 117.53 -74 115.42 -68.24 119.34L-63.17 122.04L-60.39 122.44Z',
      '#a03925','#4b251e',.4)
    + path('M-61.11 127.61C-71.28 122.05 -77.02 122.72 -84.63 124.29L-91.94 126.67L-84.32 125.67C-74 123.04 -69.01 126.66 -61.11 127.61Z',
      '#e06e3a','none')
    + path('M-60.33 126.57C-70.26 124.58 -73.38 117.27 -83.59 117.48C-73.91 116.86 -69.05 118.84 -60.33 126.57Z',
      '#6e251c','none')
    + line('M-62.6 127.49C-70.1 123.56 -75.73 126.01 -86.04 122.21M-63 122.63L-70.63 119.13M-60.96 122.88Q-64.19 124.74 -61.04 127.81',
      '#ec8f54',.32)
    + path('M-89.27 123.04L-87.59 123.68L-85.56 122.49L-87.89 122.38ZM-80.71 118.2L-79.73 119.06L-78.41 118.39Z',paper,'none')
    + line('M-111.57 125.54L-114.4 124.03L-116.1 124.14M-104.42 120.61L-108.4 119.47L-110.88 117.93','#742d21',.34);
}

// 以很淡的铁屑、起砂和粉灰覆盖局部纯色，保留整齐可读的竖缝。
function grit(name) {
  let s='';
  for (const [offset,pen,op] of [[9,'#3e1e19',.28],[74,'#ffcd92',.23]]) {
    const d=row(233,i=>{
      const k=13*i+offset, x=round(37*noise(k)), y=round(31*noise(k+1)), f=noise(k+2)**3;
      const t=round(noise(k+5)*.58-.29);
      return `M${x} ${y}l${round(.31+.84*f)} ${t}l${round(-.11-.31*f)} ${round(.21+.27*f)}l${round(-.28-.67*f)} ${-t}Z`;
    });
    s+=path(d,pen,'none',.25,op);
  }
  return `<pattern id="${name}" patternUnits="userSpaceOnUse" width="37" height="31">${s}</pattern>`;
}
export function elevation(face) {
  const yaw={front:0,right:90,back:180}[face];
  if(yaw===undefined) throw new Error('Unknown kiln elevation: '+face);
  const id=k=>'kiln-'+face+'-'+k, url=k=>'url(#'+id(k)+')';
  const front=face==='front', side=face==='right', wall=outline(face);
  const gradient=(name,tint,stops,axis='x')=>
    `<linearGradient id="${id(name)}" x1="0" y1="0" x2="${axis==='x'?1:0}" y2="${axis==='y'?1:0}">`+
    stops.map(([offset,opacity])=>`<stop offset="${offset}" stop-color="${tint}" stop-opacity="${opacity}"/>`).join('')+
    '</linearGradient>';
  const defs='<defs>'
    + grit(id('grit'))
    + `<clipPath id="${id('wall')}">${poly(wall,ink,'none')}</clipPath>`
    + `<clipPath id="${id('mouth')}">${side?poly(breach,ink,'none'):path(door,ink,'none')}</clipPath>`
    + gradient('turn','#34211c',[[0,.42],[.066,.1],[.24,.01],[.55,0],[.8,.1],[.95,.19],[1,.47]])
    + gradient('shaft','#180e0c',[[0,.75],[.16,.38],[.47,.06],[.7,.14],[.93,.43],[1,.74]])
    + gradient('soot','#150e0a',[[0,.05],[.28,.12],[.69,.54],[1,.89]],'y')
    + '</defs>';
  let s=face==='back'?at(0,0,vane(),-1):'';
  s+=poly(wall,'#b48468',ink,.55)
    + clip(id('wall'),masonry(yaw,url)+fracture(face)+rect(-104,0,208,132,url('grit'),'none'))
    + poly(wall,'none',ink,.55)
    + chimney(yaw)+bands(yaw);
  if(front) s+=vane()+wheel()+inside(face,id,url)+arch();
  if(side) s+=archEnd()+inside(face,id,url)+tear();
  if(!side) {
    const sign=front?1:-1;
    s+=at(0,0,row(10,i=>rubble(96+noise(i*3)*6,.94+noise(i+1)*1.43,i)),sign);
  }
  s+=floaters(yaw);
  return '<g stroke-linecap="round" stroke-linejoin="round">'+defs+group('scale(1 -1)',s)+'</g>';
}

function wheel() {
  const shift=-101*sin(43);
  // 卷轮在 -43° 的凹龛中。内侧卷筒、左右承座和辐条沿龛切平面作图。
  let s=path('M-82 9L-78 30L-72 39H-56L-54 37H-47V35L-50 31L-57 29L-62 8L-66 7L-67 4H-77V8Z',
    '#412922',ink,.51)
    + line('M-78 30L-72 39H-56L-54 37H-47M-69 35H-54M-63 31H-50','#aa6b4b',.38)
    + row(5,i=>rect(-75,i*4+4,14,4,pick(colour.burnt,i*9),'#2d1c18',.39))
    + line('M-69 4V8M-65 8V12M-68 12V16M-64 16V20','#2d1c18',.35)
    + path('M-75 3.93V16H-62V8L-66 7L-67 4Z','#231714','none',.25,.37);
  for(const side of [-1,1]){
    // 两只砖牛腿间留出检修凹口。
    const base=side<0?-82:-54;
    s+=at(base,0,row(6,i=>{
      const t=-.76*i;
      const k=side*600+i;
      return brick(t-6.6,t+6.6,t+5.84,t-7.36,4*i,4*i+4,k,i===1?colour.burnt:colour.brick)
        + line(`M${t+2.75*(i%2===1?1:-1)} ${4*i}l-.76 4`,ink,.31);
    }));
    if(side<0) {
      s+=at(base-4.5,24,rect(-5,0,11,.98,'#825d47',coke,.35)
        + path('M-3.9 1L7.3 6.6H10L10 4.42L1 1Z',iron,coke,.47)
        + line('M-2.24 1.23L7.66 6.21','#d7a574',.31)
        + stud(-2,.61,.36)+stud(2.4,.61,.36)+stud(4.1,4.08,.51));
      continue;
    }
    s+=at(base-3,24,rect(-5,0,10,.98,'#825d47',coke,.35)
      + path('M-3.4 1L-2.2 5.6Q0 9.3 2.2 5.6L3.4 1Z',iron,coke,.48)
      + line('M-2.79 1.1L-1.72 5.1L-.67 6.37','#c1865b',.33)
      + stud(0,4.9,1.17)+stud(-3.76,.49,.31)+stud(3.76,.49,.31));
  }
  s+=path('M-77 27.67H-56V30.31H-77Z',iron,coke,.47)
    + path('M-68.72 26.4L-59 26.4L-58.3 31.69L-68.72 31.69Z',iron,coke,.43)
    + row(16,i=>at(-68+i*.59,29,line('M-.5 -2.58Q.75 .4 -.06 2.61',i%2?'#c89766':'#28211e',.45)))
    + at(-57,29,stud(0,0,1.21));
  const rim=circle(.4,-.37,15.35,'none',ink,.58)
    + circle(0,0,15,'none',coke,.6)
    + path('M15 0A15 15 0 0 1-15 0A15 15 0 0 1 15 0M13.29 0A13.29 13.29 0 0 0-13.29 0A13.29 13.29 0 0 0 13.29 0',
      '#765240',coke,.43)
    + circle(0,0,14.58,'none','#d29463',.29)
    + row(16,i=>stud(14.1*sin(i*22.5),14.1*cos(i*22.5),.29));
  const spoke=row(8,i=>spin(i*45,
    path('M-1.43 2.35C2 7.4 6.62 6.6 6.25 12.2L7.88 11.53Q8.3 7.48 4.81 6.2Q1.6 4.77 1.04 2.26Z',
      '#634537',coke,.43)
    + line('M-.57 2.8C2.55 7.2 6.96 6.69 6.72 11.91','#c88d61',.32)));
  const view=cos(43);
  s+=at(shift+1.05,29,rim,view);
  s+=at(shift,29,spoke+rim+circle(0,0,3.33,'#80543f',ink,.52)
    +circle(0,0,2.65,iron,coke,.42)+row(6,i=>stud(2.35*sin(i*60),2.35*cos(i*60),.33)),view);
  s+=at(shift-.92,29,circle(0,0,1.96,'#895c43',coke,.47)
    +circle(0,0,1.44,'#49332b',ink,.36)+stud(-.55,0,1.06),view);
  return s;
}
function rubble(x,y,k) {
  return at(x,y,spin(k*151%52-19,
    path('M-2 -.85L-1.7 .73L-.8 1.22L1.83 .82L2.2 -.61L1.52 -1.11Z',
      pick(colour.brick,k),ink,.35)
    + path('M-2 -.85L-1.22 -.16L1.45 -.47L2.2 -.61L1.52 -1.11Z','#613525',ink,.26)
    + line('M-1.58 .78L-.77 1.02L1.39 .68','#ffa876',.3)),.42+noise(k)*.5,.64+noise(k+1)*.4);
}
function tear() {
  let s=poly(breach,'none',ink,.62);
  for(let i=1;i<breach.length;i++) {
    const [x,h]=breach[i-1], [X,H]=breach[i], side=i<breachL.length?-1:1;
    const up=i>=breachL.length&&i<=breachL.length+breachTop.length;
    const du=up?0:side*(.57+noise(i)*1.88), dh=up?.99+noise(i)*1.54:noise(i*4)-.45;
    const a=[x+du,Math.max(0,h+dh)], b=[X+du*.84,Math.max(0,H+dh*.85)];
    s+=poly([[x,h],[X,H],b,a],pick(i%5===2?colour.salt:colour.burnt,9*i),ink,.33)
      + poly([a,b,[(x+X)*.5+du*1.47,(h+H)*.5+dh*1.58]],pick(colour.brick,i),'none')
      + line(`M${round(a[0])} ${round(a[1])}L${round(b[0])} ${round(b[1])}`,'#f3b27d',.26);
  }
  for (const sign of [-1,1]) {
    s+=at(0,0,row(12,i=>rubble(27+noise(i+sign*3)*13,1.42+noise(i+17)*2.15,i*7+sign)),sign);
  }
  return s+line('M-6 49L-7 53H-10L-11 56H-16L-16.8 60M-11 56L-9.2 59L-9.6 61M23 44L29 44L32 48H36L36.9 51M-28 34L-31 34L-34 30L-37 30L-40 24',ink,.53);
}
function fracture(face) {
  const traces={
    front: 'M44 18L48 21L47.2 24H52L54.7 27L53.3 30L59 36L65 36M53.3 30L50 32L49 35M80 48L76 52L77 56L74 58L74.4 62M-22 80L-25.4 83L-24.8 87L-29.7 92M-59 52L-55 49L-56 46H-53.2L-52 39',
    right: 'M55 3L55 8L60 12L59 16L61 22H64L62 28M59 16H55L55 19M-70 40L-64 42L-61 48L-62 52L-59 55M23 75L19 78L19 84L15.4 88M8 110L6 105L7 102H2L1 99',
    back: 'M-37 7L-33 12L-33.5 16H-29L-28 19L-27 24L-23 26L-24 30L-17 32M-28 19L-31 23L-36 24M57 62L53 60H47L46 56L41 52L42 48L36 43L33 38L27 37L26 33M41 52L45 48H51L52 45M-20 89L-19 95L-23 98M11 130L14 126L12.2 122L13 116L14.4 112',
  };
  let s=at(.38,0,line(traces[face],'#e8b58a',.39,.84))+line(traces[face],ink,.53);
  if(face==='back') {
    // 背面窑壁没有洞。三把锻铁扒钉拉合贯穿灰缝的陈裂。
    for(const [x,y,d] of [[44,54,5],[38,45,-9],[-29,18,-8]]) {
      s+=at(x,y,spin(d,
        path('M-4.2 -.71L-4.92 1.03L-3.31 1.18L-2.55 .45H2.55L3.31 1.18L4.92 1.03L4.2 -.71Z',iron,ink,.4)
        +stud(-3.66,.11,.42)+stud(3.66,.11,.42)));
    }
  }
  return s;
}

function fastener() {
  return rect(-3.2,-5.2,6.4,10.1,coke,ink,.46,.35)
    + path('M-3 -4.45V4.65L-2.6 5H2.7L3 4.6V-4.45Z',iron,coke,.45)
    + line('M-2.76 -4V4.53H2.7','#b58865',.35)
    + line('M-2.5 -3.8H2.6','#372621',.43)
    + row(4,i=>stud(i%2?1.82:-1.82,i<2?-3:3,.47))
    + stud(0,0,1.12) + line('M-.57 -.34L.58 .36',coke,.3);
}
function stretcher() {
  // 对拉螺杆穿两个抱箍耳，反牙、锁母与中央六方套。
  let s=rect(-10,-1.17,20,2.34,'#312623',coke,.42,.6)
    + rect(-10,-.69,20,1.48,'#825c44',coke,.31)
    + line('M-10 .52H10','#d4aa80',.25);
  for(const d of [-1,1]) {
    s+=at(0,0,
      row(6,i=>line(`M${2.65+i*.65} -.6l.64 1.29`,'#322420',.31))
      + path('M6.36 -3.72H9V3.7H6.6L5.8 2.2V-2Z',iron,coke,.49)
      + line('M6.4 -2.9V2.4L6.93 3.3H8.65','#c39668',.37)
      + stud(7.55,2.2)+stud(7.55,-2.22)
      + path('M3.43 -1.49H4.8L5 .1L4.8 1.5H3.43L3.19 0Z','#775342',coke,.35),d);
  }
  return s + path('M-2 -1.73H2L2.6 0L2 1.73H-2L-2.6 0Z','#714c37',coke,.37)
    + line('M-2 1.27H2M-2.35 .32H2.35','#d4ac83',.3)
    + line('M-2.33 -.64H2.33',coke,.31);
}
function hoop(yaw,h,R,plates,screws,ratio) {
  const half=ratio*1.88;
  let s=path(`M${-R+.5} ${h-half}h${2*R-1}v-1.44H${-R+.5}Z`,'#291814','none',.25,.52)
    + rect(-R,h-half,2*R,half*2,'#503b34',coke,.52,.31)
    + line(`M${-R+.35} ${round(h+half-.4)}H${R-.35}`,'#b48662',.39)
    + line(`M${-R+.33} ${round(h-half+.43)}H${R-.33}`,'#2d201d',.36);
  const count=Math.round(R*2*Math.PI/7.2);
  s+=row(count,i=>{
    const th=i*360/count, a=wrap(th-yaw);
    if(Math.abs(a)>86 || plates.some(p=>Math.abs(wrap(th-p))*R*.01745<4)) return '';
    return at(R*sin(a),h, stud(0,0,.53),Math.max(.5,cos(a)));
  });
  for (const th of plates) {
    const a=wrap(th-yaw);
    if (Math.abs(a)>90) continue;
    s+=at((R+.36)*sin(a),h,fastener(),Math.max(.28,cos(a))*ratio,ratio);
  }
  for (const th of screws) {
    const a=wrap(th-yaw);
    if(Math.abs(a)<82) s+=at((R+.4)*sin(a),h,stretcher(),cos(a)*ratio,ratio);
  }
  return s;
}
function bands(yaw) {
  return hoop(yaw,64,89.8,[16,55,84,112,164,196,243,277,311,344],[35,137,219,295],1)
    + hoop(yaw,94,61.35,[0,27,71,107,154,180,206,251,293,335],[48,132,228,312],.92)
    + hoop(yaw,119,36.1,[0,36,72,108,144,180,216,252,288,324],[54,162,270],.74);
}

function grill() {
  const mouth = 'M-13 0V5C-13 13 13 13 13 5V0Z';
  return path('M-14.35 0V5C-14.35 14.98 14.35 14.98 14.35 5V0Z','#62402e','#231917',.61)
    + line('M-13.83 1V5C-13.83 14.1 13.83 14.1 13.83 5V1','#ba845b',.32)
    + path(mouth,'#241916','#1b1210',.56)
    + row(11,i=>{
      const x=(i-5)*2.18, y=10.95-5.05*(x/13)**2;
      const lean=x*.093;
      return at(x,0,
        path(`M-.68 0 Q${-.54-lean} 4 -.68 ${y} H.68 Q${.54-lean} 4 .68 0Z`,'#614135','#241613',.38)
        + line(`M-.32 .53Q${-.22-lean} 4 -.32 ${y-.25}`,'#a46e4d',.31));
    })
    + row(7,i=>stud((i-3)*4,11.76-.025*(i-3)**2*16,.33))
    + rect(-13.3,0,26.6,.8,'#785540',coke,.31);
}
function inside(face,id,url) {
  const front=face==='front', yaw=front?0:90;
  let s=rect(-33,0,66,61,'#30201b','none');
  // 远壁只在中央实体左右可见，环廊地面在正投影里没有进深。
  for(let y=0; y<60; y+=4){
    s+=row(10,i=>rect(i*8-40+(y%8?3:0),y,8,4,pick(['#37241e','#3e2922','#483025'],y+i),'#281b17',.31));
  }
  s+=rect(-24,0,48,62,'#4c2f24',coke,.6);
  for(let y=0; y<=60; y+=3) s+=course(yaw,y,y+3,24,24,25,y%6?.53:0,'hearth');
  s+=rect(-24,0,48,62,url('shaft'),'none');
  if(front) s+=grill();
  s+=rect(-32,0,64,front?60:52,url('soot'),'none');
  s+=line('M-32 .4H32','#8c674e',.46);
  if(front) for(const x of [-9.5,9.5]) s+=rect(x-1,0,2,1.06,'#b8845c',ink,.36);
  return clip(id('mouth'),s);
}
function arch() {
  // 23 块楔砖，正中锁石。拱脚两侧设七层径向托砖，脚铁独立落座。
  const arc=(a,r)=>[r*sin(a),28+r*cos(a)];
  let s=path('M-43 0V28A43 43 0 0 0 43 28V0H32V28A32 32 0 0 1-32 28V0Z','#6a4939',ink,.62);
  for(const side of [-1,1]) {
    s+=at(0,0,row(7,i=>brick(32,40,40,32,4*i,4*i+4,9*i+side,colour.brick))
      + line('M32.15 0V28','#efa971',.39)
      + rect(40,.3,2.95,27.8,iron,ink,.46)
      + line('M40.55 .4V28','#ac7958',.31)
      + row(4,i=>stud(41.45,7.85+i*5.63,.48))
      + path('M31.95 0V5.4L32.8 6H43.38L44 5.22V0Z','#704b39',ink,.54)
      + line('M32.4 1V5L33 5.52H43.41','#d79a6d',.41)
      + line('M33 1H43.61M34 5.22L36 2.61L35.8 1.74','#4f3227',.36)
      + stud(41.5,3,.74)+stud(34,3,.51),side);
  }
  s+=path('M-43 28A43 43 0 0 0 43 28H40A40 40 0 0 1-40 28Z',iron,coke,.56);
  s+=line('M-42.43 28A42.43 42.43 0 0 0 42.43 28','#ad7e5a',.33);
  s+=row(23,i=>{
    const a=i*180/23-90,b=a+180/23;
    const shades=[4,7,8,15,18].includes(i)?colour.salt:colour.brick;
    const p=poly([arc(a,32),arc(b,32),arc(b,40),arc(a,40)],pick(shades,i+147),ink,.38);
    const chip=i%3===1?poly([arc(a+.45,37),arc(a+2,38.6),arc(a+2.16,36.7),arc(a+1,35.9)],
      '#edbb8d','none',.25,.64):'';
    return p+poly([arc(a+.4,32.3),arc(b-.3,32.3),arc(b-.66,32.85),arc(a+1.25,32.58)],
      '#f1af7d','none',.25,.68)+chip;
  });
  s+=row(21,i=>stud(...arc(-85+i*8.5,41.46),.52));
  return s+line('M-32 0V28A32 32 0 0 0 32 28V0',ink,.58);
}
function archEnd() {
  // 从 +U 观察时，正门只剩券砖和铁皮的边缘，不能再画一道拱门。
  const edge=(h,r,lip)=>-Math.sqrt((radius(h)+lip)**2 - Math.max(0,r*r-Math.max(0,h-28)**2));
  let s='';
  for (let h=0; h<68; h+=4) {
    const l=h=>edge(h,32,1), r=h=>edge(h,40,1);
    const H=h+4;
    s+=poly([[l(h),h],[r(h),h],[r(H),H],[l(H),H]], pick(colour.brick,h+22),ink,.34);
  }
  const run=(r,lip,h)=> Array.from({length:h+1},(_,i)=>[edge(i,r,lip),i]);
  s+=poly([...run(40,1.22,68),...run(43,1.46,71).reverse()],iron,coke,.43);
  s+=row(10,i=>stud(edge(7+6*i,41.5,1.26),7+6*i,.33));
  s+=poly([[edge(0,32,1),0],[edge(6,32,1),6],[edge(6,44,1),6],[edge(0,44,1),0]],iron,ink,.5);
  return s;
}
