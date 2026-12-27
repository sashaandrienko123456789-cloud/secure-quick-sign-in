import { afterEach, describe, expect, it, vi } from 'vitest';

import { startInGesture, warmUp } from '@/lib/playback';

function video() {
  const el = document.createElement('video');
  const play = vi.spyOn(el, 'play').mockResolvedValue(undefined);
  const pause = vi.spyOn(el, 'pause').mockImplementation(() => undefined);
  return { el, play, pause };
}

afterEach(() => vi.restoreAllMocks());

describe('loading the next video ahead', () => {
  it('starts it silently and stops it at its first frame', () => {
    const { el, play, pause } = video();
    warmUp(el);
    expect(el.muted).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
    el.dispatchEvent(new Event('playing'));
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('never stops a video the swipe has already reached', () => {
    const { el, pause } = video();
    warmUp(el);
    startInGesture(el);
    el.dispatchEvent(new Event('playing'));
    expect(pause).not.toHaveBeenCalled();
  });
});
