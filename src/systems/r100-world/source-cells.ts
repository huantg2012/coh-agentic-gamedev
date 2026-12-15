/** Exact visible material emitters shared by rendering and save admission. */
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
export interface MasterSourceCell { readonly cell:number; readonly meshIndex:number }
const cache=new WeakMap<MasterWorld['raster'],{readonly tileMap:MasterWorld['layout']['tileMap'];readonly cells:readonly MasterSourceCell[]}>();
export function selectMasterSourceCells(world:MasterWorld):readonly MasterSourceCell[]{
 const old=cache.get(world.raster);if(old?.tileMap===world.layout.tileMap)return old.cells;
 const r=world.raster,cells:MasterSourceCell[]=[];
 // The raster already identifies the winning mesh at each pixel. Scan it once,
 // preserving ascending pixel order on ties and mesh order in the result.
 const owners=new Map<number,number>();
 const joints=world.meshes.map((mesh,i)=>{
  owners.set(mesh.spec.id,i);
  return mesh.joints[Math.floor(mesh.joints.length*.55)]??mesh.spec;
 });
 const nearest=new Int32Array(joints.length).fill(-1);
 const distance=new Float64Array(joints.length).fill(Infinity);
 for(const cell of r.occupiedPixels){
  if(r.material[cell]!==3)continue;
  const i=owners.get(r.objectId[cell]!);
  if(i===undefined)continue;
  const joint=joints[i]!,x=cell%r.width,y=Math.floor(cell/r.width),d=(x-joint.x)**2+(y-joint.y)**2;
  if(d<distance[i]!){nearest[i]=cell;distance[i]=d;}
 }
 for(let meshIndex=0;meshIndex<world.meshes.length;meshIndex++){
  const index=nearest[meshIndex]!;
  if(index<0)continue;
  if(!world.matterAt(index%r.width,Math.floor(index/r.width)))continue;
  cells.push(Object.freeze({cell:index,meshIndex}));
 }
 const result=Object.freeze(cells);cache.set(r,{tileMap:world.layout.tileMap,cells:result});return result;
}
