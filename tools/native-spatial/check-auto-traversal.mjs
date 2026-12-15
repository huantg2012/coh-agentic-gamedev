import assert from 'node:assert/strict';
import {createNativeCoverProjector,createNativeAutoConnectivity,createNativeAutoTraversalTemplate} from '../../src/generation/world-study/native-auto-traversal.ts';
import {nativePrimitive,NATIVE_SPATIAL_DIRECTIONS} from '../../src/generation/world-study/native-spatial-geometry.ts';
import {createNativeBodyPrimitiveProbe} from '../../src/generation/world-study/native-body-collision.ts';
// Compare projected bit ranges against a cell-by-cell translation over a
// ragged body domain. Exercise bit 31, full words, holes and clipped ends.
{
  const cols = 121, lookup = new Int32Array(cols * 4).fill(-1), points = [];
  for (let i = 0; i < lookup.length; i++) {
    if (i % 9 === 1 || (i >= 139 && i < 193)) continue;
    lookup[i] = points.length;
    points.push({ source: i % 27, margin: i % 23 });
  }
  const project = createNativeCoverProjector(points, lookup, cols, 9);
  const spans = [
    { left: -3, right: 97, wide: true, y: 0 },
    { left: 99, right: 110, wide: false, y: 0 },
    { left: 4, right: 128, wide: true, y: 1 },
  ];
  for (let y = -1; y < 4; y++) for (let x = -44; x < 60; x++) {
    const expected = new Uint32Array(Math.ceil(points.length / 32)), actual = expected.slice();
    let wide = 0;
    for (const span of spans) for (let col = span.left + x; col < span.right + x; col++) {
      if (col < 0 || col >= cols || span.y + y < 0 || span.y + y >= 4) continue;
      const i = lookup[(span.y + y) * cols + col];
      if (i < 0) continue;
      expected[i >>> 5] |= 1 << (i & 31);
      if (span.wide && Math.min(points[i].source, points[i].margin) >= 9) wide++;
    }
    assert.equal(project(spans, x, y, actual), wide);
    assert.deepEqual(actual, expected);
  }
}
const shape=[[0,0],[38,8],[12,57]],primitives=[nativePrimitive(shape.flat(),1)];
const template=createNativeAutoTraversalTemplate(primitives),probe=createNativeBodyPrimitiveProbe([shape.map(([x,y])=>({x,y}))]);
let checked=0;
for(let y=-36;y<100;y+=8)for(let x=-36;x<100;x+=8){
  assert.equal(template.supported(x,y),probe.supports({x,y}));
  if(template.supported(x,y))for(let direction=0;direction<8;direction++){
    const [dx,dy]=NATIVE_SPATIAL_DIRECTIONS[direction];
    assert.equal(Boolean(template.links(x,y)&(1<<direction)),probe.displacementFraction({x,y},dx*8,dy*8)>=1-1e-9);
  }checked++;
}
const points=[];for(let gy=0;gy<7;gy++)for(let gx=0;gx<7;gx++)points.push({gx,gy});
const connected=createNativeAutoConnectivity(points,{x:4,y:4}),available=new Uint8Array(49).fill(1),links=new Uint8Array(49).fill(255);
assert(connected(available,links));
for(let y=0;y<7;y++)available[y*7+3]=0;
assert(!connected(available,links),'A cut separating two supported domains must be rejected');
available[6*7+3]=1;assert(connected(available,links),'One swept passage restores full connectivity');
available.fill(1);links.fill(0);assert(!connected(available,links),'Cell adjacency cannot replace exact swept links');
links.fill(255);available[0]=0;assert(!connected(available,links),'The reserved spawn must remain supported');
console.log(JSON.stringify({status:'passed',templateCenters:checked,connectivityCases:5,scope:'translated live SAT masks and constructive connectedness; no game'}));
