import * as T from 'three';
import { curve } from '@/systems/motion/phrasing';
import type { BladeContact } from './blade-take';
import { driveTravel, liftTravel, punchTravel, spearDrive, spearFollow, spearLift, spearPunch, targetTravel, type SpearContact } from './short-spear-follow';

// A fixed grain keeps specular highlights stable while scrubbing.
function leatherGrain() {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 907;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const pore = (seed >>> 24) / 255;
    const fibre = Math.sin(.14 * x + .08 * y + Math.sin(.17 * y) * 2);
    const value = 222 + 8 * fibre - 86 * pore ** 3;
    const i = (y * size + x) * 4;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
    pixels[i + 3] = 255;
  }
  const map = new T.DataTexture(pixels, size, size);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(2, 1);
  return map;
}

const pivot = 2.06, footY = -.735, footHeight = .14;
export const padFloor = footY - footHeight / 2;
export const padHeight = pivot - padFloor;

// Workshop-only impact reference. The leather crown is tangent to the
// hammer face at contact. All motion is seekable, including the return.
export function strikePad() {
  const root = new T.Group(), torso = new T.Group(), head = new T.Group();
  const radius = .365, neck = .56;
  root.add(torso);
  torso.add(head);
  head.position.y = pivot - neck;

  const grain = leatherGrain();
  const leather = { map: grain, bumpMap: grain, bumpScale: .0026 };
  const hide = new T.MeshStandardMaterial({ ...leather, color: 0x613725, roughness: .66 });
  const coat = new T.MeshStandardMaterial({ ...leather, color: 0x312f2b, roughness: .81 });
  const binding = new T.MeshStandardMaterial({ ...leather, color: 0x231915, roughness: .54 });
  const thread = new T.MeshStandardMaterial({ color: 0xcba871, roughness: .91 });
  const brass = new T.MeshStandardMaterial({ color: 0xb38752, roughness: .52, metalness: .73 });
  const iron = new T.MeshStandardMaterial({ color: 0x464648, roughness: .45, metalness: .8 });
  const shapes = new Set<T.BufferGeometry>();
  function add<G extends T.BufferGeometry>(parent: T.Group, geometry: G, material: T.Material, y: number) {
    shapes.add(geometry);
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = y;
    parent.add(mesh);
    return mesh;
  }
  function band(parent: T.Group, y: number, width: number, r: number, material: T.Material) {
    return add(parent, new T.CylinderGeometry(r, r, width, 56), material, y);
  }
  function pipe(parent: T.Group, y: number, r: number, width: number, material: T.Material) {
    return add(parent, new T.TorusGeometry(r, width, 8, 64).rotateX(Math.PI / 2), material, y);
  }
  function form(parent: T.Group, y: number, profile: number[][], material: T.Material) {
    return add(parent, new T.LatheGeometry(profile.map(([x, h]) => new T.Vector2(x, h)), 64), material, y);
  }

  // A broad padded chest and a waist hinge, with no weapons or limbs in
  // the path of the strike. Relative dimensions use the close camera's scale.
  band(root, -.29, .89, .20, iron);
  // The upward thrust extends the sliding post. Keep the sleeve attached
  // to the foot even as the padded torso rises from the collar.
  const plunger = band(root, 0, 1, .165, iron);
  plunger.visible = false;
  band(root, footY, footHeight, .414, iron);
  pipe(root, -.679, .399, .017, brass);
  band(root, -.09, .108, .248, brass);
  form(torso, 0, [
    [0, 0], [.43, 0], [.5, .08], [.55, .31], [.65, .57], [.81, .84], [.884, 1.03],
    [.87, 1.156], [.78, 1.242], [.50, 1.304], [.321, 1.39], [0, 1.39],
  ], coat).scale.z = .57;
  band(torso, 1.512, .419, .218, iron);
  band(torso, 1.394, .094, .324, binding);
  pipe(torso, 1.44, .318, .009, brass);
  pipe(torso, 1.466, .221, .014, brass);
  band(torso, .142, .142, .533, binding).scale.z = .58;
  const stud = new T.SphereGeometry(.024, 10, 8);
  for (const sign of [-1, 1]) {
    const shoulder = form(torso, 0, [
      [0, .759], [.14, .76], [.25, .81], [.31, 1.11], [.301, 1.213],
      [.253, 1.259], [.195, 1.289], [.105, 1.308], [0, 1.31],
    ], hide);
    shoulder.scale.set(.82, 1, 1.28);
    shoulder.position.x = sign * .68;
    const strap = band(torso, 1.048, .098, .304, binding);
    strap.scale.set(.82, 1, 1.28);
    strap.position.x = shoulder.position.x;
    add(torso, stud, brass, 1.05).position.set(shoulder.position.x, 1.05, .395);
    const seam = new T.CatmullRomCurve3([
      new T.Vector3(sign * .54, 1.293, .04), new T.Vector3(sign * .484, 1.2, .373),
      new T.Vector3(sign * .4, 1.09, .469), new T.Vector3(sign * .219, .875, .465),
      new T.Vector3(0, .69, .427),
    ]);
    add(torso, new T.TubeGeometry(seam, 25, .048, 8), binding, 0);
    for (const t of [.48, .62, .76]) {
      const rivet = add(torso, stud, brass, 0);
      rivet.position.copy(seam.getPointAt(t));
      rivet.position.z += .047;
      rivet.scale.setScalar(.72);
    }
  }
  add(torso, new T.CylinderGeometry(.111, .115, .042, 8).rotateX(Math.PI / 2), brass, .696).position.z = .464;
  add(torso, new T.CylinderGeometry(.084, .084, .043, 8).rotateX(Math.PI / 2), binding, .696).position.z = .477;

  // Stitched striking surface. Keep the upper hemisphere perfectly round.
  const dome = Array.from({ length: 21 }, (_, i) => {
    const a = i * Math.PI / 40;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  });
  form(head, neck, [[0, -.425], [.22, -.422], [.286, -.382], [.329, -.286], [.356, -.137], ...dome], hide);
  band(head, neck - .176, .102, .358, binding);
  pipe(head, neck - .125, .356, .006, brass);
  pipe(head, neck - .228, .352, .006, brass);
  pipe(head, neck - .376, .283, .012, binding);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const rivet = add(head, stud, brass, neck - .176);
    rivet.position.x = Math.sin(a) * .358;
    rivet.position.z = Math.cos(a) * .358;
    rivet.scale.setScalar(.68);
  }
  const seam = new T.TorusGeometry(radius, .006, 6, 56, Math.PI);
  for (const angle of [-.32, Math.PI / 2 - .32]) add(head, seam, binding, neck).rotation.y = angle;
  const marks = [.106, .155].map(r => add(head, new T.TorusGeometry(r, .005, 6, 48), thread, neck));
  const rest = head.position.clone(), settle = new T.Vector3();
  let heavy = false;
  function align(point: T.Vector3, orientation: T.Quaternion, rising = false) {
    heavy = false;
    root.position.set(0, 0, -radius).applyQuaternion(orientation).add(point);
    root.position.y -= pivot;
    // A rising strike passes in front of the chest. Give the glove
    // clearance by bringing the neck forward, keeping the head fixed.
    rest.z = rising ? .25 : 0;
    plunger.visible = false;
    head.position.copy(rest);
    settle.set(0, 0, 0);
    root.position.z -= head.position.z;
    for (const mark of marks) {
      const r = mark.geometry.parameters.radius;
      mark.quaternion.copy(orientation);
      mark.position.set(0, neck, 0);
      mark.translateZ(Math.sqrt(radius ** 2 - r ** 2));
    }
  }

  // The club takes address a single stationary target. Keep the
  // stitched rings facing the viewer across all three blows.
  function alignSweeps(center: T.Vector3, impact = false) {
    align(center.clone().add(new T.Vector3(0, 0, radius)), new T.Quaternion(), true);
    heavy = impact;
  }
  let yielding: SpearContact | undefined;
  let cutting: BladeContact | undefined;
  function alignCuts(center: T.Vector3, cuts: BladeContact) {
    alignSweeps(center, true);
    cutting = cuts;
  }
  const mark = new T.Vector3(), chin = new T.Vector3(), pivotToMark = new T.Vector3(), desired = new T.Vector3();
  const adjust = new T.Quaternion();
  const crown = new T.Quaternion(), upright = new T.Quaternion(), offset = new T.Vector3();
  function alignThrusts(center: T.Vector3, contact?: SpearContact) {
    align(center.clone().add(new T.Vector3(0, 0, radius)), new T.Quaternion());
    yielding = contact;
    if (contact) mark.copy(contact.point).sub(root.position).sub(rest);
    if (contact?.lift) chin.copy(contact.lift.point).sub(root.position).sub(rest);
  }

  // The side and overhead swings are tangent to slightly different centres.
  // Let the neck settle into the lower stance as the second strike clears.
  function overhead(point: T.Vector3, orientation: T.Quaternion) {
    settle.set(0, 0, -radius).applyQuaternion(orientation).add(point).sub(root.position).sub(rest);
    settle.y -= neck;
    return settle;
  }

  // The head gives way first. The heavier chest follows around the waist,
  // overshoots once and settles before the next loop. Times start at release.
  const response = [
    [0, 0, 0, 0, 0], [9, .039, .014, .083, .099], [21, .124, .058, .192, .242],
    [53, .319, .139, .273, .398], [105, .506, .199, .19, .176],
    [159, .461, .17, .09, -.079], [227, .263, .093, .036, -.156],
    [314, -.021, -.016, 0, -.048], [378, -.062, -.034, .015, .076],
    [482, .014, .009, .002, -.026], [574, 0, 0, 0, 0],
  ];
  // A right-to-left hit takes the head sideways before the chest turns.
  // Time is a fraction of the shorter recovery so the pad settles by idle.
  const diagonal = [
    [0, 0, 0, 0, 0], [.025, .017, .036, .037, .094], [.065, .064, .105, .085, .216],
    [.128, .145, .228, .139, .30], [.232, .208, .308, .102, .131],
    [.345, .184, .261, .054, -.061], [.491, .099, .161, .019, -.093],
    [.638, -.009, -.016, 0, -.021], [.754, -.022, -.037, .008, .049],
    [.897, .005, .008, .001, -.011], [1, 0, 0, 0, 0],
  ];
  const channel = new Float64Array(5);
  // The backhand catches the left of the head. The neck lifts as the
  // point disengages, before the mass of the chest follows to the right.
  const rising = [
    [0, 0, 0, 0, 0], [.034, .03, -.035, -.021, .118],
    [.092, .105, -.153, -.053, .269], [.194, .178, -.272, -.074, .174],
    [.321, .146, -.233, -.026, -.079], [.487, .067, -.099, .038, -.091],
    [.652, -.024, .029, .012, .024], [.773, -.011, .022, -.006, .028],
    [.9, .006, -.006, 0, -.012], [1, 0, 0, 0, 0],
  ];
  function sample(ms: number, diagonalRecovery?: number, backhand = false, wide = false) {
    plunger.visible = false;
    head.position.copy(rest);
    // Snap the neck back at release, then give the torso time to settle.
    // The target stays still while the hand is planted against the leather.
    const span = diagonalRecovery ?? (heavy ? 560 : 574);
    const u = T.MathUtils.clamp(ms / span, 0, 1);
    const phase = heavy ? u * (1 + .78 * (1 - u) ** 2) : u;
    if (diagonalRecovery) curve(backhand ? rising : diagonal, phase, channel);
    else curve(response, heavy ? phase * 574 : ms, channel);
    const bend = channel[1]! * (heavy ? 1.2 : 1);
    const tilt = channel[2]! * (heavy ? 1.28 : 1);
    const compression = channel[3]! * (heavy ? 1.22 : 1);
    const recoil = channel[4]! * (heavy ? 1.42 : 1);
    // A low, wide sweep twists the chest more and compresses it less.
    torso.rotation.set(-bend * (wide ? .69 : 1), -tilt * (wide ? 1 : .68), tilt * (wide ? 1.16 : 1), 'ZXY');
    torso.position.y = -compression * (wide ? .4 : 1);
    const side = backhand ? -1 : 1;
    head.rotation.set(-recoil, -side * recoil * .46, side * recoil * .39);
  }
  // Axial blows load the waist hinge. At chest height the neck lags the
  // initial shove. At the high mark the head recoils before the torso.
  const push = [
    [0, 0, 0, 0, 0], [.045, .102, -.081, .32, .043], [.108, .239, -.104, .49, .128],
    [.221, .371, .112, .273, .183], [.337, .31, .159, -.093, .128],
    [.53, .124, -.059, -.189, .034], [.7, -.048, -.075, .061, 0],
    [.86, .018, .034, -.028, .007], [1, 0, 0, 0, 0],
  ];
  // Both a thrust and a cut can carry a patch of leather. Keep the
  // waist hinge fixed, solve the vertical compression, then express
  // the world-space crown rotation relative to the adjusted torso.
  function carryHead(blend: number, independent: boolean) {
    desired.lerp(pivotToMark, blend);
    const height = desired.y + torso.position.y * blend;
    desired.y = Math.sqrt(Math.max(0, pivotToMark.lengthSq() - desired.x ** 2 - desired.z ** 2));
    torso.position.y = height - desired.y;
    torso.quaternion.premultiply(adjust.setFromUnitVectors(pivotToMark.normalize(), desired.normalize()));
    if (independent) head.quaternion.copy(torso.quaternion).invert().multiply(crown);
  }
  function yieldHead(ms: number, contact: SpearContact, rising: boolean) {
    const time = rising ? spearLift : contact.drive ? spearDrive : spearFollow;
    const blend = T.MathUtils.smootherstep(ms, time.separate, time.recoilPeak);
    const travel = rising ? liftTravel(ms, true) : contact.drive ? driveTravel(ms, true) : targetTravel(ms);
    const touch = rising ? contact.lift! : contact;
    desired.copy(touch.point).sub(root.position).addScaledVector(touch.axis, travel);
    if (contact.drive) {
      // Rotate the head independently of the waist. A nod too early
      // drives the leather through the side of the blade.
      crown.copy(torso.quaternion).multiply(head.quaternion).slerp(upright, .8 * (1 - blend));
      desired.sub(offset.copy(rising ? chin : mark).applyQuaternion(crown));
      pivotToMark.copy(head.position).applyQuaternion(torso.quaternion);
    } else pivotToMark.copy(mark).applyQuaternion(head.quaternion).add(rest).applyQuaternion(torso.quaternion);
    carryHead(blend, contact.drive);
  }
  // A chest strike moves a point on the coat. Do not solve the tilt
  // from the head or the leather will slide across the stationary tip.
  function yieldChest(ms: number, chest: NonNullable<SpearContact['punch']>) {
    desired.copy(chest.point).sub(root.position);
    pivotToMark.copy(desired).applyQuaternion(torso.quaternion);
    desired.addScaledVector(chest.axis, punchTravel(ms, true));
    carryHead(T.MathUtils.smootherstep(ms, spearPunch.separate, spearPunch.recoilPeak), false);
  }
  // All times are relative to contact. The older takes react at release.
  function thrust(ms: number, version: number, span: number, hold: number) {
    const high = version === 6, low = version === 8;
    const lift = low && !!yielding?.lift;
    const chest = version === 7 && yielding?.punch;
    const contact = (high || lift || chest) && yielding;
    const drive = contact && contact.drive;
    const peak = chest ? spearPunch.recoilPeak : lift ? spearLift.recoilPeak : drive ? spearDrive.recoilPeak : spearFollow.recoilPeak;
    let phase = (ms - hold) / Math.min(span - hold, high ? 450 : 316);
    if (contact) {
      // Spread the initial nod over the shove. Return to rest before
      // the next combination, with continuous phase velocity at the peak.
      const end = Math.min(span, chest || lift ? 438 : 500);
      const rate = .213 / peak;
      const tail = Math.max(0, ms - peak) / (end - peak);
      phase = ms * rate + (1 - end * rate) * tail ** 2;
    }
    curve(push, phase, channel);
    const bend = channel[1]! * (chest ? 2.16 : lift ? 1.72 : drive ? 1.86 : high ? 1.32 : low ? .71 : .9);
    const snap = channel[high || lift ? 3 : 2]!;
    plunger.visible = false;
    head.position.copy(rest);
    // The rising point rotates the neck forward on its sprung joint
    // as the chest recedes, keeping the curved barb clear of the coat.
    if (lift) head.position.z += .212 * (T.MathUtils.smoothstep(ms, 0, 48) - T.MathUtils.smoothstep(ms, 110, 230));
    torso.rotation.set(-bend, -bend * (chest ? -.62 : lift ? .05 : low ? .28 : .49), bend * (lift ? -.48 : drive ? .65 : .35), 'ZXY');
    torso.position.y = channel[4]! * (lift ? 2.15 : high ? -.78 : -.24);
    head.rotation.set(-snap, snap * (lift ? .39 : -.48), snap * (lift ? -.28 : .22));
    if (contact && ms > 0 && ms < peak) {
      if (chest) yieldChest(ms, chest);
      else yieldHead(ms, contact, lift);
    }
    plunger.visible = torso.position.y > 0;
    plunger.position.y = torso.position.y / 2;
    plunger.scale.y = torso.position.y + .24;
  }
  // Carry the touched patch through the initial resistance, then let
  // the waist spring take over. The dagger returns on the far side of
  // the crown, so the head follows that cut towards the viewer.
  const buckle = [
    [0, 0, 0], [.13, .74, .9], [.23, 1, 1], [.42, .61, .38],
    [.72, -.092, -.11], [.9, .023, .028], [1, 0, 0],
  ];
  function slice(ms: number, version: number, span: number, hold: number) {
    const heavy = version === 6, back = version === 8, far = back && cutting?.double;
    const step = heavy ? 6 : back ? 8 : 7;
    const peak = heavy ? 100 : 76, end = Math.min(span, heavy ? 460 : 340);
    const phase = .23 * (ms / peak) + (1 - .23 * end / peak) * Math.max(0, (ms - peak) / (end - peak)) ** 2;
    curve(buckle, phase, channel);
    const swing = channel[1]!, snap = channel[2]!, side = back ? -1 : 1;
    const tilt = swing * side * (far ? .46 : heavy ? .35 : .29);
    plunger.visible = false;
    head.position.copy(rest);
    torso.rotation.set(swing * (far ? .105 : heavy ? -.77 : -.54), -tilt * .69, tilt, 'ZXY');
    torso.position.y = (back ? .24 : heavy ? -.273 : -.17) * swing;
    head.rotation.set((far ? .1 : heavy ? -.27 : -.18) * snap, -side * snap * .19, side * snap * .16);
    const free = heavy ? 72 : 61;
    if (!cutting || ms <= 0 || ms >= free) return;
    const blend = T.MathUtils.smootherstep(ms, hold * .47, free);
    cutting[step](ms, desired, crown);
    desired.y += neck;
    desired.add(rest);
    crown.slerp(adjust.copy(torso.quaternion).multiply(head.quaternion), blend);
    desired.sub(offset.set(0, neck, 0).applyQuaternion(crown));
    pivotToMark.copy(rest).applyQuaternion(torso.quaternion);
    carryHead(blend, true);
  }
  // Do not blink the pad out of a mixed take. Pull it out of range for a
  // miss, then let it settle before the next point of contact.
  function sequence(
    ms: number, strikes: readonly { at: number; hold: number; hit: boolean; backhand: boolean; version: number }[],
    duration: number, loop = false, style: 'hammer' | 'sweep' | 'drop' | 'thrust' | 'cut' = 'hammer',
  ) {
    let active = 0, retreat = 0, evade = 0, slip = 0;
    for (const [i, strike] of strikes.entries()) {
      if (ms >= strike.at) active = i;
      if (!strike.hit) {
        const delta = ms - strike.at;
        if (style === 'thrust' && yielding && strike.version === 6) {
          // Pull the head clear of the projected blade as well as its
          // physical path. Return only as the extended arm draws back.
          evade = yielding.drive
            ? T.MathUtils.smootherstep(delta, -165, 70) - T.MathUtils.smootherstep(delta, 88, 305)
            : T.MathUtils.smootherstep(delta, -165, 40) - T.MathUtils.smootherstep(delta, 40, 300);
        } else if (style === 'thrust' && yielding?.punch) {
          const move = T.MathUtils.smootherstep(delta, -155, -46) - T.MathUtils.smootherstep(delta, 120, 270);
          retreat += move;
          if (strike.version === 7) slip = move;
        } else retreat += T.MathUtils.smootherstep(delta, -155, -46) - T.MathUtils.smootherstep(delta, 61, 190);
      }
    }
    // Let the heavy recoil finish in the next cycle's opening windup.
    // At the seam the neck, chest and the weapon must all agree.
    if (loop && ms < strikes[0]!.at) {
      ms += duration;
      active = strikes.length - 1;
    }
    const strike = strikes[active]!, next = strikes[active + 1];
    const release = strike.at + strike.hold;
    const finish = loop ? duration + strikes[0]!.at - 54 : duration;
    const recovery = (next ? next.at - 54 : finish) - release;
    const overhead = style !== 'sweep' && strike.version === 6;
    const speed = loop && overhead ? (heavy ? 560 : 574) / recovery : 1;
    if (style === 'thrust') thrust(strike.hit ? ms - strike.at : 0, strike.version, recovery + strike.hold, strike.hold);
    else if (style === 'cut') slice(strike.hit ? ms - strike.at : 0, strike.version, recovery + strike.hold, strike.hold);
    else sample(strike.hit ? (ms - release) * speed : 0, overhead ? undefined : recovery, strike.backhand,
      style === 'sweep' && strike.version === 6);
    torso.rotation.x -= retreat * .58 + evade * .4;
    if (slip) torso.rotation.z -= slip * .57;
    if (evade) torso.rotation.z += evade * (yielding?.drive ? .69 : .48);
    if (style === 'hammer' && strikes[2]) {
      const third = strikes[2];
      const stance = T.MathUtils.smootherstep(ms, strikes[1]!.at + 80, third.at - 85)
        - T.MathUtils.smootherstep(ms, third.at + third.hold + 85, finish);
      head.position.addScaledVector(settle, stance);
    }
  }
  function dispose() {
    root.removeFromParent();
    grain.dispose();
    for (const geometry of shapes) geometry.dispose();
    for (const material of [hide, coat, binding, thread, brass, iron]) material.dispose();
  }
  return { root, marks, align, alignSweeps, alignThrusts, alignCuts, overhead, sample, thrust, slice, sequence, dispose };
}
