import { useSyncExternalStore } from 'react';
import { trackPosition, type Segment } from '@/lib/trim';

// Try sound immediately; browsers that block audible autoplay fall back to muted playback.
let muted = false;
let unlockedAt = 0;
let hasUserGesture = false;
const listeners = new Set<() => void>();

export function setMuted(next: boolean) {
  if (muted === next) return;
  muted = next;
  listeners.forEach((listener) => listener());
}

export function isMuted(): boolean {
  return muted;
}

/** Stops a feed video and silences it while its card is not visible. */
export function pauseFeedVideo(el: HTMLVideoElement) {
  el.pause();
  el.muted = true;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMuted(): boolean {
  return useSyncExternalStore(subscribe, isMuted, () => true);
}

type ActiveVideo = { el: HTMLVideoElement; hasMusic: boolean; mayPlay: () => boolean };
const activeVideos = new Set<ActiveVideo>();
let installed = false;

/** Turns the sound back on for the video on screen. Must run inside a touch or click. */
export function unlockSound() {
  const firstTouch = muted;
  const recoveringBlockedVideo = [...activeVideos].some(({ el }) => blockedVideos.has(el));
  if (!hasUserGesture || recoveringBlockedVideo) unlockedAt = Date.now();
  hasUserGesture = true;
  setMuted(false);
  activeVideos.forEach((entry) => {
    // Ordinary taps and swipes must not restart an already-playing video.
    if (!firstTouch && !blockedVideos.has(entry.el)) return;
    blockedVideos.delete(entry.el);
    entry.el.muted = entry.hasMusic;
    if (entry.mayPlay() && entry.el.paused) {
      void startFeedVideo(entry.el, entry.hasMusic, entry.mayPlay);
    }
  });
  if (firstTouch || gestureMusicBlocked) {
    gestureMusicBlocked = false;
    gestureMusicStart?.();
  }
}

let gestureMusicStart: (() => void) | null = null;
let gestureMusicBlocked = false;
const blockedVideos = new WeakSet<HTMLVideoElement>();
const pendingStarts = new WeakMap<HTMLVideoElement, Promise<void>>();

/** Start with the chosen global sound state; only a permission rejection falls back locally. */
export function startFeedVideo(el: HTMLVideoElement, hasMusic: boolean, mayPlay: () => boolean): Promise<void> {
  if (!mayPlay() || (typeof document !== 'undefined' && document.hidden)) return Promise.resolve();
  const pending = pendingStarts.get(el);
  if (pending) return pending;
  el.muted = hasMusic || isMuted() || blockedVideos.has(el);
  const attempt = el.play().catch(async (error: unknown) => {
    if (!mayPlay() || !(error instanceof DOMException)) return;
    if (error.name === 'AbortError') {
      // The start was interrupted by a pause that is already over: start once more.
      if (el.paused) await el.play().catch(() => undefined);
      return;
    }
    if (error.name !== 'NotAllowedError') return;
    // Never change the global choice because one element could not autoplay with sound.
    blockedVideos.add(el);
    el.muted = true;
    await el.play().catch(() => undefined);
  }).finally(() => pendingStarts.delete(el));
  pendingStarts.set(el, attempt);
  return attempt;
}

/** True right after a touch that only turned the sound on, so that touch does not also pause. */
export function justUnlocked(): boolean {
  return Date.now() - unlockedAt < 600;
}

/** The first touch anywhere turns the sound back on. */
function installUnlock() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  for (const type of ['touchstart', 'pointerdown', 'click'] as const) {
    window.addEventListener(type, unlockSound, { capture: true, passive: true });
  }
}

/** The video on screen registers here so the first touch anywhere can give it sound. */
export function registerActiveVideo(entry: ActiveVideo): () => void {
  activeVideos.add(entry);
  installUnlock();
  return () => {
    activeVideos.delete(entry);
  };
}

