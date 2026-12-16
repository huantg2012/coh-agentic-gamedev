// These versions describe new recipes. Saved trips retain their recorded
// camera, including older first-person and top-down versions. The selection
// policy is separate and can close a destination without breaking recovery.
export const currentView = {
  'crystal-fibre': 'first-person-v2',
  'cinder-ridge': 'first-person-v3',
  'ruptured-film': 'first-person-v4',
} as const;

export type FirstPersonWorld = keyof typeof currentView;

export function supportsFirstPerson(id: string | null | undefined): id is FirstPersonWorld {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(currentView, id);
}
