import { useSyncExternalStore } from 'react';
import { timed } from '@/lib/stall-probe';

// Sound is on from the start. It turns off only while the browser refuses to play with sound
// (iPhone Safari before the first touch) and comes back at the visitor's next touch.
let muted = false;
/** True from the visitor's first touch or click on the page. */
export let isUserInteracted = false;
let unlockedAt = 0;
const listeners = new Set<() => void>();

export function setMuted(next: boolean) {
  if (muted === next) return;
  muted = next;
  listeners.forEach((listener) => listener());
}

export function isMuted(): boolean {
  return muted;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMuted(): boolean {
  return useSyncExternalStore(subscribe, isMuted, () => false);
}

type ActiveVideo = { el: HTMLVideoElement; hasMusic: boolean; mayPlay: () => boolean };
const activeVideos = new Set<ActiveVideo>();

/** Turns the sound back on for the video on screen. Must run inside a touch or click. */
export function unlockSound() {
  if (!muted) return;
  unlockedAt = Date.now();
  activeVideos.forEach((entry) => {
    if (!entry.hasMusic) entry.el.muted = false;
    if (entry.mayPlay()) void entry.el.play().catch(() => undefined);
  });
  setMuted(false);
}

/** True right after a touch that only turned the sound on, so that touch does not also pause. */
export function justUnlocked(): boolean {
  return Date.now() - unlockedAt < 600;
}

function onTouchStart() {
  // Only remember the touch: unmuting here makes iPhone Safari pause the video,
  // because it does not count the start of a touch as permission to play sound.
  isUserInteracted = true;
}

// iPhone Safari gives the right to play with sound to each video element separately, and only
// inside a touch or click. Waiting videos are started silently and stopped at once, so each
// of them already has that right when a swipe reaches it.
// Each video is primed once: starting and stopping every waiting video on every touch made
// the phone set up its players again and again, which froze the swipe for a moment.
const primedSrc = new WeakMap<HTMLVideoElement, string>();

function primeFeedVideos() {
  document.querySelectorAll<HTMLVideoElement>('video[data-feed]').forEach((el) => {
    const waiting = el.paused;
    // The video on screen that the visitor paused stays as it is.
    if (waiting && el.dataset['active'] === 'true') return;
    if (primedSrc.get(el) === el.src) return;
    primedSrc.set(el, el.src);
    if (waiting) el.muted = true;
    el.play().catch(() => undefined);
    if (waiting) el.pause();
  });
}

// Finger lifted or mouse clicked: the moment the browser does allow sound.
function onTouchEndOrClick() {
  isUserInteracted = true;
  timed('prime', primeFeedVideos);
  timed('music', primeMusic);
  timed('unlock', unlockSound);
}

// Listens from the moment the app loads, so a touch on the splash screen counts too.
if (typeof window !== 'undefined') {
  const options = { capture: true, passive: true };
  window.addEventListener('touchstart', onTouchStart, options);
  window.addEventListener('touchend', onTouchEndOrClick, options);
  window.addEventListener('click', onTouchEndOrClick, options);
}

/** The video on screen registers here so the first touch anywhere can give it sound. */
export function registerActiveVideo(entry: ActiveVideo): () => void {
  activeVideos.add(entry);
  return () => {
    activeVideos.delete(entry);
  };
}

/** Keeps a music track in step with a video: starts, pauses and seeks together with it. */
export function followVideo(video: HTMLVideoElement, audio: HTMLAudioElement, mayPlay: () => boolean = () => true, onBlocked?: () => void) {
  const align = () => {
    const length = audio.duration;
    try {
      audio.currentTime = Number.isFinite(length) && length > 0 ? video.currentTime % length : 0;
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
  video.addEventListener('play', start);
  video.addEventListener('pause', stop);
  video.addEventListener('seeked', align);
  start();
  return {
    start,
    dispose() {
      video.removeEventListener('play', start);
      video.removeEventListener('pause', stop);
      video.removeEventListener('seeked', align);
    },
  };
}

// One shared player for feed music: once a touch has started it, the phone lets it play every next track.
let music: HTMLAudioElement | null = null;
let musicOwner: HTMLVideoElement | null = null;
let musicPrimed = false;

function musicPlayer(): HTMLAudioElement {
  if (!music) {
    music = new Audio();
    music.loop = true;
    music.preload = 'auto';
  }
  return music;
}

// load() inside the first touch lets iPhone Safari play music tracks on later slides.
function primeMusic() {
  if (musicPrimed) return;
  musicPrimed = true;
  if (!musicOwner) musicPlayer().load();
}

/** Plays a video's chosen track alongside it in the feed. Returns the function that stops it. */
export function playMusicWith(video: HTMLVideoElement, url: string, volume: number): () => void {
  const audio = musicPlayer();
  if (audio.src !== url) audio.src = url;
  audio.volume = volume;
  musicOwner = video;
  const link = followVideo(video, audio, () => !muted, () => setMuted(true));
  const onSoundChange = () => {
    if (muted) audio.pause();
    else link.start();
  };
  listeners.add(onSoundChange);
  return () => {
    listeners.delete(onSoundChange);
    link.dispose();
    if (musicOwner === video) {
      audio.pause();
      musicOwner = null;
    }
  };
}
