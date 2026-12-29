/** Cut the outer wraps and armour in the tangent plane of the shin. Keep the
 * lining of trousers intact. Angles are degrees from the front outwards,
 * elevations, widths and reliefs are in millimetres. */
import { Matrix4, Vector3 } from 'three';
import { cos, sin, pi, sides, mix, sample } from '../sculpt.mjs';
import { smooth, profile } from '../arsenal/craft.mjs';
import { rib, spine, pit } from './fold.mjs';
import { bore } from './bore.mjs';

const rad = pi / 180;
const axis = a => [sin(rad*a),0,cos(rad*a)];
const centre = y => [.148-.064*(y-.108),y,.023*smooth(.189,.441,y)];
const shin = [
  [189,63,64],[240,68,70],[272,82,81],[348,97,98],[423,102,101],
  [512,97,103],[595,91,94],[776,87,94],[931,82,89],
];
function at(a,y,h=0) {
  const [rx,rz]=profile(shin,y),[x,b,z]=centre(y/1000);
  return [x+(rx+h)*sin(a*rad)/1000,b,z+(rz+h)*cos(a*rad)/1000];
}

// Only the faces on the facing half of a wrapped panel meet the punch.
// Re-project new edge vertices alone. Original normals, positions, UV grid
// and the joint function stay on the same pattern piece after piercing.
function aperture(o,stock,a,y,w,h,tilt,outer,inner=-5) {
  const frame=o.matrix.clone().multiply(new Matrix4().makeTranslation(...centre(y/1000)))
    .multiply(new Matrix4().makeRotationY(a*rad));
  const inverse=frame.clone().invert(), pt=new Vector3();
  const work=[];
  for(const {g} of stock) {
    if(!g.boundingBox)g.computeBoundingBox();
    const {min,max}=g.boundingBox;
    if(min.y>(y+w+h)/1000||max.y<(y-w-h)/1000)continue;
    const p=g.attributes.position.clone().applyMatrix4(inverse);
    const front=[],back=[],ix=g.index.array;
    for(let i=0;i<ix.length;i+=3){
      const arr=p.getZ(ix[i])+p.getZ(ix[i+1])+p.getZ(ix[i+2])>0?front:back;
      arr.push(ix[i],ix[i+1],ix[i+2]);
    }
    if(!front.length)continue;
    const temp=g.clone().setAttribute('position',p).setIndex(front);
    work.push({g:temp,source:g,p,back});
  }
  const radius=(x,b)=>{
    const [rx,rz]=profile(shin,y+b*1000), r=(rx+rz+inner+outer)/2000;
    return Math.sqrt(r*r-x*x);
  };
  // Follow the changing circumference of the shin on both chamfers.
  const patch=(n,m,fn,...options)=>o.patch(n,m,(u,v,i,j)=>{
    const [x,b,z]=fn(u,v,i,j);
    // Bury the outermost flange under the patch, even where the raw edge
    // has puckered inwards. The underside returns into the cloth as well.
    const [cx,cy,cz]=centre(y/1000+b), r=radius(x,b)+z*(j===0?.1:j===m?.35:1);
    return [cx+cos(a*rad)*x+sin(a*rad)*r,cy,cz-sin(a*rad)*x+cos(a*rad)*r];
  },...options);
  bore({parts:work,matrix:new Matrix4(),patch,shellMaterial:o.shellMaterial},
    work.length,0,0,w/1000,h/1000,tilt*rad,()=>(outer-inner)/2000,18);
  for(const {g,source,p,back} of work) {
    if(g.attributes.position===p&&g.index.count+back.length===source.index.count)continue;
    const next=g.attributes.position;
    next.array.set(source.attributes.position.array);
    for(let i=p.count;i<next.count;i++){
      pt.fromBufferAttribute(next,i).applyMatrix4(frame);
      next.setXYZ(i,pt.x,pt.y,pt.z);
    }
    for(const k of ['position','normal','uv'])source.setAttribute(k,g.attributes[k]);
    source.setIndex([...g.index.array,...back]);
  }
}

