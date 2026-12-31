import assert from 'node:assert/strict';
import { createWeather } from '@/generation/world-study/rift-weather';
import { AudioManager } from '@/managers/audio-manager';
import { weatherAudio } from '@/systems/crystal/weather-audio';

const held = () => ({
  isPlaying: true,
  isPaused: false,
  play() {},
  stop() {
    this.isPlaying = false;
  },
  destroy() {},
  once() {},
});
function audio() {
  const mixer = new AudioManager();
  Object.assign(mixer, {
    game: { sound: { add: held, pauseAll() {}, resumeAll() {} }, cache: { audio: { exists: () => true } } },
  });
  return mixer;
}
for (const world of ['crystal-fibre', 'cinder-ridge', 'ruptured-film']) {
  const w = createWeather(world, 'severe', 156);
  const mixer = audio();
  assert.equal(weatherAudio({ ...w, sky: 'clear' }, mixer), undefined);
  assert.equal(weatherAudio({ ...w, cycle: undefined }, mixer), undefined);
  const bus = weatherAudio(w, mixer)!;
  const state = () => mixer.getState().voices;
  const voice = () => state().find((v) => v.key === 'amb-rift-' + w.sky)!;
  bus.update(0, 80, false);
  const peak = voice();
  assert(peak.loop && peak.volume > 0.18 && peak.volume < 0.35);
  bus.update(0, 80, true);
  assert.deepEqual(voice(), peak);
  bus.update(100, 80, true);
  assert(voice().volume < peak.volume && voice().volume > peak.volume * 0.5);
  bus.update(1900, 80, true);
  assert(voice().volume < peak.volume * 0.36);
  bus.update(3000, 80, false);
  assert(voice().volume > peak.volume * 0.97);
  bus.update(4400, 20, false);
  assert(voice().volume < peak.volume * 0.4);
  assert.equal(state().length, 1);
  mixer.pauseAll();
  const paused = voice();
  bus.update(5200, 80, false);
  assert.deepEqual(voice(), paused);
  mixer.resumeAll();
  bus.update(5800, 80, false);
  assert(voice().volume > peak.volume * 0.97);
  // The shared ceiling is eight. A combat cue must take the weather
  // slot before it can evict any existing game, UI or score voice.
  for (let i = 0; i < 7; i++) mixer.playSFX('sfx-impact-start', { instanceId: 'attack-' + i });
  assert.equal(state().length, 8);
  mixer.playSFX('sfx-rift-enemy-alert');
  assert(state().some((v) => v.key === 'sfx-rift-enemy-alert'));
  assert.equal(voice(), undefined);
  bus.update(6500, 80, false);
  assert.equal(state().length, 8);
  assert.equal(voice(), undefined);
  mixer.stopInstance('attack-0', 0);
  bus.update(7000, 80, false);
  assert.equal(voice().instanceId, peak.instanceId);
  bus.dispose();
  bus.dispose();
  bus.update(9000, 80, false);
  assert.equal(state().length, 8);
  (mixer as any).tickFades(210);
  assert.equal(voice(), undefined);
  assert.equal(state().length, 7);
}
console.log('天气声只占一个可让出的声道。强弱、遮蔽过渡、暂停、抢占、恢复与离场通过。');
