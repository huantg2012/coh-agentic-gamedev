// The same mineral can inhabit very different tissues. Keep the tissue
// response local and let the shared mineral shader replace only the inserts.
export const livingSurface = /* glsl */ `
  vec2 uv=grainUv;
  float rimBand=abs(2.*uv.x-1.);
  float wash=light*(.52+.51*crust);
  #ifdef RESIN
    float pod=smoothstep(.32,.61,lacquer);
    float glint=pow(.5+.5*sin(8.7*reflect(-eye,n).y+1.7),22.);
    float vein=detail*pow(.5+.5*sin(43.98*uv.x+.62*flake),9.);
    vec3 root=mix(vec3(.023,.004,.004),vec3(.271,.046,.013),flake);
    vec3 honey=mix(vec3(.089,.011,.003),vec3(.692,.164,.016),.41*layer+.46*uv.y);
    honey*=.41+.4*wash+.26*band+.19*scaleMap.b;
    honey*=mix(vec3(.28,.13,.069),vec3(1.43,1.24,.89),smoothstep(.13,.77,uv.y+.26*scaleMap.g));
    honey+=vec3(.82,.308,.059)*scaleMap.r*(.07+.31*scaleMap.a);
    honey+=vec3(.97,.51,.24)*(.31*rim+.61*wet+.28*glint+.15*vein);
    c=mix(root*wash,honey,pod);
    c+=vec3(.94,.686,.32)*pod*pow(scaleMap.b,5.);
  #elif defined(MOSS)
    float flute=.5+.5*cos(75.39*uv.x+.49*layer);
    float crest=pow(flute,5.);
    vec3 green=mix(vec3(.007,.022,.011),vec3(.233,.347,.054),.37*band+.63*uv.y);
    c=green*(.24+.87*wash)*(.52+.41*flute+.31*scaleMap.a);
    c+=vec3(.107,.143,.034)*scaleMap.r*uv.y;
    c+=vec3(.42,.51,.16)*uv.y*(.21*crest+.16*rim+.31*pow(uv.y,9.));
    c+=vec3(.44,.58,.46)*wet*.28;
  #elif defined(SLICK)
    float tear=abs(.52-noise2(g*vec2(.38,1.51)+.42*layer));
    if(rimBand<.63 && tear>.38 && uv.y>.21 && uv.y<.8)discard;
    float vein=1.-smoothstep(.009,.058,tear);
    vec3 blood=mix(vec3(.025,.001,.006),vec3(.314,.006,.023),.44*flake+.53*rimBand);
    c=blood*(.72*wash)+vec3(.51,.018,.037)*(.14*vein+.11*uv.y+.074*rim);
    c+=vec3(.31,.034,.046)*scaleMap.r*(1.-rimBand);
    c+=vec3(.72,.38,.35)*(.43*wet+.21*pow(rimBand,11.));
  #elif defined(BRUME)
    float thread=.5+.5*sin(52.*uv.x+2.*uv.y+1.14*layer);
    if(threshold>.29+.39*thread+.32*rimBand)discard;
    c=mix(vec3(.053,.162,.166),vec3(.62,.648,.468),.36*band+.51*thread);
    c*=.61+wash*.39;
    c+=vec3(.66,.88,.744)*(.21*rim+.31*pow(rimBand,5.));
  #elif defined(CINDER)
    float nerve=pow(.5+.5*cos(uv.x*16.34+1.61*layer),5.);
    c=mix(vec3(.291,.081,.013),vec3(1.,.41,.047),.76*flake)*wash;
    c+=vec3(1.,.486,.083)*(.72*cut+.34*nerve+.18*rim);
    c+=.54*wet*vec3(1.,.819,.61);
  #elif defined(VEIL)
    float sail=smoothstep(38.,42.,pos.y);
    float ray=pow(.5+.5*cos(119.38*uv.x+layer*.71),6.);
    float centre=1.-smoothstep(.08,.51,uv.y);
    if(threshold>.56+.27*ray+.27*rim+.17*sail)discard;
    c=mix(vec3(.054,.017,.084),vec3(.193,.107,.29),.76*flake)*wash;
    c+=vec3(.68,.45,.87)*(.47*cut+.11*sail*ray+.16*rim);
    c+=sail*vec3(.79,.42,.217)*centre*.78;
  #endif
`;
