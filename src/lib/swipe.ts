/** A drag this long (px) always turns the page, capped at 12% of the screen height. */
export const SWIPE_DISTANCE_PX = 70;
/** A quick flick turns the page after this many px ... */
export const FLICK_DISTANCE_PX = 24;
/** ... when the finger moved at least this fast (px per ms). */
export const FLICK_SPEED = 0.35;

/** Which way a finished vertical drag turns the feed: 1 = next video, -1 = previous, 0 = stay. */
export function swipeStep(dy: number, durationMs: number, height: number): -1 | 0 | 1 {
  const distance = Math.abs(dy);
  const threshold = Math.min(SWIPE_DISTANCE_PX, height * 0.12);
  const speed = durationMs > 0 ? distance / durationMs : 0;
  const turns = distance >= threshold || (distance >= FLICK_DISTANCE_PX && speed >= FLICK_SPEED);
  if (!turns) return 0;
  return dy < 0 ? 1 : -1;
}

export type FeedLoad = 'auto' | 'metadata' | 'none';

/**
 * What a feed card loads by its distance from the one on screen: the current video in full,
 * adjacent cards' metadata only, and every other card just its cover picture.
 */
export function feedLoad(offset: number): FeedLoad {
  if (offset === 0) return 'auto';
  if (Math.abs(offset) === 1) return 'metadata';
  return 'none';
}

/**
 * How much a feed video is widened past "shown whole". A video narrower than the screen is
 * stretched sideways exactly to the side edges; its height is left alone, so nothing is cut off.
 * A wide or square video already touches the sides and is not stretched.
 */
export function videoStretch(mediaWidth: number, mediaHeight: number, boxWidth: number, boxHeight: number): number {
  if (!(mediaWidth > 0 && mediaHeight > 0 && boxWidth > 0 && boxHeight > 0)) return 1;
  return Math.max(1, boxWidth / boxHeight / (mediaWidth / mediaHeight));
}
