import type { HabitatTools } from '../habitat-tools';
import { banks, course, splitter } from './grove/channel';
import { vault } from './grove/vault';
import { crown } from './grove/crown';
import { sluice } from './grove/sluice';

export default function grove(s: HabitatTools) {
  banks(s.shell);
  splitter(s.heart);
  crown(s.heart);
  course(s.bed);
  sluice(s.fittings);
  vault(s.roof);
}
