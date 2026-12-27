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

describe('starting a video from the swipe', () => {
  it('rewinds a video watched before, and leaves a playing one where it is', async () => {
    const { startInGesture } = await import('@/lib/playback');
    const watched = document.createElement('video');
    Object.defineProperty(watched, 'paused', { value: true });
    watched.play = () => Promise.resolve();
    let position = 5;
    Object.defineProperty(watched, 'currentTime', { get: () => position, set: (v: number) => { position = v; } });
    startInGesture(watched);
    expect(position).toBe(0);

    const playing = document.createElement('video');
    Object.defineProperty(playing, 'paused', { value: false });
    playing.play = () => Promise.resolve();
    let at = 5;
    Object.defineProperty(playing, 'currentTime', { get: () => at, set: (v: number) => { at = v; } });
    startInGesture(playing);
    expect(at).toBe(5);
  });
});
