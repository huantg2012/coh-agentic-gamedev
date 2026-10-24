import { buildJointFrame } from './geometry.ts';
import { sampleStudy } from './timeline.ts';
import { renderJointFrame, STUDY_CAMERA, type RenderMode, type StudyLighting } from './render.ts';
import { lastLightBasis, projectLastLight } from '../../src/art/last-light-spatial.ts';
import type { JointFrame, StudyFamily, StudyPose } from './protocol.ts';

export interface PreviewRequest {
  id: number;
  version: number;
  time: number;
  mode: RenderMode;
  lighting: StudyLighting;
}
export interface PreviewImage {
  family: StudyFamily;
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  root: JointFrame['root'];
  contacts: { x: number; y: number; stance: boolean }[];
  coverage: number;
  computeMs: number;
}
export interface PreviewSuccess {
  type: 'frame';
  id: number;
  version: number;
  time: number;
  mode: RenderMode;
  lighting: StudyLighting;
  pose: StudyPose;
  label: string;
  phase: string;
  computeMs: number;
  projection: { scale: number; right: readonly [number, number]; up: readonly [number, number] };
  images: PreviewImage[];
}
export type PreviewResponse = PreviewSuccess | { type: 'error'; id: number; version: number; message: string };

const families: readonly StudyFamily[] = ['gel-flow', 'folded-slab'];
const basis = lastLightBasis(STUDY_CAMERA);
// Explicit local typing keeps the browser and worker TS entrypoints compatible
// without adding both DOM and WebWorker ambient libraries to the project.
const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<PreviewRequest>) => void) | null;
  postMessage: (message: PreviewResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = ({ data: request }) => {
  try {
    const started = performance.now();
    const sampled = sampleStudy(request.time);
    const images: PreviewImage[] = [];
    for (const family of families) {
      const familyStarted = performance.now();
      const frame = buildJointFrame(family, sampled.pose);
      const rendered = renderJointFrame(frame, family, request.mode, request.lighting);
      images.push({
        family, rgba: rendered.rgba, width: rendered.width, height: rendered.height,
        root: frame.root, coverage: rendered.coverage, computeMs: performance.now() - familyStarted,
        contacts: frame.contacts.map(contact => {
          const point = projectLastLight([contact.point[0], 0, contact.point[2]], STUDY_CAMERA, basis);
          return { x: point[0] + 48, y: point[1] + 16, stance: contact.stance };
        }),
      });
    }
    workerScope.postMessage({
      type: 'frame', id: request.id, version: request.version, time: request.time,
      mode: request.mode, lighting: request.lighting, ...sampled,
      computeMs: performance.now() - started,
      projection: { scale: STUDY_CAMERA.scale, right: [basis.right[0], basis.right[2]], up: [basis.up[0], basis.up[2]] },
      images,
    }, images.map(image => image.rgba.buffer as ArrayBuffer));
  } catch (error) {
    workerScope.postMessage({ type: 'error', id: request.id, version: request.version,
      message: error instanceof Error ? `${error.name}: ${error.message}` : String(error) });
  }
};