/** Repeats only the chosen part of a track while it plays. Returns the function that stops watching. */
export function loopSegment(audio: HTMLAudioElement, segment: Segment | null | undefined): () => void {
  if (!segment) return () => undefined;
  const id = window.setInterval(() => {
    if (audio.paused || audio.seeking) return;
    if (audio.currentTime >= segment.end || audio.currentTime < segment.start - 0.3) audio.currentTime = segment.start;
  }, 50);
  return () => window.clearInterval(id);
}

/** Keeps a music track in step with a video: starts, pauses and seeks together with it. */
export function followVideo(video: HTMLVideoElement, audio: HTMLAudioElement, mayPlay: () => boolean = () => true, onBlocked?: () => void, segment?: Segment | null) {
  const align = () => {
    try {
      audio.currentTime = trackPosition(video.currentTime, audio.duration, segment);
    } catch {
      // not seekable yet
    }
  };
  const start = () => {
    if (video.paused || !mayPlay()) return;
    align();
    audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotAllowedError') onBlocked?.();
    });
  };
  const stop = () => audio.pause();
  const stopLoop = loopSegment(audio, segment);
  video.addEventListener('playing', start);
  video.addEventListener('pause', stop);
  video.addEventListener('waiting', stop);
  video.addEventListener('seeked', align);
  start();
  return {
    start,
    dispose() {
      stopLoop();
      video.removeEventListener('playing', start);
      video.removeEventListener('pause', stop);
      video.removeEventListener('waiting', stop);
      video.removeEventListener('seeked', align);
    },
  };
}

// One shared player for feed music: once a touch has started it, the phone lets it play every next track.
let music: HTMLAudioElement | null = null;
let musicOwner: object | null = null;

/** Plays a video's chosen track alongside it in the feed. Returns the function that stops it. */
export function playMusicWith(video: HTMLVideoElement, url: string, volume: number, segment?: Segment | null): () => void {
  if (!music) {
    music = new Audio();
    music.loop = true;
    music.preload = 'auto';
  }
  const audio = music;
  if (audio.src !== url) audio.src = url;
  audio.volume = volume;
  musicOwner = video;
  const link = followVideo(video, audio, () => !muted, () => { gestureMusicBlocked = true; }, segment);
  gestureMusicStart = link.start;
  const onSoundChange = () => {
    if (muted) audio.pause();
    else link.start();
  };
  listeners.add(onSoundChange);
  return () => {
    listeners.delete(onSoundChange);
    link.dispose();
    if (gestureMusicStart === link.start) gestureMusicStart = null;
    if (musicOwner === video) {
      audio.pause();
      musicOwner = null;
    }
  };
}

/**
 * Plays a photo post's track in the feed: there is no video to follow, so the track runs by itself.
 * It respects the global sound state and comes back at the first touch when the phone refused it.
 */
export function playMusicAlone(url: string, volume: number, mayPlay: () => boolean = () => true, segment?: Segment | null) {
  installUnlock();
  if (!music) {
    music = new Audio();
    music.loop = true;
    music.preload = 'auto';
  }
  const audio = music;
  audio.src = url;
  audio.volume = volume;
  if (segment) audio.currentTime = segment.start;
  const stopLoop = loopSegment(audio, segment);
  const owner = {};
  musicOwner = owner;
  const start = () => {
    if (muted || !mayPlay() || musicOwner !== owner) return;
    void audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotAllowedError') gestureMusicBlocked = true;
    });
  };
  const onSoundChange = () => {
    if (muted) audio.pause();
    else start();
  };
  listeners.add(onSoundChange);
  gestureMusicStart = start;
  start();
  return {
    start,
    pause() {
      if (musicOwner === owner) audio.pause();
    },
    dispose() {
      stopLoop();
      listeners.delete(onSoundChange);
      if (gestureMusicStart === start) gestureMusicStart = null;
      if (musicOwner === owner) {
        audio.pause();
        musicOwner = null;
      }
    },
  };
}
