import assert from 'node:assert/strict';
import {createNativeCoverProjector,createNativeAutoConnectivity,createNativeAutoTraversalTemplate} from '../../src/generation/world-study/native-auto-traversal.ts';
import {createNativeAutoDistanceProjection,nativeAutoObjectDistance} from '../../src/generation/world-study/native-auto-refinement.ts';
import {nativePrimitive,nativePrimitiveTree,NATIVE_SPATIAL_DIRECTIONS} from '../../src/generation/world-study/native-spatial-geometry.ts';
import {createNativeBodyPrimitiveProbe} from '../../src/generation/world-study/native-body-collision.ts';
import {nativeHoleDistanceRects} from '../../src/generation/world-study/native-auto-shape.ts';

// A strip may join the one above it, never bridge a gap, lip or break.
// The traversal mask still needs the original rows and their vertices.
{
  const rows = [[-8,-24,24,8],[-8,-16,24,8],[-8,-8,24,8],[0,0,24,8],[0,8,8,8],[0,24,8,8]];
  const before = structuredClone(rows);
  const merged = nativeHoleDistanceRects(rows);
  assert.deepEqual(rows, before);
  assert.deepEqual(merged, [[-8,-24,24,24],[0,0,24,8],[0,8,8,8],[0,24,8,8]]);
  const original = {kind:'hole', coverageRects:rows}, joined = {kind:'hole', coverageRects:merged};
  for (const origin of [{x:0,y:0}, {x:-80,y:128}]) {
    for (let x = -43; x <= 43; x++) for (let y = -39; y <= 39; y++) {
      const q = {x:origin.x+x, y:origin.y+y};
      assert.equal(nativeAutoObjectDistance(joined,origin,q), nativeAutoObjectDistance(original,origin,q));
    }
  }
}

// Shift each footprint across the same grid offsets. Test the core, the
// additional margin and positions outside the cache in both directions.
{
  const box = { x0: -3, x1: 4, y0: -2, y1: 5 };
  const rock = { kind: 'solid', tree: nativePrimitiveTree([nativePrimitive([-4, 8.5, 7, -12, 29, 4], 1)]) };
  const hole = { kind: 'hole', coverageRects: [[-8, 0, 16, 8], [0, 8, 32, 8]] };
  for (const object of [rock, hole]) {
    const coreBytes = 8 * 8 * 8, expandedBytes = 12 * 12 * 8;
    assert.equal(createNativeAutoDistanceProjection(object, box, 32, coreBytes - 1), undefined);
    assert.equal(createNativeAutoDistanceProjection(object, { ...box, x1: 512, y1: 512 }, 32, 8 << 20), undefined);
    for (const budget of [coreBytes, expandedBytes]) {
      const projection = createNativeAutoDistanceProjection(object, box, 32, budget);
      assert.equal(projection.byteLength, budget);
      assert.equal(projection.at(1, 0.5), nativeAutoObjectDistance(object, {x:0,y:0}, {x:12,y:8}));
      for (const site of [{x:0,y:0}, {x:800,y:320}, {x:-24,y:104}]) {
        for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
          const point = { x: site.x + x * 8 + 4, y: site.y + y * 8 + 4 };
          assert.equal(projection.at(x, y), nativeAutoObjectDistance(object, site, point));
        }
      }
    }
  }
}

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
console.log(JSON.stringify({status:'passed',templateCenters:checked,connectivityCases:5,scope:'translated distances, live SAT masks and constructive connectedness; no game'}));
