import { isUserInteracted, setMuted } from '@/lib/sound';

function isNotAllowed(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'NotAllowedError';
}

/**
 * Starts the video on screen. When the browser refuses to play it with sound, it plays
 * silently instead and the «Включить звук» button appears.
 */
export function playSafely(el: HTMLVideoElement): void {
  el.play().catch((error: unknown) => {
    // A late refusal for a slide that has already left the screen must not restart it.
    if (el.muted || !isNotAllowed(error) || el.dataset['active'] !== 'true') return;
    el.muted = true;
    setMuted(true);
    el.play().catch(() => undefined);
  });
}

/** Gives the incoming slide the sound it will start with. */
export function soundForGesture(el: HTMLVideoElement): void {
  warming.delete(el);
  el.muted = el.dataset['music'] === 'true' || !isUserInteracted;
}

/**
 * Starts the incoming slide from inside the swipe gesture itself. iPhone Safari only lets a
 * video start with sound when play() is called while the finger is being lifted, not later.
 */
export function startInGesture(el: HTMLVideoElement): void {
  soundForGesture(el);
  // A video watched before starts over. Rewinding it later, once it is already on screen and
  // playing, would blank the picture for a moment.
  if (el.paused && el.currentTime > 0.3) {
    try {
      el.currentTime = 0;
    } catch {
      // not seekable yet
    }
  }
  // A refusal here is handled by playSafely once the slide becomes active.
  el.play().catch(() => undefined);
}

/**
 * Frees the memory iPhone Safari keeps for a video once its slide is gone.
 * Waits a tick so that a video React only re-attaches is left alone.
 */
export function releaseIfRemoved(el: HTMLVideoElement): void {
  queueMicrotask(() => {
    if (el.isConnected) return;
    el.pause();
    try {
      el.currentTime = 0;
    } catch {
      // nothing loaded yet
    }
    el.removeAttribute('src');
    el.load();
  });
}

/** Videos that are being loaded ahead and must stop as soon as they have started. */
const warming = new WeakSet<HTMLVideoElement>();

/**
 * Loads the next video ahead. iPhone ignores preload="auto" and fetches a video only once it
 * plays, so the next slide is started silently off screen and stopped at its first frame:
 * when the swipe reaches it, it starts at once instead of standing still on its cover.
 * Returns the function that calls the warm-up off.
 */
export function warmUp(el: HTMLVideoElement): () => void {
  if (!el.paused || el.readyState >= 3) return () => undefined;
  warming.add(el);
  const stop = () => {
    el.removeEventListener('playing', stop);
    // A swipe that reached this video in the meantime keeps it playing.
    if (!warming.delete(el)) return;
    // It has only just begun, so it stays on its first picture: a rewind here would blank it.
    el.pause();
  };
  el.addEventListener('playing', stop);
  el.muted = true;
  el.play().catch(() => warming.delete(el));
  return () => {
    el.removeEventListener('playing', stop);
    warming.delete(el);
  };
}
