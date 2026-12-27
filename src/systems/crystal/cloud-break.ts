import * as T from 'three';
import { grain } from './patina';

// The same seam-free cloud deck is sampled by looking up through the trees
// and by orbiting the outside of the dome in the turntable.
export function cloudBreak(cover=.5) {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { crystalCover:new T.Uniform(cover), fringe: new T.Uniform(0), seconds: new T.Uniform(0) },
    vertexShader: `varying vec3 d;
    void main(){
      d=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:
      grain +
      `
    varying vec3 d;
    uniform float fringe, seconds,crystalCover;
    float bank(vec2 p){
      mat2 turn=mat2(1.63,1.23,-1.23,1.63);
      float sum=0., w=.527;
      for(int i=0;i<5;++i){
        sum+=noise2(p)*w;
        p=turn*p+vec2(12.3,-32.9);
        w*=.51;
      }
      return sum;
    }
    // Stacked scarps. The shelves have their own scale; the stone cuts all
    // lean into the wind rather than following the turn of the camera.
    float reef(vec2 p){
      float shelf=noise2(6.4*p);
      float teeth=noise2(p*29.)*.43+noise2(p*77.)*.26+.12*noise2(p*157.);
      float pillar=noise2(37.*p);
      return .023+.109*shelf+.35*teeth*teeth*teeth+.138*smoothstep(.66,.96,pillar)*(.4+.87*shelf);
    }
    vec3 shores(vec3 c,vec3 dir,float dist,vec2 wind){
      float h=dir.y;
      if(h>.51) return c;
      vec2 shore=normalize(dir.xz+vec2(.00001));
      float mist=bank(shore*4.+h*5.+wind);
      float shaft=noise2(shore*53.-vec2(h*1.6))+noise2(shore*118.+wind)*.38;
      vec3 low=vec3(.095,.19,.193)*(.47+.96*mist)+vec3(.095,.114,.1)*exp(-dist*2.7);
      low+=vec3(.059,.084,.076)*smoothstep(.58,1.13,shaft)*smoothstep(.06,.29,h);
      vec2 profile=shore+vec2(-shore.y,shore.x)*(.057*h);
      float farBank=reef(profile),mid=reef(profile+3.6)*.72,near=reef(profile+7.3)*.44;
      float veil=1.-smoothstep(.13,.45,h);
      c=mix(c,low,.7*exp(-abs(h-.125)*5.8)*veil);
      c=mix(c,low*(.61+.21*shaft),1.-smoothstep(-.004,.006,h-farBank));
      c+=low*.237*exp(-abs(h-mid-.017)*34.)*(.4+mist);
      c=mix(c,low*(.35+.18*mist),1.-smoothstep(-.005,.008,h-mid));
      c=mix(c,low*.24,1.-smoothstep(-.007,.009,h-near));
      vec3 horizon=vec3(.029,.063,.077)*(.71+.61*mist);
      return mix(horizon,c,smoothstep(-.023,.095,h));
    }
    vec3 undertow(vec3 dir,vec2 wind){
      // Project down through the submerged bank. This stays continuous at
      // the nadir, where the direction of the shoreline is undefined.
      vec2 sea=dir.xz/(.48-dir.y);
      float billow=bank(sea*3.7-wind*.58);
      float swell=bank(sea*8.4+vec2(.82,-.63)*billow+wind);
      float lip=smoothstep(.59,.91,.73*swell+.38*billow);
      vec3 c=mix(vec3(.009,.017,.026),vec3(.047,.104,.115),swell);
      return c*(.74+.56*billow)+vec3(.021,.049,.045)*lip;
    }
    vec3 vault(vec3 dir,float h,vec3 moon,float dist,vec2 wind,float time){
      vec2 uv=dir.xz/(.31+h)-moon.xz/(.31+moon.y);
      uv=mat2(.67,-.74,.74,.67)*uv;
      float curl=.78*exp(-length(uv)*1.3)+.1*sin(time);
      vec2 cloud=mat2(cos(curl),sin(curl),-sin(curl),cos(curl))*uv;
      float surge=bank(cloud*3.4+wind);
      vec2 front=cloud*vec2(5.2,3.6)+vec2(.47,1.8)*(surge-.5)-wind;
      float layer=bank(front);
      float foam=bank(front*3.4+vec2(-1.3,2.7)*layer);
      float lace=bank(vec2(front.x*1.9,front.y*7.+foam*1.9)+wind);
      float depth=.32*surge+.55*layer+.22*foam+.13*lace;
      float ridge=smoothstep(.34,.83,depth);
      float crest=smoothstep(.45,.7,foam)*smoothstep(.53,.81,lace);
      vec3 c=mix(vec3(.007,.013,.027),vec3(.108,.186,.209),ridge*ridge);
      c+=vec3(.048,.207,.184)*crest*smoothstep(.45,.63,layer);
      c*=.76+.35*foam;
      // A cold, almost vertical rain curtain behind the front rolls at a
      // different rate. Only the windward lip picks up the moon's radiance.
      float rain=noise2(vec2(cloud.x*.87+cloud.y,cloud.y)*vec2(43.,3.)+wind*2.6);
      float silver=smoothstep(.53,.7,depth)*(1.-smoothstep(.7,.83,depth));
      c+=vec3(.024,.053,.057)*silver*rain*exp(-dist*.93);
      // The leading edge of the deck starts to mineralise before the
      // canopy closes. The light follows the existing folds in the cloud.
      float fringeIce=4.*crystalCover*(1.-crystalCover)*silver*rain;
      c+=vec3(.021,.193,.136)*fringeIce*(.42+crest);
      c+=vec3(.29,.36,.36)*exp(-dist*2.84)*(.2+1.1*crest)*ridge;
      c*=1.-.77*smoothstep(.62,.78,1.-layer*.62-foam*.32)*smoothstep(.0,.34,h);
      // Mask the antipode before projecting onto the disk. Without this,
      // the same crescent reappears at the opposite azimuth.
      if(dist<1.12){
        vec2 plane=vec2(dot(dir,normalize(cross(moon,vec3(0,1,0)))),dir.y-moon.y);
        plane.y-=.38*plane.x;
        float frontMask=1.-smoothstep(.74,1.12,dist);
        float crack=smoothstep(.31,.69,depth-.16*lace);
        float aperture=length(plane*vec2(.81,1.08))-.188;
        float dark=length((plane+vec2(.048,-.067))*vec2(.85,1.03))-.19;
        float edge=max(aperture,-dark);
        float light=exp(-abs(edge)*14.)*exp(-dist*1.8)*frontMask;
        float moonlit=1.-smoothstep(-.013,.019,edge+.065*(foam-.5));
        // A handful of long planar splinters cleave the light. They are
        // projected into the cloud material, not foreground gameplay props.
        vec2 cut=mat2(.819,-.574,.574,.819)*plane;
        float band=cut.y+.005*sin(time*3.)+.014*(layer-.5);
        float split=min(abs(band+.107)-.0065,abs(band+.079)-.002);
        split=min(split,abs(band-.019)-.0036);
        split=max(split,abs(cut.x-.043)-.208+.011*foam);
        float chip=(1.-smoothstep(-.002,.002,split))*smoothstep(.38,.78,.56*lace+.57*foam);
        float beam=(1.-.94*chip)*moonlit*crack*frontMask;
        c+=vec3(.59,.72,.68)*light*(.23+.83*crack);
        c+=vec3(2.48,1.98,1.48)*beam;
        c*=1.-.71*chip*light*crack;
        // A very thin inclined wake pokes through holes in two layers of
        // cloud and disappears on the shadowed side of the disk.
        float track=length((cut-vec2(.036,-.012))*vec2(.71,1.83))-.231;
        float through=smoothstep(.37,.64,layer-.15*foam+.135*lace);
        float occlusion=smoothstep(.005,.058,dark)*frontMask;
        float debris=noise2(cut*vec2(113.,57.)-wind*3.);
        float broken=smoothstep(.25,.62,debris+.23*rain);
        float path=exp(-abs(track-.009*(foam-.5))*172.);
        path+=.47*broken*exp(-abs(track-.016)*238.);
        c+=vec3(.76,.93,.86)*path*through*occlusion*(.13+.79*broken);
        c+=vec3(.103,.182,.187)*through*occlusion*exp(-abs(track)*27.);
        c+=vec3(.24,.25,.221)*exp(-abs(dark)*108.)*crack*frontMask;
      }
      return c;
    }
    void main(){
      vec3 dir=normalize(d);
      vec3 moon=normalize(vec3(1.,.54,.46));
      float dist=length(dir-moon),h=dir.y;
      float time=.013*seconds;
      vec2 wind=vec2(.32,-.66)*time;
      vec3 c=vec3(.029,.063,.077);
      if(h>-.15){
        if(h>.014) c=vault(dir,h,moon,dist,wind,time);
        c=shores(c,dir,dist,wind);
      }
      if(h<-.02) c=mix(undertow(dir,wind),c,smoothstep(-.15,-.02,h));
      // Pressure softens the distant silhouettes but never wipes the whole
      // horizon to a flat colour. The moon remains a stable bearing.
      float fog=fringe*(1.-smoothstep(.016,.57,h))*.52;
      vec3 pale=c*vec3(1.03,1.16,1.24)+vec3(.073,.093,.093)*smoothstep(.07,.41,h);
      pale+=vec3(.34,.214,.071)*exp(-dist*2.84)*smoothstep(.038,.29,h);
      vec3 violet=c*vec3(1.73,.61,1.49)+vec3(.046,.012,.087);
      c=mix(mix(pale,c,2.*min(.5,crystalCover)),violet,max(0.,2.*crystalCover-1.));
      if(crystalCover>.25&&dir.x>.4){
        for(int i=0;i<3;i++){
          vec3 centre=normalize(vec3(1.,.287+.051*float(i),.381+.14*float(i)));
          float r=length(centre-dir)-(.078-.012*float(i));
          float broken=smoothstep(.23,.69,noise2(dir.yz*43.+float(i)*4.));
          float amount=i==0?crystalCover:max(.0,2.*crystalCover-1.);
          c=mix(c,vec3(.003,.003,.016),amount*(1.-smoothstep(-.003,.0,r)));
          c+=amount*vec3(.55,.38,.98)*exp(-abs(r)*94.)*(.39+broken);
        }
      }
      gl_FragColor=vec4(mix(c,vec3(.041,.078,.083),fog),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(820, 48, 32), material);
  // Let opaque geometry reject covered sky pixels before the cloud work.
  dome.renderOrder = 100;
  return dome;
}
