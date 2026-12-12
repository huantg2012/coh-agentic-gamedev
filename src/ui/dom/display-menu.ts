import {
  displayHeight,
  pixelHeights,
  setDisplayHeight,
  type PixelHeight,
} from '@/systems/render/display-settings';

let persistent = true;

export function resolutionDescription() {
  return `场景分辨率　·　当前 ${displayHeight()}p${persistent ? '' : '（仅本次）'}`;
}

// Both menu hosts own their usual focus, sound and back behaviour.
export function displayMenu(refresh: () => void, back: () => void) {
  const current = displayHeight();
  return {
    selected: pixelHeights.indexOf(current),
    description: resolutionDescription(),
    choices: [
      ...pixelHeights.map((height: PixelHeight) => ({
        label: `${height}p　 ${height * 1.5} × ${height}`,
        action: () => {
          persistent = setDisplayHeight(height);
          refresh();
        },
      })),
      { label: '返回', action: back },
    ],
  };
}
