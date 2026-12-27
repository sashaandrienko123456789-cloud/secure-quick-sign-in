// Measures where the phone loses time, and reports it only when something was really slow.
// It exists to find the cause of freezes that happen on real iPhones and not in a test browser.

export type Step = 'drag' | 'sound' | 'play' | 'turn' | 'prime' | 'music' | 'unlock' | 'card' | 'warm' | 'tap';

const SLOW_TOUCH_MS = 150;
const SLOW_VIDEO_MS = 300;
const FROZEN_SCREEN_MS = 400;
const MAX_REPORTS = 60;

let reports = 0;
let open: { t0: number; steps: Partial<Record<Step, number>> } | null = null;
let lastStep: { name: string; t: number } = { name: 'none', t: 0 };

const canMeasure = typeof window !== 'undefined' && typeof requestAnimationFrame === 'function';

function report(event: string, properties: Record<string, number | string | boolean>) {
  if (reports >= MAX_REPORTS) return;
  reports += 1;
  window.__lovableEvents?.track?.(event, properties);
}

/**
 * Runs one step of handling a touch and adds the time it took to the current touch. The touch
 * is reported once the screen has drawn its next frame, if that took too long.
 */
export function timed<T>(step: Step, fn: () => T): T {
  if (!canMeasure) return fn();
  const start = performance.now();
  if (!open) {
    const touch = { t0: start, steps: {} as Partial<Record<Step, number>> };
    open = touch;
    requestAnimationFrame(() => {
      if (open === touch) open = null;
      const total = Math.round(performance.now() - touch.t0);
      if (total < SLOW_TOUCH_MS) return;
      const properties: Record<string, number> = { total_ms: total };
      for (const [name, ms] of Object.entries(touch.steps)) properties[`${name}_ms`] = Math.round(ms);
      report('project.feed_touch_lag', properties);
    });
  }
  const touch = open;
  try {
    return fn();
  } finally {
    const end = performance.now();
    touch.steps[step] = (touch.steps[step] ?? 0) + (end - start);
    lastStep = { name: step, t: end };
  }
}

/** Reports a video on screen that stood still waiting for footage. */
export function reportVideoWait(el: HTMLVideoElement, waitMs: number) {
  if (!canMeasure || waitMs < SLOW_VIDEO_MS) return;
  let ahead = 0;
  for (let i = 0; i < el.buffered.length; i += 1) {
    if (el.buffered.start(i) <= el.currentTime && el.buffered.end(i) > el.currentTime) ahead = el.buffered.end(i) - el.currentTime;
  }
  report('project.video_stall', {
    wait_ms: Math.round(waitMs),
    position_s: Math.round(el.currentTime * 10) / 10,
    ready_state: el.readyState,
    buffered_ahead_s: Math.round(ahead * 10) / 10,
    started: el.currentTime > 0.5,
  });
}

// Watches for moments when the screen draws nothing at all while the app is in front.
if (canMeasure) {
  let last = performance.now();
  const frame = () => {
    const now = performance.now();
    const gap = now - last;
    if (gap > FROZEN_SCREEN_MS && gap < 15000 && !document.hidden) {
      report('project.screen_freeze', {
        gap_ms: Math.round(gap),
        last_step: lastStep.name,
        since_step_ms: Math.round(now - lastStep.t),
      });
    }
    last = now;
    requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
  });
  requestAnimationFrame(frame);
}
