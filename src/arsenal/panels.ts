/** Two camera passes share a renderer and one pose sample. The equipment
 * view is free to orbit. The hand camera always keeps its gameplay aspect. */
import type { WebGLRenderer } from 'three';

type Rect = [x: number, y: number, w: number, h: number];
export function panels(width: number, height: number, eyeAspect: number) {
  const wide = width / height >= 1.19;
  const split = Math.round((wide ? width : height) * 0.44);
  const actor: Rect = wide ? [0, 0, split, height] : [0, height - split, width, split];
  const x = wide ? split : 0;
  const w = width - x,
    h = wide ? height : height - split;
  const a = Math.round(Math.min(w, eyeAspect * h));
  const b = Math.round(Math.min(h, w / eyeAspect));
  const hands: Rect = [x + Math.floor((w - a) / 2), Math.floor((h - b) / 2), a, b];
  return { actor, hands };
}
export function windowFor(renderer: WebGLRenderer, box?: Rect) {
  if (box) {
    renderer.setScissorTest(true);
    renderer.setScissor(...box);
    renderer.setViewport(...box);
  } else {
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, renderer.domElement.width, renderer.domElement.height);
  }
}
