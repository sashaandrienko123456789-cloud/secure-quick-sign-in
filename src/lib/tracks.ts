import type { Segment } from '@/lib/trim';
import type { BuiltInTrackId } from '@/lib/builtInAudio';

/**
 * `file` is set only for a track picked from the phone: it is uploaded when the video is published.
 * `segment` is the chosen part; without it the whole track plays.
 */
export type Sound = { id: string; name: string; url: string; file?: File; segment?: Segment };

/** The music volume and the chosen part travel with the track link: `#vol=<percent>&t=<start>,<end>`. */
export function soundLink(url: string, percent: number, segment?: Segment | null): string {
  const volume = Math.max(0, Math.min(100, Math.round(percent)));
  const parts: string[] = [];
  if (volume < 100) parts.push(`vol=${volume}`);
  if (segment) parts.push(`t=${segment.start.toFixed(1)},${segment.end.toFixed(1)}`);
  return soundSrc(url) + (parts.length > 0 ? `#${parts.join('&')}` : '');
}

/** Volume from 0 to 1 saved on a track link; 1 when none was saved. */
export function soundVolume(url: string): number {
  const match = /[#&]vol=(\d{1,3})(&|$)/.exec(url);
  return match ? Math.min(100, Number(match[1])) / 100 : 1;
}

/** The chosen part saved on a track link; null when the whole track plays. */
export function soundSegment(url: string): Segment | null {
  const match = /[#&]t=(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)(&|$)/.exec(url);
  if (!match) return null;
  const segment = { start: Number(match[1]), end: Number(match[2]) };
  return segment.end > segment.start ? segment : null;
}

export function soundSrc(url: string): string {
  return url.split('#')[0] ?? url;
}

export type BuiltInTrack = { id: BuiltInTrackId; name: string; mood: string };

export const BUILT_IN_TRACKS: BuiltInTrack[] = [
  { id: 'energy', name: 'Энергия', mood: 'Танцевальный поп' },
  { id: 'lofi', name: 'Лоу-фай вечер', mood: 'Спокойный бит' },
  { id: 'summer', name: 'Лето', mood: 'Акустика' },
  { id: 'night', name: 'Ночной город', mood: 'Трэп' },
];