function tailor(o,point) {
  return (path,widths,roll=0,depth=1,fine=false)=>{
    const up=(t,p)=>{
      const [x,,z]=centre(p.y);
      return [p.x-x,0,p.z-z];
    };
    (fine?spine:rib)(o,path.map(v=>point(...v)),widths.map(x=>x*.001),
      {up,roll,depth,steps:Math.max(8,Math.ceil((path.length-1)*(fine?2.7:3.4)))});
  };
}

function wrap(o,d,stock) {
  const fold=tailor(o,at);
  if(d===1){
    fold([[-29,303,8],[-22,309,22],[-10,316,23],[3,324,11]],[.3,10,9,.4],.2);
    pit(o,at(-17,312,26),axis(-17),.0078,.78);
    return;
  }
  if(d===2){
    fold([[-38,298,6],[-28,305,23],[-15,311,32],[0,325,29],[10,339,16],[22,349,7]],
      [.5,11,16,13,8,.3],-.82,1.19);
    fold([[-27,302,9],[-14,300,17],[2,314,16],[12,329,8]],[.3,8,6,.4],.41,1,true);
    return;
  }
  // Exclude the knotted cord, crossed straps and sewn-on repair from the cut.
  const cloth=stock.slice(0,stock.findIndex(({g})=>g.userData.tailored?.u===66));
  aperture(o,cloth,25,355,35,14,27,22);
  const deep=d===4;
  fold([[-38,290,8],[-25,299,22],[-10,317,31],[3,355,31],[20,379,deep?49:38],
    [41,390,deep?48:33],[62,396,26],[89,402,9]],
    [.3,9,12,15,18,15,9,1],-.76,1.3);
  fold([[-23,284,10],[-5,297,28],[13,319,deep?52:32],[33,335,deep?55:39],
    [48,360,35],[57,378,25],[72,393,10]],[1,10,14,16,12,10,.3],1.1,1.32);
  fold([[0,309,19],[15,328,30],[34,345,27],[46,367,19]],[.7,7,9,.2],.56,1,true);
  if(!deep)return;
  aperture(o,cloth,89,329,23,11,23,22);
  aperture(o,cloth,144,346,29,13,-21,21);
  fold([[37,351,15],[55,357,40],[78,363,52],[111,375,42],[137,382,47],
    [162,370,38],[188,343,16],[206,327,10]],[.6,14,17,15,18,15,9,.4],1.23,1.32);
  fold([[59,291,9],[77,294,26],[95,306,48],[122,327,44],[145,314,41],
    [164,304,23],[183,299,9]],[1,11,16,13,18,9,.5],-.8,1.37);
  fold([[-39,252,7],[-21,254,25],[2,269,35],[24,284,23],[31,296,11]],
    [.6,10,14,10,.3],.74,1.25);
  fold([[71,256,8],[92,267,24],[115,289,35],[125,312,32],[138,320,12]],
    [.6,10,12,8,.1],.45);
}

function knee(o,d,stock) {
  const fold=tailor(o,at);
  if(d===1) {
    fold([[16,414,28],[23,426,40],[30,438,42],[38,447,26]],[1,7,9,.3],-.62);
    pit(o,at(26,431,43),axis(26),.007,.7);
    return;
  }
  if(d===2) {
    fold([[6,399,23],[11,416,43],[22,434,58],[35,446,52],[45,462,37],[50,481,16]],
      [.5,8,14,12,9,.5],.86,1.38);
    fold([[13,412,30],[24,425,40],[37,437,36],[44,455,22]],[1,7,8,.3],-.81,1.3,true);
    return;
  }
  aperture(o,stock,31,434,28,13,31,36,-8);
  const full=d===4;
  fold([[1,388,18],[8,418,50],[18,452,full?78:63],[34,467,61],[45,486,41],[48,499,18]],
    [.3,10,15,16,12,.4],.96,1.51);
  fold([[2,390,20],[14,397,35],[29,407,full?60:47],[45,425,44],[52,450,28],[47,480,17]],
    [.3,9,13,12,9,.3],-1.3,1.45);
  fold([[3,398,19],[20,404,27],[33,413,37],[46,438,26]],[1,6,7,.3],-.42,1,true);
  fold([[2,391,20],[6,435,53],[17,480,full?76:62],[31,495,45],[33,507,22]],
    [.5,11,13,9,.2],-.43,1.36);
  if(!full)return;
  aperture(o,stock,-5,478,16,34,-6,58,-7);
  aperture(o,stock,-33,448,14,25,37,37,-6);
  fold([[1,388,18],[1,421,52],[4,464,88],[8,500,77],[6,518,45],[-3,525,21]],
    [1,11,14,15,10,.5],.66,1.54);
  fold([[1,390,18],[-6,418,53],[-14,452,77],[-15,486,79],[-15,508,60],[-8,523,24]],
    [.5,10,15,16,12,1],-.81,1.44);
  fold([[0,389,18],[-11,403,39],[-26,417,60],[-43,432,54],[-49,458,37],[-43,485,22]],
    [.4,9,12,13,9,.3],.98,1.34);
  fold([[-7,415,45],[-20,456,60],[-32,480,63],[-38,498,37],[-27,512,18]],
    [1,10,14,10,.6],.95,1.37);
  fold([[6,423,49],[4,467,99],[9,500,88],[18,514,42],[24,517,20]],
    [.4,6,8,6,.7],.31,1.27,true);
}

