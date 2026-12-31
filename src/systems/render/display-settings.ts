// This is a device preference, independent of the expedition and its save slot.
export const pixelHeights = [720, 480, 360, 240] as const;
export type PixelHeight = (typeof pixelHeights)[number];
const key = 'coh-display-height';
const listeners = new Set<() => void>();

function readHeight(): PixelHeight {
  try {
    const value = localStorage.getItem(key);
    return pixelHeights.find((height) => String(height) === value) ?? pixelHeights[0];
  } catch {
    return pixelHeights[0];
  }
}

// Importing the film for an isolated workshop preview must not read device storage.
let current: PixelHeight | undefined;
export function displayHeight() {
  return current ??= readHeight();
}

export function setDisplayHeight(height: PixelHeight): boolean {
  let saved = true;
  try {
    localStorage.setItem(key, String(height));
  } catch {
    saved = false;
  }
  if (height !== current) {
    current = height;
    listeners.forEach((refresh) => refresh());
  }
  return saved;
}

export function onDisplayChange(refresh: () => void) {
  listeners.add(refresh);
  return () => listeners.delete(refresh);
}
