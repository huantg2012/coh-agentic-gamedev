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
   p.x*=1.-rise*bite*.69;
   p.y+=rise*bite*.73;
   p.z-=rise*.58*sin(t*1.33+phase);
 #elif defined(BRUME)
   float curl=t*.63+phase-.037*p.y;
   mat2 spiral=mat2(cos(curl),sin(curl),-sin(curl),cos(curl));
   p.xz=spiral*p.xz;
   p.xz+=vec2(.06*sin(t*1.17-p.y*.39),.11*cos(p.y*.11-t*.63));
   p.y+=1.74*cos(phase+t*2.-p.y*.12);
   if(anchor.w<-.5) {
     float lift=mod(p.y+t*2.38+phase*2.,41.);
     offset*=smoothstep(.41,4.1,lift)*(1.-smoothstep(37.,41.,lift));
     p.y=lift;
   }
 #elif defined(CINDER)
   float heading=t*1.04+phase+.41*cos(t*1.23+p.y*.23);
   mat2 turn=mat2(cos(heading),sin(heading),-sin(heading),cos(heading));
   vec2 headingXZ=normalize(p.xz+vec2(.001));
   float wave=sin(phase+p.y*7.1+dot(offset.xz,vec2(21.,16.))+t*12.4);
   offset.xz+=headingXZ*.023*wave;
   p.xz=turn*p.xz;
   offset.xz=turn*offset.xz;
   n.xz=turn*n.xz;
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
    c=mix(vec3(.069,.031,.029)*light*crust,c,droplet*.92+.08);
    c+=vec3(.41,.116,.021)*droplet*(.17+rim+wet+.31*band);
    c+=vec3(.75,.62,.44)*pow(edgeLight,2.)*.51;
  #elif defined(MOSS)
    float tentacle=smoothstep(.21,.53,cut);
    vec3 skin=mix(vec3(.021,.044,.022),vec3(.19,.23,.096),band);
    c=skin*light*crust;
    c=mix(c,vec3(.34,.032,.056)*(.43+.61*wet+.68*band),smoothstep(.72,.92,lacquer));
    c+=mix(vec3(.12,.27,.09),vec3(.89,.31,.318),step(.77,lacquer))*tentacle;
    c+=tint*(.049*rim+.29*cut)+edgeLight*vec3(.22,.24,.181);
  #elif defined(SLICK)
    float lamina=.57+.43*cos(44.*grainUv.x+3.11*band);
    vec3 valve=mix(vec3(.009,.013,.032),vec3(.051,.063,.093),lamina);
    c=mix(valve*(.64+light)*crust,vec3(.31,.021,.036),lacquer*.87);
    c+=tint*cut*.311+edgeLight*flash*.17+vec3(.44,.27,.173)*foil*light;
    c+=vec3(.14,.16,.25)*rim+.51*wet*vec3(.46,.58,.62);
    c=mix(c,vec3(.91,.55,.34)*(.58+.64*light),smoothstep(.52,.81,foil));
  #elif defined(BRUME)
    vec3 rimLight=.5+.5*cos(phase+eye.y*2.+rim*13.+vec3(1.1,3.67,6.18)+t*.49);
    if(anchorFilm>.5){
      if(threshold>.034+1.63*rim+wet*.91)discard;
      c=vec3(.019,.063,.076)+mix(tint,rimLight,.62)*(.36+.56*rim)+wet*vec3(.93,.97,.92);
    }else{
      c=tint*(.2+.66*band)+vec3(.51,.64,.71)*edgeLight;
    }
  #elif defined(CINDER)
    float scales=.16+.84*smoothstep(.34,.63,flake+.21*cos(grainUv.x*41.));
    float silver=smoothstep(.24,.59,foil);
    c=mix(vec3(.061,.008,.009),vec3(.39,.017,.006),scales)*light;
    c+=vec3(.36,.073,.007)*(.53+band*.47)*lacquer;
    c+=mix(vec3(.44,.27,.13),vec3(.93,.56,.24),scales)*silver*(.47+.53*light);
    c+=tint*(.13*tissueColor.z+.24*edgeLight)+vec3(.71,.33,.17)*wet;
    if(tissueColor.z<-.04)c=vec3(.004,.008,.008);
  #else
    float bell=smoothstep(34.,42.,pos.y);
    float seam=.5+.5*cos(16.*atan(n.x,n.z)+1.2*sin(pos.y*.31));
    if(bell>.1 && threshold>.41+1.61*rim+.32*seam+.48*wet)discard;
    c=mix(vec3(.037,.013,.069),vec3(.064,.14,.26),lacquer*.56);
    c+=vec3(.77,.16,.137)*foil*foil;
    c+=tint*(.49*cut+rim*.54+bell*seam*.28)+flash*.31*edgeLight;
    c+=vec3(.28,.063,.089)*smoothstep(.58,.94,lacquer)*pulse;
  #endif
`;
