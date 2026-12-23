// These snippets run after the shared host has applied its live coverage
// texture. Never draw an eye, bubble or strand in the traversable gap.
export const current = /* glsl */ `
 #ifdef RESIN
   float breath=sin(t*1.78+phase+rise*.3);
   p.xz*=1.+.074*breath*rise;
   p.x+=rise*rise*.83*cos(phase+t*.88);
   p.y*=1.-.067*breath;
 #elif defined(MOSS)
   float leaning=sin(phase+t*1.14-rise*2.);
   p.xz+=rise*rise*vec2(.81*leaning,.91*cos(phase+t*1.42-.67*rise));
   p.y*=1.+.13*sin(phase+t*1.96+p.x*.16);
 #elif defined(SLICK)
   float bite=pow(max(.0,sin(phase*.67+t*1.37)),8.);
   p.x*=1.-min(.65,rise*bite*.58);
   p.y+=rise*bite*.73;
   p.z-=rise*.58*sin(t*1.33+phase);
 #elif defined(BRUME)
   float curl=.57*sin(t*.82)+phase-.026*p.y;
   mat2 spiral=mat2(cos(curl),sin(curl),-sin(curl),cos(curl));
   p.xz=spiral*p.xz;
   p.xz+=vec2(.06*sin(t*1.17-p.y*.39),.11*cos(p.y*.11-t*.63));
   p.y+=1.74*cos(phase+t*2.-p.y*.12);
   if(anchor.w<-.5) {
     offset.xz=spiral*offset.xz;
     // The coverage ellipse can be much longer than it is wide.
     // Compensate for its axes so each bubble remains a sphere in world space.
     vec3 stretch=vec3(length(instanceMatrix[0].xyz),1.,length(instanceMatrix[2].xyz));
     float radius=sqrt(stretch.x*stretch.z);
     vec3 radial=vec3(offset.x,offset.y/33.,offset.z);
     offset=radial*radius/stretch;
     n=radial*stretch;
     float lift=mod(p.y+t*2.38+phase*2.,41.);
     offset*=smoothstep(.41,4.1,lift)*(1.-smoothstep(37.,41.,lift));
     p.y=lift;
   }
 #elif defined(CINDER)
   // All five knots share a swimming direction. The ripple rotates
   // more quickly than the school, with a beat delayed along the tail.
   float heading=t*.55+.16*phase+.23*cos(t*1.23+p.y*.23);
   mat2 turn=mat2(cos(heading),sin(heading),-sin(heading),cos(heading));
   float swim=.43*t+.14*sin(phase+p.y*.2+t*.9)-atan(instanceMatrix[0].z,instanceMatrix[0].x);
   mat2 face=mat2(cos(swim),sin(swim),-sin(swim),cos(swim));
   float wave=sin(phase+p.y*7.1+offset.x*11.+t*12.4);
   offset.z+=wave*(.009+.054*(1.-smoothstep(-.49,.16,offset.x)));
   p.xz=turn*p.xz;
   vec2 stretch=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
   float radius=sqrt(stretch.x*stretch.y);
   vec2 aspect=radius/stretch;
   offset.y*=.84*radius/19.;
   n.y*=19./(.84*radius);
   offset.xz=aspect*(face*offset.xz);
   n.xz=(face*n.xz)/aspect;
   p.y+=1.21*cos(phase+2.36*t+p.x*5.)+1.61*sin(.86*t-p.z*3.);
 #else
   float exhale=sin(t*1.61+phase);
   float tentacle=1.-smoothstep(8.,38.,p.y);
   float skirt=1.-smoothstep(.0,9.,abs(p.y-34.));
   p.xz*=1.+.094*exhale+.17*exhale*skirt;
   p.xz+=tentacle*vec2(.23*sin(.24*p.y+t*2.),.19*cos(.17*p.y-1.2*t));
   p.y+=2.53*exhale+1.46*skirt*cos(t*1.61)+1.11*tentacle*sin(t*2.1+p.y*.31);
 #endif`;