function greaves(o,d,stock) {
  const fold=tailor(o,at);
  if(d===1){
    fold([[34,347,38],[41,351,44],[47,357,43],[54,365,38]],[.5,8,7,.3],-.21);
    pit(o,at(44,354,45),axis(44),.0064);
    return;
  }
  if(d===2){
    fold([[15,339,36],[27,343,55],[39,353,63],[52,364,52],[61,373,38],[67,386,28]],
      [1,10,13,11,7,1],.89,1.29);
    fold([[29,334,25],[42,345,41],[55,357,39],[62,375,26]],[.2,8,7,.3],.58,1,true);
    return;
  }
  aperture(o,stock,39,326,21,41,-15,40,-8);
  const full=d===4;
  fold([[24,276,24],[16,305,49],[15,342,full?84:65],[26,367,73],[42,383,58],
    [57,396,45],[63,414,27]],[.6,11,14,17,16,12,1],1.25,1.31);
  fold([[25,269,27],[39,283,52],[52,309,full?69:56],[56,343,57],[57,372,46],[50,392,29]],
    [1,9,12,14,11,.5],-.84,1.34);
  fold([[13,340,38],[26,379,52],[33,407,full?70:55],[35,444,48],[28,483,33]],
    [.7,11,12,8,.5],-.71,1.32);
  fold([[21,342,42],[37,362,56],[53,384,48],[60,400,32]],[1,6,7,.4],.82,1,true);
  if(!full)return;
  aperture(o,stock,4,291,27,13,33,35);
  aperture(o,stock,1,242,23,12,8,32);
  fold([[-48,359,33],[-31,342,47],[-13,323,67],[4,323,79],[22,346,71],[31,373,39]],
    [1,10,12,16,12,.2],.84,1.37);
  fold([[-43,295,26],[-22,279,49],[-4,265,66],[16,272,74],[25,297,67],
    [14,314,61],[-7,326,32]],[.4,11,16,15,14,11,.5],-1.26,1.39);
  fold([[-35,229,23],[-22,245,39],[-7,262,50],[14,256,58],[24,238,43],[22,224,25]],
    [.5,10,11,12,9,.3],.78,1.29);
  fold([[22,261,31],[35,279,50],[49,296,43],[56,324,35]],[.3,8,8,.2],.52,1,true);
}

// Follow the wrinkles of the cut pattern, including the blend from a leg to
// the half-waist. The under-skirt and shoe fits are baked by the parent cut.
function cloth(stock,s){
  const {g}=stock.find(({g})=>g.userData.tailored?.u===51&&g.userData.tailored.v===79);
  const p=g.attributes.position,{u,v}=g.userData.tailored;
  const thread=i=>[p.getX(i)*s,p.getY(i),p.getZ(i)];
  return (a,y,h=0)=>{
    const col=(a+90)/360*u,row=(y-197)/812*v;
    const i=Math.floor(col),j=Math.floor(row),k=(u+1)*j+i;
    const along=l=>mix(thread(l),thread(l+1),col-i);
    const [x,b,z]=mix(along(k),along(k+u+1),row-j);
    const angle=rad*(a+(90-a)*.5*smooth(739,867,y));
    return [x+h*sin(angle)*.001,b,z+h*cos(angle)*.001];
  };
}

