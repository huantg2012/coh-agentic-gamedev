/** Lightweight native geometry/support stage. No material raster or Host deployment. */
import { nativeBodySeats, nativeCardinalRoutes, type NativeSafePaths } from './native-grid';
import { buildNativeVolume, type NativeVolumeMesh } from './native-volume-geometry';
import { validateNativeGroundEdgeOwnership, validateNativeTerrainOutline, FRAGMENT_TERRAIN_BUDGET } from './native-volume-erosion';
import { TileGrid } from '@/systems/tile-grid';
import { TileType, type Vector2 } from '@/types/game-types';
import type { TileMapData } from '@/types/map-types';
import type { MasterDefinition, MasterPhysicalRole } from './r100-master-world';

export interface NativeTerrain {
  readonly definition: MasterDefinition;
  readonly width: number; readonly height: number; readonly cols: number; readonly rows: number;
  readonly land: Uint8Array; readonly walls: Uint8Array; readonly flowAngle: Float32Array; readonly deposition: Float32Array;
  readonly matter: Uint8Array; readonly erosion: Uint8Array; readonly roles: ReadonlyMap<number, MasterPhysicalRole>;
  readonly meshes: readonly NativeVolumeMesh[]; readonly tileMap: TileMapData; readonly grid: TileGrid;
  readonly seats: Uint8Array; readonly reachable: Uint8Array; readonly start: number; readonly reachableBodySeats: number;
  readonly safePaths?: NativeSafePaths;
  readonly spawnPoint: Vector2; readonly exitPoint: Vector2; readonly searchPoint: Vector2; readonly enemyPoint: Vector2;
  readonly matterAt: (x: number, y: number) => boolean;
}
const TILE = 32, SUPPORT = 8;

/** Draw the union of closed rings at 8px cell centres. This is the original
 * even/odd right-ray rule: crossings exactly at x no longer count. Each ring
 * writes its own spans so overlapping erosion regions never cancel out. */
export function fillNativePolygon(mask: Uint8Array, cols: number, points: readonly Readonly<Vector2>[]): void {
  const crossings: number[] = [];
  let top = Infinity, bottom = -Infinity;
  for (const p of points) { top = Math.min(top, p.y); bottom = Math.max(bottom, p.y); }
  for (let row = Math.max(0, Math.floor(top / SUPPORT)); row < mask.length / cols && row * SUPPORT < bottom; row++) {
    const y = (row + .5) * SUPPORT;
    crossings.length = 0;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i]!, b = points[j]!;
      if ((a.y > y) !== (b.y > y)) crossings.push((b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x);
    }
    crossings.sort((a,b) => a - b);
    for (let i = 0; i < crossings.length; i += 2) {
      const left = Math.max(0, Math.ceil(crossings[i]! / SUPPORT - .5));
      const right = Math.min(cols, Math.ceil(crossings[i + 1]! / SUPPORT - .5));
      if (left < right) mask.fill(1, row * cols + left, row * cols + right);
    }
  }
}

/** Project solid triangles onto physical cells, independently of visible surfaces.
 * A low relief laid over a solid must not erase the underlying collision. */
export function solidCoverage(meshes: readonly NativeVolumeMesh[], cols: number, rows: number): Uint8Array {
  const coverage = new Uint8Array(cols * rows), half = SUPPORT / 2;
  for (const mesh of meshes) for (let face = 0; face < mesh.triangleCount; face++) {
    const p = mesh.positions, a = mesh.indices[face * 3]! * 3, b = mesh.indices[face * 3 + 1]! * 3, c = mesh.indices[face * 3 + 2]! * 3;
    const xs = [p[a]!, p[b]!, p[c]!], ys = [p[a + 1]!, p[b + 1]!, p[c + 1]!];
    if (Math.abs((xs[1]! - xs[0]!) * (ys[2]! - ys[0]!) - (ys[1]! - ys[0]!) * (xs[2]! - xs[0]!)) < 1e-7) continue;
    const minCol = Math.max(0, Math.floor(Math.min(...xs) / SUPPORT)), maxCol = Math.min(cols - 1, Math.floor(Math.max(...xs) / SUPPORT));
    const minRow = Math.max(0, Math.floor(Math.min(...ys) / SUPPORT)), maxRow = Math.min(rows - 1, Math.floor(Math.max(...ys) / SUPPORT));
    for (let row = minRow; row <= maxRow; row++) for (let col = minCol; col <= maxCol; col++) {
      const index = row * cols + col;
      if (coverage[index]) continue;
      const x = (col + .5) * SUPPORT, y = (row + .5) * SUPPORT;
      let overlaps = true;
      for (let edge = 0; edge < 3; edge++) {
        const next = (edge + 1) % 3, nx = ys[next]! - ys[edge]!, ny = xs[edge]! - xs[next]!;
        const pa = xs[0]! * nx + ys[0]! * ny, pb = xs[1]! * nx + ys[1]! * ny, pc = xs[2]! * nx + ys[2]! * ny;
        const center = x * nx + y * ny, radius = half * (Math.abs(nx) + Math.abs(ny));
        if (Math.max(pa, pb, pc) <= center - radius + 1e-7 || Math.min(pa, pb, pc) >= center + radius - 1e-7) { overlaps = false; break; }
      }
      if (overlaps) coverage[index] = 1;
    }
  }
  return coverage;
}

