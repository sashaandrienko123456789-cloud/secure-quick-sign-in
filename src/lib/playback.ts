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

/**
 * Starts the incoming slide from inside the swipe gesture itself. iPhone Safari only lets a
 * video start with sound when play() is called while the finger is being lifted, not later.
 */
export function startInGesture(el: HTMLVideoElement): void {
  el.muted = el.dataset['music'] === 'true' || !isUserInteracted;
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
