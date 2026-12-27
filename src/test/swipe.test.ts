import { describe, expect, it } from 'vitest';
import { swipeDelta } from '@/lib/swipe';

describe('swipe decision', () => {
  it('turns the page on a long slow drag', () => {
    expect(swipeDelta(-200, -0.05, 800)).toBe(1);
    expect(swipeDelta(200, 0.05, 800)).toBe(-1);
  });

  it('turns the page on a short quick flick', () => {
    expect(swipeDelta(-40, -1.2, 800)).toBe(1);
    expect(swipeDelta(40, 1.2, 800)).toBe(-1);
  });

  it('stays on a short slow drag or a tiny twitch', () => {
    expect(swipeDelta(-40, -0.1, 800)).toBe(0);
    expect(swipeDelta(-12, -2, 800)).toBe(0);
  });
});