export const iridescence = /* glsl */ `
  float foil=clamp(tissueColor.y,0.,1.);
  float edgeLight=clamp(.74*rim+.57*wet,0.,1.);
  float pearlTone=.52+.47*cos(7.*dot(n,eye)+pos.y*.21+grainUv.y*2.);
  vec3 flash=mix(vec3(.63,.247,.32),vec3(.26,.64,.53),pearlTone);
  vec3 pearlBed=mix(vec3(.032,.024,.031),vec3(.39,.294,.237),foil);
  c=pearlBed*light*crust+tint*(lacquer*.111+cut*.59)*crust;
  c+=flash*edgeLight*(.21+foil*.27);
  #ifdef RESIN
    float droplet=smoothstep(.51,.73,lacquer);
    if(droplet<.5){
      float holes=noise2(g*vec2(.66,2.93)+.38*flake);
      if(holes>.63 && grainUv.x>.09&&grainUv.x<.91)discard;
    }
    c=mix(vec3(.087,.032,.011)*(.51+light)*crust,c,droplet*.92+.08);
    c*=mix(vec3(.71,.72,.91),vec3(1.,.56,.39),droplet);
    c+=vec3(.57,.168,.018)*droplet*(.16+rim+wet+.31*band);
    c+=vec3(.41,.19,.057)*scaleMap.r*droplet;
    c+=droplet*vec3(.94,.52,.23)*pow(.5+.5*cos(11.*n.y-1.52),14.)*.64;
    c+=vec3(.75,.62,.44)*pow(edgeLight,2.)*.51;
  #elif defined(MOSS)
    float tentacle=smoothstep(.21,.53,cut);
    vec3 skin=mix(vec3(.021,.044,.022),vec3(.19,.23,.096),band);
    float groove=.71+.28*cos(62.832*grainUv.x);
    c=skin*light*crust*groove;
    c=mix(c,vec3(.34,.032,.056)*(.43+.61*wet+.68*band),smoothstep(.72,.92,lacquer));
    c+=mix(vec3(.12,.27,.09),vec3(.89,.31,.318),step(.77,lacquer))*tentacle;
    c+=tint*(.049*rim+.29*cut)+edgeLight*vec3(.22,.24,.181);
    c=mix(c,vec3(.804,.763,.28)*(.66+.51*light),smoothstep(.31,.75,foil));
    if(tissueColor.z<0.)c=mix(vec3(.31,.019,.042),vec3(.009,.001,.005),smoothstep(.03,.44,grainUv.y));
  #elif defined(SLICK)
    float lamina=.52+.48*cos(112.*grainUv.x+19.*grainUv.y+3.11*band);
    vec3 valve=mix(vec3(.007,.007,.026),vec3(.056,.081,.133),lamina);
    c=mix(valve*(.64+light)*crust,vec3(.31,.021,.036),lacquer*.87);
    c+=tint*cut*.311+edgeLight*flash*.17+vec3(.44,.27,.173)*foil*light;
    c+=vec3(.043,.076,.087)*rim+.39*wet*vec3(.46,.58,.62);
    c+=vec3(.323,.215,.139)*pow(scaleMap.b,4.);
    c=mix(c,vec3(.91,.55,.34)*(.58+.64*light),smoothstep(.52,.81,foil));
    if(lacquer>.36&&foil<.24)c*=.29+.81*pow(1.-grainUv.x,1.37);
  #elif defined(BRUME)
    vec3 rimLight=.5+.5*cos(phase+eye.y*2.+rim*13.+vec3(1.1,3.67,6.18)+t*.49);
    if(anchorFilm>.5){
      float glint=pow(.5+.5*cos(13.52*dot(n,eye)+4.11*flake),9.);
      if(threshold>.112+2.79*rim+wet*.96+glint*.24)discard;
      c=vec3(.019,.063,.076)+mix(tint,rimLight,.62)*(.33+.68*rim)+(.43*glint+wet)*vec3(.93,.97,.92);
    }else{
      if(threshold>.13+.59*band)discard;
      c=tint*(.2+.66*band)+vec3(.51,.64,.71)*edgeLight;
    }
  #elif defined(CINDER)
    float scales=.16+.84*smoothstep(.34,.63,flake+.21*cos(grainUv.x*41.));
    float silver=smoothstep(.24,.59,foil);
    c=mix(vec3(.052,.003,.009),vec3(.42,.014,.008),scales)*light;
    c+=vec3(.32,.036,.009)*(.55+band*.45)*lacquer;
    c+=mix(vec3(.44,.27,.13),vec3(.93,.56,.24),scales)*silver*(.47+.53*light);
    c+=tint*(.13*tissueColor.z+.21*edgeLight)+vec3(.71,.33,.17)*wet;
    c+=vec3(.76,.37,.068)*(.44+wet)*smoothstep(.8,.99,grainUv.x)*(1.-grainUv.y);
    if(tissueColor.z<-.04)c=vec3(.004,.008,.008);
  #else
    float bell=smoothstep(34.,42.,pos.y);
    float seam=pow(.5+.5*cos(119.38*grainUv.x),5.);
    if(bell>.1 && threshold>.71+.71*rim+.17*seam+.48*wet)discard;
    c=mix(vec3(.023,.005,.046),vec3(.057,.096,.247),lacquer*.69)*(.53+light*.6);
    c+=vec3(.77,.16,.137)*foil*foil;
    c+=tint*(.32*cut+rim*.39+bell*seam*.18)+flash*.23*edgeLight;
    c+=vec3(.84,.17,.28)*(.19+.81*rim)*foil;
    c+=vec3(1.,.49,.19)*smoothstep(.73,.91,foil)*pulse;
    c+=vec3(.16,.064,.19)*scaleMap.r*bell;
    c+=vec3(.28,.063,.089)*smoothstep(.58,.94,lacquer)*pulse;
  #endif
`;