// The fabric inside a lifted lip curls down and back to a second seam.
// Use the rolled selvedge on the exposed face and a darker return at the root.
function lining(o,p,lip,root){
  const colors=[0x172222,0x253e3c,0x2f6461,0x243736,0x31605a,
    0x407568,0x7ca392,0x2d5852,0x1b3536,0x1b2222,0x181e20];
  const n=(lip.length-1)*5;
  o.patch(n,10,(u,v)=>{
    const a=sample(root,u),b=sample(lip,u);
    const [q,y,h]=mix(a,b,v);
    return p(q+3*sin(v*pi),y,h+(1.6*sin(15*pi*u)-5)*sin(pi*v));
  },(x,y,z,i)=>colors[Math.floor(i/(n+1))],o.shellMaterial);
}

function trousers(o,d,stock,s){
  if(s>0)return;
  const p=cloth(stock,s),fold=tailor(o,p);
  if(d===1) {
    fold([[2,513,3],[14,521,11],[25,522,14],[37,514,1]],[.3,13,12,.3],-.71);
    pit(o,p(18,520,14),axis(18),.0114,.82);
    return;
  }
  if(d===2){
    fold([[23,517,2],[38,555,14],[61,607,30],[59,649,39],[40,683,23],[27,719,-1]],
      [1,11,19,21,11,.3],-.97,1.46);
    fold([[42,573,4],[50,612,13],[45,647,17],[28,679,-2]],[.1,10,12,.5],.83,1,true);
    return;
  }
  const full=d===4;
  const arch=[[20,516,1],[53,551,32],[76,605,full?78:58],[69,670,full?88:57],
    [35,715,full?67:43],[12,762,22],[7,809,-1]];
  fold(arch,[1,15,23,26,23,14,.5],-1.04,1.36);
  lining(o,p,arch,[[24,521,-1],[86,583,1],[91,642,-1],[72,701,-2],[13,796,0]]);
  fold([[18,511,2],[12,563,23],[15,644,full?47:29],[25,693,43],[23,729,29],[6,777,1]],
    [.3,11,16,18,13,.7],.87,1.32);
  fold([[20,513,2],[36,546,20],[48,582,26],[39,627,16],[25,664,0]],
    [.7,10,14,11,.4],.67,1.12,true);
  if(!full)return;
  const upper=[[67,617,-1],[85,682,36],[81,745,65],[53,791,76],[28,821,59],[10,859,19],[15,889,0]];
  fold(upper,[.8,18,24,25,21,12,.3],1.18,1.42);
  lining(o,p,upper,[[85,638,-1],[96,729,1],[76,799,-3],[15,879,0]]);
  fold([[14,746,5],[19,779,20],[15,824,28],[11,855,12],[8,893,0]],
    [.5,10,14,10,.5],.63,1,true);
  fold([[14,506,0],[32,524,21],[55,524,48],[81,551,35],[90,600,2]],
    [1,14,21,17,.5],.88,1.34);
  fold([[18,460,-1],[31,425,24],[62,397,46],[72,367,41],[62,331,19],[49,309,0]],
    [1,11,19,16,9,.4],-1.16,1.42);
  fold([[26,438,0],[30,398,20],[42,368,29],[57,350,20],[56,325,1]],
    [.3,10,13,9,.3],.81,1.25);
}

