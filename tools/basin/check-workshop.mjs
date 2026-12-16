import { checkWorkshop } from '../crystal/field-workshop.mjs';

await checkWorkshop({
  study: 'soundings',
  folder: 'basin',
  world: 'ruptured-film',
  seed: 156,
  count: 42,
  steps: 305,
  humans: ['diver', 'cantor'],
  site: 'fan',
});
