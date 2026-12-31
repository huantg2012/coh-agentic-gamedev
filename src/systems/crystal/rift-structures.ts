import * as T from 'three';
import { deckPoint, deckRise, groundHeight, type RiftSurface, type RiftBlock, type RiftDeck } from '@/generation/world-study/rift-surface';

/** A shared measured blockout for the playable scene and the workshop.
 * Coordinates are authored in plan space. Every vertex follows the same
 * ground field as the collision layer. The roof underside and the deck
 * thickness are gameplay geometry. Thin bands and open rails are trim. */
export type Construction = Pick<RiftSurface, 'cols' | 'rows' | 'unit' | 'heights' | 'decks' | 'structures' | 'districts'>;
type Vertex = [number, number, number];
type Point = (along: number, across: number, height: number) => Vertex;
type Profile = Construction['districts']['archetype'];

const finishes = {
  grove: { face:0x486b5c, cap:0x829069, pitch:0x1e3836, edge:0x9dc4a6, signal:0x82fbde, ore:0x577f83 },
  ridge: { face:0x845244, cap:0x624743, pitch:0x352f34, edge:0xbb8e61, signal:0xffb755, ore:0x454b53 },
  inlet: { face:0x296064, cap:0x647b7a, pitch:0x183f4b, edge:0xc5ac85, signal:0xffdd85, ore:0x856a56 },
} as const;

class Parts {
  positions: number[] = [];
  colors: number[] = [];
  private color = new T.Color();
  // Every local frame preserves winding when the longitudinal axis changes.
  quad(a:Vertex, b:Vertex, c:Vertex, d:Vertex, shade:number, gain = 1) {
    this.positions.push(...a, ...b, ...d, ...b, ...c, ...d);
    const {r,g,b:blue} = this.color.set(shade).multiplyScalar(gain);
    for (let i = 0; i < 6; i++) this.colors.push(r,g,blue);
  }
  /** Four sides, bed and lid. The corners may follow a canted frame. */
  panel(p:Point, u:number, v:number, w:number, d:number, base:number, top:number, shade:number,
    lean = 0, taper = 0) {
    const x0 = u - w / 2, x1 = u + w / 2, z0 = v - d / 2, z1 = v + d / 2;
    const a = p(x0,z0,base), b = p(x1,z0,base), c = p(x1,z1,base), e = p(x0,z1,base);
    const A = p(x0 + lean + taper,z0,top), B = p(x1 + lean - taper,z0,top);
    const C = p(x1 + lean - taper,z1,top), E = p(x0 + lean + taper,z1,top);
    this.quad(A,E,C,B,shade,1.13);
    this.quad(e,a,b,c,shade,.6);
    this.quad(a,A,B,b,shade,.86);
    this.quad(c,C,E,e,shade,.93);
    this.quad(e,E,A,a,shade,.8);
    this.quad(b,B,C,c,shade);
  }
  mesh(name:string, profile:Profile, lit:boolean) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = lit ? new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide})
      : new T.MeshStandardMaterial({vertexColors:true, side:T.DoubleSide, roughness:profile === 'inlet' ? .61 : .84,
        metalness:profile === 'ridge' ? .3 : .06});
    const mesh = new T.Mesh(geometry,material);
    mesh.name = 'rift/' + name;
    mesh.castShadow = mesh.receiveShadow = !lit;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }
}

