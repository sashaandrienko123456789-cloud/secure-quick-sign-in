/** A flick this fast (px per ms) turns the page even when the finger travelled only a little. */
const FLICK_SPEED = 0.35;
const FLICK_MIN_PX = 24;

/**
 * Decides where a finished swipe goes: 1 for the next video, -1 for the previous, 0 to stay.
 * `dy` is how far the finger moved (negative is up), `speed` its speed at release in px per ms.
 */
export function swipeDelta(dy: number, speed: number, height: number): -1 | 0 | 1 {
  const threshold = Math.min(90, height * 0.15);
  const far = Math.abs(dy) > threshold;
  const flick = Math.abs(dy) > FLICK_MIN_PX && Math.abs(speed) > FLICK_SPEED && Math.sign(speed) === Math.sign(dy);
  if (!far && !flick) return 0;
  return dy < 0 ? 1 : -1;
}
