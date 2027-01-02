import { describe, expect, it } from 'vitest';
import { createBuiltInTrackFile, getBuiltInTrackFile } from '@/lib/builtInAudio';

describe('built-in tracks', () => {
  it('creates a playable PCM WAV file for each built-in track', async () => {
    for (const id of ['energy', 'lofi', 'summer', 'night'] as const) {
      const file = createBuiltInTrackFile(id, 1);
      const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (reader.result instanceof ArrayBuffer) resolve(reader.result);
          else reject(new Error('Could not read generated WAV header'));
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(file.slice(0, 44));
      });
      const header = new DataView(buffer);
      expect(file.type).toBe('audio/wav');
      expect(file.size).toBeGreaterThan(44);
      expect(header.getUint32(40, true)).toBe(file.size - 44);
    }
  });

  it('reuses the generated file so preview and selection share one source', () => {
    expect(getBuiltInTrackFile('energy')).toBe(getBuiltInTrackFile('energy'));
  });
});
