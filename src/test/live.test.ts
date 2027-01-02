import { describe, expect, it, vi } from "vitest";

import { LIVE_PING_MS, VDO_IFRAME_ALLOW, countLiveViewers, createLikeBatcher, createRapidTap, followedLiveStreams, isInAppBrowser, joiningLiveViewers, mixLiveIntoFeed, pickCameraIndex, pushUrl, randomStreamKey, sanitizeStreamId, viewUrl, type LiveStream } from "@/lib/live";

const stream = (id: string, likes: number, userId = `u-${id}`): LiveStream => ({
  id,
  user_id: userId,
  title: "",
  stream_id: `s-${id}`,
  password: "pw",
  likes_count: likes,
  author: { id: userId, username: userId, display_name: userId, avatar_url: null },
});
const videos = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `v${i}` }));

describe("live streams in the main feed", () => {
  it("puts streams with more likes earlier in the feed", () => {
    const mixed = mixLiveIntoFeed(videos(6), [stream("a", 5), stream("b", 1200), stream("c", 40)]);
    expect(mixed.map((item) => item.id)).toEqual(["v0", "live:b", "v1", "v2", "v3", "live:c", "v4", "v5", "live:a"]);
  });

  it("shows every running stream even when there are no videos", () => {
    expect(mixLiveIntoFeed([], [stream("a", 1), stream("b", 2)]).map((item) => item.id)).toEqual(["live:b", "live:a"]);
  });

  it("leaves the feed untouched when nobody is live", () => {
    const list = videos(3);
    expect(mixLiveIntoFeed(list, [])).toBe(list);
  });
});

describe("live streams in the stories row", () => {
  it("shows only streams of people the user follows, never their own", () => {
    const streams = [stream("a", 1, "friend"), stream("b", 99, "stranger"), stream("c", 5, "me"), stream("d", 7, "friend2")];
    const shown = followedLiveStreams(streams, "me", new Set(["friend", "friend2", "me"]));
    expect(shown.map((item) => item.id)).toEqual(["d", "a"]);
  });
});

describe("live viewer join notifications", () => {
  it("returns unique viewers, skips the broadcaster, and retains anonymous arrivals", () => {
    expect(joiningLiveViewers([
      { role: "viewer", user_id: "viewer-1", presence_ref: "one" },
      { role: "viewer", user_id: "viewer-1", presence_ref: "two" },
      { role: "host", user_id: "host", presence_ref: "host-ref" },
      { role: "viewer", user_id: "host", presence_ref: "host-viewer-ref" },
      { role: "viewer", presence_ref: "anonymous-ref" },
    ], "host")).toEqual([
      { userId: "viewer-1", presenceRef: "one" },
      { userId: null, presenceRef: "anonymous-ref" },
    ]);
  });

  it("counts unique viewers, excluding the host and reconnecting tabs", () => {
    expect(countLiveViewers([
      { role: "host", user_id: "host", presence_ref: "host-ref" },
      { role: "viewer", user_id: "viewer-1", presence_ref: "one" },
      { role: "viewer", user_id: "viewer-1", presence_ref: "two" },
      { role: "viewer", presence_ref: "anonymous-one" },
    ], "host")).toBe(2);
  });
});

describe("tap to like", () => {
  it("counts a double tap and every further quick tap, not a lone tap", () => {
    const tap = createRapidTap(400);
    expect(tap(1000)).toBe(false);
    expect(tap(1200)).toBe(true);
    expect(tap(1400)).toBe(true);
    expect(tap(3000)).toBe(false);
  });

  it("sends the collected taps as one batch after the pause", () => {
    vi.useFakeTimers();
    const send = vi.fn();
    const batcher = createLikeBatcher(send, 1500);
    batcher.add();
    vi.advanceTimersByTime(1000);
    batcher.add();
    batcher.add();
    vi.advanceTimersByTime(1499);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(3);
    batcher.flush();
    expect(send).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe("stream links", () => {
  it("grants the VDO.Ninja iframe the camera, microphone, autoplay, fullscreen, and capture permissions", () => {
    expect(VDO_IFRAME_ALLOW).toBe("camera *; microphone *; autoplay *; fullscreen *; display-capture *");
  });

  it("builds the broadcaster and the viewer links", () => {
    const s = { stream_id: "abc", password: "xyz" };
    expect(pushUrl(s)).toBe("https://vdo.ninja/?push=abc&webcam&autostart&cleanoutput&noheader&transparent");
    expect(viewUrl(s)).toBe("https://vdo.ninja/?view=abc&autoplay&muted&cleanoutput&noheader&transparent&cover");
    expect(viewUrl(s, false)).toBe("https://vdo.ninja/?view=abc&autoplay&cleanoutput&noheader&transparent&cover");
  });

  it("pings live streams every 10 seconds", () => {
    expect(LIVE_PING_MS).toBe(10_000);
  });

  it("uses the same sanitized stream ID for push and view links", () => {
    const streamId = sanitizeStreamId("abc /de?f-123");
    expect(streamId).toBe("abcdef123");
    expect(pushUrl({ stream_id: "abc /de?f-123" })).toContain(`?push=${streamId}&`);
    expect(viewUrl({ stream_id: "abc /de?f-123" })).toContain(`?view=${streamId}&`);
    expect(() => sanitizeStreamId(" /?! ")).toThrow("Invalid live stream ID");
  });

  it("generates different random keys", () => {
    const a = randomStreamKey();
    expect(a).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(randomStreamKey()).not.toBe(a);
  });
});

describe("switching the broadcaster's camera", () => {
  const mic = { kind: "audioinput", label: "Microphone" };
  it("finds the rear and the front camera by name", () => {
    const phone = [mic, { kind: "videoinput", label: "camera2 1, facing front" }, { kind: "videoinput", label: "camera2 0, facing back" }];
    expect(pickCameraIndex(phone, "environment")).toBe(1);
    expect(pickCameraIndex(phone, "user")).toBe(0);
    const iphone = [{ kind: "videoinput", label: "Back Camera" }, mic, { kind: "videoinput", label: "Front Camera" }];
    expect(pickCameraIndex(iphone, "environment")).toBe(0);
    expect(pickCameraIndex(iphone, "user")).toBe(1);
  });
  it("takes the first camera as front and the second as rear when cameras have no names", () => {
    const unnamed = [{ kind: "videoinput", label: "" }, { kind: "videoinput", label: "" }];
    expect(pickCameraIndex(unnamed, "environment")).toBe(1);
    expect(pickCameraIndex(unnamed, "user")).toBe(0);
  });
  it("does nothing with a single camera", () => {
    expect(pickCameraIndex([mic, { kind: "videoinput", label: "Front Camera" }], "environment")).toBeNull();
  });
});

describe("built-in app browsers", () => {
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
  it("recognises Instagram and Telegram browsers", () => {
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 331.0.0.29.90")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/125.0 Mobile Safari/537.36 Telegram-Android/10.14.5")).toBe(true);
    expect(isInAppBrowser(safari, true)).toBe(true);
  });
  it("does not take Safari for one", () => {
    expect(isInAppBrowser(safari)).toBe(false);
  });
});
