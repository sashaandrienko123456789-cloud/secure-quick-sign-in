/** The chosen part of a track, in seconds. */
export type Segment = { start: number; end: number };

/** A chosen part is never shorter than this, unless the whole track is. */
export const MIN_SEGMENT_SECONDS = 3;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));
const round = (value: number) => Math.round(value * 10) / 10;

/** Moves only the beginning; the end stays where it is. */
export function moveStart(segment: Segment, start: number, duration: number): Segment {
  const shortest = Math.min(MIN_SEGMENT_SECONDS, duration);
  return { start: round(clamp(start, 0, segment.end - shortest)), end: segment.end };
}

/** Moves only the end; the beginning stays where it is. */
export function moveEnd(segment: Segment, end: number, duration: number): Segment {
  const shortest = Math.min(MIN_SEGMENT_SECONDS, duration);
  return { start: segment.start, end: clamp(round(end), segment.start + shortest, duration) };
}

/** Slides the whole part along the track and keeps its length. */
export function slideSegment(segment: Segment, start: number, duration: number): Segment {
  const length = segment.end - segment.start;
  const from = clamp(round(start), 0, duration - length);
  return { start: from, end: Math.min(duration, from + length) };
}

/** A part of the wanted length from the same beginning; moved back when the track ends sooner. */
export function segmentOfLength(start: number, length: number, duration: number): Segment {
  const size = Math.min(length, duration);
  const from = clamp(start, 0, duration - size);
  return { start: from, end: from + size };
}

/** Place in the track for a moment of the video: the part repeats when the video is longer. */
export function trackPosition(time: number, trackLength: number, segment?: Segment | null): number {
  const start = segment?.start ?? 0;
  const end = segment?.end ?? trackLength;
  const length = end - start;
  return Number.isFinite(length) && length > 0 ? start + (time % length) : start;
}

export function formatTrackTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}
