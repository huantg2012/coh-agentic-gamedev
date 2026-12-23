// Colour laid over the same moving skin as the volumetric coverage test.
// grainUv is local to a blade, wing, sherd, or trumpet. A negative cut
// channel identifies the second surface (such as the cap of a sieve).
export const firedSurface = /* glsl */ `
  vec2 uv=grainUv;
  float ash=clamp(.21*band+.29*layer+.47*flake,.0,1.);
  float edge=smoothstep(.7,.97,abs(uv.x*2.-1.));
  float lightness=(.47+light*.71)*(.38+.62*crust);
  vec3 rust=mix(vec3(.016,.009,.011),vec3(.156,.038,.012),ash);
  vec3 chalk=mix(vec3(.29,.201,.14),vec3(.76,.68,.59),ash);
  #ifdef RESIN
    float amber=smoothstep(.27,.59,lacquer);
    vec3 bark=mix(vec3(.023,.017,.021),vec3(.245,.116,.089),ash*band);
    bark+=vec3(.22,.09,.04)*smoothstep(.86,1.,uv.y)*(.46+flake);
    float strand=abs(fract(uv.x*12.+.43*layer+.59*uv.y)-.5);
    float caustic=(1.-smoothstep(.02,.088,strand))*detail;
    vec3 wax=mix(vec3(.15,.013,.002),vec3(1.,.201,.014),.02+.71*layer+.19*band);
    wax*=(.39+cut*.53+.25*rim)*(.39+.72*light);
    wax+=vec3(1.,.49,.15)*(.19*caustic+.36*rim+.75*wet);
    wax+=vec3(.66,.211,.037)*(.23*scaleMap.r+.17*scaleMap.b);
    bark*=.53+.88*scaleMap.g;
    c=mix(bark*lightness,wax,amber);
  #elif defined(MOSS)
    float gill=.5+.5*cos(113.1*uv.x+.76*layer);
    c=mix(vec3(.125,.068,.041),chalk,.14+.33*gill+.29*uv.y)*lightness;
    if(tissueColor.z<-.5){
      // Evaluate the individual cells in polar cap space with no UV seam.
      vec2 st=vec2(cos(6.28318*uv.x),sin(6.28318*uv.x))*(1.-uv.y)*4.24;
      st+=.39*vec2(noise2(st),noise2(st+2.1));
      st.x+=.5*floor(st.y);
      vec2 hole=fract(st)-.5;
      float rad=length(hole);
      float ring=smoothstep(.28,.41,rad);
      vec3 inside=mix(vec3(.016,.008,.005),vec3(.223,.12,.046),clamp(.42+hole.y*1.8,0.,1.));
      c=mix(inside,chalk*1.23,max(ring,1.-smoothstep(.04,.1,uv.y)))*lightness;
    }
    c+=.12*chalk*rim;
  #elif defined(SLICK)
    float line=abs(noise2(g*1.91+vec2(.16*band,layer))-.5);
    float crazing=detail*(1.-smoothstep(.006,.038,line));
    vec3 red=mix(vec3(.089,.004,.009),vec3(.52,.035,.011),.63*ash+.29*uv.y);
    red+=vec3(.169,.073,.038)*(.42*crazing+.88*scaleMap.r);
    float chipped=smoothstep(.34,.81,tissueColor.y+.31*(flake-.5));
    c=mix(red,chalk*1.35,chipped)*lightness;
    c+=vec3(.81,.44,.25)*(.42*wet+.18*rim+.14*pow(uv.y,4.));
  #elif defined(BRUME)
    if(tissueColor.z<0.)c=mix(rust,chalk,.15*layer)*lightness;
    else{
      float dust=(.37+.61*band)*(.05+.93*pow(sin(3.14159*uv.x),.58));
      if(threshold>dust*1.04)discard;
      c=mix(vec3(.112,.053,.017),vec3(.92,.47,.17),dust*.61+uv.y*.28)*(.37+.56*flake);
    }
  #elif defined(CINDER)
    float wing=tissueColor.z;
    float fibres=pow(abs(sin(11.*uv.x+uv.y*3.8+.37*layer)),12.);
    float vein=1.-smoothstep(.014,.084,abs(.48-flake));
    vec3 scaleColor=mix(vec3(.028,.004,.007),vec3(.612,.027,.009),(.56+.34*layer)*(1.-fibres));
    float glow=smoothstep(.31,.82,wing+.21*vein)*(.76+.24*sin(t*6.+phase));
    c=scaleColor*(.42+ash)+vec3(1.,.216,.013)*glow*1.75;
    if(wing<0.)c=vec3(.094,.038,.021)*(.57+band)*lightness;
  #else
    if(tissueColor.z<0.){
      if(threshold>(.29+.59*band)*sin(3.14159*uv.x))discard;
      c=mix(vec3(.034,.072,.092),vec3(.174,.308,.389),ash)*(.52+.53*rim);
    }else{
      float cracks=scaleMap.r+.24*fine.r;
      vec3 blue=mix(vec3(.019,.042,.069),vec3(.211,.364,.457),ash);
      float gold=clamp(.49*edge+.44*cracks,.0,1.);
      c=mix(blue,vec3(.52,.247,.093),gold)*(.93*lightness)+vec3(.48,.67,.76)*(.46*wet+.14*rim);
    }
  #endif
`;
