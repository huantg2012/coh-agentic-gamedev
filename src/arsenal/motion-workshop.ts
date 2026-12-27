// These two records only serve archived loadouts. The interactive
// catalogue, adjacent-item navigation and motion desk share this filter.
export const hasMotionStudy = (id: string) => id !== 'baton' && id !== 'flail';
