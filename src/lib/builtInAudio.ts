export type BuiltInTrackId = 'energy' | 'lofi' | 'summer' | 'night';

type Waveform = 'sine' | 'triangle' | 'square';
type TrackPattern = {
  bpm: number;
  root: number;
  melody: number[];
  progression: Array<{ root: number; chord: number[] }>;
  lead: Waveform;
  leadDecay: number;
};

const SAMPLE_RATE = 22_050;

const PATTERNS: Record<BuiltInTrackId, TrackPattern> = {
  energy: {
    bpm: 116,
    root: 48,
    melody: [0, 7, 4, 9, 7, 4, 2, 7],
    progression: [
      { root: 0, chord: [0, 4, 7] },
      { root: 5, chord: [0, 4, 7] },
      { root: 3, chord: [0, 4, 7] },
      { root: 4, chord: [0, 4, 7] },
    ],
    lead: 'triangle',
    leadDecay: 1.4,
  },
  lofi: {
    bpm: 84,
    root: 50,
    melody: [0, 7, 10, 5, 3, 7, 5, 10],
    progression: [
      { root: 0, chord: [0, 3, 7, 10] },
      { root: 5, chord: [0, 3, 7, 10] },
      { root: 3, chord: [0, 3, 7, 10] },
      { root: 6, chord: [0, 3, 7, 10] },
    ],
    lead: 'sine',
    leadDecay: 2.2,
  },
  summer: {
    bpm: 98,
    root: 53,
    melody: [0, 2, 4, 7, 9, 7, 4, 2],
    progression: [
      { root: 0, chord: [0, 4, 7] },
      { root: 7, chord: [0, 4, 7] },
      { root: 9, chord: [0, 3, 7] },
      { root: 5, chord: [0, 4, 7] },
    ],
    lead: 'sine',
    leadDecay: 2.8,
  },
  night: {
    bpm: 108,
    root: 45,
    melody: [0, 3, 7, 10, 7, 3, 5, 7],
    progression: [
      { root: 0, chord: [0, 3, 7] },
      { root: 8, chord: [0, 4, 7] },
      { root: 3, chord: [0, 3, 7] },
      { root: 10, chord: [0, 4, 7] },
    ],
    lead: 'square',
    leadDecay: 1.8,
  },
};

const trackFiles = new Map<BuiltInTrackId, File>();

function frequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function wave(phase: number, kind: Waveform): number {
  const sine = Math.sin(phase);
  if (kind === 'triangle') return (2 / Math.PI) * Math.asin(sine);
  if (kind === 'square') return Math.sign(sine) * 0.55;
  return sine;
}

function addTone(output: Float32Array, start: number, duration: number, hz: number, volume: number, waveform: Waveform, decay: number) {
  const first = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const last = Math.min(output.length, Math.ceil((start + duration) * SAMPLE_RATE));
  const attack = Math.min(0.012, duration * 0.12);
  const release = Math.min(0.08, duration * 0.3);
  for (let frame = first; frame < last; frame += 1) {
    const time = frame / SAMPLE_RATE - start;
    const fadeIn = Math.min(1, time / attack);
    const fadeOut = Math.min(1, (duration - time) / release);
    output[frame] = (output[frame] ?? 0) + wave(2 * Math.PI * hz * time, waveform) * volume * fadeIn * fadeOut * Math.exp(-decay * time);
  }
}

function addKick(output: Float32Array, start: number) {
  const duration = 0.18;
  const first = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const last = Math.min(output.length, Math.ceil((start + duration) * SAMPLE_RATE));
  for (let frame = first; frame < last; frame += 1) {
    const time = frame / SAMPLE_RATE - start;
    const hz = 48 + 90 * Math.exp(-time * 22);
    output[frame] = (output[frame] ?? 0) + Math.sin(2 * Math.PI * hz * time) * 0.16 * Math.exp(-time * 20);
  }
}

function makeWaveFile(trackId: BuiltInTrackId, durationSeconds: number): File {
  const pattern = PATTERNS[trackId];
  const frames = Math.round(SAMPLE_RATE * durationSeconds);
  const samples = new Float32Array(frames);
  const beat = 60 / pattern.bpm;
  const bar = beat * 4;
  const bars = Math.ceil(durationSeconds / bar);

  for (let barIndex = 0; barIndex < bars; barIndex += 1) {
    const barStart = barIndex * bar;
    const chord = pattern.progression[barIndex % pattern.progression.length] ?? pattern.progression[0]!;
    const root = pattern.root + chord.root;
    for (const interval of chord.chord) addTone(samples, barStart, bar * 0.96, frequency(root + interval), 0.026, 'sine', 0.08);

    for (let beatIndex = 0; beatIndex < 4; beatIndex += 1) {
      const start = barStart + beatIndex * beat;
      addTone(samples, start, beat * 0.72, frequency(root - 12 + (beatIndex === 2 ? 7 : 0)), 0.09, 'triangle', 1.5);
      if (beatIndex === 0 || beatIndex === 2) addKick(samples, start);
      if (beatIndex % 2 === 1) addTone(samples, start, 0.045, 8_000, 0.018, 'sine', 16);

      for (let half = 0; half < 2; half += 1) {
        const noteStart = start + half * beat * 0.5;
        if (noteStart >= durationSeconds) continue;
        const note = pattern.melody[(barIndex * 8 + beatIndex * 2 + half) % pattern.melody.length] ?? 0;
        addTone(samples, noteStart, beat * 0.36, frequency(root + 12 + note), 0.055, pattern.lead, pattern.leadDecay);
      }
    }
  }

  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const gain = peak > 0 ? Math.min(2, 0.86 / peak) : 1;
  const bytes = new Uint8Array(44 + frames * 2);
  const header = new DataView(bytes.buffer);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i);
  };
  writeText(0, 'RIFF');
  header.setUint32(4, bytes.length - 8, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, SAMPLE_RATE, true);
  header.setUint32(28, SAMPLE_RATE * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  writeText(36, 'data');
  header.setUint32(40, frames * 2, true);
  for (let i = 0; i < frames; i += 1) {
    const sample = Math.max(-1, Math.min(1, (samples[i] ?? 0) * gain));
    header.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  return new File([bytes], `${trackId}.wav`, { type: 'audio/wav' });
}

export function createBuiltInTrackFile(trackId: BuiltInTrackId, durationSeconds = 30): File {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 60) {
    throw new RangeError('Track duration must be between 0 and 60 seconds');
  }
  return makeWaveFile(trackId, durationSeconds);
}

export function getBuiltInTrackFile(trackId: BuiltInTrackId): File {
  let file = trackFiles.get(trackId);
  if (!file) {
    file = createBuiltInTrackFile(trackId);
    trackFiles.set(trackId, file);
  }
  return file;
}
