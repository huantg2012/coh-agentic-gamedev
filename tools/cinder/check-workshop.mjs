import { checkWorkshop } from '../crystal/field-workshop.mjs';

await checkWorkshop({
  study: 'kilns',
  folder: 'cinder',
  world: 'cinder-ridge',
  seed: 92,
  count: 45,
  steps: 320,
  humans: ['stoker', 'reader'],
  site: 'nest',
});
