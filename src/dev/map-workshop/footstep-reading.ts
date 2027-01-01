/** Percentage of a patrol's normal moving-footstep radius before applying
 * walls, individual modifiers, alerts, or the player's adaptations.
 * Multiply unrounded factors so that the map and the trial agree. */
export function footstepReading(recognition: number, weather: number) {
  const percent = (x: number) => Math.round(x * 100) + '%';
  const detail =
    recognition < 1 ? '（重污染 ' + percent(recognition) + ' × 天气 ' + percent(weather) + '）' : '';
  return '脚步听距 ' + percent(recognition * weather) + detail;
}
