import type { MeshStandardMaterial } from 'three';
import { grain } from './patina';

// UV0 carries the longitudinal and vertical bind coordinates of the coat.
// The pale bars wrap around the rump and continue onto the outer thighs,
// even when a leg is in the air. All rigid sections can share one material.
export function wetPelt(material: MeshStandardMaterial): MeshStandardMaterial {
  material.roughness = 0.83;
  material.customProgramCacheKey = () => 'hound-fleece';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 coat;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncoat=uv;');
    shader.fragmentShader =
      'varying vec2 coat;\n' +
      grain +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          float h=coat.y;
          float z=coat.x;
          float span=length(fwidth(coat));
          float coarse=noise2(coat*vec2(1.7,2.2));
          // Guard the fine secondary hairs against scintillation at distance.
          float detail=1.-smoothstep(.024,.19,span);
          vec2 f=vec2(z-.24*h,h-.22*z);
          float guard=mix(.5,noise2(f*vec2(2.9,20.)+coarse*.67),detail);
          float loose=mix(.5,noise2(f*vec2(7.,46.)),detail);
          float phase=(-z+.25*sin(.77*h-.32*z)+.086*(h-15.)+coarse*.24)*.63;
          float bar=abs(fract(phase)-.5);
          float blur=min(.38,.026+.55*span);
          float width=.107+.029*cos(z*1.6);
          float stripe=1.-smoothstep(width-blur,width+blur,bar);
          stripe*=smoothstep(-11.7,-10.83,z)*(1.-smoothstep(-2.,-.83,z))
                 *smoothstep(9.+coarse,11.4,h)*(1.-smoothstep(.47,1.45,span));
          // The coarse, darker top coat parts at the shoulder, where the
          // skin is stretched tight against the crystal socket.
          float ridge=smoothstep(15.7,20.2,h+.68*coarse)*(1.-smoothstep(3.1,6.42,abs(z-4.)));
          float muzzle=smoothstep(15.4,19.6,z);
          float soaked=noise2(f*vec2(.77,3.18)+.24*coarse);
          float wet=smoothstep(.3,.76,soaked*.43+.36*guard+.21*loose);
          vec3 fur=mix(vec3(.047,.03,.024),vec3(.118,.073,.054),smoothstep(11.,19.,h));
          fur=mix(fur,vec3(.025,.029,.034),max(ridge,muzzle)*.87);
          fur=mix(fur,vec3(.42,.342,.247),stripe*.91);
          diffuseColor.rgb*=fur*(.3+.33*coarse+.73*guard+.58*loose);
        `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          float roughnessFactor=mix(.79,.34,wet);
        `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          #include <normal_fragment_maps>
          vec3 strands=dFdx(vViewPosition)*dFdy(f.x)-dFdy(vViewPosition)*dFdx(f.x);
          normal=normalize(normal+strands*((.38*guard+.18*loose-.28)*detail/max(.00001,length(strands))));
          `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `
          #include <emissivemap_fragment>
          float grazing=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
          vec3 direction=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float light=smoothstep(.47,.91,direction.y);
          float wire=smoothstep(.53,.84,.57*guard+.43*loose);
          totalEmissiveRadiance+=((vec3(.154,.17,.183)*grazing*(.42+guard))+
            vec3(.092,.144,.173)*light*wire*(.34+.61*wet))*vColor.r;
          `,
        );
  };
  return material;
}
