import type { RiftSurface } from '@/generation/world-study/rift-surface';

// The three native ground programs already supply filtered lighting, their
// own rain/snow/ash response and noise2. Preserve the underlying bed between
// scuffs. No mark emits light, casts a shadow or implies a pickup.
const finishes = {
  grove: `
    // Exposed root fibres, split by a few damp hollows.
    float stem = x + (clump - .5) * 7. + (grain - .5) * 2.;
    float bark = noise2(vec2(along*.043,stem*.51));
    float fibre = smoothstep(.54,.83,bark) * fine;
    float twist = abs(abs(stem) - 9. + 2.3 * sin(along*.052));
    float cord = 1. - smoothstep(1.,4.2,twist);
    float buff = (.21 + .61*fibre + .25*cord) * (.51 + .49*grain);
    stain = mix(vec3(.052,.036,.024),vec3(.32,.217,.103),buff);
    polish = .08 + .13*buff;
  `,
  ridge: `
    // Crushed clinker and two steel wheel ruts. Keep the gauge of the deck.
    float rut = abs(abs(x + (clump - .5) * 1.5) - 11.8);
    float track = (1. - smoothstep(1.2,3.25,rut)) * (.52 + .48*fine);
    float rim = 1. - smoothstep(.19,1.28,abs(rut - 2.7));
    float grit = noise2(vec2(along*.106, x*.84));
    float coal = smoothstep(.28,.71,grain*.54+grit*.46);
    stain = mix(vec3(.025,.017,.015),vec3(.15,.075,.033),coal);
    stain += vec3(.21,.177,.137) * track * (.32+.68*grit) + vec3(.128,.065,.019)*rim*grain*fine;
    polish = .06 + .26*track;
  `,
  inlet: `
    // Silt exposed under the film and pale shell grit on the wash line.
    float swell = clump*4.6 + 1.44*sin(along*.087);
    float reef = abs(x + swell - 2.);
    float line = abs(reef - 16. + grain*3.);
    float flow = noise2(vec2(along*.041,reef*.46));
    float sand = smoothstep(.23,.74,flow*.63+grain*.37);
    float shells = (1.-smoothstep(.55,4.8,line)) * (.39 + .61*sand);
    stain = mix(vec3(.019,.061,.066),vec3(.17,.131,.085),sand);
    stain += vec3(.39,.31,.22)*shells*(.42+.58*fine);
    polish = .15 + .13*flow;
  `,
};

export function wearFinish(world: RiftSurface['districts']['archetype']) {
  return `
  {
    float amount = max(tread.r,tread.g);
    float pixel = max(length(dFdx(treadXZ)),length(dFdy(treadXZ)));
    if (amount + tread.b > .001) {
      float fine = 1. - smoothstep(.42,2.5,pixel);
      float grain = mix(.5,noise2(treadXZ*.31),fine);
      float clump = noise2(treadXZ*.054);
      if (amount > .001) {
        float along = tread.r > tread.g ? treadXZ.x : treadXZ.y;
        float x = 40. * tread.a / max(amount,.04);
        float opacity = smoothstep(.04,.69,amount + (grain-.5)*.26 + (clump-.5)*.4);
        vec3 stain;
        float polish;
        ${finishes[world]}
        float coverage = amount * opacity * (.55+.37*clump);
        diffuseColor.rgb = mix(diffuseColor.rgb,stain,coverage);
        roughnessFactor = max(.12,roughnessFactor - coverage*polish);
      }
      float dirt = tread.b*(.43 + .26*grain+.31*clump);
      diffuseColor.rgb *= 1. - dirt*.69;
      totalEmissiveRadiance *= 1. - dirt*.6;
    }
  }
  `;
}
