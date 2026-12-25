import { Matrix4, Mesh, Object3D, Triangle, Vector3 } from 'three';
import { weaponJoints, type WeaponPart } from '@/systems/arsenal/articulation';
import { poseAt } from '@/systems/arsenal/choreography';
import { motions } from '@/systems/arsenal/motion';
import type { AttackPlan } from '@/systems/arsenal/projection';

export interface AttackPoint {
  label: string;
  detail: string;
  position: () => Vector3;
}

const labels: Record<string, string> = {
  crowbar: '弯头', baton: '棍头', baseball_bat: '粗端', cane: '杖尖', telescopic_baton: '棍头',
  short_spear: '矛尖', long_spear: '矛尖', trident: '中齿', boar_spear: '矛尖', hook_spear: '矛尖',
  iron_hammer: '锤面', mallet: '槌面', pick_hammer: '锤尖', flail: '链球',
  short_knife: '刀刃', dagger: '刃尖', machete: '刀刃', sabre: '弧刃', boning_knife: '刀尖',
  sickle: '内刃', serrated_sickle: '齿面', long_sickle: '镰刃', double_sickle: '镰刃', chain_sickle: '钩刃',
  harpoon: '叉尖', gig: '叉齿', barbed_harpoon: '叉尖', whaling_harpoon: '叉尖', speargun: '枪叉',
};

// Bind once, in the mounted grip frame. A nearest-point query every
// frame would slide along the weapon and introduce fictitious velocity.
export function attackPoint(bar: Object3D, plan: AttackPlan): AttackPoint {
  const root = bar.getObjectByName(plan.base)!;
  const motion = motions[plan.base]!;
  const shot = plan.mode === 'shot', chain = motion.track === 'chain';
  const target = new Vector3(motion.edge_x * .001, motion.edge_y * .001, 0);
  const point = new Vector3(), local = new Vector3(), tri = new Triangle();
  const transform = new Matrix4();
  let best = Infinity, mesh: Mesh | undefined;
  // The chain's calibrated edge only describes the extended first strike.
  // Bind a material point there and let the real joints drive it on return.
  const articulate = chain ? weaponJoints(root) : undefined;
  articulate?.(poseAt(plan, plan.contact, false));
  bar.updateWorldMatrix(true, true);
  const inverse = bar.matrixWorld.clone().invert();
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const part = node.userData.weaponPart as WeaponPart | undefined;
    if (shot && part?.id !== 'shoot') return;
    if (chain && !part?.to) return;
    const { index, attributes } = node.geometry;
    const vertices = attributes.position!;
    transform.multiplyMatrices(inverse, node.matrixWorld);
    const read = (i: number, out: Vector3) =>
      out.fromBufferAttribute(vertices, index ? index.getX(i) : i).applyMatrix4(transform);
    // Some GLBs share vertex buffers across moving and static primitives.
    // Only inspect the faces actually indexed by this submesh.
    for (let i = 0, n = index?.count ?? vertices.count; i < n; i += shot ? 1 : 3) {
      if (shot) read(i, point);
      else {
        read(i, tri.a);
        read(i + 1, tri.b);
        read(i + 2, tri.c);
        tri.closestPointToPoint(target, point);
      }
      const distance = shot ? -point.y : point.distanceToSquared(target);
      // A collapsed triangle in an exported mesh can yield NaN.
      if (!Number.isFinite(distance) || distance >= best) continue;
      best = distance;
      mesh = node;
      local.copy(point);
    }
    if (mesh === node) local.applyMatrix4(transform.invert());
  });
  articulate?.();
  if (!mesh) throw Error('无法定位武器攻击部位 · ' + plan.base);
  const bound = mesh;
  const label = labels[plan.base] ?? '攻击点';
  const detail = shot ? '跟踪近景模型中沿发射轴最前端的叉尖，曲线只表示模型运动，不代表实战弹道。'
    : chain ? '跟踪首击伸展时最靠近标定点的链头表面。原动作命中瞬间链节跳位，轨迹和速度在此分段。'
    : '取模型表面最靠近动作表标定点的位置，全程跟踪同一点。';
  return { label, detail, position: () => bound.localToWorld(local.clone()) };
}
