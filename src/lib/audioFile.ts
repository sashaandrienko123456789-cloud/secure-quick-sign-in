const AUDIO_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  m4b: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
  aif: 'audio/aiff',
  aiff: 'audio/aiff',
  caf: 'audio/x-caf',
};

/**
 * The audio type of a picked file, or null when it is not music. Phones often hand a track
 * over without a type, so then the file name decides.
 */
export function audioTypeOf(file: { name: string; type: string }): string | null {
  if (file.type.startsWith('audio/')) return file.type;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? '';
  return AUDIO_TYPES[extension] ?? null;
}

const MAX_WAVE_BYTES = 40 * 1024 * 1024;

/** Loudness of the track in `bars` equal pieces (0–1) for the waveform; null when it cannot be read. */
export async function readWave(source: Blob | string, bars: number): Promise<number[] | null> {
  try {
    const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
    if (blob.size > MAX_WAVE_BYTES) return null;
    // A low sample rate keeps a whole song small in the phone's memory.
    const context = new OfflineAudioContext(1, 1, 22050);
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const samples = decoded.getChannelData(0);
    const size = Math.max(1, Math.floor(samples.length / bars));
    const levels = Array.from({ length: bars }, (_, bar) => {
      let sum = 0;
      let count = 0;
      for (let index = bar * size; index < (bar + 1) * size; index += 16) {
        sum += (samples[index] ?? 0) ** 2;
        count += 1;
      }
      return Math.sqrt(sum / Math.max(count, 1));
    });
    const loudest = Math.max(...levels, 0.001);
    return levels.map((level) => level / loudest);
  } catch {
    return null;
  }
}
