import * as T from 'three';
import { rigidCopy } from '../outfit/assets';

export { fitKeeperGrip } from '../arsenal/choreography';

export const practiceFile = 'outfit/crowbar_plain.glb';

/** Rehearsal exhibits and the offline motion probe use the published plain
 * crowbar. GripContact is a non-rendered marker for timing the old clips. */
export function practiceBar(parent: T.Group, source: T.Object3D) {
  const prop = rigidCopy(source);
  prop.name = 'crowbar_plain';
  const contact = new T.Object3D();
  contact.name = 'GripContact';
  contact.position.set(-0.228, 1.402, 0);
  parent.add(prop, contact);
}
