import * as T from 'three';
import type { GeneratedRiftLayout } from '@/generation/types';
import { floorHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { TileType } from '@/types/game-types';

// Heights live at tile centres. Split every occupied tile at the centre
// and keep the same diagonal as floorHeight, including along the voids.
export function walkableBed(layout: GeneratedRiftLayout, surface?: RiftSurface) {
  const { rows, cols, tiles, tileSize } = layout.tileMap;
  const step = tileSize / 2;
  const stride = 2 * cols + 1;
  const seen = new Int32Array(stride * (2 * rows + 1)).fill(-1);
  const verts: number[] = [], indices: number[] = [];
  const corner = (i: number, j: number) => {
    const k = j * stride + i;
    if (seen[k] !== -1) return seen[k]!;
    const x = i * step, z = j * step;
    seen[k] = verts.length / 3;
    verts.push(x, floorHeight(surface, x, z), z);
    return seen[k]!;
  };
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (tiles[row]![col] === TileType.VOID) continue;
      for (let j = 2 * row; j < 2 * row + 2; j++) {
        for (let i = 2 * col; i < 2 * col + 2; i++) {
          const a = corner(i, j), b = corner(i + 1, j);
          const c = corner(i, j + 1), d = corner(i + 1, j + 1);
          indices.push(a, c, b, b, c, d);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const floorMaterial = new T.MeshStandardMaterial({ color: 0x6f7574, roughness: 0.91 });
  // A faint scale grid stays fixed in world space, including under orbit zoom.
  floorMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 vScale;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvScale=position.xz/32.;',
      );
    shader.fragmentShader =
      'varying vec2 vScale;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 line=abs(fract(vScale-.5)-.5)/max(vec2(.0001),fwidth(vScale));
      diffuseColor.rgb*=.82+.18*smoothstep(.03,1.,min(line.x,line.y));
    `,
      );
  };
  const floor = new T.Mesh(g, floorMaterial);
  floor.receiveShadow = true;
  return floor;
}
