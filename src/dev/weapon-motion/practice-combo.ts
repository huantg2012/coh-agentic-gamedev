import type { Take } from './library';

/** The practice clock runs at the original speed. Advance in seconds like
 * the renderer; contact and transition times on a Take are milliseconds. */
export function practiceCombo(
  makeTake: (hits: boolean[], loop: boolean) => Take,
  triple: boolean,
  contact: (take: Take, index: number) => boolean,
) {
  const rest = makeTake([false], false);
  let take = rest, ms = 0, index = 0, active = false;
  let held = false, queued = 0;
  let checked = false, loop = false;
  let continuation: Take | undefined, opening: Take | undefined;

  function start(restart?: Take) {
    take = rest;
    index = 0;
    active = true;
    checked = loop = false;
    continuation = undefined;
    opening = restart;
  }

  function press() {
    if (held) return;
    held = true;
    if (!active) start();
    else queued = Math.min(queued + 1, triple ? 2 : 1);
  }
  function release() {
    held = false;
  }
  function cancelInput() {
    release();
    queued = 0;
  }
  function reset() {
    cancelInput();
    start();
    active = false;
    ms = 0;
    rest.sample(0);
  }

  function requested() {
    if (queued) {
      queued--;
      return true;
    }
    return held;
  }

  function advance(dt: number) {
    if (active) ms += dt * 1000;
    // Walk events in order even when a single frame spans a hit, its
    // branch point and the next windup. Only the last pose gets drawn.
    while (active) {
      const strike = take.strikes[index]!;
      if (!checked && ms >= strike.at) {
        opening = undefined;
        checked = true;
        const hits = take.strikes.map(s => s.hit);
        hits[index] = contact(take, index);
        if (hits[index]) take = makeTake(hits, false);
        if (triple) continuation = index === 2 ? makeTake(hits, true) : makeTake([...hits, false], false);
      }
      // Both branches share the incoming motion. Wait to consume the
      // buffered click until the authored handoff actually diverges.
      if (continuation) {
        const cut = continuation.strikes[index + 1]?.start ?? continuation.seconds * 1000;
        if (ms >= cut || continuation.inTransition(ms)) {
          if (requested()) {
            take = continuation;
            loop = index === 2;
          }
          continuation = undefined;
        }
      }
      const next = take.strikes[index + 1];
      if (next && ms >= next.start) {
        index++;
        checked = false;
        continue;
      }
      const duration = take.seconds * 1000;
      if (ms < duration) break;
      if (!loop && !requested()) return reset();
      ms -= duration;
      start(loop ? take : undefined);
    }
    // The third-to-first blend straddles the seam. Only its opening
    // frames come from the old clip; the new swing gets a fresh hit test.
    if (opening && !opening.inTransition(ms)) opening = undefined;
    (opening ?? take).sample(ms / 1000);
  }

  return {
    press, release, cancelInput, reset, advance,
    get take() { return take; },
    get ms() { return ms; },
    get index() { return index; },
    get active() { return active; },
  };
}