function wader(o,d,stock,s){
  if(s>0&&d<4)return;
  const p=cloth(stock,s), fold=tailor(o,p);
  if(d===1){
    fold([[54,240,6],[69,247,16],[81,259,17],[87,286,1]],[1,13,14,.3],.93,1.3);
    pit(o,p(76,254,20),axis(76),.012,.79);
    return;
  }
  if(d===2){
    fold([[79,238,8],[81,275,21],[65,315,38],[47,342,35],[27,366,21],[19,403,0]],
      [1,13,20,21,12,.3],-.86,1.45);
    fold([[87,239,7],[85,305,17],[81,343,27],[86,373,13],[88,418,-2]],
      [.6,12,16,10,.4],.96,1.25);
    return;
  }
  const left=s>0,full=d===4;
  const mouth=[[71,239,8],[86,252,26],[88,293,left?36:62],[64,349,left?42:72],
    [35,385,left?33:54],[19,426,22],[13,461,-2]];
  fold(mouth,[.6,14,21,24,22,14,.4],1.08,1.48);
  lining(o,p,mouth,[[79,241,5],[105,287,0],[67,369,-1],[30,431,1],[17,463,0]]);
  fold([[70,240,7],[44,247,20],[30,285,left?34:58],[37,322,left?39:54],
    [61,352,left?42:66],[75,384,41],[88,left?411:449,0]],
    [.4,13,22,17,11,15,.4],-1.36,1.43);
  fold([[71,237,5],[56,258,14],[47,287,26],[51,316,22],[60,342,0]],
    [.2,9,13,10,.3],-.63,1.09,true);
  if(!full){
    fold([[88,243,3],[108,291,20],[107,343,32],[95,387,22],[88,428,-1]],
      [.5,11,18,12,.5],1.08,1.24);
    return;
  }
  const rear=[[111,247,4],[127,281,30],[131,332,left?43:66],[110,370,left?57:81],
    [80,389,left?43:72],[48,left?410:461,43],[27,left?447:494,0]];
  fold(rear,[1,13,20,23,20,16,.5],-.96,1.54);
  lining(o,p,rear,[[110,251,2],[143,304,1],[138,359,-1],[85,422,1],[33,left?452:486,-1]]);
  fold([[76,241,8],[100,253,25],[115,287,40],[119,329,32],[110,369,20]],
    [1,12,17,13,.3],1.04,1.39);
  fold([[26,245,4],[11,273,21],[7,309,38],[18,355,41],[43,383,25],[65,393,-2]],
    [.4,11,15,16,12,.3],-.78,1.32);
  if(!left) {
    fold([[87,263,2],[106,329,44],[94,386,62],[70,428,75],[60,469,56],[40,503,20],[30,522,-1]],
      [.7,14,20,26,19,13,.3],1.05,1.32);
    fold([[111,326,-1],[120,373,36],[104,419,48],[87,448,26],[77,482,0]],
      [.7,12,17,11,.3],-.4,1.31);
  }
}

function cargo(o,d,stock,s){
  if(s>0&&d<4)return;
  const p=cloth(stock,s),fold=tailor(o,p);
  if(d===1){
    fold([[25,757,82],[26,740,95],[31,732,98],[39,725,90]],[.4,9,10,.2],-.64);
    pit(o,p(30,737,98),axis(30),.0073);
    return;
  }
  const left=s>0,full=d===4;
  if(d>=3){
    // Pierce the bellows of the pocket only. The flap, the brass buttons
    // and the cloth of the trouser leg underneath stay intact.
    const first=stock.findIndex(({g})=>g.userData.tailored?.u===42&&g.userData.tailored.v===17);
    const last=stock.findIndex(({g})=>g.userData.tailored?.u===28&&g.userData.tailored.v===18);
    const bellows=stock.slice(first,last);
    aperture(o,bellows,45,670,left?19:23,left?29:36,8,67,17);
    if(full&&!left)aperture(o,bellows,71,672,18,32,-13,68,18);
  }
  const flap=[[22,781,73],[29,746,98],[39,722,left?105:114],[53,705,left?99:121],
    [57,678,d===2?71:106],[51,645,59],[46,620,22]];
  fold(flap,[.4,12,16,18,16,9,.3],-.98,1.27);
  lining(o,p,flap,[[23,773,47],[36,723,69],[44,690,34],[44,622,27]]);
  if(d===2)return;
  fold([[28,768,64],[24,728,97],[21,693,left?90:117],[29,643,full?101:83],
    [43,620,65],[55,610,21]],[.4,10,16,19,12,1],1.23,1.53);
  fold([[41,718,86],[54,724,left?93:115],[76,701,left?79:99],[82,663,left?65:88],
    [72,631,61],[54,611,20]],[.5,14,18,16,11,.4],-.89,1.49);
  fold([[27,734,89],[28,695,78],[34,663,88],[46,626,58],[57,612,20]],
    [.5,7,10,8,.4],.88,1,true);
  if(!full)return;
  fold([[21,776,59],[24,794,79],[42,799,left?72:90],[68,790,left?71:96],
    [90,768,93],[95,742,96],[85,723,100],[67,718,83]],
    [.3,10,17,18,15,11,10,.3],1.3,1.41);
  fold([[43,613,23],[54,636,68],[61,677,left?109:128],[68,712,119],[82,731,104],
    [92,764,65]],[1,11,15,14,12,.4],.96,1.43);
  if(!left) {
    fold([[27,783,44],[14,744,78],[9,702,84],[13,659,57],[32,628,32]],
      [1,13,19,15,.4],-.96,1.41);
    fold([[89,755,76],[97,718,66],[96,680,61],[83,653,57],[66,625,23]],
      [1,10,16,11,.3],-.64,1.25);
  }
}

