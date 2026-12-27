import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import SwipeFeed from '@/components/SwipeFeed';
import VideoCard from '@/components/VideoCard';
import * as sound from '@/lib/sound';
import type { Video } from '@/lib/types';

const videos = [0, 1, 2, 3, 4].map(
  (n) =>
    ({
      id: `v${n}`,
      user_id: 'u1',
      video_url: `https://example.com/${n}.mp4`,
      thumb_url: null,
      description: '',
      music_name: 'Оригинальный звук',
      audio_url: null,
      likes_count: 0,
      comments_count: 0,
      profiles: { id: 'u1', username: 'kate', display_name: 'Kate', avatar_url: null, banner_url: null },
    }) as unknown as Video
);

function Feed() {
  const [index, setIndex] = useState(0);
  return (
    <SwipeFeed
      items={videos}
      index={index}
      onIndexChange={setIndex}
      renderItem={(video, active, preload) => (
        <VideoCard
          video={video}
          active={active}
          preload={preload}
          liked={false}
          saved={false}
          isOwn={false}
          following={false}
          onLike={() => {}}
          onSave={() => {}}
          onOpenComments={() => {}}
          onTagClick={() => {}}
          onFollow={() => true}
          onOpenProfile={() => {}}
        />
      )}
    />
  );
}

const videoFor = (n: number) => document.querySelector<HTMLVideoElement>(`[data-slide="${n}"] video`)!;

/** Every play() call, with whether the video was muted at that moment. */
let plays: Array<{ el: HTMLMediaElement; muted: boolean }> = [];
let refuseSound = false;

beforeAll(() => {
  // jsdom has no PointerEvent, so swipe coordinates would be dropped.
  class FakePointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? 'touch';
    }
  }
  vi.stubGlobal('PointerEvent', FakePointerEvent);
});

beforeEach(() => {
  plays = [];
  refuseSound = false;
  sound.setMuted(false);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    plays.push({ el: this, muted: this.muted });
    return refuseSound && !this.muted ? Promise.reject(new DOMException('blocked', 'NotAllowedError')) : Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});

afterEach(async () => {
  cleanup();
  // Released videos are cleaned up a tick later: keep the mocks until then.
  await Promise.resolve();
  vi.restoreAllMocks();
});

async function swipeUp() {
  const feed = screen.getByTestId('swipe-feed');
  await act(async () => {
    fireEvent.touchStart(feed);
    fireEvent.pointerDown(feed, { clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(feed, { clientY: 200, pointerId: 1 });
    fireEvent.pointerUp(feed, { clientY: 200, pointerId: 1 });
    // The video starts a moment after the finger lifts, and the slides change when the glide lands.
    await new Promise((resolve) => setTimeout(resolve, 70));
    fireEvent.transitionEnd(screen.getByTestId('swipe-track'));
  });
}

describe('feed playback on iPhone', () => {
  it('loads ahead only the current video and its neighbours, with inline playback', async () => {
    render(<Feed />);
    expect(videoFor(0).getAttribute('preload')).toBe('auto');
    expect(videoFor(1).getAttribute('preload')).toBe('auto');
    expect(videoFor(2).getAttribute('preload')).toBe('none');
    await swipeUp();

    expect(videoFor(0).getAttribute('preload')).toBe('auto');
    expect(videoFor(1).getAttribute('preload')).toBe('auto');
    expect(videoFor(2).getAttribute('preload')).toBe('auto');
    for (const n of [0, 1, 2]) {
      expect(videoFor(n).getAttribute('webkit-playsinline')).toBe('true');
      expect(videoFor(n).hasAttribute('playsinline')).toBe(true);
    }
  });

  it('plays silently and offers «Включить звук» when sound is refused', async () => {
    refuseSound = true;
    await act(async () => {
      render(<Feed />);
    });

    expect(videoFor(0).muted).toBe(true);
    expect(plays.filter((play) => play.el === videoFor(0)).at(-1)?.muted).toBe(true);
    const button = screen.getByRole('button', { name: 'Включить звук' });

    refuseSound = false;
    await act(async () => {
      fireEvent.click(button);
    });
    expect(videoFor(0).muted).toBe(false);
    expect(screen.queryByRole('button', { name: 'Включить звук' })).toBeNull();
  });

  it('remembers the first touch without unmuting until the finger is lifted', async () => {
    refuseSound = true;
    await act(async () => {
      render(<Feed />);
    });

    await act(async () => {
      fireEvent.touchStart(window);
    });
    expect(sound.isUserInteracted).toBe(true);
    expect(videoFor(0).muted).toBe(true);

    // Lifting the finger is when the browser starts allowing sound.
    refuseSound = false;
    await act(async () => {
      fireEvent.touchEnd(window);
    });
    expect(videoFor(0).muted).toBe(false);
  });

  it('starts the next video with sound during the swipe itself', async () => {
    await act(async () => {
      render(<Feed />);
    });
    const next = videoFor(1);
    plays = [];

    await swipeUp();

    expect(plays[0]).toEqual({ el: next, muted: false });
  });

  it('keeps the same three video elements and drops videos left far behind', async () => {
    render(<Feed />);
    const elements = [...document.querySelectorAll('video')];
    expect(elements).toHaveLength(3);

    await swipeUp();
    await swipeUp();
    await swipeUp();

    // Reused, not recreated: the iPhone's permission to play with sound stays with them.
    expect([...document.querySelectorAll('video')]).toEqual(elements);
    expect(elements.map((el) => el.getAttribute('src')).sort()).toEqual([2, 3, 4].map((n) => `https://example.com/${n}.mp4`));
  });

  it('lets every waiting video get permission for sound at the first touch', async () => {
    await act(async () => {
      render(<Feed />);
    });
    plays = [];

    await act(async () => {
      fireEvent.touchEnd(window);
    });

    for (const n of [1, 2]) expect(plays).toContainEqual({ el: videoFor(n), muted: true });
  });

  it('frees video memory when the feed is closed', async () => {
    const view = render(<Feed />);
    const first = videoFor(0);
    first.currentTime = 7;

    view.unmount();
    await Promise.resolve();

    expect(first.hasAttribute('src')).toBe(false);
    expect(first.currentTime).toBe(0);
  });
});