export function compileNativeTerrain(definition: MasterDefinition, seed: number, includeGroundEdges = true): NativeTerrain {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Seed must be a uint32');
  const width = definition.cols * TILE, height = definition.rows * TILE;
  const positiveTerrain = Object.prototype.hasOwnProperty.call(definition, 'terrainOutline');
  if (definition.fragmentShapeVersion !== undefined && (definition.fragmentShapeVersion !== 'rectilinear-fragment-v1' || !positiveTerrain)) throw new Error('Invalid compiled fragment terrain identity');
  const terrainBudget = definition.fragmentShapeVersion === 'rectilinear-fragment-v1' ? FRAGMENT_TERRAIN_BUDGET : undefined;
  if (positiveTerrain) validateNativeTerrainOutline(definition.terrainOutline, width, height, definition.erosion, terrainBudget);
  const land = new Uint8Array(definition.cols * definition.rows), walls = new Uint8Array(land.length);
  const flowAngle = new Float32Array(land.length), deposition = new Float32Array(land.length);
  for (let row=0; row<definition.rows; row++) for (let col=0; col<definition.cols; col++) {
    const i=row*definition.cols+col;
    if (!positiveTerrain) land[i]=col>=1 && row>=1 && col<definition.cols-1 && row<definition.rows-1 && !(col<3 && row<3) && !(col>definition.cols-4 && row>definition.rows-4) ? 1 : 0;
    flowAngle[i]=definition.axis + Math.sin(row*.34)*.06;
    deposition[i]=.48 + Math.sin(col*.23+row*.1)*.15;
  }
  const cols=width/SUPPORT, rows=height/SUPPORT;
  const matter = new Uint8Array(cols * rows), erosion = new Uint8Array(matter.length);
  if (positiveTerrain) fillNativePolygon(matter, cols, definition.terrainOutline!);
  for (const polygon of definition.erosion) fillNativePolygon(erosion, cols, polygon);
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const x = (col + .5) * SUPPORT, y = (row + .5) * SUPPORT, index = row * cols + col;
    const floor = positiveTerrain ? matter[index] === 1
      : land[Math.floor(y / TILE) * definition.cols + Math.floor(x / TILE)] === 1;
    if (!floor) erosion[index] = 0;
    matter[index] = floor && !erosion[index] ? 1 : 0;
    // The coarse material sample follows physical support, never clips it.
    if (positiveTerrain && matter[index]) land[Math.floor(y / TILE) * definition.cols + Math.floor(x / TILE)] = 1;
  }
  const matterAt = (x:number,y:number): boolean => x>=0 && y>=0 && x<width && y<height && matter[Math.floor(y/SUPPORT)*cols+Math.floor(x/SUPPORT)]===1;
  validateNativeGroundEdgeOwnership(definition, terrainBudget);
  const terrainEdges = positiveTerrain ? [definition.terrainOutline!, ...definition.erosion] : definition.erosion;
  const roles = new Map<number, MasterPhysicalRole>();
  const meshes = definition.instances.map(instance => {
    const { role, ...geometry } = instance; roles.set(instance.id, role);
    const { groundEdgeWidth: _groundEdgeWidth, ...withoutEdge } = geometry;
    return buildNativeVolume({ ...(includeGroundEdges ? geometry : withoutEdge), blocking: role === 'solid' ? 1 : 0, family: instance.family ?? definition.family, seed: seed ^ Math.imul(instance.id, 104729) },
      !includeGroundEdges || instance.groundEdgeWidth === undefined ? undefined : { polygons: terrainEdges, width, height, matterAt });
  });
  const solids = solidCoverage(meshes.filter(mesh => roles.get(mesh.spec.id) === 'solid'), cols, rows);
  const tiles: TileType[][] = [];
  for (let row = 0; row < rows; row++) {
    const line: TileType[] = [];
    for (let i = row * cols; i < (row + 1) * cols; i++)
      line.push(!matter[i] ? TileType.VOID : solids[i] ? TileType.WALL : TileType.FLOOR);
    tiles.push(line);
  }
  const tileMap={cols,rows,tileSize:SUPPORT,tiles}, grid=new TileGrid(tileMap);
  const center=(cell:number):Vector2=>({x:(cell%cols+.5)*SUPPORT,y:(Math.floor(cell/cols)+.5)*SUPPORT});
  const seats = nativeBodySeats(grid);
  function nearest(target:Readonly<Vector2>, available:Uint8Array):number {
    const x = target.x / SUPPORT - .5, y = target.y / SUPPORT - .5;
    if (Number.isInteger(x) && x >= 0 && x < cols && Number.isInteger(y) && y >= 0 && y < rows
      && available[y * cols + x]) return y * cols + x;
    let best=-1, distance=Infinity;
    for(let i=0;i<available.length;i++){if(!available[i])continue;const p=center(i),d=(p.x-target.x)**2+(p.y-target.y)**2;if(d<distance){best=i;distance=d;}}
    if(best<0)throw new Error('构造没有留下原生20px身体的安全站位');return best;
  }
  const start = nearest({ x: definition.spawn_x, y: definition.spawn_y }, seats);
  // Only the complete terrain with its ground edges goes on to place Hosts.
  const { reachable, count, paths } = nativeCardinalRoutes(grid, seats, start, 'supported', includeGroundEdges);
  const spawnPoint=center(start), exitPoint=center(nearest({x:definition.exit_x,y:definition.exit_y},reachable));
  const searchPoint=center(nearest({x:definition.search_x,y:definition.search_y},reachable));
  const enemyPoint=center(nearest({x:definition.enemy_x,y:definition.enemy_y},reachable));
  if(Math.hypot(spawnPoint.x-definition.spawn_x,spawnPoint.y-definition.spawn_y)>64)throw new Error('母版入口被巨构挤出同一观察区');
  return {definition, width, height, cols, rows, land, walls, flowAngle, deposition, matter, erosion, roles,
    meshes, tileMap, grid, seats, reachable, start, reachableBodySeats: count, ...(paths ? { safePaths: paths } : {}), spawnPoint, exitPoint, searchPoint, enemyPoint, matterAt};
}
