import * as T from 'three';
import type { GeneratedRiftLayout } from '@/generation/types';
import { TileType } from '@/types/game-types';

// Draw the original matter mask in horizontal runs. The silhouette of the
// walkable surface thus retains the small coves of the real collision map.
export function walkableBed(layout: GeneratedRiftLayout) {
  const { rows, cols, tiles, tileSize: s } = layout.tileMap;
  const verts: number[] = [];
  for (let j = 0; j < rows; j++) {
    const row = tiles[j]!;
    let from = -1;
    for (let i = 0; i <= cols; i++) {
      if (i < cols && row[i] !== TileType.VOID) {
        if (from < 0) from = i;
      } else if (from >= 0) {
        const x = from * s,
          X = i * s,
          z = j * s,
          Z = z + s;
        verts.push(x, 0, z, x, 0, Z, X, 0, Z, x, 0, z, X, 0, Z, X, 0, z);
        from = -1;
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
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
