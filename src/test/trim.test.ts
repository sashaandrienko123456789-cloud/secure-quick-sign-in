import { describe, expect, it } from 'vitest';
import { audioTypeOf } from '@/lib/audioFile';
import { createBuiltInTrackFile } from '@/lib/builtInAudio';
import { soundLink, soundSegment, soundSrc, soundVolume } from '@/lib/tracks';
import { moveEnd, moveStart, segmentOfLength, slideSegment, trackPosition } from '@/lib/trim';

describe('own music', () => {
  it('generates built-in tracks as valid, non-empty WAV files', async () => {
    const file = createBuiltInTrackFile('energy', 1);
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(reader.result) : reject(new Error('FileReader returned no data'));
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
    });
    const bytes = new DataView(buffer);
    expect(file.type).toBe('audio/wav');
    expect(String.fromCharCode(...new Uint8Array(bytes.buffer, 0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...new Uint8Array(bytes.buffer, 8, 4))).toBe('WAVE');
    expect(bytes.getUint32(40, true)).toBe(file.size - 44);
    expect(new Uint8Array(bytes.buffer, 44).some((sample) => sample !== 0)).toBe(true);
  });

  it('accepts mp3 and m4a even when the phone gives no type, and refuses other files', () => {
    expect(audioTypeOf({ name: 'пивной-животик.mp3', type: '' })).toBe('audio/mpeg');
    expect(audioTypeOf({ name: 'песня.M4A', type: '' })).toBe('audio/mp4');
    expect(audioTypeOf({ name: 'index (42).html', type: 'text/html' })).toBeNull();
  });

  it('cuts a part inside the track and keeps its length when it is moved', () => {
    const part = segmentOfLength(170, 30, 180);
    expect(part).toEqual({ start: 150, end: 180 });
    expect(slideSegment(part, 40, 180)).toEqual({ start: 40, end: 70 });
    expect(slideSegment(part, 500, 180)).toEqual({ start: 150, end: 180 });
    expect(moveStart({ start: 10, end: 20 }, 19, 180)).toEqual({ start: 17, end: 20 });
    expect(moveEnd({ start: 10, end: 20 }, 999, 180)).toEqual({ start: 10, end: 180 });
  });

  it('repeats only the chosen part under a longer video', () => {
    expect(trackPosition(4, 180, { start: 60, end: 75 })).toBe(64);
    expect(trackPosition(16, 180, { start: 60, end: 75 })).toBe(61);
  });

  it('keeps the chosen part and volume in the published link, and reads older links', () => {
    const link = soundLink('https://x.test/a.mp3', 60, { start: 12.5, end: 27 });
    expect(soundSrc(link)).toBe('https://x.test/a.mp3');
    expect(soundVolume(link)).toBe(0.6);
    expect(soundSegment(link)).toEqual({ start: 12.5, end: 27 });
    expect(soundVolume('https://x.test/a.mp3#vol=40')).toBe(0.4);
    expect(soundSegment('https://x.test/a.mp3#vol=40')).toBeNull();
  });
});
