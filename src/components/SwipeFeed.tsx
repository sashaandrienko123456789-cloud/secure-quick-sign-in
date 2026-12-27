import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent,
  type ReactNode,
  type WheelEvent,
} from "react";
import { flushSync } from "react-dom";
import { soundForGesture, startInGesture } from "@/lib/playback";
import { setMuted } from "@/lib/sound";
import { timed } from "@/lib/stall-probe";
import { swipeDelta } from "@/lib/swipe";

type Props<T extends { id: string }> = {
  items: T[];
  index: number;
  onIndexChange: (index: number) => void;
  renderItem: (item: T, active: boolean, preload: "auto" | "none") => ReactNode;
  keyboard?: boolean | undefined;
};

const DRAG_START_PX = 6;
// A gentle start and a long soft landing: the swipe still fires at once, the slide settles calmly.
const GLIDE_MS = 280;
const GLIDE = `transform ${GLIDE_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
// Starting a video with sound freezes an iPhone for most of a second. It waits until the phone
// has begun the glide, which then runs on its own while the video is being started.
const MEDIA_DELAY_MS = 48;

/** Vertical swipe feed that keeps only three items mounted around the current one. */
export default function SwipeFeed<T extends { id: string }>({
  items,
  index,
  onIndexChange,
  renderItem,
  keyboard = true,
}: Props<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    y: number;
    id: number;
    moved: boolean;
    trail: Array<{ y: number; t: number }>;
  } | null>(null);
  const suppressClick = useRef(false);
  const wheelLockedUntil = useRef(0);
  const last = items.length - 1;

  // Three neighbouring items are always mounted, also at both ends of the list.
  const windowStart = (center: number) => Math.max(0, Math.min(center - 1, items.length - 3));
  const start = windowStart(index);

  /** The turn that is gliding right now; the slides themselves change only when it lands. */
  const pending = useRef<{ next: number; timer: number } | null>(null);

  // Lands the turn: the slides take their new places and the track returns in the same frame.
  const land = useCallback(() => {
    const turn = pending.current;
    if (!turn) return;
    pending.current = null;
    window.clearTimeout(turn.timer);
    flushSync(() => onIndexChange(turn.next));
    setDrag(0, false);
  }, [onIndexChange]);

  // Only the track glides, one screen up or down: nothing is redrawn until it has landed, so
  // the glide keeps running even while the phone is busy starting the next video.
  const go = useCallback(
    (delta: number) => {
      const next = Math.max(0, Math.min(last, index + delta));
      if (next === index || pending.current) return;
      const height = containerRef.current?.clientHeight ?? 0;
      setDrag((index - next) * height, true);
      pending.current = { next, timer: window.setTimeout(land, GLIDE_MS + 120) };
    },
    [index, last, land],
  );

  useEffect(
    () => () => {
      if (pending.current) window.clearTimeout(pending.current.timer);
      pending.current = null;
    },
    [],
  );

  // The finger moves one wrapper around the slides directly: nothing is redrawn by React and
  // the phone only shifts an already painted layer.
  function setDrag(px: number, glide: boolean) {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = glide ? GLIDE : "none";
    track.style.transform = `translate3d(0, ${px}px, 0)`;
  }

  useEffect(() => {
    if (!keyboard) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.key === "ArrowDown") go(1);
      if (event.key === "ArrowUp") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, keyboard]);

  // Safety net: a finger that left the screen without the feed hearing about it (a second
  // finger, a system gesture) must never leave the slides stuck halfway between two videos.
  useEffect(() => {
    const settle = (event: TouchEvent) => {
      const stale = gesture.current;
      if (event.touches.length > 0 || !stale) return;
      window.setTimeout(() => {
        // A new swipe that began in the meantime is left alone.
        if (gesture.current !== stale) return;
        const moved = stale.moved;
        gesture.current = null;
        if (moved) setDrag(0, true);
      }, 80);
    };
    window.addEventListener("touchend", settle, { passive: true });
    window.addEventListener("touchcancel", settle, { passive: true });
    return () => {
      window.removeEventListener("touchend", settle);
      window.removeEventListener("touchcancel", settle);
    };
  }, []);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // Only the first finger swipes; a second one must not take the swipe over.
    if (gesture.current && gesture.current.id !== event.pointerId) return;
    // A new swipe during a glide starts from the slide that glide was heading to.
    land();
    gesture.current = {
      y: event.clientY,
      id: event.pointerId,
      moved: false,
      trail: [{ y: event.clientY, t: performance.now() }],
    };
    suppressClick.current = false;
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    let dy = event.clientY - current.y;
    const now = performance.now();
    // Speed is measured over the last moments of the swipe only.
    current.trail.push({ y: event.clientY, t: now });
    while (current.trail.length > 2 && now - (current.trail[0]?.t ?? now) > 100)
      current.trail.shift();
    if (!current.moved) {
      if (Math.abs(dy) < DRAG_START_PX) return;
      current.moved = true;
      try {
        containerRef.current?.setPointerCapture(event.pointerId);
      } catch {
        // capture is best effort
      }
    }
    if ((index === 0 && dy > 0) || (index === last && dy < 0)) dy *= 0.3;
    setDrag(dy, false);
  }

  function endGesture(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    if (!current.moved) return;
    suppressClick.current = true;
    if (cancelled) {
      setDrag(0, true);
      return;
    }
    const dy = event.clientY - current.y;
    const first = current.trail[0];
    const latest = current.trail.at(-1);
    const elapsed = first && latest ? latest.t - first.t : 0;
    // A finger that rested before lifting is not a flick.
    const rested = !latest || performance.now() - latest.t > 100;
    const speed = first && latest && elapsed > 0 && !rested ? (latest.y - first.y) / elapsed : 0;
    const delta = swipeDelta(dy, speed, containerRef.current?.clientHeight ?? 600);
    const incoming = containerRef.current?.querySelector<HTMLVideoElement>(
      `[data-slide="${index + delta}"] video`,
    );
    if (delta === 0 || !incoming) {
      setDrag(0, true);
      return;
    }
    const outgoing = containerRef.current?.querySelector<HTMLVideoElement>(
      `[data-slide="${index}"] video`,
    );
    timed("turn", () => go(delta));
    // A short timer still counts as part of the touch, so the video may start with sound.
    window.setTimeout(() => {
      timed("sound", () => {
        // The video that is leaving goes quiet now, so two never sound at once during the glide.
        if (outgoing) outgoing.muted = true;
        setMuted(false);
        soundForGesture(incoming);
      });
      timed("play", () => startInGesture(incoming));
    }, MEDIA_DELAY_MS);
  }

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    if (Math.abs(event.deltaY) < 20 || Date.now() < wheelLockedUntil.current) return;
    wheelLockedUntil.current = Date.now() + 800;
    go(event.deltaY > 0 ? 1 : -1);
  }

  return (
    <div
      ref={containerRef}
      data-testid="swipe-feed"
      className="relative h-full w-full touch-none select-none overflow-hidden bg-black"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => endGesture(event, false)}
      onPointerCancel={(event) => endGesture(event, true)}
      onWheel={onWheel}
      onClickCapture={(event) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.stopPropagation();
      }}
    >
      <div
        ref={trackRef}
        data-testid="swipe-track"
        className="absolute inset-0 will-change-transform"
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget) land();
        }}
      >
        {/* Three slides are reused for the whole feed, never recreated: iPhone Safari gives the
            right to play with sound to each video element separately. */}
        {[0, 1, 2].map((slot) => {
          const itemIndex = start + ((slot - (start % 3) + 3) % 3);
          const item = items[itemIndex];
          if (!item) return null;
          return (
            <div
              key={slot}
              data-slide={itemIndex}
              // Each slide is a layer of its own, painted whole as soon as its edge shows: as part
              // of one tall layer, iPhone drew the incoming slide's avatar and captions late.
              className="absolute inset-0 will-change-transform"
              style={{ transform: `translate3d(0, ${(itemIndex - index) * 100}%, 0)` }}
            >
              {/* The current video and its two neighbours load ahead, so a swipe either way
                  starts at once; a slide further away waits. */}
              {renderItem(
                item,
                itemIndex === index,
                Math.abs(itemIndex - index) <= 1 ? "auto" : "none",
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