export function buildRiftStructures(s: Construction) {
  const profile = s.districts.archetype, colors = finishes[profile];
  const frame = new Parts(), inlay = new Parts();
  const grove = profile === 'grove', kiln = profile === 'ridge';
  const lift = (x: number, z: number, y: number): Vertex => [x, groundHeight(s,x,z) + y, z];

  function block(b:RiftBlock) {
    const wide = b.sizeX >= b.sizeY, l = wide ? b.sizeX : b.sizeY, w = wide ? b.sizeY : b.sizeX;
    const p:Point = wide ? (u,v,h) => lift(b.x+u,b.y+v,h) : (u,v,h) => lift(b.x-v,b.y+u,h);
    const roof = b.kind === 'roof', high = b.kind === 'wall' || b.kind === 'post';
    const height = b.height + b.bottom, base = roof ? b.bottom : -1;
    // Split long sides on the terrain sampling grid. A dark backing hides
    // short joints between shingles and ribs without sealing either doorway.
    const cols = Math.ceil(l / 12), rows = Math.ceil(w / 12);
    for (let i=0; i<cols; i++) for (let j=0; j<rows; j++) {
      const shade = roof ? colors.cap : high ? colors.face : colors.ore;
      frame.panel(p, ((i+.5)/cols-.5)*l, ((j+.5)/rows-.5)*w, l/cols, w/rows, base, height, shade);
    }
    if (roof) {
      for (const side of [-1,1]) {
        // The lit lintel outlines each traversable opening in first person.
        frame.panel(p,side*(l/2-1),0,3,w+2,base-.2,height+1,colors.pitch);
        inlay.panel(p,side*l/2,0,1.2,28,base+1.3,base+2.8,colors.signal);
        for (const sign of [-1,1])
          inlay.panel(p,side*l/2,sign*20,1.3,3.2,base+1.3,base+2.8,colors.signal);
      }
      for (let i=0; i<cols; i++) {
        const u = ((i+.5)/cols-.5)*l;
        if (grove) {
          for (const side of [-1,1]) frame.panel(p,u,side*w*.25,7,w*.49,height-.2,height+2.3,
            i%2 ? colors.face : colors.cap,side * 3,1.6);
        } else if (kiln) {
          frame.panel(p,u,0,2,w,height-.4,height+1.6,colors.ore,0,.55);
          frame.panel(p,u,0,2,w,base-.6,base+.1,colors.pitch);
        } else {
          frame.panel(p,u,0,l/cols-.8,w-1,height-.4,height+.55, i%3 ? colors.cap : colors.face);
          if (i%3 === 0) frame.panel(p,u,0,1.5,w,base-.4,height+1.2,colors.edge);
        }
      }
      return;
    }
    // Deep sockets, bands and small fastening pins identify the material
    // family from both sides of a low screen. No hidden collision boxes.
    const ribs = Math.max(2,Math.round(l / (grove ? 13 : 22)));
    for (const sign of [-1,1]) {
      const z = sign*w/2;
      for (let i=0;i<ribs;i++) {
        const u = ((i+.5)/ribs-.5)*l;
        if (grove) {
          const slant = (i%2 ? 1 : -1) * Math.min(4, l/ribs*.23);
          frame.panel(p,u,z,l/ribs*.76,2,-.8,height-.3, i%3 ? colors.face : colors.ore,slant,2);
          if (high && i%3 === 0) inlay.panel(p,u,z+sign*1.04,1.1,.28,height*.2,height*.81,colors.signal,slant*.7,.42);
        } else {
          frame.panel(p,u,z, kiln ? 2.2 : 2.9,1.65,-.65,height,colors.pitch,kiln ? 0 : 1.8);
          for (const y of [.2,.76]) frame.panel(p,u,z+sign*.9,1.1,.5,height*y,height*y+1,colors.edge);
        }
      }
      for (const y of high ? [.13,.73,.9] : [.18,.78]) {
        frame.panel(p,0,z,l,1.45,height*y,height*y+(kiln ? 2 : 1.2),y<.25 ? colors.pitch : colors.edge);
      }
    }
    if (!high) {
      for (let i=0;i<ribs;i++) frame.panel(p,((i+.5)/ribs-.5)*l,0,l/ribs-1,w-.5,height-.2,height+.62,
        (i+cols)%2 ? colors.cap : colors.face);
      if (b.kind === 'supply') inlay.panel(p,0,0,2.6,w+1.7,height-2,height+.78,colors.signal);
    }
  }

  function bridge(d:RiftDeck) {
    const {halfLength:l,halfWidth:w,span,rise} = d;
    const p:Point = (u,v,h) => {
      const a = deckPoint(d,u,d.axis==='y' ? -v : v);
      // A rail cap overhangs the physical lane. Sample its bearing on the
      // centreline or an outer vertex would be pulled down below the arch.
      const centre = deckPoint(d,u);
      return lift(a.x,a.y,h + deckRise(d,centre.x,centre.y));
    };
    // Only the central span has air underneath. The approach wedges have
    // solid sides down to the terrain and a visible inner abutment.
    for (let u=-l; u<l; u+=8) {
      const a = u, b = Math.min(l, u+8), mid = (a+b)/2;
      const h = (x:number) => rise*Math.min(1,(l-Math.abs(x))/(l-span));
      const arch = Math.abs(mid)<span;
      const lowA = arch ? -d.thickness : -h(a)-.5, lowB = arch ? -d.thickness : -h(b)-.5;
      const shade = (u/8)%3 ? colors.cap : colors.face;
      frame.quad(p(a,-w,0),p(a,w,0),p(b,w,0),p(b,-w,0),shade);
      frame.quad(p(a,-w,lowA),p(b,-w,lowB),p(b,w,lowB),p(a,w,lowA),colors.pitch);
      if (Math.abs(a) === span) frame.quad(p(a,-w,-rise-.5),p(a,w,-rise-.5),p(a,w,0),p(a,-w,0),colors.face);
      for (const side of [-1,1]) {
        const v = side*w;
        frame.quad(p(a,v,lowA),p(a,v,0),p(b,v,0),p(b,v,lowB),arch ? colors.pitch : colors.face);
        if (u%24 === 0) {
          frame.panel(p,mid,side*(w-1.3),2.3,2.4,-1,17,colors.ore,grove ? .5 : 0);
          frame.panel(p,mid,side*(w-1.3),2.7,2.8,15.8,17.6,colors.edge);
        }
        // Two low open rails leave eye-height and ranged attacks clear.
        frame.panel(p,mid,side*(w-1.3),b-a,1.65,14.3,15.8,colors.edge);
        frame.panel(p,mid,side*(w-1.3),b-a,2.6,.1,2.1,colors.pitch);
        if (u%16 === 0) inlay.panel(p,mid,side*(w-4),5,1.35,.04,.21,colors.signal);
      }
      frame.panel(p,a+.34,0,.45,w*2,.01,.09,colors.pitch);
    }
    for (const side of [-1,1]) for (const edge of [-1,1]) {
      const ends = side*span;
      frame.panel(p,ends,edge*(w-2.2),4.1,4.4,-rise+.2,19,colors.pitch);
      inlay.panel(p,ends,edge*(w-2.2),4.3,4.55,16.3,18.2,colors.signal);
      inlay.panel(p,ends,edge*(w-2.2),4.3,4.55,5-rise,7-rise,colors.signal);
    }
  }
  s.structures.forEach(block);
  s.decks.forEach(bridge);
  const meshes: T.Mesh[] = [];
  if (frame.positions.length) meshes.push(frame.mesh('facilities',profile,false));
  if (inlay.positions.length) meshes.push(inlay.mesh('thresholds',profile,true));
  return meshes;
}
