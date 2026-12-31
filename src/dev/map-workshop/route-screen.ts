import * as T from 'three';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import type { Field } from './model';
import type { PatrolCast } from './preview-patrols';
import type { Playback } from './rehearsal-view';
import { routeCamera } from './route-camera';

/** The route clock drives both poses and weather. Replacing the route
 * with one on the same draft can reuse its collection of patrol tracks. */
export function createRouteScreen(scene: T.Scene, redraw: () => void) {
  let active:
    | {
        frames: Playback['book']['frames'];
        request: AbortController;
        cast?: PatrolCast;
        error?: string;
        apply: (cast: PatrolCast) => void;
      }
    | undefined;
  let shot: ReturnType<typeof routeCamera> | undefined;
  let free = false;
  const projected = new T.Vector3();

  function clear() {
    active?.request.abort();
    active?.cast?.dispose();
    active = undefined;
    shot = undefined;
  }

  function seek(field: Field, route: Playback, surface: RiftSurface, track: boolean) {
    const { frames } = route.book;
    const apply = (cast: PatrolCast) => cast.seek(route, surface);
    if (active?.frames !== frames) {
      clear();
      const request = new AbortController();
      active = { frames, request, apply };
      // A late load must never resurrect actors over another draft. Use the
      // last requested tick even when the player moved during loading.
      void import('./preview-patrols')
        .then(async ({ createPatrolCast }) => {
          request.signal.throwIfAborted();
          const cast = await createPatrolCast(field, route, request.signal);
          if (active?.request !== request) {
            cast.dispose();
            return;
          }
          active.cast = cast;
          scene.add(cast.root);
          active.apply(cast);
          redraw();
        })
        .catch((error: unknown) => {
          if (active?.request !== request) return;
          active.cast?.dispose();
          active.cast = undefined;
          request.abort();
          active.error =
            '巡逻模型未载入。可返回平面图后重试。' + (error instanceof Error ? error.message : '');
          redraw();
        });
    } else {
      active.apply = apply;
      if (active.cast) apply(active.cast);
    }

    free = false;
    shot = routeCamera(route, surface, track);
    const group = route.watchGroup;
    const toggle = document.querySelector<HTMLButtonElement>('#track-guard');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(track));
      toggle.textContent = track
        ? '恢复行进方向'
        : group === undefined
          ? '看向最近守卫'
          : '看向第 ' + (group + 1) + ' 组';
    }
    const info = document.getElementById('route-heading');
    if (info)
      info.textContent =
        track && shot.target
          ? '跟随' + (group === undefined ? '最近可辨认的守卫' : '第 ' + (group + 1) + ' 组')
          : (track ? '未辨认到目标 · ' : '') + (shot.stopped ? '沿用来向' : '行进方向');
    return shot.spot;
  }

  function describe(camera: T.Camera) {
    const el = document.getElementById('route-picture');
    if (!el || !shot || !active) return;
    if (active.error || !active.cast) {
      el.textContent = active.error ?? '正在载入巡逻模型…';
      el.dataset.status = active.error ? 'error' : 'loading';
      return;
    }
    camera.updateMatrixWorld();
    let count = 0;
    for (const c of shot.centers) {
      projected.set(c.x, c.height, c.y).project(camera);
      if (Math.max(Math.abs(projected.x), Math.abs(projected.y), Math.abs(projected.z)) <= 1) count++;
    }
    el.dataset.status = 'ready';
    el.textContent = '画幅内 ' + count + ' 人 · 环顾可辨 ' + shot.centers.length + ' 人';
    if (free) {
      const info = document.getElementById('route-heading');
      if (info) info.textContent = '自由转头';
    }
  }
  return {
    seek,
    clear,
    describe,
    turn: () => {
      free = true;
    },
    time: () => shot?.elapsed,
  };
}
