import type { RiftWeather } from '@/generation/world-study/rift-weather';
import type { MasterAudioPort } from '../r100-world/audio';

let nextVoice = 0;
/** One quiet, replaceable voice per expedition. It never claims an ambient
 * slot reserved for the score. The mixer can reclaim it for any combat cue. */
export function weatherAudio(w: RiftWeather, audio: MasterAudioPort) {
  if (w.sky === 'clear' || !w.cycle || !(w.intensity + w.cycle.swing)) return;
  const key = 'amb-rift-' + w.sky;
  const instanceId = 'rift-weather-' + ++nextVoice;
  let last = -Infinity,
    volume = 0,
    stopped = false,
    active = false;
  function stop() {
    if (active) audio.stopInstance(instanceId, 0.16);
    active = false;
  }
  return {
    update(elapsedMs: number, intensity: number, sheltered: boolean) {
      if (stopped) return;
      const dt = elapsedMs - last;
      if (dt >= 0 && dt < 80) return;
      last = elapsedMs;
      // More low frequencies survive below the ash canopy than rain on a roof.
      const cover = sheltered ? (w.sky === 'rain' ? 0.24 : 0.34) : 1;
      const target = (w.sky === 'rain' ? 0.6 : 0.7) * cover * Math.pow(intensity / 100, 0.75);
      volume += (target - volume) * (dt < 0 || !Number.isFinite(dt) ? 1 : 1 - Math.exp(-dt / 185));
      if (volume < 0.006) return stop();
      audio.playSFX(key, { loop: true, priority: 'low', instanceId, volume });
      active = true;
    },
    dispose() {
      stop();
      stopped = true;
    },
  };
}
