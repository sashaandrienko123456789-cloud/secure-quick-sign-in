import { describe, expect, it } from "vitest";

import { feedLoad, swipeStep, videoStretch } from "@/lib/swipe";

describe("feed swipe", () => {
  it('loads only the active clip fully and keeps adjacent players ready for swipes', () => {
    expect(feedLoad(0)).toBe('auto');
    expect(feedLoad(1)).toBe('metadata');
    expect(feedLoad(-1)).toBe('metadata');
    expect(feedLoad(2)).toBe('none');
  });
  it("turns to the next video on a quick short flick up", () => {
    expect(swipeStep(-40, 80, 700)).toBe(1);
  });

  it("turns to the previous video on a quick short flick down", () => {
    expect(swipeStep(40, 80, 700)).toBe(-1);
  });

  it("turns on a long slow drag", () => {
    expect(swipeStep(-90, 900, 700)).toBe(1);
  });

  it("stays on a short slow drag and on a tiny twitch", () => {
    expect(swipeStep(-40, 900, 700)).toBe(0);
    expect(swipeStep(-12, 20, 700)).toBe(0);
  });
});

describe("how a video fills the feed", () => {
  it("stretches a vertical video sideways exactly to the edges", () => {
    // the owner's phone inside the preview (390 x 470): the 9:16 video is 264 wide when shown whole
    const stretch = videoStretch(1080, 1920, 390, 470);
    expect((470 * 1080) / 1920 * stretch).toBeCloseTo(390, 5);
    // a tall phone screen (390 x 760) is narrower than the video: it already touches the sides
    expect(videoStretch(1080, 1920, 390, 760)).toBe(1);
  });

  it("leaves a wide or square video, or one whose size is not known yet, as it is", () => {
    expect(videoStretch(1920, 1080, 390, 760)).toBe(1);
    expect(videoStretch(1080, 1080, 390, 760)).toBe(1);
    expect(videoStretch(0, 0, 390, 760)).toBe(1);
  });
});