function hide(o,d,stock,s){
  if(s>0&&d<4)return;
  const p=cloth(stock,s),fold=tailor(o,p);
  if(d===1){
    fold([[71,921,7],[80,922,17],[93,919,22],[103,912,14]],
      [.5,10,11,.4],.72);
    pit(o,p(81,922,19),axis(81),.009);
    return;
  }
  const full=d===4;
  fold([[74,916,10],[81,885,29],[101,861,d===2?39:62],[114,831,d===2?34:65],
    [108,798,d===2?24:51],[94,776,10]],[1,12,18,19,13,.4],-1.19,1.33);
  fold([[74,863,10],[80,841,d===2?23:50],[95,819,d===2?36:72],[105,799,31],[106,760,7]],
    [.5,10,16,10,.3],1.14,1.36);
  if(d===2)return;
  fold([[77,860,7],[72,829,32],[63,783,full?74:56],[68,741,full?81:65],
    [91,704,59],[105,675,29],[104,651,8]],[1,14,19,22,18,13,.4],1.28,1.47);
  fold([[107,858,8],[98,819,49],[107,787,full?84:71],[119,753,full?85:67],
    [114,719,61],[88,686,40],[76,650,8]],[.7,11,16,20,19,12,.6],-.98,1.55);
  fold([[74,846,12],[74,795,27],[77,749,44],[86,714,37],[97,686,14]],
    [.4,9,11,10,.4],-.96,1.13,true);
  if(!full)return;
  fold([[109,920,9],[96,889,40],[75,868,78],[62,838,77],[71,813,67],
    [98,779,56],[111,753,12]],[1,11,16,17,15,12,.5],1.09,1.43);
  fold([[110,913,9],[119,878,36],[119,836,72],[100,805,76],[70,789,40],[73,757,12]],
    [1,10,14,14,11,.5],-1.17,1.41);
  fold([[108,757,9],[106,719,48],[83,691,69],[69,655,54],[78,620,28],[79,599,8]],
    [.7,10,15,15,9,.4],-.99,1.46);
  fold([[101,599,8],[111,639,33],[108,669,54],[94,699,66],[69,737,46],[74,762,11]],
    [.5,9,14,15,11,.3],.98,1.44);
}

export default function sculpt(o,id,d) {
  const cut={leg_wrap:wrap,leg_knee:knee,leg_greaves:greaves,
    leg_trousers:trousers,leg_wader:wader,leg_cargo:cargo,leg_hide:hide}[id];
  const base=o.parts.slice();
  if(cut===hide||cut===trousers){
    // The laces and gills flatten under a worn coat. Keep the original
    // fittings on the knee and calf, including both boot lengths.
    const fit=o.fittings.underSkirt;
    o.fittings.underSkirt=(x,y,z)=>{
      const delta=fit(x,y,z);
      if(y<.485)return delta;
      const u=x+delta[0],v=z+delta[2]-.012;
      const r=Math.hypot(u,v*1.29);
      const limit=.185-.033*smooth(.597,.815,y);
      if(r<=limit)return delta;
      const inward=.9*smooth(.485,.596,y)*(1-limit/r);
      return [delta[0]-u*inward,delta[1],delta[2]-v*inward];
    };
  }
  for(const s of sides) {
    // Some overlapping straps cross the sagittal plane at rest. Membership
    // comes from the pattern's leg rig, even on their overhanging ends.
    const bone=s>0?'shin.L':'shin.R';
    const stock=base.filter(({joint})=>joint(0,.33,0)[bone]===1);
    o.scope([0,0,0],[0,0,0],[s,1,1],()=>cut(o,d,stock,s),stock[0].joint);
  }
}
